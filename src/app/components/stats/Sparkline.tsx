import '@/app/styles/components/stats/Sparkline.css';

const WIDTH = 100;
const HEIGHT = 36;

function points(values: number[], width: number, height: number, min: number, max: number) {
  const range = max - min;
  return values.map((value, index) => ({
    x: index === values.length - 1 ? width : (index * width) / (values.length - 1),
    y: range === 0 ? height / 2 : height * (1 - (value - min) / range),
  }));
}

function toPath(coordinates: ReturnType<typeof points>): string {
  return coordinates.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');
}

export function sparkPath(values: number[], width: number, height: number): string {
  if (values.length < 2 || !values.every(Number.isFinite)) return '';
  return toPath(points(values, width, height, Math.min(...values), Math.max(...values)));
}

export default function Sparkline({
  values,
  partial = false,
  label,
}: {
  values: number[];
  /** Mốc cuối chưa hết kỳ: đoạn cuối vẽ nét đứt. */
  partial?: boolean;
  label: string;
}) {
  if (values.length < 2 || !values.every(Number.isFinite)) return null;

  const currentPoints = points(values, WIDTH, HEIGHT, Math.min(...values), Math.max(...values));
  const end = currentPoints[currentPoints.length - 1];
  const beforeEnd = currentPoints[currentPoints.length - 2];

  return (
    <svg
      className="kpi-sparkline"
      viewBox="-3 -3 106 42"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      <path className="kpi-sparkline-current" d={toPath(partial ? currentPoints.slice(0, -1) : currentPoints)} vectorEffect="non-scaling-stroke" />
      {partial && (
        <line className="kpi-sparkline-partial" x1={beforeEnd.x} y1={beforeEnd.y} x2={end.x} y2={end.y} vectorEffect="non-scaling-stroke" />
      )}
      {/* Đoạn dài 0 có đầu nét tròn: chấm luôn tròn dù SVG bị kéo giãn. */}
      <line className="kpi-sparkline-end" x1={end.x} y1={end.y} x2={end.x} y2={end.y} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
