import Link from "next/link";
import { ArrowRight, Building2, Plus } from "lucide-react";

import { PriceDeltaBadge } from "@/components/ui/PriceDeltaBadge";
import {
  diffCalendarDays,
  formatKrw,
  formatShortMonthDay,
} from "@/lib/format";
import type { HotelCity, HotelTracker } from "@/types/database";

interface HotelSummaryListProps {
  hotels: HotelTracker[];
}

const CITY_ORDER: HotelCity[] = ["나폴리", "안시", "파리", "기타"];

export function HotelSummaryList({ hotels }: HotelSummaryListProps) {
  const grouped = CITY_ORDER.map((city) => ({
    city,
    items: hotels.filter((h) => h.city === city),
  })).filter((g) => g.items.length > 0);

  return (
    <section className="rounded-2xl bg-surface border border-border p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
            숙소 워치리스트
          </h2>
          <span className="text-xs font-medium text-ink-muted num">
            ({hotels.length})
          </span>
        </div>

        <Link
          href="/hotels"
          className="text-xs font-semibold text-brand hover:text-brand-hover inline-flex items-center gap-1"
        >
          <span>전체 보기</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {hotels.length === 0 ? (
        <div className="rounded-xl bg-surface-subtle border border-border/70 p-6 text-center space-y-2.5">
          <p className="text-sm font-semibold text-ink-primary">
            아직 등록된 숙소가 없습니다
          </p>
          <p className="text-xs text-ink-secondary">
            나폴리(5/28~29), 안시(6/5~7), 파리(6/11~13) 후보 숙소를 추가하고 OTA 최저가를 추적해 보세요.
          </p>
          <Link
            href="/hotels"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>숙소 추가하러 가기</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <div key={group.city} className="space-y-2">
              <p className="text-xs font-semibold text-ink-muted">
                {group.city}
              </p>
              <div className="divide-y divide-border/70 border border-border/70 rounded-xl overflow-hidden">
                {group.items.map((hotel) => {
                  const nights = Math.max(
                    1,
                    diffCalendarDays(hotel.check_in_date, hotel.check_out_date)
                  );
                  const delta =
                    hotel.latest_price_krw !== null &&
                    hotel.previous_price_krw !== null
                      ? hotel.latest_price_krw - hotel.previous_price_krw
                      : null;
                  const isTargetHit =
                    hotel.is_available &&
                    hotel.latest_price_krw !== null &&
                    hotel.target_price_krw !== null &&
                    hotel.latest_price_krw <= hotel.target_price_krw;

                  return (
                    <Link
                      key={hotel.id}
                      href="/hotels"
                      className="p-3 bg-surface hover:bg-surface-subtle/60 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-lg bg-surface-subtle border border-border/80 overflow-hidden shrink-0 flex items-center justify-center">
                          {hotel.thumbnail_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={hotel.thumbnail_url}
                              alt={hotel.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Building2
                              className="w-4 h-4 text-ink-muted"
                              aria-hidden="true"
                            />
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink-primary truncate">
                            {hotel.name}
                          </p>
                          <p className="text-xs text-ink-muted num mt-0.5 truncate">
                            {formatShortMonthDay(hotel.check_in_date)}~
                            {formatShortMonthDay(hotel.check_out_date)} ({nights}박)
                            {hotel.latest_ota_name && ` · ${hotel.latest_ota_name}`}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        {!hotel.is_available ? (
                          <PriceDeltaBadge statusBadge="sold_out" />
                        ) : hotel.latest_price_krw !== null ? (
                          <>
                            <p className="text-sm font-bold text-ink-primary num">
                              {formatKrw(hotel.latest_price_krw)}
                            </p>
                            <div className="flex items-center justify-end gap-1">
                              {isTargetHit ? (
                                <PriceDeltaBadge statusBadge="target_hit" />
                              ) : delta !== null ? (
                                <PriceDeltaBadge deltaKrw={delta} />
                              ) : null}
                            </div>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-ink-muted">
                            조회 대기
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
