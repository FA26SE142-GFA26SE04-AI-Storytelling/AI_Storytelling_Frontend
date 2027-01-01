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

  it('uses the layout width to thin month labels and keep them inside the frame', () => {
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
      expect(Math.min(...layout.plotted.map((point) => point.labelX))).toBeGreaterThan(0);
      expect(Math.max(...layout.plotted.map((point) => point.labelX))).toBeLessThan(width);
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

  it('ghi chú của mốc nằm sau giá trị, của cả kỳ này và kỳ trước', () => {
    const day = { bucketStart: '2026-11-06', bucketEnd: '2026-11-06', value: 50, note: '4 câu' };
    const layout = chartLayout(320, [day], 'day', String, null, [{ ...day, value: 80, note: '5 câu' }]);
    expect(layout?.active.tooltip).toBe('06/11/2026: 50 (4 câu) · kỳ trước 80 (5 câu)');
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

const days = [3, 5, 4].map((value, index) => {
  const date = `2026-11-0${index + 1}`;
  return { bucketStart: date, bucketEnd: date, value };
});

describe('đoạn chưa hết kỳ', () => {
  it('tách đoạn cuối khỏi đường chính khi ngày cuối là hôm nay', () => {
    const layout = chartLayout(760, days, 'day', String, null, undefined, '2026-11-03')!;
    const [a, b, c] = layout.plotted;
    expect(layout.line).toBe(`M ${a.x} ${a.y} L ${b.x} ${b.y}`);
    expect(layout.partialLine).toBe(`M ${b.x} ${b.y} L ${c.x} ${c.y}`);
    expect(c.tooltip).toBe('03/11/2026: 4 · chưa hết ngày');
  });

  it('kỳ đã qua thì vẽ liền toàn bộ', () => {
    const layout = chartLayout(760, days, 'day', String, null, undefined, '2026-11-04')!;
    expect(layout.partialLine).toBeNull();
    expect(layout.line.match(/L/g)).toHaveLength(2);
    expect(layout.plotted[2].tooltip).toBe('03/11/2026: 4');
  });

  it('chú giải nêu đoạn nét đứt, chỉ khi có', () => {
    const render = (today: string) => renderToStaticMarkup(
      <SeriesChart points={days} groupBy="week" format={String} label="Lượt đọc" today={today} />);
    expect(render('2026-11-03')).toContain('Chưa hết tuần');
    expect(render('2026-11-03')).toContain('series-chart-partial-line');
    expect(render('2026-11-04')).not.toContain('Chưa hết tuần');
  });

  it('một điểm duy nhất chưa hết kỳ không lỗi', () => {
    const html = renderToStaticMarkup(
      <SeriesChart points={days.slice(0, 1)} groupBy="day" format={String} label="Lượt đọc" today="2026-11-01" />);
    expect(html).toContain('series-chart-dot');
    expect(html).not.toContain('NaN');
  });
});

it('chú thích là một dòng nằm trên vùng vẽ, không che trục', () => {
  const html = renderToStaticMarkup(<SeriesChart points={points} groupBy="week" format={String} label="Lượt AI" />);
  expect(html).not.toContain('series-chart-tooltip');
  expect(html).toMatch(/class="series-chart-readout"[^>]*>30\/11\/2026 – 03\/12\/2026: 12</);
  expect(html.indexOf('series-chart-readout')).toBeLessThan(html.indexOf('<svg'));
});

it('nhãn tuần cuối không bị cắt ở mép phải', () => {
  const weeks = Array.from({ length: 26 }, (_, i) => ({
    bucketStart: `2026-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-01`, bucketEnd: `2026-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-07`, value: i,
  }));
  for (const width of [300, 710, 1100]) {
    const labels = chartLayout(width, weeks, 'week', String)!.plotted.filter((point) => point.axisLabel !== null);
    for (const { labelX } of labels) {
      expect(labelX - 40).toBeGreaterThanOrEqual(0);
      expect(labelX + 40).toBeLessThanOrEqual(width);
    }
  }
});

it('trục dùng định dạng gọn, chú thích vẫn đủ số', () => {
  const html = renderToStaticMarkup(<SeriesChart points={[{ ...points[0], value: 2_000_000 }]} groupBy="week"
    format={(n) => `${n} đ`} axisFormat={(n) => `${n / 1e6} tr`} label="Lợi nhuận" />);
  expect(html).toContain('>2 tr<');
  expect(html).toContain('2000000 đ');
});

it.each([
  [[580_000, -30_725], [-200_000, 0, 200_000, 400_000, 600_000]],
  [[5, -30], [-30, -20, -10, 0, 10]],
  [[-3, -8], [-8, -6, -4, -2, 0]],
])('giá trị âm dùng chung bước với phần dương nên nhãn không chồng nhau (%j)', (values, ticks) => {
  const layout = chartLayout(375, days.slice(0, 2).map((day, i) => ({ ...day, value: values[i] })), 'day', String)!;
  expect(layout.ticks).toEqual(ticks);
});

describe('mốc không có dữ liệu', () => {
  const gap = (values: (number | null)[]) => chartLayout(760, values.map((value, i) => {
    const day = `2026-11-0${i + 1}`;
    return { bucketStart: day, bucketEnd: day, value };
  }), 'day', String)!;

  it('ngắt đường thay vì vẽ về 0', () => {
    const { line, plotted } = gap([5, 6, null, 7, 8]);
    expect(line.match(/M/g)).toHaveLength(2);
    expect(line).not.toContain(`${plotted[2].x} `);
    expect(plotted[2].tooltip).toContain('chưa có dữ liệu');
  });

  it('mốc đứng một mình vẫn thấy được', () => {
    expect(render([8, null, 6, null]).match(/class="series-chart-dot"/g)).toHaveLength(2);
  });

  it('không có mốc nào có dữ liệu thì không lỗi', () => {
    expect(gap([null, null]).line).toBe('');
  });

  it('nối hai mốc có dữ liệu ở hai bên khoảng trống bằng nét đứt', () => {
    const { gapLine, plotted: [, b, , , e] } = gap([5, 6, null, null, 7, 8, null]);
    expect(gapLine).toBe(`M ${b.x} ${b.y} L ${e.x} ${e.y}`);
    expect(gap([5, 6, 7]).gapLine).toBeNull();
    expect(gap([null, 6, null]).gapLine).toBeNull();
  });

  const render = (values: (number | null)[], previous?: (number | null)[]) => {
    const toPoints = (list: (number | null)[]) => list.map((value, i) => ({ bucketStart: `2026-11-0${i + 1}`, bucketEnd: `2026-11-0${i + 1}`, value }));
    return renderToStaticMarkup(<SeriesChart points={toPoints(values)} previous={previous && toPoints(previous)} groupBy="day"
      format={String} label="Tỉ lệ" today="2027-01-01" />);
  };

  it('có khoảng trống thì mốc nào có dữ liệu cũng hiện chấm, kèm chú giải', () => {
    const html = render([5, 6, null, 7, 8]);
    expect(html.match(/class="series-chart-dot"/g)).toHaveLength(4);
    expect(html).toContain('series-chart-gap-line');
    expect(html).toContain('Qua mốc chưa có dữ liệu');
  });

  it('đủ dữ liệu thì giữ cách vẽ cũ', () => {
    const html = render([5, 6, 7], [1, 2, 3]);
    expect(html.match(/class="series-chart-dot"/g)).toHaveLength(1);
    expect(html).not.toContain('gap-line');
    expect(html).not.toContain('Qua mốc chưa có dữ liệu');
    expect(html).not.toContain('series-chart-previous-dot');
  });

  it('kỳ trước có khoảng trống cũng nối nét đứt và hiện chấm', () => {
    const html = render([5, 6, 7], [1, null, 3]);
    expect(html).toContain('series-chart-gap-line is-previous');
    expect(html.match(/series-chart-previous-dot/g)).toHaveLength(2);
  });
});

describe('dạng cột', () => {
  const bars = (length: number, value = (i: number) => i) => Array.from({ length }, (_, i) => {
    const day = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
    return { bucketStart: day, bucketEnd: day, value: value(i) };
  });
  const render = (points: ReturnType<typeof bars>, today = '2027-01-01') => renderToStaticMarkup(
    <SeriesChart points={points} groupBy="day" kind="bar" format={String} label="Lượt đọc" today={today} />);

  it('ghi số trên từng cột có dữ liệu, ngày bằng 0 không vẽ cột', () => {
    const html = render(bars(4, (i) => [22, 0, 7, 0][i]));
    expect([...html.matchAll(/class="series-chart-value"[^>]*>([^<]+)</g)].map(([, text]) => text)).toEqual(['22', '7']);
    expect(html.match(/class="series-chart-bar"/g)).toHaveLength(2);
  });

  it('cột quá hẹp so với số thì bỏ hết số thay vì để chồng nhau', () => {
    expect(render(bars(30, () => 123_456))).not.toContain('series-chart-value');
  });

  it('chỉ chú thích cột chưa hết ngày khi cột đó có số', () => {
    expect(render(bars(3), '2026-11-03')).toContain('Chưa hết ngày');
    expect(render(bars(3, (i) => 2 - i), '2026-11-03')).not.toContain('Chưa hết ngày');
  });
});
