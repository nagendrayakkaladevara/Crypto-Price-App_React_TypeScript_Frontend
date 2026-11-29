import { useState, type PointerEvent } from 'react';
import type { ChartRange, ChartSeries } from '../lib/types';
import { formatChartDate, formatUsd } from '../lib/format';

interface PriceChartProps {
  series: ChartSeries | null;
  loading: boolean;
  error: string | null;
  positive: boolean;
}

interface HoverPoint {
  x: number;
  y: number;
  value: number;
  timestamp: number;
}

export default function PriceChart({
  series,
  loading,
  error,
  positive,
}: PriceChartProps) {
  const width = 640;
  const height = 220;
  const pad = { top: 16, right: 8, bottom: 28, left: 8 };
  const [hover, setHover] = useState<HoverPoint | null>(null);

  if (loading) {
    return (
      <div
        className="chart-shell animate-pulse"
        style={{ height }}
        aria-busy
      />
    );
  }

  if (error) {
    return (
      <div className="chart-shell flex items-center justify-center text-sm text-loss">
        {error}
      </div>
    );
  }

  if (!series || series.points.length < 2) {
    return (
      <div className="chart-shell flex items-center justify-center text-sm text-muted">
        No chart data
      </div>
    );
  }

  const { points, range } = series;
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords = points.map((p, i) => {
    const x = pad.left + (i / (points.length - 1)) * innerW;
    const y = pad.top + innerH - ((p.value - min) / span) * innerH;
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
    .join(' ');

  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${pad.top + innerH} L ${coords[0].x} ${pad.top + innerH} Z`;

  const accent = positive ? 'var(--gain)' : 'var(--loss)';
  const fillId = positive ? 'chart-fill-gain' : 'chart-fill-loss';

  const firstLabel = formatChartDate(points[0].timestamp, range);
  const lastLabel = formatChartDate(points[points.length - 1].timestamp, range);

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * width;
    let nearest = coords[0];
    let best = Infinity;
    for (const point of coords) {
      const distance = Math.abs(point.x - x);
      if (distance < best) {
        best = distance;
        nearest = point;
      }
    }
    setHover({
      x: nearest.x,
      y: nearest.y,
      value: nearest.value,
      timestamp: nearest.timestamp,
    });
  };

  return (
    <figure className="chart-figure m-0">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg w-full h-auto"
        role="img"
        aria-label={`Price chart from ${formatUsd(min)} to ${formatUsd(max)}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity={0.28} />
            <stop offset="100%" stopColor={accent} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${fillId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={accent}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {hover && (
          <>
            <line
              x1={hover.x}
              x2={hover.x}
              y1={pad.top}
              y2={pad.top + innerH}
              stroke="var(--muted)"
              strokeWidth={1}
            />
            <circle cx={hover.x} cy={hover.y} r={4} fill={accent} />
          </>
        )}
        <text
          x={pad.left}
          y={height - 6}
          className="fill-muted"
          fontSize={10}
          fontFamily="var(--font-mono)"
        >
          {firstLabel}
        </text>
        <text
          x={width - pad.right}
          y={height - 6}
          textAnchor="end"
          className="fill-muted"
          fontSize={10}
          fontFamily="var(--font-mono)"
        >
          {lastLabel}
        </text>
      </svg>
      {hover && (
        <p className="chart-readout font-mono">
          {formatUsd(hover.value)}
          <span className="text-muted">
            {' '}
            {formatChartDate(hover.timestamp, range)}
          </span>
        </p>
      )}
    </figure>
  );
}

export const CHART_RANGES: { label: string; value: ChartRange }[] = [
  { label: '1D', value: '1' },
  { label: '7D', value: '7' },
  { label: '30D', value: '30' },
  { label: '1Y', value: '365' },
];
