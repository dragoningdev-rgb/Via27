-- ============================================================================
-- Via27 (비아27) v1.1 — Pre-Trip Planning Hub Schema (Supabase)
-- Tables: scrapped_links, booking_milestones
-- Access Model: Server-only via SUPABASE_SERVICE_ROLE_KEY (RLS enabled, deny anon)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. scrapped_links (도시별 링크 스크랩 & 커플 투표 보드)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scrapped_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city TEXT NOT NULL CHECK (city IN ('전체', '로마', '남부', '나폴리', '스위스', '안시', '파리', '기타')),
  category TEXT NOT NULL CHECK (category IN ('stay', 'restaurant', 'spot', 'shopping', 'tip')),
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  memo TEXT,
  vote_user_a TEXT NOT NULL DEFAULT 'none' CHECK (vote_user_a IN ('want', 'hold', 'none')), -- 용중 👦
  vote_user_b TEXT NOT NULL DEFAULT 'none' CHECK (vote_user_b IN ('want', 'hold', 'none')), -- 아리 👧
  is_final_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_scrapped_links_updated_at ON public.scrapped_links;
CREATE TRIGGER trg_scrapped_links_updated_at
  BEFORE UPDATE ON public.scrapped_links
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_scrapped_links_city_confirmed
  ON public.scrapped_links (city, is_final_confirmed DESC, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. booking_milestones (예매 오픈일 스나이핑 캘린더)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.booking_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('train', 'ferry', 'activity', 'flight', 'other')),
  title TEXT NOT NULL,
  route_or_location TEXT,
  open_date TIMESTAMPTZ NOT NULL,
  booking_url TEXT,
  plan_b_notes TEXT,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'open_today', 'completed', 'canceled')),
  alert_d3_sent BOOLEAN NOT NULL DEFAULT FALSE,
  alert_day_sent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_booking_milestone_title_open UNIQUE (title, open_date)
);

DROP TRIGGER IF EXISTS trg_booking_milestones_updated_at ON public.booking_milestones;
CREATE TRIGGER trg_booking_milestones_updated_at
  BEFORE UPDATE ON public.booking_milestones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_booking_milestones_open_date
  ON public.booking_milestones (open_date ASC);

CREATE INDEX IF NOT EXISTS idx_booking_milestones_status_open
  ON public.booking_milestones (status, open_date ASC);

-- ----------------------------------------------------------------------------
-- 3. Strict RLS + service_role Grants
-- ----------------------------------------------------------------------------
ALTER TABLE public.scrapped_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_milestones ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.scrapped_links FROM anon, authenticated;
REVOKE ALL ON public.booking_milestones FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;

-- ----------------------------------------------------------------------------
-- 4. Realistic Initial Seed Data for booking_milestones (Idempotent)
-- ----------------------------------------------------------------------------
INSERT INTO public.booking_milestones (
  category,
  title,
  route_or_location,
  open_date,
  booking_url,
  plan_b_notes,
  status
)
VALUES
  (
    'train',
    '트랜이탈리아 고속열차 (로마 → 살레르노)',
    'Roma Termini → Salerno',
    '2027-01-25T09:00:00+09:00',
    'https://www.trenitalia.com/en.html',
    'Frecciarossa 슈퍼이코노미 특가 매진 시 Italo(이탈로) 고속열차 동시간대 확인',
    'waiting'
  ),
  (
    'ferry',
    '트래블마 페리 (살레르노 → 포지타노)',
    'Salerno Piazza della Concordia → Positano',
    '2027-02-15T09:00:00+09:00',
    'https://www.travelmar.it/en/',
    '날씨 악화 또는 파고로 페리 결항 시 살레르노역 앞 SITA 버스(아말피 경유) 또는 프라이빗 픽업 대체',
    'waiting'
  ),
  (
    'train',
    'TGV Lyria 고속열차 (스위스 → 파리)',
    'Basel SBB / Genève → Paris Gare de Lyon',
    '2027-02-08T09:00:00+09:00',
    'https://www.sncf-connect.com/en-en/',
    '출발 4개월 전 오픈 직후 최저가 선점 필수. 매진 시 안시→파리 직행 TGV InOui 편성 확인',
    'waiting'
  ),
  (
    'activity',
    '바티칸 미술관 패스트트랙 / 콜로세움 지하 투어',
    'Vatican Museums & Colosseum Arena/Underground',
    '2027-03-24T16:00:00+09:00',
    'https://tickets.museivaticani.va/',
    '공식 사이트(60일/30일 전 오픈) 매진 시 GetYourGuide 또는 마이리얼트립 공인 가이드 투어로 대체',
    'waiting'
  ),
  (
    'activity',
    '파리 루브르 박물관 / 디즈니랜드 1일권',
    'Musée du Louvre & Disneyland Paris',
    '2027-04-01T17:00:00+09:00',
    'https://www.ticketlouvre.fr/',
    '루브르 오전 첫 타임(09:00) 매진 시 수·금 야간 개장 타임슬롯 활용. 디즈니랜드는 날짜 지정권 우선 예매',
    'waiting'
  )
ON CONFLICT (title, open_date) DO NOTHING;
