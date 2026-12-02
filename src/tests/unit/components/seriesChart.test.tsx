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

  it('chartLayout_previousShorterOrLonger_byOne_noThrow', () => {
    const current = Array.from({ length: 5 }, (_, index) => ({
      bucketStart: `2026-11-0${index + 1}`,
      bucketEnd: `2026-11-0${index + 1}`,
      value: index + 1,
    }));
    const previous = Array.from({ length: 6 }, (_, index) => ({
      bucketStart: `2026-10-0${index + 1}`,
      bucketEnd: `2026-10-0${index + 1}`,
      value: index === 5 ? 100000 : 100 + index,
    }));
    for (const length of [4, 6]) {
      const layout = chartLayout(320, current, 'day', String, null, previous.slice(0, length))!;
      expect(layout.previousLine).toBe(layout.plotted.slice(0, length).map(({ x }, index) =>
        `${index === 0 ? 'M' : 'L'} ${x} ${layout.yAt(previous[index].value)}`,
      ).join(' '));
      expect(Math.max(...layout.ticks)).toBeGreaterThanOrEqual(104 - (length === 4 ? 1 : 0));
      expect(Math.max(...layout.ticks)).toBeLessThan(100000);
      expect(layout.active.value).toBe(5);
    }
    const shorter = chartLayout(320, current, 'day', String, null, previous.slice(0, 4));
    expect(shorter?.active.tooltip).toBe('05/11/2026: 5');
  });

  it('shows a single date for a one-day bucket with comparison', () => {
    const day = { bucketStart: '2026-11-06', bucketEnd: '2026-11-06', value: 11 };
    const previous = { bucketStart: '2026-10-06', bucketEnd: '2026-10-06', value: 10 };
    const layout = chartLayout(320, [day], 'day', String, null, [previous]);
    expect(layout?.active.tooltip).toBe('06/11/2026: 11 · kỳ trước 10');
  });

  it('chartLayout_tooltipHasPrevious', () => {
    const previous = points.map((point) => ({ ...point, value: 0 }));
    const layout = chartLayout(320, points, 'week', String, null, previous);
    expect(layout?.active.tooltip).toBe('30/11/2026 – 03/12/2026: 12 · kỳ trước 0');
    expect(layout!.tipX + layout!.tipWidth).toBeLessThanOrEqual(320);
    const html = renderToStaticMarkup(
      <SeriesChart points={points} previous={previous} groupBy="week" format={String} kind="bar" label="Lượt AI" />,
    );
    expect(html).toContain('series-chart-previous-line');
    expect(html).toContain('Kỳ này');
    expect(html).toContain('Kỳ trước');
  });

  it('chartLayout_noPrevious_unchanged', () => {
    const layout = chartLayout(760, points, 'week', String);
    expect(layout?.previousLine).toBeNull();
    expect(layout?.active.tooltip).toBe('30/11/2026 – 03/12/2026: 12');
    const html = renderToStaticMarkup(<SeriesChart points={points} groupBy="week" format={String} label="Lượt AI" />);
    expect(html).not.toContain('Kỳ trước');
  });
});
