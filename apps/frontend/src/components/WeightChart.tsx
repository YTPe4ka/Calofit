'use client';

interface WeightPoint {
  id: string;
  weightKg: number;
  recordedAt: string;
}

export function WeightChart({
  data,
  compact = false,
}: {
  data: WeightPoint[];
  compact?: boolean;
}) {
  if (!data || data.length < 2) {
    return null;
  }

  // Sort chronologically (oldest -> newest)
  const sorted = [...data]
    .sort(
      (a, b) =>
        new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime(),
    )
    .slice(-15);

  const weights = sorted.map((d) => Number(d.weightKg));
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const padding = Math.max(0.5, (maxW - minW) * 0.2);
  const low = minW - padding;
  const high = maxW + padding;
  const range = high - low || 1;

  const width = 500;
  const height = compact ? 110 : 150;
  const padX = 24;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = sorted.map((d, i) => {
    const x =
      sorted.length === 1
        ? padX + innerW / 2
        : padX + (i / (sorted.length - 1)) * innerW;
    const y = padY + innerH - ((Number(d.weightKg) - low) / range) * innerH;
    return { x, y, weight: Number(d.weightKg), date: d.recordedAt };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${
    height - padY
  } L ${points[0].x.toFixed(1)} ${height - padY} Z`;

  return (
    <div className="w-full overflow-hidden rounded-2xl bg-white/60 dark:bg-slate-950/40 border border-gray-200/60 dark:border-slate-800 p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
      >
        <defs>
          <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <path d={areaPath} fill="url(#weightAreaGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke="#10b981"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((p, idx) => (
          <g key={idx}>
            <circle
              cx={p.x}
              cy={p.y}
              r="4.5"
              fill="#10b981"
              stroke="#ffffff"
              strokeWidth="2"
            />
            {(idx === 0 ||
              idx === points.length - 1 ||
              points.length <= 6) && (
              <text
                x={p.x}
                y={p.y - 9}
                textAnchor="middle"
                className="fill-slate-700 dark:fill-slate-200 text-[10px] font-bold"
              >
                {p.weight}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
