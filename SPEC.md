# EuroFare Watch (유로페어 워치) — Technical & Product Specification

> **Document Status**: Authoritative Build Specification (SDD Phase 0)  
> **Target Trip**: May 23 – June 13, 2027 (Italy · Switzerland · France)  
> **Primary Users**: Private couple-shared tracker (2 users, mobile-first + desktop research)  
> **Monthly Operating Cost Target**: **\$0 / month** (Vercel Hobby + Supabase Free + GitHub Actions Free + SerpApi Free 250/mo + Telegram Bot API)

---

## 1. Executive Summary & Core Strategy

### 1.1 Product Purpose
**EuroFare Watch (유로페어 워치)** replaces daily manual price checks across the slow Korean Air mobile app and fragmented hotel OTAs (Agoda, Booking.com, Trip.com, Expedia). Using a single unified data provider (**SerpApi**), it tracks:
1. **Korean Air open-jaw mixed-cabin flight fare signals** so the couple can rebook into lower fare classes before Korean Air's **91-day free cancellation deadline (`2027-02-21`)**.
2. **Shortlisted European hotels** in **Naples (나폴리)**, **Annecy (안시)**, and **Paris (파리)** (extensible to any city) at the exact property level via SerpApi `property_token`, capturing the cheapest OTA offer, top-5 OTA breakdown, and room-reopening events.
3. **Instant Telegram push notifications** to a shared couple chatroom whenever a tracked flight or hotel drops significantly, hits a new all-time low, reaches the target price, or regains room availability.

### 1.2 Open-Jaw Mixed-Cabin Split-Signal Strategy
Google Flights and SerpApi's `google_flights` engine **cannot** price an Economy outbound + Business/Prestige inbound open-jaw ticket in a single query. Instead of relying on fragile multi-city scraping, EuroFare Watch models the itinerary as **two independent one-way (`type=2`) fare-class release signals**:

| Leg | Route | Date | Flight | Cabin (`travel_class`) | Default Booked Class Note | Signal Role |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Outbound (가는 편)** | `ICN → FCO` (Rome) | `2027-05-23` | `KE931` | Economy (`1`) | `L` (user-editable) | Detects lower Economy bucket releases (e.g., `Q`/`T`/`K`) |
| **Inbound (오는 편)** | `CDG → ICN` (Paris) | `2027-06-13` | `KE902` | Business / Prestige (`3`) | `R` (user-editable) | Detects Prestige promotional / lower bucket releases (e.g., `I`/`D`) |

- **Why this works**: Korean Air opens and closes fare buckets per flight leg. A price drop on the one-way `KE931` or `KE902` nonstop query is an immediate, high-signal proxy that a lower fare class has opened on the actual open-jaw reservation—prompting the user to tap `[대한항공 앱/웹 열기]` to verify and rebook.

### 1.3 Zero-Cost Monthly Budget & SerpApi 250-Call Quota Math
All infrastructure runs on free tiers with hard software guardrails so SerpApi never exceeds **250 searches / KST calendar month**:

| Component | Tier | Limit | EuroFare Watch Usage |
| :--- | :--- | :--- | :--- |
| **Vercel** | Hobby (`icn1` Seoul) | 100GB bandwidth, serverless functions (`maxDuration = 60s`) | Low-traffic private app + 2x/day cron webhook |
| **Supabase** | Free (`ap-northeast-2` Seoul) | 500MB PostgreSQL | < 10MB/year (snapshots + logs) |
| **GitHub Actions** | Free (Public/Private) | 2,000 min/month | ~60 runs/month × ~15s = ~15 min/month |
| **SerpApi** | Free | **250 searches / month** | Hard-capped at **235 automated + 15 manual reserve** |
| **Telegram Bot API** | Free | Unlimited standard bot pushes | Native `fetch` to `api.telegram.org` |

#### Recommended Monthly SerpApi Cadence Profiles
| Profile | Flights (2 legs) | Hotels (4 properties) | Automated Total / 30d | Reserve (Manual + Discovery) | Total / Month |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Balanced (Recommended Default)** | 2 legs × every 12h (2/day) = **120** | 4 hotels × every 48h (0.5/day) = **60** | **180 calls** | **70 calls headroom** (15 hard-reserved) | **180–250** |
| **Active Hotel Watch** | 2 legs × every 12h (2/day) = **120** | 3 hotels × every 24h (1/day) = **90** | **210 calls** | **40 calls headroom** (15 hard-reserved) | **210–250** |
| **Full Load (Max Cap)** | 2 legs × every 12h (2/day) = **120** | 4 hotels × every 24h (1/day) = **120** | **240** → capped at **235** | **15 hard-reserved** | **250 max** |

---

## 2. System Architecture & Sequence Diagrams

### 2.1 High-Level Architecture

```mermaid
flowchart TD
    UserMobile["Mobile Web App (<768px)\niOS Safari / Android Chrome"] -->|HTTPS + PIN Cookie| Vercel["Vercel Next.js 15 App Router\nRegion: icn1 (Seoul)"]
    UserDesktop["Desktop Browser (>=768px)\nResearch & Hotel Setup"] -->|HTTPS + PIN Cookie| Vercel
    GHA["GitHub Actions Cron\n09:00 & 21:00 KST\n(0 0,12 * * * UTC)"] -->|POST /api/cron/monitor\nBearer CRON_SECRET| Vercel

    Vercel -->|Service Role Key\nPostgreSQL Queries| Supabase["Supabase PostgreSQL\nRegion: ap-northeast-2"]
    Vercel -->|google_flights &\ngoogle_hotels| SerpApi["SerpApi\n(250/mo Free Tier)"]
    Vercel -->|sendMessage\nNative fetch| Telegram["Telegram Bot API\nShared Couple Chat"]
```

### 2.2 Scheduled Cron Price Monitoring Flow

```mermaid
sequenceDiagram
    autonumber
    participant GHA as GitHub Actions (09:00 / 21:00 KST)
    participant API as Vercel POST /api/cron/monitor
    participant DB as Supabase PostgreSQL
    participant Serp as SerpApi
    participant TG as Telegram Bot API

    GHA->>API: POST /api/cron/monitor (Authorization: Bearer CRON_SECRET)
    API->>API: Timing-safe verify CRON_SECRET
    API->>DB: Load app_settings & count api_usage_logs (current KST month)
    alt used >= monthly_limit - quota_reserve_manual (235)
        API-->>GHA: 200 OK { quota_halted: true, checked: 0 }
    else Quota available
        API->>DB: Fetch active flights & hotels where due (last_checked_at IS NULL or elapsed >= interval - 0.5h)
        loop For each due tracker (flights first, then hotels)
            API->>API: Re-check in-memory quota counter (< 235)
            API->>Serp: GET /search.json (12s timeout, engine=google_flights or google_hotels)
            API->>DB: INSERT api_usage_logs (purpose='cron', http_status, success)
            alt SerpApi success
                API->>API: Parse cheapest price, OTA breakdown, availability
                API->>DB: INSERT price_snapshots & UPDATE tracker latest/previous/lowest
                API->>DB: Query last sent alert_logs for deduplication
                API->>API: Evaluate alert rules (Reopened / Target Hit / All-Time Low / Drop)
                alt Alert triggered & not duplicate
                    API->>TG: POST /sendMessage (HTML format, direct booking + dashboard links)
                    API->>DB: INSERT alert_logs (telegram_sent, telegram_error)
                end
            else SerpApi error / timeout
                API->>API: Record error in summary, continue to next tracker
            end
        end
        API-->>GHA: 200 OK { checked, alerted, errors, quota_used, quota_limit }
    end
```

### 2.3 Two-Step Hotel Discovery & Pinpoint Registration Flow

```mermaid
sequenceDiagram
    autonumber
    participant UI as Hotel Wizard Modal/Drawer
    participant SearchAPI as POST /api/hotels/search
    participant CreateAPI as POST /api/hotels
    participant DB as Supabase PostgreSQL
    participant Serp as SerpApi (google_hotels)

    Note over UI: Step 1: Discover Hotel & Obtain property_token
    UI->>SearchAPI: { city, query, check_in_date, check_out_date, adults: 2 }
    SearchAPI->>DB: Verify KST monthly quota < monthly_limit (250)
    SearchAPI->>Serp: GET /search.json (engine=google_hotels, q, dates, currency=KRW, hl=ko, gl=kr)
    SearchAPI->>DB: INSERT api_usage_logs (engine='google_hotels', purpose='discovery')
    Serp-->>SearchAPI: properties[] (name, property_token, thumbnail, rating, rate_per_night, total_rate)
    SearchAPI-->>UI: Normalized top 10 candidates

    Note over UI: Step 2: Select Exact Property & Set Alerts
    UI->>CreateAPI: { city, name, property_token, check_in_date, check_out_date, adults, thumbnail_url, target_price_krw, booked_price_krw, alert_drop_threshold_krw, check_interval_hours, memo, initial_price_krw }
    CreateAPI->>DB: INSERT hotel_trackers (seed latest_price_krw from Step 1 preview if available, leave last_checked_at = NULL so next cron or manual refresh captures full OTA breakdown)
    CreateAPI-->>UI: 201 Created { hotel }
    UI->>UI: Close wizard, append card, offer immediate "지금 조회" button for full OTA breakdown
```

> **Architectural Decision (Serverless Timeout Safety)**:
> - Set `export const maxDuration = 60;` on `/api/cron/monitor` (supported on Vercel Hobby for App Router Node.js runtime).
> - Apply `AbortSignal.timeout(12000)` to every SerpApi fetch and `AbortSignal.timeout(5000)` to Telegram fetches.
> - Execute due trackers with bounded concurrency (`p-limit` or batch size of `3`) so 6–8 trackers complete in **~6–12 seconds** total, well inside the 60s ceiling.

---

## 3. Responsive Breakpoint & Layout Blueprint

### 3.1 Breakpoints
- **Mobile Primary (`< 768px`, Tailwind default)**: Built for one-thumb daily checks and opening links directly from Telegram notifications.
- **Tablet / Desktop (`>= 768px`, Tailwind `md:` / `lg:`)**: Built for side-by-side fare analysis, inspecting historical trend charts, and adding hotels.

### 3.2 Mobile Web App Blueprint (`< 768px`)
- **Viewport & Safe Area**:
  - Root container uses `min-h-dvh` (`100dvh`) to avoid iOS Safari address-bar jump.
  - `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />`.
  - **Sticky Top Header**: `h-14` + `pt-[env(safe-area-inset-top)]`, translucent frosted white (`bg-white/90 backdrop-blur-md border-b border-slate-200`). Displays app logo/title on the left, compact **Quota Pill** (`48/250`) on the right.
  - **Main Scroll Region**: `px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))]` so content is never obscured by the bottom bar.
  - **Fixed Bottom Tab Bar**: 4 equal-width tabs (`대시보드`, `항공권`, `호텔`, `알림·설정`), height `60px + env(safe-area-inset-bottom)`, minimum touch target `44px × 44px`, active tab highlighted in `#2563EB` with filled icon + 11px medium label.
  - **Modals**: Render as **Bottom Sheets** (`rounded-t-2xl`, max-height `90dvh`, internal scroll, sticky footer action button) for thumb-friendly hotel registration and editing.
  - **iOS Zoom Prevention**: Every `<input>`, `<select>`, and `<textarea>` MUST have `text-base` (`16px`) on mobile (`md:text-sm` allowed on desktop).

```text
+-----------------------------------+
| ✈️ EuroFare Watch     [API 48/250]|  <-- Sticky Header (safe-area-top)
+-----------------------------------+
| [D-76 무료취소 마감] [D-167 출발]  |  <-- 91-Day Countdown Banner
+-----------------------------------+
| ✈️ 항공권 시그널                   |
| +-------------------------------+ |
| | KE931 ICN→FCO · 5/23 · 이코노미| |
| | 1,240,000원  [▼ -85,000원]    | |
| | [ sparkline ]      [🔄 지금조회]| |
| +-------------------------------+ |
| +-------------------------------+ |
| | KE902 CDG→ICN · 6/13 · 프레스티지| |
| | 3,890,000원  [최저가 갱신]     | |
| | [ sparkline ]      [🔄 지금조회]| |
| +-------------------------------+ |
| 🏨 숙소 워치리스트 (나폴리·안시·파리)|
| +-------------------------------+ |
| | [Thumb] Hotel Name   [파리]   | |
| | 420,000원 (Agoda 최저가)       | |
| +-------------------------------+ |
+-----------------------------------+
| [대시보드] [항공권] [호텔] [설정]  |  <-- Fixed Bottom Tab Bar (safe-area-bottom)
+-----------------------------------+
```

### 3.3 Desktop PC Blueprint (`>= 768px`)
- **Container**: Centered Bento layout `max-w-[1120px] mx-auto px-6 py-8`.
- **Top Navigation Bar** (replaces Bottom Tab Bar via `hidden md:flex`):
  - Left: Brand mark `EuroFare Watch` + subtle subtitle `2027 Europe`.
  - Center: Clean segmented pill tabs (`대시보드`, `항공권`, `호텔`, `알림·설정`).
  - Right: Detailed Quota Progress Pill (`이번 달 API: 48 / 250회`) + Lock button.
- **Dashboard Grid**:
  - Row 1: Full-width **91-Day Cancellation & Trip D-Day Banner** (horizontal split with progress bar).
  - Row 2: **2-Column Flight Comparison Grid** (`grid-cols-2 gap-5`) — `KE931` (Outbound) on the left, `KE902` (Inbound) on the right, each with inline mini sparkline, booked vs. live delta, deep-link buttons, and manual refresh.
  - Row 3: **Asymmetric Bento Split (`lg:grid-cols-3 gap-6`)** — Left 2 columns: City-grouped Hotel Watchlist summary cards; Right 1 column: Recent Alert Feed (`alert_logs` latest 8 items).
- **Hotels View (`/hotels`)**:
  - Top bar: City filter pills (`전체`, `나폴리`, `안시`, `파리`, `기타`) + `[+ 숙소 추가]` primary CTA button.
  - Grid: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5`. Clicking a card expands/opens the **Hotel Detail Drawer/Modal** with full Top-5 OTA comparison table + interactive historical price line chart.
- **Modals**: Centered dialog (`max-w-[560px] rounded-2xl shadow-xl`) with backdrop blur.

```text
+===========================================================================+
| ✈️ EuroFare Watch   [ 대시보드 | 항공권 | 호텔 | 알림·설정 ]   [API 48/250] 🔒 |
+===========================================================================+
|  📅 무료취소 마감 D-76 (2027-02-21)  |  ✈️ 유럽 출발 D-167 (2027-05-23)      |
+-------------------------------------+-------------------------------------+
| ✈️ 가는 편 · KE931 (ICN → FCO)      | ✈️ 오는 편 · KE902 (CDG → ICN)       |
| 2027-05-23 · Economy · 예약가 L     | 2027-06-13 · Prestige · 예약가 R     |
| 1,240,000원  [▼ -85,000원]          | 3,890,000원  [최저가 갱신]           |
| ───────/\/\/\___ (Sparkline)        | ───────\___/── (Sparkline)          |
| [대한항공] [Google Flights] [🔄조회] | [대한항공] [Google Flights] [🔄조회]  |
+-------------------------------------+-------------------------------------+
| 🏨 숙소 워치리스트 (2/3 width)                     | 🔔 최근 알림 (1/3)    |
| [나폴리] Hotel A · 285,000원 (Booking) [▼-35,000]  | • KE902 최저가 갱신   |
| [안시]   Hotel B · 340,000원 (Agoda)   [목표가 도달]| • 파리 숙소 -42,000원 |
| [파리]   Hotel C · 510,000원 (Expedia) [▲+15,000]  | • 안시 객실 재오픈    |
+---------------------------------------------------+-----------------------+
```

---

## 4. Design System Tokens

### 4.1 Aesthetic Direction
**Travel Telemetry / Linear Light** — crisp, airy, high-contrast daylight UI designed for rapid scanning of prices, deltas, and deadlines. No heavy dark mode.

### 4.2 Color Tokens (Tailwind CSS v4 `@theme`)
```css
@theme {
  /* Surfaces */
  --color-canvas: #F8FAFC;         /* Cool Alabaster page background */
  --color-surface: #FFFFFF;        /* Card surface */
  --color-surface-subtle: #F1F5F9; /* Inset metric panels / hover rows */
  --color-border: #E2E8F0;         /* 1px hairline card borders */
  --color-border-strong: #CBD5E1;  /* Input & interactive borders */

  /* Typography */
  --color-ink-primary: #0F172A;    /* Headings, prices */
  --color-ink-secondary: #475569;  /* Subtitles, dates, OTA labels */
  --color-ink-muted: #94A3B8;      /* Timestamps, helper captions */

  /* Primary Brand */
  --color-brand: #2563EB;          /* Primary CTA, active tab, links */
  --color-brand-hover: #1D4ED8;
  --color-brand-soft: #EFF6FF;

  /* Semantic Price Telemetry */
  --color-drop-text: #059669;      /* Price drop (Good news!) */
  --color-drop-bg: #ECFDF5;
  --color-drop-border: #A7F3D0;

  --color-rise-text: #DC2626;      /* Price rise */
  --color-rise-bg: #FEF2F2;
  --color-rise-border: #FECACA;

  --color-atl-text: #2563EB;       /* All-Time Low badge */
  --color-atl-bg: #EFF6FF;
  --color-atl-border: #BFDBFE;

  --color-target-text: #047857;    /* Target Price Hit */
  --color-target-bg: #D1FAE5;

  /* Quota Meter States */
  --color-quota-ok: #059669;       /* < 70% (< 175 calls) */
  --color-quota-warn: #D97706;     /* 70% - 89% (175 - 224 calls) */
  --color-quota-danger: #DC2626;   /* >= 90% (>= 225 calls) */
}
```

### 4.3 Typography & Numeric Alignment
- **Font Family**: `'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, Roboto, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`.
- **Mandatory `tabular-nums`**: Define a utility class `.num` (`font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1;`) and apply it to **every** KRW price, delta badge, percentage, D-Day counter, quota fraction, and timestamp.
- **Type Scale**:
  - Hero Price: `text-2xl md:text-[28px] font-bold tracking-tight leading-none num`
  - Card Title: `text-base font-semibold text-slate-900 leading-snug`
  - Section Heading: `text-sm font-semibold uppercase tracking-wider text-slate-500`
  - Metadata / Date: `text-xs text-slate-500 num`
  - Delta Pill: `text-xs font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 num`

### 4.4 Semantic Badge Rules
| Condition | Label Example | Style |
| :--- | :--- | :--- |
| Price dropped vs previous | `▼ -120,000원` | `bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]` |
| Price rose vs previous | `▲ +85,000원` | `bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]` |
| Unchanged (`delta === 0`) | `변동 없음` | `bg-slate-100 text-slate-500` |
| Current == All-Time Low | `최저가 갱신` | `bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]` |
| Current <= Target Price | `목표가 도달` | `bg-[#D1FAE5] text-[#047857]` |
| Hotel Sold Out | `객실 없음` | `bg-slate-100 text-slate-600 border border-slate-200` |
| Fallback Flight Match | `동일노선 최저` | `bg-amber-50 text-amber-700 border border-amber-200` |

### 4.5 Safe-Area & PWA Polish
- Provide `/public/manifest.webmanifest` (`display: "standalone"`, `theme_color: "#FFFFFF"`, `background_color: "#F8FAFC"`, `name: "EuroFare Watch"`, `short_name: "EuroFare"`) so both partners can install it to their iOS/Android home screen.
- CSS Safe-Area Helpers:
  ```css
  .pt-safe { padding-top: env(safe-area-inset-top); }
  .pb-safe { padding-bottom: env(safe-area-inset-bottom); }
  ```

---

## 5. Complete PostgreSQL Schema DDL, Indexes, RLS Policies & Seed SQL

Save the following idempotent migration at `supabase/migrations/001_initial_schema.sql`.

```sql
-- ============================================================================
-- EuroFare Watch (유로페어 워치) — Initial PostgreSQL Schema (Supabase)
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
```

---

## 6. Exact API Contracts, SerpApi Extraction Rules, Quota Shield & Telegram Spec

### 6.1 Common Conventions
- **Content-Type**: `application/json`
- **Auth Guard**: All `/api/*` routes EXCEPT `POST /api/auth/login` and `POST /api/cron/monitor` require a valid HMAC-SHA256 signed `efw_session` cookie; otherwise return `401 Unauthorized` `{ "error": "UNAUTHORIZED" }`.
- **Validation**: Every request body / query is validated with **Zod** (`safeParse`). Invalid input returns `400 Bad Request` `{ "error": "VALIDATION_ERROR", "details": ... }`.

### 6.2 API Route Contracts

#### A. Authentication
| Method & Path | Request Schema | Response (200) | Notes |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/login` | `{ pin: z.string().regex(/^\d{4}$/) }` | `{ authenticated: true }` + `Set-Cookie: efw_session=...` | Timing-safe compare vs `APP_PIN`. Wrong PIN returns `401`. Rate-limit: max 5 failed attempts per IP per 15 min (in-memory Map). |
| `POST /api/auth/logout` | None | `{ authenticated: false }` + expired `efw_session` cookie | Clears session immediately. |
| `GET /api/auth/session` | None | `{ authenticated: boolean }` | Used by client boot / lock verification. |

#### B. Dashboard & Quota
| Method & Path | Request / Query | Response (200) |
| :--- | :--- | :--- |
| `GET /api/dashboard` | None | `{ settings, quota, flights: FlightWithSparkline[], hotels: HotelSummary[], recent_alerts: AlertLog[] }` (sparkline = last 14 snapshots per flight; recent_alerts = latest 8 rows). |
| `GET /api/quota` | None | `{ month_kst: "2026-12", used: number, limit: number, reserve_manual: number, remaining_total: number, remaining_cron: number, status: "ok" \| "warn" \| "danger", by_engine: { google_flights: number, google_hotels: number }, by_purpose: { cron: number, manual: number, discovery: number } }` |

#### C. Flights CRUD & On-Demand Refresh
| Method & Path | Request Schema | Response |
| :--- | :--- | :--- |
| `GET /api/flights` | `?include_snapshots=true` (default `true`, last 60 snapshots per flight) | `200 { flights: FlightWithSnapshots[] }` |
| `POST /api/flights` | `{ label, direction, departure_id, arrival_id, departure_date, flight_number, travel_class, booked_fare_class?, booked_price_krw?, target_price_krw?, alert_drop_threshold_krw?, check_interval_hours?, memo? }` | `201 { flight }` |
| `PATCH /api/flights/[id]` | Partial editable fields (`label`, `booked_fare_class`, `booked_price_krw`, `target_price_krw`, `alert_drop_threshold_krw`, `check_interval_hours`, `is_active`, `memo`) | `200 { flight }` |
| `DELETE /api/flights/[id]` | None | `200 { deleted: true }` (also deletes matching `price_snapshots` for that `tracker_id`) |
| `POST /api/flights/[id]/refresh` | None | `200 { flight, snapshot, alert_triggered: boolean, quota }` or `429` if 10-min cooldown active (`{ error: "COOLDOWN_ACTIVE", retry_after_seconds }`) or monthly limit reached (`{ error: "QUOTA_EXCEEDED" }`). |

#### D. Hotels Discovery, CRUD & On-Demand Refresh
| Method & Path | Request Schema | Response |
| :--- | :--- | :--- |
| `POST /api/hotels/search` | `{ city: z.enum(['나폴리','안시','파리','기타']), query: z.string().min(2).max(120), check_in_date: YYYY-MM-DD, check_out_date: YYYY-MM-DD, adults: z.number().int().min(1).max(8).default(2) }` | `200 { candidates: HotelCandidate[], quota }` (Consumes 1 SerpApi call logged as `purpose='discovery'`). Returns `429` if monthly limit reached. |
| `GET /api/hotels` | `?city=all\|나폴리\|안시\|파리\|기타&include_snapshots=true` | `200 { hotels: HotelWithSnapshots[] }` |
| `POST /api/hotels` | `{ city, custom_city_name?, name, property_token, check_in_date, check_out_date, adults, thumbnail_url?, star_rating?, review_score?, review_count?, initial_price_krw?, booked_price_krw?, target_price_krw?, alert_drop_threshold_krw?, check_interval_hours?, memo? }` | `201 { hotel }` (Returns `409 Conflict` if same `(property_token, check_in_date, check_out_date, adults)` already exists). |
| `PATCH /api/hotels/[id]` | Partial editable fields (`city`, `custom_city_name`, `name`, `check_in_date`, `check_out_date`, `adults`, `booked_price_krw`, `target_price_krw`, `alert_drop_threshold_krw`, `check_interval_hours`, `is_active`, `memo`) | `200 { hotel }` |
| `DELETE /api/hotels/[id]` | None | `200 { deleted: true }` (also cleans up `price_snapshots`) |
| `POST /api/hotels/[id]/refresh` | None | `200 { hotel, snapshot, alert_triggered: boolean, quota }` or `429` on 10-min cooldown / monthly quota exhaustion. |

#### E. Cron, Alerts & Settings
| Method & Path | Auth | Request / Response |
| :--- | :--- | :--- |
| `POST /api/cron/monitor` | `Authorization: Bearer ${CRON_SECRET}` | Runs due flights & hotels under Quota Shield. Returns `200 { run_at_kst, quota_halted, checked_flights, checked_hotels, alerts_sent, errors, quota }`. |
| `GET /api/alerts` | Session Cookie | `?limit=50&tracker_type=all\|flight\|hotel` → `200 { alerts: AlertLog[] }`. |
| `POST /api/settings/test-telegram` | Session Cookie | Sends a Korean test message to `TELEGRAM_CHAT_ID`. Returns `200 { ok: true }` or `502 { ok: false, error }`. |
| `GET /api/settings` | Session Cookie | Returns `200 { settings: AppSettings }`. |
| `PATCH /api/settings` | Session Cookie | Updates `trip_name`, `trip_start_date`, `trip_end_date`, `free_cancel_deadline`, `monthly_quota_limit`, `quota_reserve_manual`, `default_flight_drop_threshold_krw`, `default_hotel_drop_threshold_krw`, `telegram_alerts_enabled`. Returns `200 { settings }`. |

---

### 6.3 SerpApi JSON Extraction Rules

#### A. Flights (`engine=google_flights`)
**Request Parameters**:
```ts
{
  engine: 'google_flights',
  type: '2',                          // One-way split-signal
  departure_id: tracker.departure_id, // e.g. 'ICN'
  arrival_id: tracker.arrival_id,     // e.g. 'FCO'
  outbound_date: tracker.departure_date, // '2027-05-23'
  travel_class: String(tracker.travel_class), // '1' Economy | '3' Business
  stops: '1',                         // Nonstop only
  include_airlines: tracker.airline_code, // 'KE'
  currency: 'KRW',
  hl: 'ko',
  gl: 'kr',
  api_key: process.env.SERPAPI_API_KEY,
}
```
**Normalization & Extraction Algorithm**:
1. Combine `candidates = [...(data.best_flights ?? []), ...(data.other_flights ?? [])]`.
2. Normalize flight numbers by stripping whitespace and uppercasing: `norm(s) = s.replace(/\s+/g, '').toUpperCase()` (so `"KE 931"` matches `"KE931"`).
3. Filter valid nonstop entries: `entry.flights?.length === 1 && typeof entry.price === 'number' && entry.price > 0`.
4. **Exact Match**: Find the lowest-priced valid entry where `norm(entry.flights[0].flight_number) === norm(tracker.flight_number)`.
   - If found → `match_type = 'exact'`, `price_krw = Math.round(entry.price)`, `is_available = true`.
5. **Fallback Match**: If no exact match exists, pick the lowest-priced valid nonstop Korean Air entry (`norm(entry.flights[0].flight_number).startsWith(tracker.airline_code)`).
   - If found → `match_type = 'fallback'`, `price_krw = Math.round(entry.price)`, `is_available = true`, record actual `matched_flight_number` in `raw_summary`.
6. **Unavailable**: If neither matches → `match_type = 'unavailable'`, `price_krw = null`, `is_available = false`.
7. **Deep-Link Builders**:
   - **Google Flights URL**: Prefer `data.search_metadata?.google_flights_url`; fallback to `https://www.google.com/travel/flights?q=Flights%20to%20${arrival_id}%20from%20${departure_id}%20on%20${departure_date}%20oneway`.
   - **Korean Air URL**: `https://www.koreanair.com/booking/search` (opened in new tab / triggers Korean Air app Universal Link on iOS/Android).

#### B. Hotels Step 1 — Discovery (`engine=google_hotels`)
**Request Parameters**:
```ts
{
  engine: 'google_hotels',
  q: `${cityPrefix} ${query}`.trim(), // e.g. '파리 Hotel Le Walt' (only prepend city if not already in query)
  check_in_date,
  check_out_date,
  adults: String(adults),
  currency: 'KRW',
  hl: 'ko',
  gl: 'kr',
  api_key: process.env.SERPAPI_API_KEY,
}
```
**Candidate Mapping** (up to 10 items from `data.properties ?? []` that have a non-empty `property_token`):
```ts
interface HotelCandidate {
  property_token: string;
  name: string;
  thumbnail_url: string | null;       // p.images?.[0]?.thumbnail ?? null
  star_rating: string | null;         // p.hotel_class ?? null
  review_score: number | null;        // p.overall_rating ?? null
  review_count: number | null;        // p.reviews ?? null
  price_total_krw: number | null;     // p.total_rate?.extracted_lowest ?? (rate_per_night * nights)
  price_per_night_krw: number | null; // p.rate_per_night?.extracted_lowest ?? null
}
```

#### C. Hotels Step 2 — Pinpoint Monitoring (`engine=google_hotels` with `property_token`)
**Request Parameters**:
```ts
{
  engine: 'google_hotels',
  property_token: tracker.property_token,
  q: tracker.name,                    // Required by SerpApi alongside property_token for reliable property details
  check_in_date: tracker.check_in_date,
  check_out_date: tracker.check_out_date,
  adults: String(tracker.adults),
  currency: 'KRW',
  hl: 'ko',
  gl: 'kr',
  api_key: process.env.SERPAPI_API_KEY,
}
```
**OTA Offer Extraction Algorithm**:
1. Compute `nights = diffDays(check_in_date, check_out_date)` (guaranteed `>= 1`).
2. Collect raw offers from `[...(data.prices ?? []), ...(data.featured_prices ?? [])]`.
3. For each offer, extract:
   - `source`: `offer.source` (string, e.g. `"Agoda"`, `"Booking.com"`, `"Expedia"`, `"공식 사이트"`).
   - `total_krw`: Prefer `offer.total_rate?.extracted_lowest` (tax-inclusive total); fallback to `offer.rate_per_night?.extracted_lowest ? Math.round(offer.rate_per_night.extracted_lowest * nights) : null`.
   - `per_night_krw`: `offer.rate_per_night?.extracted_lowest ?? (total_krw ? Math.round(total_krw / nights) : null)`.
   - `link`: `offer.link ?? data.link ?? null`.
4. Filter offers with `total_krw !== null && total_krw > 0`, deduplicate by `(source, total_krw)`, and sort ascending by `total_krw`.
5. **If offers exist**:
   - `is_available = true`
   - Primary price = `offers[0].total_krw`, `price_per_night_krw = offers[0].per_night_krw`, `ota_name = offers[0].source`, `booking_url = offers[0].link`
   - `ota_breakdown` = top 5 offers (`offers.slice(0, 5)`).
6. **If no valid offers exist**:
   - `is_available = false`, `price_krw = null`, `ota_breakdown = []`.

---

### 6.4 Quota Shield & Cadence Logic
1. **KST Month Window**:
   - Compute start of current KST month (`Asia/Seoul`): e.g. `2026-12-01T00:00:00+09:00` converted to UTC ISO string.
   - `used = COUNT(*) FROM api_usage_logs WHERE created_at >= kst_month_start_utc`.
   - *(All SerpApi HTTP attempts count toward `used` unless SerpApi returned a local network failure before reaching the API; counting all logged requests is conservatively safe.)*
2. **Automated Cron Hard-Stop**:
   - Before each SerpApi call in `/api/cron/monitor`, check `used < settings.monthly_quota_limit - settings.quota_reserve_manual` (default `< 235`).
   - If reached, immediately halt further automated queries and set `quota_halted = true`.
3. **Manual Refresh & Discovery Hard-Stop**:
   - Allow as long as `used < settings.monthly_quota_limit` (default `< 250`).
   - Per-tracker manual refresh cooldown: reject with `429` if `last_checked_at` is within **600 seconds (10 minutes)** of `NOW()`.
4. **Due-Tracker Eligibility (Cron)**:
   - A tracker is due if `is_active = TRUE` AND (`last_checked_at IS NULL` OR `NOW() - last_checked_at >= (check_interval_hours - 0.5) hours`).
   - The `0.5h` grace buffer prevents GitHub Actions cron jitter (typically 5–20 minutes) from skipping a 12h or 24h cycle.

---

### 6.5 Alert Evaluation Engine & Telegram Message Spec

#### Trigger Rules (Evaluated in Priority Order)
Given `prev_price` (tracker's `latest_price_krw` before this snapshot), `historical_min` (tracker's `lowest_price_krw` before this snapshot), `prev_available` (hotel's `is_available` before this snapshot), and `new_price`:

1. **`availability_reopened`** (Hotels only): `prev_available === false && new_available === true && new_price !== null`.
2. **`target_hit`**: `target_price_krw !== null && new_price <= target_price_krw` AND (`prev_price === null || prev_price > target_price_krw || new_price <= prev_price - 10000`).
3. **`all_time_low`**: `historical_min !== null && new_price <= historical_min - settings.all_time_low_min_diff_krw` (default `10,000` KRW FX-noise filter).
4. **`price_drop`**: `prev_price !== null && new_price <= prev_price - tracker.alert_drop_threshold_krw`.

*(First run when `prev_price === null` and `historical_min === null` only alerts if `target_hit` is satisfied, avoiding noisy baseline alerts on initial setup.)*

#### Anti-Spam Deduplication
- Query the most recent row in `alert_logs` for `(tracker_type, tracker_id)` where `telegram_sent = TRUE`.
- **Suppress** the alert if `last_alert.new_price_krw === new_price` AND `reason !== 'availability_reopened'`.

#### Telegram Bot API Payload (`parse_mode: "HTML"`)
Endpoint: `POST https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`
All dynamic strings (`tracker_name`, `ota_name`, `city`) MUST be HTML-escaped (`&`, `<`, `>`).

**Flight Alert Template**:
```html
✈️ <b>[항공권 최저가 갱신]</b> 가는 편 (인천 → 로마)
• 편명: KE931 (2027-05-23 · 이코노미)
• 가격: 1,325,000원 → <b>1,240,000원</b> (▼ -85,000원)
• 목표가: 1,200,000원 | 예약 클래스: L

🔗 <a href="https://www.koreanair.com/booking/search">대한항공 열기</a> · <a href="{GOOGLE_FLIGHTS_URL}">Google Flights</a> · <a href="{APP_URL}/flights">대시보드</a>
```

**Hotel Alert Template**:
```html
🏨 <b>[파리 숙소 하락]</b> Hôtel Le Walt
• 일정: 2027-06-08 ~ 2027-06-13 (5박 · 성인 2명)
• 가격: 2,450,000원 → <b>2,310,000원</b> (▼ -140,000원)
• 최저가 OTA: <b>Agoda</b> (1박 약 462,000원)

🔗 <a href="{BOOKING_URL}">Agoda 바로 예약</a> · <a href="{APP_URL}/hotels">대시보드</a>
```

**Hotel Reopened Template**:
```html
🔓 <b>[안시 숙소 객실 오픈]</b> Impérial Palace
• 일정: 2027-06-05 ~ 2027-06-08 (3박 · 성인 2명)
• 현재 최저가: <b>1,180,000원</b> (Booking.com)

🔗 <a href="{BOOKING_URL}">객실 확인하기</a> · <a href="{APP_URL}/hotels">대시보드</a>
```

---

## 7. GitHub Actions Workflow & Security / Environment Blueprint

### 7.1 GitHub Actions Cron (`.github/workflows/price-monitor.yml`)
Runs twice daily at **09:00 KST (`00:00 UTC`)** and **21:00 KST (`12:00 UTC`)**, plus manual `workflow_dispatch`.

```yaml
name: EuroFare Watch Price Monitor

on:
  schedule:
    # 00:00 UTC = 09:00 KST, 12:00 UTC = 21:00 KST
    - cron: '0 0,12 * * *'
  workflow_dispatch:

jobs:
  trigger-monitor:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Trigger Vercel Cron Endpoint
        env:
          APP_URL: ${{ secrets.APP_URL }}
          CRON_SECRET: ${{ secrets.CRON_SECRET }}
        run: |
          if [ -z "$APP_URL" ] || [ -z "$CRON_SECRET" ]; then
            echo "Error: APP_URL and CRON_SECRET secrets must be configured."
            exit 1
          fi

          RESPONSE=$(curl -sS --fail-with-body --max-time 60 \
            -X POST "${APP_URL%/}/api/cron/monitor" \
            -H "Authorization: Bearer ${CRON_SECRET}" \
            -H "Content-Type: application/json")

          echo "Monitor response:"
          echo "$RESPONSE"
```

### 7.2 Lightweight 4-Digit PIN Authentication Architecture
- **Session Cookie**: `efw_session`
  - Payload: `base64url(JSON.stringify({ v: 1, exp: unixSeconds }))` + `.` + `base64url(HMAC_SHA256(payload, SESSION_SECRET))`.
  - Attributes: `HttpOnly; Secure` (in production); `SameSite=Lax; Path=/; Max-Age=2592000` (30 days).
- **Edge Middleware (`src/middleware.ts`)**:
  - Uses Web Crypto API (`crypto.subtle`) for HMAC verification on the Edge Runtime.
  - Public allowlist: `/login`, `/api/auth/login`, `/api/cron/monitor`, `/_next/*`, `/favicon.ico`, `/manifest.webmanifest`, `/icons/*`.
  - Unauthenticated page requests redirect to `/login`; unauthenticated `/api/*` requests return `401 JSON`.
- **PIN Comparison**: Server route `/api/auth/login` compares `APP_PIN` using `crypto.timingSafeEqual` over UTF-8 SHA-256 digests to prevent timing side-channels.

### 7.3 Environment Variables (`.env.example`)
```bash
# Supabase (Server-side only — never expose SERVICE_ROLE_KEY to client)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# SerpApi (Free tier: 250 searches/month)
SERPAPI_API_KEY=your_serpapi_private_key

# Telegram Bot (Shared Couple Chatroom)
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
TELEGRAM_CHAT_ID=-1001234567890

# Auth & Cron Security
APP_PIN=2705
SESSION_SECRET=replace-with-64-char-random-hex
CRON_SECRET=replace-with-64-char-random-hex

# Public URL (Used in Telegram alert links & GitHub Actions APP_URL secret)
NEXT_PUBLIC_APP_URL=https://eurofare-watch.vercel.app
```

---

## 8. Frontend Route & Component Hierarchy Tree

```text
src/
├── middleware.ts                         # PIN cookie guard (Web Crypto HMAC)
├── app/
│   ├── layout.tsx                        # Pretendard font, viewport-fit=cover, metadata, ToastProvider
│   ├── globals.css                       # Tailwind v4 @theme tokens, .num (tabular-nums), safe-area utils
│   ├── login/
│   │   └── page.tsx                      # 4-digit PIN keypad / numeric input gate
│   ├── (app)/
│   │   ├── layout.tsx                    # Responsive AppShell (Sticky Top Header + Desktop Nav + Mobile Bottom Tab Bar)
│   │   ├── page.tsx                      # Dashboard (/)
│   │   ├── flights/
│   │   │   └── page.tsx                  # Flights (/flights)
│   │   ├── hotels/
│   │   │   └── page.tsx                  # Hotels (/hotels)
│   │   └── settings/
│   │       └── page.tsx                  # Alerts & Settings (/settings)
│   └── api/
│       ├── auth/
│       │   ├── login/route.ts
│       │   ├── logout/route.ts
│       │   └── session/route.ts
│       ├── dashboard/route.ts
│       ├── quota/route.ts
│       ├── flights/
│       │   ├── route.ts                  # GET, POST
│       │   └── [id]/
│       │       ├── route.ts              # PATCH, DELETE
│       │       └── refresh/route.ts      # POST (10-min cooldown)
│       ├── hotels/
│       │   ├── search/route.ts           # POST (Step 1 SerpApi discovery)
│       │   ├── route.ts                  # GET, POST (Step 2 pinpoint save)
│       │   └── [id]/
│       │       ├── route.ts              # PATCH, DELETE
│       │       └── refresh/route.ts      # POST (10-min cooldown)
│       ├── cron/
│       │   └── monitor/route.ts          # POST (CRON_SECRET guarded, maxDuration=60)
│       ├── alerts/route.ts               # GET
│       └── settings/
│           ├── route.ts                  # GET, PATCH
│           └── test-telegram/route.ts    # POST
├── components/
│   ├── layout/
│   │   ├── AppShell.tsx                  # Orchestrates TopHeader + BottomTabBar
│   │   ├── TopHeader.tsx                 # Logo, Desktop nav pills, QuotaPill, Lock icon
│   │   ├── BottomTabBar.tsx              # Mobile 4-tab fixed navigation (safe-area-bottom)
│   │   └── QuotaPill.tsx                 # Color-coded (Green/Amber/Red) monthly API meter
│   ├── dashboard/
│   │   ├── CountdownBanner.tsx           # 91-day free cancellation D-Day + Trip D-Day
│   │   ├── FlightSignalCard.tsx          # Compact card with sparkline, delta, deep links, refresh
│   │   ├── HotelSummaryList.tsx          # City-grouped hotel rows on dashboard
│   │   └── RecentAlertFeed.tsx           # Latest alert_logs timeline
│   ├── flights/
│   │   ├── FlightDetailCard.tsx          # Full flight telemetry + booked vs live diff + deep links
│   │   ├── FlightEditModal.tsx           # Responsive Bottom Sheet (mobile) / Dialog (desktop)
│   │   └── PriceTrendChart.tsx           # Interactive SVG/Recharts line chart (shared by flights & hotels)
│   ├── hotels/
│   │   ├── CityFilterBar.tsx             # 전체 | 나폴리 | 안시 | 파리 | 기타 pills + Add button
│   │   ├── HotelCard.tsx                 # Thumbnail, cheapest OTA badge, delta, expandable Top-5 OTAs
│   │   ├── HotelOtaBreakdown.tsx         # Top-5 OTA comparison list with direct booking links
│   │   ├── HotelWizardModal.tsx          # 2-Step Discovery -> Pinpoint Save modal/drawer
│   │   └── HotelEditModal.tsx            # Edit target/booked price, cadence, memo, delete
│   ├── settings/
│   │   ├── AlertHistoryTable.tsx         # Filterable alert_logs feed
│   │   ├── QuotaBreakdownCard.tsx        # Monthly SerpApi usage by engine & purpose
│   │   ├── TelegramTestCard.tsx          # [🔔 텔레그램 테스트 알림 보내기] button + status
│   │   └── GlobalSettingsForm.tsx        # Cancellation deadline, quota cap, default thresholds
│   └── ui/
│       ├── PriceDeltaBadge.tsx           # Semantic Emerald/Coral/ATL/Target badges
│       ├── Sparkline.tsx                 # Lightweight inline SVG sparkline
│       ├── ResponsiveModal.tsx           # Bottom sheet on <768px, centered dialog on >=768px
│       └── RefreshButton.tsx             # Handles loading spinner + live 10-min cooldown countdown
├── lib/
│   ├── supabase.ts                       # Server-only Supabase admin client (SERVICE_ROLE_KEY)
│   ├── auth.ts                           # HMAC-SHA256 cookie sign/verify (Edge & Node compatible)
│   ├── quota.ts                          # KST month window, quota counter, guardrails, usage logger
│   ├── serpapi.ts                        # google_flights & google_hotels fetchers + parsers
│   ├── alerts.ts                         # Alert rule evaluator + deduplication + alert_logs writer
│   ├── telegram.ts                       # Native fetch sendMessage + HTML templates
│   ├── monitor.ts                        # Shared single-tracker check pipeline (used by cron & manual refresh)
│   └── format.ts                         # KRW formatter, KST date/D-Day helpers, deep-link builders
└── types/
    └── database.ts                       # Strict TypeScript interfaces matching PostgreSQL tables
```

---

## 9. Phased Implementation Plan & Acceptance Criteria

### Phase 1: Project Foundation, Design System, PIN Auth & Database Schema
**Scope**:
- Initialize Next.js 15 (App Router, TypeScript strict), Tailwind CSS v4, Zod, Lucide icons, and `@supabase/supabase-js`.
- Create `supabase/migrations/001_initial_schema.sql` and apply to Supabase (`ap-northeast-2`).
- Configure `globals.css` with Travel Telemetry / Linear Light tokens, Pretendard font, `.num` (`tabular-nums`), and safe-area helpers.
- Implement HMAC-SHA256 PIN Gate (`/login`, `/api/auth/*`, `src/middleware.ts`).
- Build responsive `AppShell` (Desktop Top Nav + Mobile Sticky Header & Bottom Tab Bar + `QuotaPill`).

**Acceptance Criteria (AC-1)**:
- [ ] Unauthenticated requests to `/` redirect to `/login`; unauthenticated requests to `/api/dashboard` return `401`.
- [ ] Entering the correct 4-digit `APP_PIN` sets an `HttpOnly`, `SameSite=Lax` cookie and redirects to `/`; wrong PIN returns `401` with Korean error feedback.
- [ ] On mobile (`390×844`), bottom tab bar stays anchored above `safe-area-inset-bottom`, no horizontal overflow occurs, and PIN inputs use `font-size >= 16px`.
- [ ] Supabase migration creates all 6 tables, indexes, RLS (zero `anon` access), default `app_settings`, and the two seeded Korean Air flights (`KE931`, `KE902`).

### Phase 2: SerpApi Integration Layer, Quota Shield & Flight Monitoring Engine
**Scope**:
- Implement `lib/quota.ts` (KST calendar month aggregation, 235 cron cap, 250 hard cap, usage logging).
- Implement `lib/serpapi.ts` (`google_flights` fetcher, exact/fallback `flight_number` parser, deep-link builders) and `lib/monitor.ts`.
- Build Flight API routes (`GET/POST /api/flights`, `PATCH/DELETE /api/flights/[id]`, `POST /api/flights/[id]/refresh` with 10-minute cooldown).
- Build `/flights` UI with `FlightDetailCard`, `FlightEditModal`, `CountdownBanner` (91-day cancellation + trip D-Day), and `RefreshButton`.

**Acceptance Criteria (AC-2)**:
- [ ] Clicking `[🔄 지금 조회]` on `KE931` queries SerpApi `google_flights`, logs 1 row in `api_usage_logs` (`purpose='manual'`), inserts a `price_snapshots` row, and updates `latest_price_krw` / `lowest_price_krw`.
- [ ] Clicking `[🔄 지금 조회]` a second time within 10 minutes returns `429 COOLDOWN_ACTIVE` and displays remaining cooldown time without calling SerpApi.
- [ ] Editing booked fare class (`L`/`R`), booked price, or target price persists to Supabase and immediately updates the booked-vs-live price comparison.
- [ ] `[대한항공 앱/웹 열기]` and `[Google Flights 확인]` open valid external URLs in a new tab.

### Phase 3: Hotel 2-Step Discovery Wizard & Pinpoint OTA Monitoring Engine
**Scope**:
- Extend `lib/serpapi.ts` with `google_hotels` Step 1 Discovery and Step 2 `property_token` Pinpoint extraction (Top-5 OTA breakdown + sold-out detection).
- Build Hotel API routes (`POST /api/hotels/search`, `GET/POST /api/hotels`, `PATCH/DELETE /api/hotels/[id]`, `POST /api/hotels/[id]/refresh`).
- Build `/hotels` UI: `CityFilterBar` (`전체 | 나폴리 | 안시 | 파리 | 기타`), `HotelWizardModal` (2-step search & save), `HotelCard` with expandable `HotelOtaBreakdown` and direct OTA booking links, and `HotelEditModal`.

**Acceptance Criteria (AC-3)**:
- [ ] Step 1 hotel search returns normalized candidates with thumbnail, rating, current price, and `property_token`, logging 1 `discovery` call in `api_usage_logs`.
- [ ] Step 2 saves the selected hotel with `property_token`, dates, target price, `24h`/`48h` cadence, and memo; duplicate `(property_token, dates, adults)` returns `409`.
- [ ] Pinpoint refresh extracts up to 5 OTA offers sorted by tax-inclusive total KRW, highlights the cheapest OTA, and handles sold-out properties (`is_available = false`) gracefully without crashing.
- [ ] City filter tabs accurately filter the hotel list on both mobile and desktop.

### Phase 4: Telegram Notification Engine, GitHub Actions Cron & Settings/Logs View
**Scope**:
- Implement `lib/telegram.ts` (HTML-formatted Korean push templates via native `fetch`) and `lib/alerts.ts` (4 trigger conditions + anti-spam deduplication).
- Implement `POST /api/cron/monitor` (`CRON_SECRET` Bearer guard, `maxDuration = 60`, due-tracker cadence filtering, 235-call hard stop).
- Implement `/api/alerts`, `/api/settings`, `/api/settings/test-telegram`, and the `/settings` UI (`AlertHistoryTable`, `QuotaBreakdownCard`, `TelegramTestCard`, `GlobalSettingsForm`).
- Add `.github/workflows/price-monitor.yml`.

**Acceptance Criteria (AC-4)**:
- [ ] Clicking `[🔔 텔레그램 테스트 알림 보내기]` delivers a formatted Korean test message to the couple's Telegram chatroom.
- [ ] `POST /api/cron/monitor` rejects missing/invalid `CRON_SECRET` with `401`, skips trackers not yet due, and halts automated calls once `used >= monthly_limit - reserve` (`235`).
- [ ] Triggering a price drop below threshold or target hit sends a single Telegram alert and logs it in `alert_logs`; re-evaluating the exact same price does NOT send a duplicate alert.
- [ ] GitHub Actions `workflow_dispatch` executes cleanly against the deployed Vercel URL and prints the JSON summary.

### Phase 5: Dashboard Telemetry Polish, Historical Price Charts & PWA Hardening
**Scope**:
- Build `/api/dashboard` and the `/` Dashboard view (`CountdownBanner`, 2-column `FlightSignalCard` with inline `Sparkline`, `HotelSummaryList`, `RecentAlertFeed`).
- Build interactive `PriceTrendChart` (hover/touch tooltip with KST date, KRW price, and target-price dashed reference line) on `/flights` and `/hotels`.
- Add `public/manifest.webmanifest`, app icons, loading skeletons, empty states, and verify TypeScript (`tsc --noEmit`) + production build (`next build`) + Vercel `icn1` deployment.

**Acceptance Criteria (AC-5)**:
- [ ] Dashboard loads all telemetry in a single `/api/dashboard` round-trip with skeleton loading states and zero layout shift.
- [ ] All numeric displays (prices, deltas, D-Days, quota) render with `tabular-nums` alignment across iOS Safari and desktop Chrome.
- [ ] Quota pill dynamically transitions color: Green (`< 70%`), Amber (`70–89%`), Red (`>= 90%`).
- [ ] `npm run build` and `npx tsc --noEmit` succeed with zero errors; production deployment on Vercel (`icn1`) passes end-to-end verification on both mobile and desktop viewports.
