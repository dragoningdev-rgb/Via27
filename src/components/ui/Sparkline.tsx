import { useId } from "react";

import type { PriceSnapshot } from "@/types/database";

interface SparklineProps {
  snapshots: PriceSnapshot[];
  width?: number;
  height?: number;
  className?: string;
}

export function Sparkline({
  snapshots,
  width = 140,
  height = 36,
  className = "",
}: SparklineProps) {
  const gradientId = useId();

  const points = snapshots
    .filter((s): s is PriceSnapshot & { price_krw: number } => s.price_krw !== null)
    .slice()
    .sort((a, b) => Date.parse(a.fetched_at) - Date.parse(b.fetched_at));

  if (points.length === 0) {
    return (
      <div
        className={`flex items-center justify-center text-[11px] text-ink-muted ${className}`.trim()}
        style={{ width, height }}
      >
        <span className="w-full border-t border-dashed border-border-strong" />
      </div>
    );
  }

  const padX = 4;
  const padY = 5;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  if (points.length === 1) {
    const cy = height / 2;
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={className}
        aria-hidden="true"
      >
        <line
          x1={padX}
          y1={cy}
          x2={width - padX}
          y2={cy}
          stroke="#CBD5E1"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <circle cx={width - padX} cy={cy} r="3" fill="#2563EB" />
      </svg>
    );
  }

  const prices = points.map((p) => p.price_krw);
  const minVal = Math.min(...prices);
  const maxVal = Math.max(...prices);
  const range = maxVal - minVal || 1;

  const firstPrice = prices[0] ?? 0;
  const lastPrice = prices[prices.length - 1] ?? 0;
  const strokeColor =
    lastPrice < firstPrice
      ? "#059669"
      : lastPrice > firstPrice
        ? "#DC2626"
        : "#2563EB";

  const coords = points.map((p, idx) => {
    const x = padX + (idx / (points.length - 1)) * innerW;
    const y = padY + innerH - ((p.price_krw - minVal) / range) * innerH;
    return { x, y };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  const firstCoord = coords[0]!;
  const lastCoord = coords[coords.length - 1]!;
  const areaPath = `${linePath} L${lastCoord.x.toFixed(1)},${height - padY} L${firstCoord.x.toFixed(1)},${height - padY} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role="img"
      aria-label="가격 추세 스파크라인"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={lastCoord.x}
        cy={lastCoord.y}
        r="3"
        fill={strokeColor}
        stroke="#FFFFFF"
        strokeWidth="1.25"
      />
    </svg>
  );
}
