import { ExternalLink } from "lucide-react";

import { formatKrw } from "@/lib/format";
import type { OtaOffer } from "@/types/database";

interface HotelOtaBreakdownProps {
  offers: OtaOffer[];
  hasChecked: boolean;
}

export function HotelOtaBreakdown({
  offers,
  hasChecked,
}: HotelOtaBreakdownProps) {
  if (offers.length === 0) {
    return (
      <div className="rounded-xl bg-surface-subtle border border-border/70 px-3.5 py-3 text-xs text-ink-muted">
        {hasChecked
          ? "현재 예약 가능한 OTA 가격 정보가 없습니다."
          : "'지금 조회'를 누르면 Agoda·Booking.com 등 상위 5개 OTA 최저가가 표시됩니다."}
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-surface-subtle border border-border/70 divide-y divide-border/70 overflow-hidden">
      {offers.slice(0, 5).map((offer, index) => {
        const isCheapest = index === 0;
        return (
          <div
            key={`${offer.source}-${offer.total_krw}-${index}`}
            className="px-3 py-2.5 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-xs font-semibold truncate ${
                    isCheapest ? "text-ink-primary" : "text-ink-secondary"
                  }`}
                >
                  {offer.source}
                </span>
                {isCheapest && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-drop-bg text-drop-text border border-drop-border shrink-0">
                    최저가
                  </span>
                )}
              </div>
              {offer.per_night_krw !== null && (
                <p className="text-[11px] text-ink-muted num mt-0.5">
                  1박 약 {formatKrw(offer.per_night_krw)}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-xs font-bold num ${
                  isCheapest ? "text-drop-text" : "text-ink-primary"
                }`}
              >
                {formatKrw(offer.total_krw)}
              </span>

              {offer.link && (
                <a
                  href={offer.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-border bg-surface hover:bg-white text-[11px] font-semibold text-ink-secondary hover:text-brand transition-colors"
                >
                  <span>예약</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
