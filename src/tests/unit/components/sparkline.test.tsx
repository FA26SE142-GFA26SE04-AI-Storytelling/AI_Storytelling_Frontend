import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Sparkline, { sparkPath } from '@/app/components/stats/Sparkline';

describe('sparkPath', () => {
  it('returns an empty path with fewer than two points', () => {
    expect(sparkPath([], 100, 36)).toBe('');
    expect(sparkPath([5], 100, 36)).toBe('');
  });

  it('spans the chart dimensions', () => {
    expect(sparkPath([0, 5, 10], 100, 36)).toBe('M 0 36 L 50 18 L 100 0');
  });

  it('centers a flat series vertically', () => {
    expect(sparkPath([5, 5, 5], 100, 36)).toBe('M 0 18 L 50 18 L 100 18');
  });
});

describe('Sparkline', () => {
  it('truncates the previous series before scaling the paths', () => {
    const render = (previous: number[]) =>
      renderToStaticMarkup(<Sparkline values={[0, 5, 10]} previous={previous} label="Doanh thu" />);

    expect(render([0, 5, 10, 1000])).toBe(render([0, 5, 10]));
    expect(render([0, 5, 10]).match(/<path\b/g)).toHaveLength(2);
  });

  it('keeps a shorter previous series aligned with the first current points', () => {
    const html = renderToStaticMarkup(
      <Sparkline values={[0, 5, 10]} previous={[0, 5]} label="Doanh thu" />,
    );
    expect(html).toContain('d="M 0 36 L 50 18"');
    expect(html).toContain('d="M 0 36 L 50 18 L 100 0"');
  });
});

it('đoạn chưa hết kỳ tách khỏi đường chính', () => {
  const html = renderToStaticMarkup(<Sparkline values={[0, 10, 5]} partial label="Doanh thu" />);
  expect(html).toContain('d="M 0 36 L 50 0"');
  expect(html).toContain('kpi-sparkline-partial');
  expect(renderToStaticMarkup(<Sparkline values={[0, 10, 5]} label="Doanh thu" />)).not.toContain('kpi-sparkline-partial');
});
