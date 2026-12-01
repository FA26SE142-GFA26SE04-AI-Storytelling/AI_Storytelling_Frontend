import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import SeriesChart, { chartLayout } from '@/app/components/stats/SeriesChart';

const points = [
  { bucketStart: '2026-11-26', bucketEnd: '2026-11-29', value: 8 },
  { bucketStart: '2026-11-30', bucketEnd: '2026-12-03', value: 12 },
];

describe('SeriesChart', () => {
  it('allows the plot to shrink without horizontal scrolling', () => {
    const css = readFileSync(new URL('../../../app/styles/components/stats/SeriesChart.css', import.meta.url), 'utf8');
    const html = renderToStaticMarkup(<SeriesChart points={points} groupBy="week" format={String} label="Lượt AI" />);
    expect(css).not.toMatch(/min-width:\s*[1-9]|overflow-x:\s*(auto|scroll)/);
    expect(html).not.toMatch(/min-width:\s*[1-9]/);
  });

  it('uses the layout width to thin month labels and contain the tooltip', () => {
    const monthly = Array.from({ length: 12 }, (_, index) => {
      const date = `2026-${String(index + 1).padStart(2, '0')}-01`;
      return { bucketStart: date, bucketEnd: date, value: index + 1 };
    });
    const props = { points: monthly, groupBy: 'month' as const, format: String, label: 'Lượt AI' };
    const fallback = renderToStaticMarkup(<SeriesChart {...props} />);
    expect(fallback).toContain('viewBox="0 0 760 270"');

    const atWidth = (width: number) => {
      const layout = chartLayout(width, monthly, 'month', String);
      if (!layout) throw new Error('Expected layout for monthly data');
      expect(layout.tipX).toBeGreaterThanOrEqual(0);
      expect(layout.tipX).toBeLessThanOrEqual(width - layout.tipWidth);
      return layout.plotted.filter((point) => point.axisLabel !== null).length;
    };

    const narrowLabels = atWidth(320);
    expect(narrowLabels).toBeGreaterThan(0);
    expect(narrowLabels).toBeLessThan(atWidth(760));
  });

  it('renders weekly labels and full tooltip ranges', () => {
    const html = renderToStaticMarkup(
      <SeriesChart points={points} groupBy="week" format={(value) => `${value} lượt`} label="Lượt AI" />,
    );

    expect(html).toContain('>26/11–29/11<');
    expect(html).toContain('>30/11–03/12<');
    expect(html).toContain('30/11/2026 – 03/12/2026: 12 lượt');
  });

  it('renders month and year in bar mode', () => {
    const html = renderToStaticMarkup(
      <SeriesChart points={points.slice(0, 1)} groupBy="month" format={String} kind="bar" label="Lượt AI" />,
    );

    expect(html).toContain('>11/2026<');
    expect(html).toContain('<rect');
  });
});
