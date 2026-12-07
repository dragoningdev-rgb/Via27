"use client";

import { useId, useMemo, useState } from "react";

import { formatKrw, formatKstDateTime } from "@/lib/format";
import type { PriceSnapshot } from "@/types/database";

interface PriceTrendChartProps {
  snapshots: PriceSnapshot[];
  targetPriceKrw?: number | null;
  bookedPriceKrw?: number | null;
  className?: string;
}

const CHART_W = 560;
const CHART_H = 196;
const PAD_LEFT = 56;
const PAD_RIGHT = 16;
const PAD_TOP = 18;
const PAD_BOTTOM = 28;

function formatCompactKrw(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 10_000).toFixed(0)}만`;
  }
  if (value >= 10_000) {
    return `${Math.round(value / 10_000)}만`;
  }
  return value.toLocaleString("ko-KR");
}

function formatShortKstDate(iso: string): string {
  const formatted = formatKstDateTime(iso);
  return formatted.split(" ")[0] ?? formatted;
}

export function PriceTrendChart({
  snapshots,
  targetPriceKrw = null,
  bookedPriceKrw = null,
  className = "",
}: PriceTrendChartProps) {
  const gradientId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const points = useMemo(
    () =>
      snapshots
        .filter((s): s is PriceSnapshot & { price_krw: number } => s.price_krw !== null)
        .slice()
        .sort((a, b) => Date.parse(a.fetched_at) - Date.parse(b.fetched_at)),
    [snapshots]
  );

  if (points.length === 0) {
    return (
      <div
        className={`rounded-xl bg-surface-subtle border border-border/70 px-4 py-6 text-center text-xs text-ink-muted ${className}`.trim()}
      >
        아직 수집된 가격 기록이 없습니다. &apos;지금 조회&apos;를 누르면 추세 그래프가 생성됩니다.
      </div>
    );
  }

  const allValues = points.map((p) => p.price_krw);
  if (targetPriceKrw !== null) allValues.push(targetPriceKrw);
  if (bookedPriceKrw !== null) allValues.push(bookedPriceKrw);

  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const padding = Math.max(20_000, Math.round((rawMax - rawMin) * 0.14));
  const minY = Math.max(0, rawMin - padding);
  const maxY = rawMax + padding;
  const rangeY = maxY - minY || 1;

  const innerW = CHART_W - PAD_LEFT - PAD_RIGHT;
  const innerH = CHART_H - PAD_TOP - PAD_BOTTOM;

  const yFor = (val: number) =>
    PAD_TOP + innerH - ((val - minY) / rangeY) * innerH;

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? PAD_LEFT + innerW / 2
        : PAD_LEFT + (idx / (points.length - 1)) * innerW;
    const y = yFor(pt.price_krw);
    return { x, y, pt };
  });

  const linePath = coords
    .map(
      (c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`
    )
    .join(" ");

  const firstCoord = coords[0]!;
  const lastCoord = coords[coords.length - 1]!;
  const areaPath =
    coords.length >= 2
      ? `${linePath} L${lastCoord.x.toFixed(1)},${CHART_H - PAD_BOTTOM} L${firstCoord.x.toFixed(1)},${CHART_H - PAD_BOTTOM} Z`
      : null;

  const yTicks = [minY, minY + rangeY / 2, maxY];

  const activePoint =
    activeIndex !== null && coords[activeIndex]
      ? coords[activeIndex]
      : lastCoord;

  function handlePointerMove(clientX: number, rect: DOMRect) {
    if (coords.length === 0) return;
    const relX = ((clientX - rect.left) / rect.width) * CHART_W;
    let closestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < coords.length; i += 1) {
      const dist = Math.abs((coords[i]?.x ?? 0) - relX);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = i;
      }
    }
    setActiveIndex(closestIdx);
  }

  return (
    <div
      className={`rounded-xl bg-surface-subtle border border-border/70 p-3 space-y-2 ${className}`.trim()}
    >
      {/* Interactive Header Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 num">
          <span className="font-bold text-ink-primary">
            {formatKrw(activePoint.pt.price_krw)}
          </span>
          <span className="text-ink-muted">
            {formatKstDateTime(activePoint.pt.fetched_at)}
          </span>
          {activePoint.pt.ota_name && (
            <span className="text-[11px] font-medium text-ink-secondary">
              · {activePoint.pt.ota_name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px]">
          {targetPriceKrw !== null && (
            <span className="inline-flex items-center gap-1 text-drop-text font-medium num">
              <span className="w-3 border-t border-dashed border-drop-text" />
              목표 {formatCompactKrw(targetPriceKrw)}
            </span>
          )}
          {bookedPriceKrw !== null && (
            <span className="inline-flex items-center gap-1 text-amber-700 font-medium num">
              <span className="w-3 border-t border-dashed border-amber-600" />
              예약 {formatCompactKrw(bookedPriceKrw)}
            </span>
          )}
        </div>
      </div>

      {/* Responsive SVG Chart */}
      <svg
        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
        className="w-full h-auto touch-pan-y select-none"
        role="img"
        aria-label="가격 변동 추세 그래프"
        onMouseMove={(e) =>
          handlePointerMove(e.clientX, e.currentTarget.getBoundingClientRect())
        }
        onTouchMove={(e) => {
          const touch = e.touches[0];
          if (touch) {
            handlePointerMove(
              touch.clientX,
              e.currentTarget.getBoundingClientRect()
            );
          }
        }}
        onMouseLeave={() => setActiveIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines + Y labels */}
        {yTicks.map((tick, idx) => {
          const y = yFor(tick);
          return (
            <g key={idx}>
              <line
                x1={PAD_LEFT}
                y1={y}
                x2={CHART_W - PAD_RIGHT}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={PAD_LEFT - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#64748B"
                className="num"
              >
                {formatCompactKrw(tick)}
              </text>
            </g>
          );
        })}

        {/* Target reference line */}
        {targetPriceKrw !== null && (
          <line
            x1={PAD_LEFT}
            y1={yFor(targetPriceKrw)}
            x2={CHART_W - PAD_RIGHT}
            y2={yFor(targetPriceKrw)}
            stroke="#059669"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
        )}

        {/* Booked reference line */}
        {bookedPriceKrw !== null && (
          <line
            x1={PAD_LEFT}
            y1={yFor(bookedPriceKrw)}
            x2={CHART_W - PAD_RIGHT}
            y2={yFor(bookedPriceKrw)}
            stroke="#D97706"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
        )}

        {/* Area & Line */}
        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        {coords.length >= 2 && (
          <path
            d={linePath}
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Vertical guide for active point */}
        <line
          x1={activePoint.x}
          y1={PAD_TOP}
          x2={activePoint.x}
          y2={CHART_H - PAD_BOTTOM}
          stroke="#94A3B8"
          strokeWidth="1"
          strokeDasharray="2 3"
        />

        {/* Points */}
        {coords.map((c, idx) => {
          const isSelected = c === activePoint;
          return (
            <circle
              key={c.pt.id}
              cx={c.x}
              cy={c.y}
              r={isSelected ? 4.5 : 2.75}
              fill={isSelected ? "#2563EB" : "#FFFFFF"}
              stroke="#2563EB"
              strokeWidth={isSelected ? 2 : 1.5}
              onClick={() => setActiveIndex(idx)}
              className="cursor-pointer"
            />
          );
        })}

        {/* X-axis start & end dates */}
        <text
          x={PAD_LEFT}
          y={CHART_H - 8}
          textAnchor="start"
          fontSize="10"
          fill="#94A3B8"
          className="num"
        >
          {formatShortKstDate(firstCoord.pt.fetched_at)}
        </text>
        {coords.length >= 2 && (
          <text
            x={CHART_W - PAD_RIGHT}
            y={CHART_H - 8}
            textAnchor="end"
            fontSize="10"
            fill="#94A3B8"
            className="num"
          >
            {formatShortKstDate(lastCoord.pt.fetched_at)}
          </text>
        )}
      </svg>
    </div>
  );
}
