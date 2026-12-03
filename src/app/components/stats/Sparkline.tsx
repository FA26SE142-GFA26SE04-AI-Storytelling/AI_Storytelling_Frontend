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
  previous,
  label,
}: {
  values: number[];
  previous?: number[];
  label: string;
}) {
  if (values.length < 2 || !values.every(Number.isFinite)) return null;

  const prior = previous?.slice(0, values.length) ?? [];
  const hasPrior = prior.length >= 2 && prior.every(Number.isFinite);
  const combined = hasPrior ? [...values, ...prior] : values;
  const min = Math.min(...combined);
  const max = Math.max(...combined);
  const currentPoints = points(values, WIDTH, HEIGHT, min, max);
  const end = currentPoints[currentPoints.length - 1];

  return (
    <svg
      className="kpi-sparkline"
      viewBox="-3 -3 106 42"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {hasPrior && (
        <path
          className="kpi-sparkline-previous"
          d={toPath(points(prior, WIDTH * (prior.length - 1) / (values.length - 1), HEIGHT, min, max))}
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path className="kpi-sparkline-current" d={toPath(currentPoints)} vectorEffect="non-scaling-stroke" />
      <circle className="kpi-sparkline-end" cx={end.x} cy={end.y} r="1" strokeWidth="3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
