-- ============================================================================
-- Via27 (비아27) — Initial PostgreSQL Schema (Supabase)
-- Region: ap-northeast-2 (Seoul)
-- Access Model: Server-only via SUPABASE_SERVICE_ROLE_KEY (RLS enabled, deny anon)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper trigger function: auto-update updated_at timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. app_settings (Singleton configuration table)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  trip_name TEXT NOT NULL DEFAULT '2027 유럽 여행 (이탈리아·스위스·프랑스)',
  trip_start_date DATE NOT NULL DEFAULT '2027-05-23',
  trip_end_date DATE NOT NULL DEFAULT '2027-06-13',
  free_cancel_deadline DATE NOT NULL DEFAULT '2027-02-21',
  monthly_quota_limit INTEGER NOT NULL DEFAULT 250 CHECK (monthly_quota_limit BETWEEN 10 AND 10000),
  quota_reserve_manual INTEGER NOT NULL DEFAULT 15 CHECK (quota_reserve_manual >= 0),
  default_flight_drop_threshold_krw INTEGER NOT NULL DEFAULT 50000 CHECK (default_flight_drop_threshold_krw >= 0),
  default_hotel_drop_threshold_krw INTEGER NOT NULL DEFAULT 30000 CHECK (default_hotel_drop_threshold_krw >= 0),
  all_time_low_min_diff_krw INTEGER NOT NULL DEFAULT 10000 CHECK (all_time_low_min_diff_krw >= 0),
  telegram_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. flight_trackers (Korean Air open-jaw split-signal legs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.flight_trackers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,                               -- e.g. '가는 편 (인천 → 로마)'
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound', 'other')),
  departure_id TEXT NOT NULL CHECK (char_length(departure_id) = 3),
  arrival_id TEXT NOT NULL CHECK (char_length(arrival_id) = 3),
  departure_date DATE NOT NULL,
  airline_code TEXT NOT NULL DEFAULT 'KE',
  flight_number TEXT NOT NULL,                       -- Normalized without space, e.g. 'KE931'
  travel_class SMALLINT NOT NULL CHECK (travel_class IN (1, 2, 3, 4)), -- 1=Economy, 2=Premium, 3=Business, 4=First
  booked_fare_class TEXT,                            -- e.g. 'L', 'R'
  booked_price_krw INTEGER CHECK (booked_price_krw IS NULL OR booked_price_krw >= 0),
  target_price_krw INTEGER CHECK (target_price_krw IS NULL OR target_price_krw >= 0),
  alert_drop_threshold_krw INTEGER NOT NULL DEFAULT 50000 CHECK (alert_drop_threshold_krw >= 0),
  check_interval_hours INTEGER NOT NULL DEFAULT 12 CHECK (check_interval_hours IN (12, 24, 48)),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,

  -- Denormalized latest telemetry for fast dashboard rendering
  latest_price_krw INTEGER,
  previous_price_krw INTEGER,
  lowest_price_krw INTEGER,
  latest_match_type TEXT CHECK (latest_match_type IS NULL OR latest_match_type IN ('exact', 'fallback', 'unavailable')),
  latest_booking_url TEXT,
  last_checked_at TIMESTAMPTZ,

  memo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_flight_leg UNIQUE (departure_id, arrival_id, departure_date, flight_number, travel_class)
);

DROP TRIGGER IF EXISTS trg_flight_trackers_updated_at ON public.flight_trackers;
CREATE TRIGGER trg_flight_trackers_updated_at
  BEFORE UPDATE ON public.flight_trackers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_flight_trackers_active_due
  ON public.flight_trackers (is_active, last_checked_at ASC NULLS FIRST);

-- ----------------------------------------------------------------------------
-- 3. hotel_trackers (Pinpoint property_token monitoring)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hotel_trackers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city TEXT NOT NULL CHECK (city IN ('나폴리', '안시', '파리', '기타')),
  custom_city_name TEXT,                             -- Optional when city = '기타'
  name TEXT NOT NULL,
  property_token TEXT NOT NULL,
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  adults SMALLINT NOT NULL DEFAULT 2 CHECK (adults BETWEEN 1 AND 8),
  thumbnail_url TEXT,
  star_rating TEXT,                                  -- e.g. '4성급'
  review_score NUMERIC(3, 1),                        -- e.g. 4.6
  review_count INTEGER,

  booked_price_krw INTEGER CHECK (booked_price_krw IS NULL OR booked_price_krw >= 0),
  target_price_krw INTEGER CHECK (target_price_krw IS NULL OR target_price_krw >= 0),
  alert_drop_threshold_krw INTEGER NOT NULL DEFAULT 30000 CHECK (alert_drop_threshold_krw >= 0),
  check_interval_hours INTEGER NOT NULL DEFAULT 48 CHECK (check_interval_hours IN (24, 48)),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,

  -- Denormalized latest telemetry
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  latest_price_krw INTEGER,                          -- Tax-inclusive total for full stay
  latest_price_per_night_krw INTEGER,
  previous_price_krw INTEGER,
  lowest_price_krw INTEGER,
  latest_ota_name TEXT,
  latest_booking_url TEXT,
  latest_ota_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
  last_checked_at TIMESTAMPTZ,

  memo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_hotel_dates CHECK (check_out_date > check_in_date),
  CONSTRAINT uq_hotel_property_dates UNIQUE (property_token, check_in_date, check_out_date, adults)
);

DROP TRIGGER IF EXISTS trg_hotel_trackers_updated_at ON public.hotel_trackers;
CREATE TRIGGER trg_hotel_trackers_updated_at
  BEFORE UPDATE ON public.hotel_trackers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_hotel_trackers_city
  ON public.hotel_trackers (city, is_active);

CREATE INDEX IF NOT EXISTS idx_hotel_trackers_active_due
  ON public.hotel_trackers (is_active, last_checked_at ASC NULLS FIRST);

-- ----------------------------------------------------------------------------
-- 4. price_snapshots (Historical time-series for sparklines & charts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.price_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracker_type TEXT NOT NULL CHECK (tracker_type IN ('flight', 'hotel')),
  tracker_id UUID NOT NULL,
  price_krw INTEGER,                                 -- NULL when unavailable / sold out
  price_per_night_krw INTEGER,                       -- Hotels only
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  match_type TEXT CHECK (match_type IS NULL OR match_type IN ('exact', 'fallback', 'unavailable')),
  ota_name TEXT,                                     -- Cheapest OTA (hotels) or 'Korean Air' (flights)
  booking_url TEXT,
  ota_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,  -- Top 5 OTA offers for hotels
  raw_summary JSONB NOT NULL DEFAULT '{}'::jsonb,    -- Lightweight audit metadata (flight_no, duration, taxes, etc.)
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_snapshots_lookup
  ON public.price_snapshots (tracker_type, tracker_id, fetched_at DESC);

-- ----------------------------------------------------------------------------
-- 5. alert_logs (Telegram delivery ledger + anti-spam deduplication)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alert_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracker_type TEXT NOT NULL CHECK (tracker_type IN ('flight', 'hotel')),
  tracker_id UUID NOT NULL,
  tracker_name TEXT NOT NULL,                        -- Snapshot of item name for history display
  alert_reason TEXT NOT NULL CHECK (
    alert_reason IN ('price_drop', 'all_time_low', 'target_hit', 'availability_reopened')
  ),
  previous_price_krw INTEGER,
  new_price_krw INTEGER,
  delta_krw INTEGER,                                 -- Negative = price drop
  ota_name TEXT,
  booking_url TEXT,
  telegram_sent BOOLEAN NOT NULL DEFAULT FALSE,
  telegram_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alert_logs_dedup
  ON public.alert_logs (tracker_type, tracker_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_alert_logs_recent
  ON public.alert_logs (created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. api_usage_logs (SerpApi 250/mo quota tracking & breakdown)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.api_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  engine TEXT NOT NULL CHECK (engine IN ('google_flights', 'google_hotels')),
  purpose TEXT NOT NULL CHECK (purpose IN ('cron', 'manual', 'discovery')),
  tracker_id UUID,                                   -- NULL for hotel discovery searches
  http_status INTEGER,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_usage_logs_created_at
  ON public.api_usage_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_api_usage_logs_engine_created_at
  ON public.api_usage_logs (engine, created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. Strict Row-Level Security (Deny all direct anon/authenticated access)
--    All reads/writes go through Next.js API routes using SUPABASE_SERVICE_ROLE_KEY.
-- ----------------------------------------------------------------------------
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flight_trackers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotel_trackers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_usage_logs ENABLE ROW LEVEL SECURITY;

-- Explicitly revoke direct PostgREST privileges from anon & authenticated roles
REVOKE ALL ON public.app_settings FROM anon, authenticated;
REVOKE ALL ON public.flight_trackers FROM anon, authenticated;
REVOKE ALL ON public.hotel_trackers FROM anon, authenticated;
REVOKE ALL ON public.price_snapshots FROM anon, authenticated;
REVOKE ALL ON public.alert_logs FROM anon, authenticated;
REVOKE ALL ON public.api_usage_logs FROM anon, authenticated;

-- Ensure service_role retains full access to public schema, tables, sequences, and functions
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- ----------------------------------------------------------------------------
-- 8. Initial Seed Data (Idempotent)
-- ----------------------------------------------------------------------------
INSERT INTO public.app_settings (
  id,
  trip_name,
  trip_start_date,
  trip_end_date,
  free_cancel_deadline,
  monthly_quota_limit,
  quota_reserve_manual,
  default_flight_drop_threshold_krw,
  default_hotel_drop_threshold_krw,
  all_time_low_min_diff_krw,
  telegram_alerts_enabled
)
VALUES (
  1,
  '2027 유럽 여행 (이탈리아·스위스·프랑스)',
  '2027-05-23',
  '2027-06-13',
  '2027-02-21',
  250,
  15,
  50000,
  30000,
  10000,
  TRUE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.flight_trackers (
  label,
  direction,
  departure_id,
  arrival_id,
  departure_date,
  airline_code,
  flight_number,
  travel_class,
  booked_fare_class,
  booked_price_krw,
  target_price_krw,
  alert_drop_threshold_krw,
  check_interval_hours,
  is_active,
  memo
)
VALUES
  (
    '가는 편 (인천 → 로마)',
    'outbound',
    'ICN',
    'FCO',
    '2027-05-23',
    'KE',
    'KE931',
    1,
    'L',
    NULL,
    1200000,
    50000,
    12,
    TRUE,
    '오픈조 가는 편 이코노미 시그널 (91일 무료취소 전 하위 클래스 오픈 감지)'
  ),
  (
    '오는 편 (파리 → 인천)',
    'inbound',
    'CDG',
    'ICN',
    '2027-06-13',
    'KE',
    'KE902',
    3,
    'R',
    NULL,
    3800000,
    50000,
    12,
    TRUE,
    '오픈조 오는 편 프레스티지(비즈니스) 시그널 (하위 클래스 오픈 감지)'
  )
ON CONFLICT (departure_id, arrival_id, departure_date, flight_number, travel_class) DO NOTHING;
