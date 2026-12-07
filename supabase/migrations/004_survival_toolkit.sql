-- ============================================================================
-- Via27 (비아27) v1.2 — On-Site Survival Toolkit Schema (Supabase)
-- Tables: trip_expenses, sos_contacts
-- Access Model: Server-only via SUPABASE_SERVICE_ROLE_KEY (RLS enabled, deny anon)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. trip_expenses (현지 3초 지출 기록 & 귀국 결산)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trip_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  paid_by TEXT NOT NULL CHECK (paid_by IN ('공용', '용중', '아리')),
  currency TEXT NOT NULL CHECK (currency IN ('EUR', 'CHF', 'KRW')),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  exchange_rate NUMERIC(10, 2) NOT NULL DEFAULT 1.0 CHECK (exchange_rate > 0),
  amount_krw INTEGER NOT NULL CHECK (amount_krw >= 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('travel_wallet', 'sol_travel', 'card', 'cash')),
  category TEXT NOT NULL CHECK (category IN ('food', 'transport', 'stay_balance', 'activity', 'shopping', 'misc')),
  city TEXT NOT NULL CHECK (city IN ('로마', '남부', '나폴리', '스위스', '안시', '파리', '기타')),
  memo TEXT,
  receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trip_expenses_receipt_date
  ON public.trip_expenses (receipt_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trip_expenses_city_category
  ON public.trip_expenses (city, category);

-- ----------------------------------------------------------------------------
-- 2. sos_contacts (비상 연락망 및 대사관 정보)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sos_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('emergency', 'embassy', 'insurance', 'card_block', 'custom')),
  title TEXT NOT NULL,
  phone TEXT,
  address_or_details TEXT,
  memo TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_sos_contact_title UNIQUE (title)
);

CREATE INDEX IF NOT EXISTS idx_sos_contacts_sort
  ON public.sos_contacts (sort_order ASC, created_at ASC);

-- ----------------------------------------------------------------------------
-- 3. Strict RLS + service_role Grants
-- ----------------------------------------------------------------------------
ALTER TABLE public.trip_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sos_contacts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.trip_expenses FROM anon, authenticated;
REVOKE ALL ON public.sos_contacts FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL PRIVILEGES ON SEQUENCES TO service_role;

-- ----------------------------------------------------------------------------
-- 4. Verified European Emergency & Embassy Seed Data (Idempotent)
-- ----------------------------------------------------------------------------
INSERT INTO public.sos_contacts (
  category,
  title,
  phone,
  address_or_details,
  memo,
  sort_order
)
VALUES
  (
    'emergency',
    '유럽 통합 긴급신고 (경찰·소방·구급)',
    '112',
    '이탈리아 · 스위스 · 프랑스 전역 공통 (EU 112)',
    '무료 긴급전화, 영어로 사건 위치와 상황 전달 가능',
    10
  ),
  (
    'emergency',
    '24시간 외교부 영사콜센터',
    '+82-2-3210-0404',
    '대한민국 외교부 24시간 긴급 영사 지원',
    '여권 분실, 소매치기, 사건·사고 발생 시 한국어 24시간 상담',
    20
  ),
  (
    'embassy',
    '주이탈리아 대한민국 대사관 (로마)',
    '+39-06-802461',
    'Via Barnaba Oriani 30, 00197 Roma',
    '업무시간 외 긴급전화: +39-335-185-0499 (로마·나폴리·남부 관할)',
    30
  ),
  (
    'embassy',
    '주스위스 대한민국 대사관 (베른)',
    '+41-31-356-2444',
    'Kalcheggweg 38, 3006 Bern',
    '업무시간 외 긴급전화: +41-79-897-4086 (그린델발트·인터라켄 관할)',
    40
  ),
  (
    'embassy',
    '주프랑스 대한민국 대사관 (파리)',
    '+33-1-4753-0101',
    '125 Rue de Grenelle, 75007 Paris',
    '업무시간 외 긴급전화: +33-6-8028-5396 (파리·안시 관할)',
    50
  ),
  (
    'card_block',
    '트래블월렛 분실·도난 정지',
    '+82-2-522-0400',
    '트래블월렛 앱 → 내 지갑 → 카드 일시정지 / 분실신고 즉시 가능',
    '앱에서 1초 만에 카드 잠금(OFF) 후 고객센터 연락 권장',
    60
  ),
  (
    'card_block',
    '신한카드 (쏠트래블) 해외 분실 정지',
    '+82-2-3420-7000',
    '신한 SOL페이 앱 → 카드 분실신고 또는 해외 직통 24시간',
    '국내 대표 1544-7200 / 해외 전용 +82-2-3420-7000',
    70
  )
ON CONFLICT (title) DO NOTHING;
