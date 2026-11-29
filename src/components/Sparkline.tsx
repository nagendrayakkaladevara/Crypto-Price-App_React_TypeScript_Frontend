interface SparklineProps {
  data: number[];
  positive: boolean;
  width?: number;
  height?: number;
}

export default function Sparkline({
  data,
  positive,
  width = 96,
  height = 32,
}: SparklineProps) {
  if (!data.length) {
    return <span className="text-muted font-mono text-xs">—</span>;
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pad = 2;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const points = data
    .map((v, i) => {
      const x = pad + (i / (data.length - 1 || 1)) * innerW;
      const y = pad + innerH - ((v - min) / span) * innerH;
      return `${x},${y}`;
    })
    .join(' ');

  const stroke = positive ? 'var(--gain)' : 'var(--loss)';

  return (
    <svg
      width={width}
      height={height}
      className="inline-block shrink-0"
      aria-hidden
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  );
}