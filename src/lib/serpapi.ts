import "server-only";

import { buildGoogleFlightsUrl, diffCalendarDays } from "@/lib/format";
import type {
  FlightTracker,
  HotelCandidate,
  HotelCity,
  HotelTracker,
  MatchType,
  OtaOffer,
  SnapshotRawSummary,
} from "@/types/database";

const SERPAPI_BASE_URL = "https://serpapi.com/search.json";
const SERPAPI_TIMEOUT_MS = 25_000;

interface SerpApiFlightLeg {
  flight_number?: string;
  airline?: string;
  duration?: number;
  departure_airport?: {
    id?: string;
    time?: string;
  };
  arrival_airport?: {
    id?: string;
    time?: string;
  };
}

interface SerpApiFlightOption {
  flights?: SerpApiFlightLeg[];
  price?: number;
  total_duration?: number;
}

interface SerpApiFlightsResponse {
  search_metadata?: {
    google_flights_url?: string;
  };
  best_flights?: SerpApiFlightOption[];
  other_flights?: SerpApiFlightOption[];
  error?: string;
}

export interface FlightFetchResult {
  httpStatus: number;
  price_krw: number | null;
  is_available: boolean;
  match_type: MatchType;
  ota_name: string;
  booking_url: string;
  raw_summary: SnapshotRawSummary;
}

export class SerpApiFetchError extends Error {
  public readonly httpStatus: number | null;

  constructor(message: string, httpStatus: number | null = null) {
    super(message);
    this.name = "SerpApiFetchError";
    this.httpStatus = httpStatus;
  }
}

export function normalizeFlightNumber(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

function pickLowestPricedOption(
  options: SerpApiFlightOption[]
): SerpApiFlightOption | null {
  let lowest: SerpApiFlightOption | null = null;
  for (const option of options) {
    if (typeof option.price !== "number" || option.price <= 0) continue;
    if (!lowest || (lowest.price !== undefined && option.price < lowest.price)) {
      lowest = option;
    }
  }
  return lowest;
}

function buildFlightRawSummary(
  option: SerpApiFlightOption,
  matchedFlightNumber: string
): SnapshotRawSummary {
  const leg = option.flights?.[0];
  return {
    matched_flight_number: matchedFlightNumber,
    airline: leg?.airline ?? "Korean Air",
    duration_minutes: option.total_duration ?? leg?.duration,
    departure_time: leg?.departure_airport?.time,
    arrival_time: leg?.arrival_airport?.time,
  };
}

/**
 * Query SerpApi `google_flights` for a single one-way nonstop Korean Air leg
 * and extract exact flight-number match, airline fallback, or unavailable status.
 */
export async function fetchFlightFromSerpApi(
  tracker: Pick<
    FlightTracker,
    | "departure_id"
    | "arrival_id"
    | "departure_date"
    | "travel_class"
    | "airline_code"
    | "flight_number"
  >
): Promise<FlightFetchResult> {
  const apiKey = process.env.SERPAPI_API_KEY;
  if (!apiKey) {
    throw new SerpApiFetchError(
      "SERPAPI_API_KEY 환경변수가 설정되어 있지 않습니다.",
      null
    );
  }

  // Note: Omit `include_airlines` from SerpApi query because combining
  // `stops=1` + `include_airlines=KE` + `travel_class=3` causes Google Flights
  // to falsely return "hasn't returned any results" on routes like CDG->ICN.
  // Exact flight-number & airline-code filtering is performed locally below.
  const params = new URLSearchParams({
    engine: "google_flights",
    type: "2",
    departure_id: tracker.departure_id.toUpperCase(),
    arrival_id: tracker.arrival_id.toUpperCase(),
    outbound_date: tracker.departure_date,
    travel_class: String(tracker.travel_class),
    stops: "1",
    currency: "KRW",
    hl: "ko",
    gl: "kr",
    api_key: apiKey,
  });

  const url = `${SERPAPI_BASE_URL}?${params.toString()}`;
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(SERPAPI_TIMEOUT_MS),
    });
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const errorName = error instanceof Error ? error.name : "UnknownError";
    const rawMessage =
      error instanceof Error ? error.message : "SerpApi 네트워크 요청 실패";
    const isTimeout = errorName === "TimeoutError" || errorName === "AbortError";

    console.error("[fetchFlightFromSerpApi] Request failed:", {
      flight_number: tracker.flight_number,
      route: `${tracker.departure_id}->${tracker.arrival_id}`,
      departure_date: tracker.departure_date,
      durationMs,
      errorName,
      rawMessage,
    });

    if (isTimeout) {
      throw new SerpApiFetchError(
        `Google Flights 응답이 지연되어 조회 시간이 초과되었습니다(${Math.round(
          SERPAPI_TIMEOUT_MS / 1000
        )}초). 잠시 후 다시 시도해 주세요.`,
        null
      );
    }

    throw new SerpApiFetchError(
      `SerpApi 네트워크 연결에 실패했습니다. 잠시 후 다시 시도해 주세요. (${rawMessage})`,
      null
    );
  }

  const httpStatus = response.status;
  let data: SerpApiFlightsResponse;
  try {
    data = (await response.json()) as SerpApiFlightsResponse;
  } catch {
    throw new SerpApiFetchError(
      `SerpApi 응답 JSON 파싱 실패 (HTTP ${httpStatus})`,
      httpStatus
    );
  }

  const fallbackGoogleUrl = buildGoogleFlightsUrl({
    departureId: tracker.departure_id,
    arrivalId: tracker.arrival_id,
    departureDate: tracker.departure_date,
  });
  const bookingUrl =
    data.search_metadata?.google_flights_url || fallbackGoogleUrl;

  if (
    response.ok &&
    typeof data.error === "string" &&
    /hasn't returned any results/i.test(data.error)
  ) {
    return {
      httpStatus,
      price_krw: null,
      is_available: false,
      match_type: "unavailable",
      ota_name: "Korean Air",
      booking_url: bookingUrl,
      raw_summary: {
        matched_flight_number: normalizeFlightNumber(tracker.flight_number),
        airline: "Korean Air",
        note: "no_google_flights_results",
      },
    };
  }

  if (!response.ok || data.error) {
    throw new SerpApiFetchError(
      data.error ?? `SerpApi 오류 응답 (HTTP ${httpStatus})`,
      httpStatus
    );
  }

  const allCandidates: SerpApiFlightOption[] = [
    ...(data.best_flights ?? []),
    ...(data.other_flights ?? []),
  ];

  // Valid nonstop entries only
  const validNonstop = allCandidates.filter(
    (entry) =>
      Array.isArray(entry.flights) &&
      entry.flights.length === 1 &&
      typeof entry.price === "number" &&
      entry.price > 0
  );

  const targetFlightNo = normalizeFlightNumber(tracker.flight_number);
  const airlinePrefix = tracker.airline_code.trim().toUpperCase();

  // 1. Exact flight number match
  const exactMatches = validNonstop.filter((entry) => {
    const legFlightNo = entry.flights?.[0]?.flight_number;
    return legFlightNo
      ? normalizeFlightNumber(legFlightNo) === targetFlightNo
      : false;
  });

  const bestExact = pickLowestPricedOption(exactMatches);
  if (bestExact && typeof bestExact.price === "number") {
    const matchedNo = normalizeFlightNumber(
      bestExact.flights?.[0]?.flight_number ?? tracker.flight_number
    );
    return {
      httpStatus,
      price_krw: Math.round(bestExact.price),
      is_available: true,
      match_type: "exact",
      ota_name: "Korean Air",
      booking_url: bookingUrl,
      raw_summary: buildFlightRawSummary(bestExact, matchedNo),
    };
  }

  // 2. Fallback lowest nonstop match for same airline
  const fallbackMatches = validNonstop.filter((entry) => {
    const legFlightNo = entry.flights?.[0]?.flight_number;
    return legFlightNo
      ? normalizeFlightNumber(legFlightNo).startsWith(airlinePrefix)
      : false;
  });

  const bestFallback = pickLowestPricedOption(fallbackMatches);
  if (bestFallback && typeof bestFallback.price === "number") {
    const matchedNo = normalizeFlightNumber(
      bestFallback.flights?.[0]?.flight_number ?? airlinePrefix
    );
    return {
      httpStatus,
      price_krw: Math.round(bestFallback.price),
      is_available: true,
      match_type: "fallback",
      ota_name: "Korean Air",
      booking_url: bookingUrl,
      raw_summary: buildFlightRawSummary(bestFallback, matchedNo),
    };
  }

  // 3. Unavailable
  return {
    httpStatus,
    price_krw: null,
    is_available: false,
    match_type: "unavailable",
    ota_name: "Korean Air",
    booking_url: bookingUrl,
    raw_summary: {
      matched_flight_number: targetFlightNo,
      airline: "Korean Air",
    },
  };
}

// ============================================================================
// Google Hotels — Step 1 Discovery & Step 2 Pinpoint Property Monitoring
// ============================================================================

interface SerpApiRate {
  extracted_lowest?: number;
  lowest?: string;
}

interface SerpApiHotelImage {
  thumbnail?: string;
  original_image?: string;
}

interface SerpApiHotelProperty {
  property_token?: string;
  name?: string;
  images?: SerpApiHotelImage[];
  hotel_class?: string;
  extracted_hotel_class?: number;
  overall_rating?: number;
  reviews?: number;
  rate_per_night?: SerpApiRate;
  total_rate?: SerpApiRate;
}

interface SerpApiHotelsDiscoveryResponse {
  properties?: SerpApiHotelProperty[];
  error?: string;
}

interface SerpApiHotelOfferRaw {
  source?: string;
  link?: string;
  rate_per_night?: SerpApiRate;
  total_rate?: SerpApiRate;
}

interface SerpApiHotelDetailResponse {
  name?: string;
  link?: string;
  prices?: SerpApiHotelOfferRaw[];
  featured_prices?: SerpApiHotelOfferRaw[];
  error?: string;
}

export interface HotelDiscoveryInput {
  city: HotelCity;
  query: string;
  check_in_date: string;
  check_out_date: string;
  adults: number;
}

export interface HotelDiscoveryResult {
  httpStatus: number;
  candidates: HotelCandidate[];
}

export interface HotelDetailFetchResult {
  httpStatus: number;
  is_available: boolean;
  price_krw: number | null;
  price_per_night_krw: number | null;
  ota_name: string | null;
  booking_url: string | null;
  ota_breakdown: OtaOffer[];
  raw_summary: SnapshotRawSummary;
}

function buildHotelSearchQuery(city: HotelCity, query: string): string {
  const trimmed = query.trim();
  if (city === "기타") return trimmed;
  if (trimmed.toLowerCase().includes(city.toLowerCase())) {
    return trimmed;
  }
  return `${city} ${trimmed}`.trim();
}

/**
 * Step 1: Discover hotel candidates and obtain exact `property_token` values.
 */
export async function searchHotelsFromSerpApi(
  input: HotelDiscoveryInput
): Promise<HotelDiscoveryResult> {
  const apiKey = process.env.SERPAPI_API_KEY;
  if (!apiKey) {
    throw new SerpApiFetchError(
      "SERPAPI_API_KEY 환경변수가 설정되어 있지 않습니다.",
      null
    );
  }

  const nights = Math.max(
    1,
    diffCalendarDays(input.check_in_date, input.check_out_date)
  );
  const searchQuery = buildHotelSearchQuery(input.city, input.query);

  const params = new URLSearchParams({
    engine: "google_hotels",
    q: searchQuery,
    check_in_date: input.check_in_date,
    check_out_date: input.check_out_date,
    adults: String(input.adults),
    currency: "KRW",
    hl: "ko",
    gl: "kr",
    api_key: apiKey,
  });

  const url = `${SERPAPI_BASE_URL}?${params.toString()}`;
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(SERPAPI_TIMEOUT_MS),
    });
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const errorName = error instanceof Error ? error.name : "UnknownError";
    const rawMessage =
      error instanceof Error ? error.message : "SerpApi 네트워크 요청 실패";
    const isTimeout = errorName === "TimeoutError" || errorName === "AbortError";

    console.error("[searchHotelsFromSerpApi] Request failed:", {
      q: searchQuery,
      check_in_date: input.check_in_date,
      check_out_date: input.check_out_date,
      durationMs,
      errorName,
      rawMessage,
    });

    if (isTimeout) {
      throw new SerpApiFetchError(
        `Google Hotels 검색 응답이 지연되어 시간이 초과되었습니다(${Math.round(
          SERPAPI_TIMEOUT_MS / 1000
        )}초). 잠시 후 다시 시도해 주세요.`,
        null
      );
    }

    throw new SerpApiFetchError(
      `SerpApi 호텔 검색 연결에 실패했습니다. (${rawMessage})`,
      null
    );
  }

  const httpStatus = response.status;
  let data: SerpApiHotelsDiscoveryResponse;
  try {
    data = (await response.json()) as SerpApiHotelsDiscoveryResponse;
  } catch {
    throw new SerpApiFetchError(
      `SerpApi 호텔 검색 응답 JSON 파싱 실패 (HTTP ${httpStatus})`,
      httpStatus
    );
  }

  if (
    response.ok &&
    typeof data.error === "string" &&
    /hasn't returned any results/i.test(data.error)
  ) {
    return { httpStatus, candidates: [] };
  }

  if (!response.ok || data.error) {
    throw new SerpApiFetchError(
      data.error ?? `SerpApi 호텔 검색 오류 (HTTP ${httpStatus})`,
      httpStatus
    );
  }

  const rawProperties = data.properties ?? [];
  const candidates: HotelCandidate[] = [];

  for (const prop of rawProperties) {
    if (candidates.length >= 10) break;
    const token = prop.property_token?.trim();
    const name = prop.name?.trim();
    if (!token || !name) continue;

    const perNight =
      typeof prop.rate_per_night?.extracted_lowest === "number" &&
      prop.rate_per_night.extracted_lowest > 0
        ? Math.round(prop.rate_per_night.extracted_lowest)
        : null;

    const total =
      typeof prop.total_rate?.extracted_lowest === "number" &&
      prop.total_rate.extracted_lowest > 0
        ? Math.round(prop.total_rate.extracted_lowest)
        : perNight !== null
          ? Math.round(perNight * nights)
          : null;

    const starRating =
      typeof prop.hotel_class === "string" && prop.hotel_class.trim()
        ? prop.hotel_class.trim()
        : typeof prop.extracted_hotel_class === "number"
          ? `${prop.extracted_hotel_class}성급`
          : null;

    candidates.push({
      property_token: token,
      name,
      thumbnail_url: prop.images?.[0]?.thumbnail ?? null,
      star_rating: starRating,
      review_score:
        typeof prop.overall_rating === "number" ? prop.overall_rating : null,
      review_count: typeof prop.reviews === "number" ? prop.reviews : null,
      price_total_krw: total,
      price_per_night_krw: perNight,
    });
  }

  return { httpStatus, candidates };
}

/**
 * Step 2: Pinpoint property monitoring via `property_token` + `q`,
 * extracting sorted Top-5 OTA offers and sold-out state.
 */
export async function fetchHotelDetailFromSerpApi(
  tracker: Pick<
    HotelTracker,
    "name" | "property_token" | "check_in_date" | "check_out_date" | "adults"
  >
): Promise<HotelDetailFetchResult> {
  const apiKey = process.env.SERPAPI_API_KEY;
  if (!apiKey) {
    throw new SerpApiFetchError(
      "SERPAPI_API_KEY 환경변수가 설정되어 있지 않습니다.",
      null
    );
  }

  const nights = Math.max(
    1,
    diffCalendarDays(tracker.check_in_date, tracker.check_out_date)
  );

  const params = new URLSearchParams({
    engine: "google_hotels",
    property_token: tracker.property_token,
    q: tracker.name,
    check_in_date: tracker.check_in_date,
    check_out_date: tracker.check_out_date,
    adults: String(tracker.adults),
    currency: "KRW",
    hl: "ko",
    gl: "kr",
    api_key: apiKey,
  });

  const url = `${SERPAPI_BASE_URL}?${params.toString()}`;
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(SERPAPI_TIMEOUT_MS),
    });
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const errorName = error instanceof Error ? error.name : "UnknownError";
    const rawMessage =
      error instanceof Error ? error.message : "SerpApi 네트워크 요청 실패";
    const isTimeout = errorName === "TimeoutError" || errorName === "AbortError";

    console.error("[fetchHotelDetailFromSerpApi] Request failed:", {
      name: tracker.name,
      check_in_date: tracker.check_in_date,
      check_out_date: tracker.check_out_date,
      durationMs,
      errorName,
      rawMessage,
    });

    if (isTimeout) {
      throw new SerpApiFetchError(
        `Google Hotels 응답이 지연되어 조회 시간이 초과되었습니다(${Math.round(
          SERPAPI_TIMEOUT_MS / 1000
        )}초). 잠시 후 다시 시도해 주세요.`,
        null
      );
    }

    throw new SerpApiFetchError(
      `SerpApi 숙소 조회 연결에 실패했습니다. (${rawMessage})`,
      null
    );
  }

  const httpStatus = response.status;
  let data: SerpApiHotelDetailResponse;
  try {
    data = (await response.json()) as SerpApiHotelDetailResponse;
  } catch {
    throw new SerpApiFetchError(
      `SerpApi 숙소 응답 JSON 파싱 실패 (HTTP ${httpStatus})`,
      httpStatus
    );
  }

  if (
    response.ok &&
    typeof data.error === "string" &&
    /hasn't returned any results/i.test(data.error)
  ) {
    return {
      httpStatus,
      is_available: false,
      price_krw: null,
      price_per_night_krw: null,
      ota_name: null,
      booking_url: data.link ?? null,
      ota_breakdown: [],
      raw_summary: {
        nights,
        total_offers: 0,
        note: "no_google_hotels_results",
      },
    };
  }

  if (!response.ok || data.error) {
    throw new SerpApiFetchError(
      data.error ?? `SerpApi 숙소 조회 오류 (HTTP ${httpStatus})`,
      httpStatus
    );
  }

  const rawOffers: SerpApiHotelOfferRaw[] = [
    ...(data.prices ?? []),
    ...(data.featured_prices ?? []),
  ];

  const seen = new Set<string>();
  const normalizedOffers: OtaOffer[] = [];

  for (const offer of rawOffers) {
    const source = offer.source?.trim() || "기타 OTA";
    const totalRaw = offer.total_rate?.extracted_lowest;
    const perNightRaw = offer.rate_per_night?.extracted_lowest;

    const totalKrw =
      typeof totalRaw === "number" && totalRaw > 0
        ? Math.round(totalRaw)
        : typeof perNightRaw === "number" && perNightRaw > 0
          ? Math.round(perNightRaw * nights)
          : null;

    if (totalKrw === null || totalKrw <= 0) continue;

    const dedupKey = `${source.toLowerCase()}::${totalKrw}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const perNightKrw =
      typeof perNightRaw === "number" && perNightRaw > 0
        ? Math.round(perNightRaw)
        : Math.round(totalKrw / nights);

    normalizedOffers.push({
      source,
      total_krw: totalKrw,
      per_night_krw: perNightKrw,
      link: offer.link ?? data.link ?? null,
    });
  }

  normalizedOffers.sort((a, b) => a.total_krw - b.total_krw);

  const cheapest = normalizedOffers[0];
  if (!cheapest) {
    return {
      httpStatus,
      is_available: false,
      price_krw: null,
      price_per_night_krw: null,
      ota_name: null,
      booking_url: data.link ?? null,
      ota_breakdown: [],
      raw_summary: {
        nights,
        total_offers: 0,
      },
    };
  }

  return {
    httpStatus,
    is_available: true,
    price_krw: cheapest.total_krw,
    price_per_night_krw: cheapest.per_night_krw,
    ota_name: cheapest.source,
    booking_url: cheapest.link,
    ota_breakdown: normalizedOffers.slice(0, 5),
    raw_summary: {
      nights,
      total_offers: normalizedOffers.length,
    },
  };
}
