// ============================================================================
// Via27 — PostgreSQL Table Interfaces & Shared DTOs
// ============================================================================

export type FlightDirection = "outbound" | "inbound" | "other";
export type TravelClass = 1 | 2 | 3 | 4; // 1=Economy, 2=Premium, 3=Business, 4=First
export type FlightCheckIntervalHours = 12 | 24 | 48;
export type HotelCheckIntervalHours = 24 | 48;
export type MatchType = "exact" | "fallback" | "unavailable";
export type HotelCity = "나폴리" | "안시" | "파리" | "기타";
export type TrackerType = "flight" | "hotel";
export type AlertReason =
  | "price_drop"
  | "all_time_low"
  | "target_hit"
  | "availability_reopened";
export type SerpApiEngine = "google_flights" | "google_hotels";
export type ApiUsagePurpose = "cron" | "manual" | "discovery";
export type QuotaHealthStatus = "ok" | "warn" | "danger";

// ----------------------------------------------------------------------------
// JSONB Value Types
// ----------------------------------------------------------------------------

export interface OtaOffer {
  source: string;
  total_krw: number;
  per_night_krw: number | null;
  link: string | null;
}

export interface SnapshotRawSummary {
  matched_flight_number?: string;
  airline?: string;
  duration_minutes?: number;
  departure_time?: string;
  arrival_time?: string;
  nights?: number;
  total_offers?: number;
  [key: string]: string | number | boolean | null | undefined;
}

// ----------------------------------------------------------------------------
// 1. app_settings
// ----------------------------------------------------------------------------

export interface AppSettings {
  id: 1;
  trip_name: string;
  trip_start_date: string; // YYYY-MM-DD
  trip_end_date: string; // YYYY-MM-DD
  free_cancel_deadline: string; // YYYY-MM-DD
  monthly_quota_limit: number;
  quota_reserve_manual: number;
  default_flight_drop_threshold_krw: number;
  default_hotel_drop_threshold_krw: number;
  all_time_low_min_diff_krw: number;
  telegram_alerts_enabled: boolean;
  created_at: string;
  updated_at: string;
}

// ----------------------------------------------------------------------------
// 2. flight_trackers
// ----------------------------------------------------------------------------

export interface FlightTracker {
  id: string;
  label: string;
  direction: FlightDirection;
  departure_id: string;
  arrival_id: string;
  departure_date: string; // YYYY-MM-DD
  airline_code: string;
  flight_number: string;
  travel_class: TravelClass;
  booked_fare_class: string | null;
  booked_price_krw: number | null;
  target_price_krw: number | null;
  alert_drop_threshold_krw: number;
  check_interval_hours: FlightCheckIntervalHours;
  is_active: boolean;

  latest_price_krw: number | null;
  previous_price_krw: number | null;
  lowest_price_krw: number | null;
  latest_match_type: MatchType | null;
  latest_booking_url: string | null;
  last_checked_at: string | null;

  memo: string | null;
  created_at: string;
  updated_at: string;
}

// ----------------------------------------------------------------------------
// 3. hotel_trackers
// ----------------------------------------------------------------------------

export interface HotelTracker {
  id: string;
  city: HotelCity;
  custom_city_name: string | null;
  name: string;
  property_token: string;
  check_in_date: string; // YYYY-MM-DD
  check_out_date: string; // YYYY-MM-DD
  adults: number;
  thumbnail_url: string | null;
  star_rating: string | null;
  review_score: number | null;
  review_count: number | null;

  booked_price_krw: number | null;
  target_price_krw: number | null;
  alert_drop_threshold_krw: number;
  check_interval_hours: HotelCheckIntervalHours;
  is_active: boolean;

  is_available: boolean;
  latest_price_krw: number | null;
  latest_price_per_night_krw: number | null;
  previous_price_krw: number | null;
  lowest_price_krw: number | null;
  latest_ota_name: string | null;
  latest_booking_url: string | null;
  latest_ota_breakdown: OtaOffer[];
  last_checked_at: string | null;

  memo: string | null;
  created_at: string;
  updated_at: string;
}

// ----------------------------------------------------------------------------
// 4. price_snapshots
// ----------------------------------------------------------------------------

export interface PriceSnapshot {
  id: string;
  tracker_type: TrackerType;
  tracker_id: string;
  price_krw: number | null;
  price_per_night_krw: number | null;
  is_available: boolean;
  match_type: MatchType | null;
  ota_name: string | null;
  booking_url: string | null;
  ota_breakdown: OtaOffer[];
  raw_summary: SnapshotRawSummary;
  fetched_at: string;
}

// ----------------------------------------------------------------------------
// 5. alert_logs
// ----------------------------------------------------------------------------

export interface AlertLog {
  id: string;
  tracker_type: TrackerType;
  tracker_id: string;
  tracker_name: string;
  alert_reason: AlertReason;
  previous_price_krw: number | null;
  new_price_krw: number | null;
  delta_krw: number | null;
  ota_name: string | null;
  booking_url: string | null;
  telegram_sent: boolean;
  telegram_error: string | null;
  created_at: string;
}

// ----------------------------------------------------------------------------
// 6. api_usage_logs
// ----------------------------------------------------------------------------

export interface ApiUsageLog {
  id: string;
  engine: SerpApiEngine;
  purpose: ApiUsagePurpose;
  tracker_id: string | null;
  http_status: number | null;
  success: boolean;
  error_message: string | null;
  created_at: string;
}

// ----------------------------------------------------------------------------
// API & View DTOs
// ----------------------------------------------------------------------------

export interface QuotaStatus {
  month_kst: string; // e.g. "2026-12"
  used: number;
  limit: number;
  reserve_manual: number;
  remaining_total: number;
  remaining_cron: number;
  status: QuotaHealthStatus;
  by_engine: {
    google_flights: number;
    google_hotels: number;
  };
  by_purpose: {
    cron: number;
    manual: number;
    discovery: number;
  };
}

export interface HotelCandidate {
  property_token: string;
  name: string;
  thumbnail_url: string | null;
  star_rating: string | null;
  review_score: number | null;
  review_count: number | null;
  price_total_krw: number | null;
  price_per_night_krw: number | null;
}

export interface FlightWithSnapshots extends FlightTracker {
  snapshots: PriceSnapshot[];
}

export interface HotelWithSnapshots extends HotelTracker {
  snapshots: PriceSnapshot[];
}

export interface DashboardPayload {
  settings: AppSettings;
  quota: QuotaStatus;
  flights: FlightWithSnapshots[];
  hotels: HotelTracker[];
  recent_alerts: AlertLog[];
  upcoming_bookings: BookingMilestone[];
  matched_scraps: ScrappedLink[];
}

// ----------------------------------------------------------------------------
// 7. scrapped_links (v1.1 Couple Scrapboard)
// ----------------------------------------------------------------------------

export type ScrapCity =
  | "전체"
  | "로마"
  | "남부"
  | "나폴리"
  | "스위스"
  | "안시"
  | "파리"
  | "기타";

export type ScrapCategory = "stay" | "restaurant" | "spot" | "shopping" | "tip";
export type CoupleVote = "want" | "hold" | "none";

export interface ScrappedLink {
  id: string;
  city: ScrapCity;
  category: ScrapCategory;
  title: string;
  url: string;
  memo: string | null;
  vote_user_a: CoupleVote; // 용중 👦
  vote_user_b: CoupleVote; // 아리 👧
  is_final_confirmed: boolean;
  created_at: string;
  updated_at: string;
}

// ----------------------------------------------------------------------------
// 8. booking_milestones (v1.1 Booking Sniper Calendar)
// ----------------------------------------------------------------------------

export type BookingCategory = "train" | "ferry" | "activity" | "flight" | "other";
export type BookingStatus = "waiting" | "open_today" | "completed" | "canceled";

export interface BookingMilestone {
  id: string;
  category: BookingCategory;
  title: string;
  route_or_location: string | null;
  open_date: string; // ISO timestamptz
  booking_url: string | null;
  plan_b_notes: string | null;
  status: BookingStatus;
  alert_d3_sent: boolean;
  alert_day_sent: boolean;
  created_at: string;
  updated_at: string;
}

// ----------------------------------------------------------------------------
// 9. trip_expenses (v1.2 On-Site Expense Ledger)
// ----------------------------------------------------------------------------

export type ExpensePayer = "공용" | "용중" | "아리";
export type ExpenseCurrency = "EUR" | "CHF" | "KRW";
export type ExpensePaymentMethod =
  | "travel_wallet"
  | "sol_travel"
  | "card"
  | "cash";
export type ExpenseCategory =
  | "food"
  | "transport"
  | "stay_balance"
  | "activity"
  | "shopping"
  | "misc";
export type ExpenseCity =
  | "로마"
  | "남부"
  | "나폴리"
  | "스위스"
  | "안시"
  | "파리"
  | "기타";

export interface TripExpense {
  id: string;
  paid_by: ExpensePayer;
  currency: ExpenseCurrency;
  amount: number;
  exchange_rate: number;
  amount_krw: number;
  payment_method: ExpensePaymentMethod;
  category: ExpenseCategory;
  city: ExpenseCity;
  memo: string | null;
  receipt_date: string; // YYYY-MM-DD
  created_at: string;
}

export interface ExpenseSummary {
  total_krw: number;
  by_currency: {
    EUR: number;
    CHF: number;
    KRW: number;
  };
  by_payer_krw: {
    공용: number;
    용중: number;
    아리: number;
  };
  by_category_krw: Record<ExpenseCategory, number>;
  by_city_krw: Record<ExpenseCity, number>;
  saved_money_krw: number;
}

// ----------------------------------------------------------------------------
// 10. sos_contacts (v1.2 Offline SOS Emergency Card)
// ----------------------------------------------------------------------------

export type SosCategory =
  | "emergency"
  | "embassy"
  | "insurance"
  | "card_block"
  | "custom";

export interface SosContact {
  id: string;
  category: SosCategory;
  title: string;
  phone: string | null;
  address_or_details: string | null;
  memo: string | null;
  sort_order: number;
  created_at: string;
}
