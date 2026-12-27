import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RevenueTransactionsChart, { mergeSparseDays, revenueChartLayout } from '@/app/components/stats/RevenueTransactionsChart';

const points = [
  { bucketStart: '2026-11-01', bucketEnd: '2026-11-01', revenue: 120000, paidTransactions: 3 },
  { bucketStart: '2026-11-02', bucketEnd: '2026-11-02', revenue: 0, paidTransactions: 1 },
];

describe('RevenueTransactionsChart', () => {
  it('mỗi mốc một cột doanh thu, số giao dịch ghi bằng chữ', () => {
    const html = renderToStaticMarkup(
      <RevenueTransactionsChart points={points} groupBy="day" />,
    );
    expect((html.match(/class="revenue-transactions-bar"/g) ?? []).length).toBe(2);
    expect(html).not.toContain('revenue-transactions-count-bar');
    expect(html).toContain('120.000 đ');
    expect(html).toContain('3 giao dịch');
  });

  it('includes comparison values in each tooltip when comparison data exists', () => {
    const html = renderToStaticMarkup(
      <RevenueTransactionsChart
        points={points}
        previous={[
          { ...points[0], revenue: 100000, paidTransactions: 2 },
          { ...points[1], revenue: 20000, paidTransactions: 1 },
        ]}
        groupBy="day"
      />,
    );
    expect(html).toContain('kỳ trước');
    expect(html).toContain('100.000 đ');
    expect(html).toContain('2 giao dịch');
  });
});

const month = Array.from({ length: 30 }, (_, i) => {
  const day = `2026-11-${String(i + 1).padStart(2, '0')}`;
  return { bucketStart: day, bucketEnd: day, revenue: i === 20 ? 900000 : 1000, paidTransactions: i % 6 };
});

describe('revenueChartLayout', () => {
  it.each([300, 375, 760, 1200])('ở %ipx mọi cột nằm trong khung', (width) => {
    const layout = revenueChartLayout(width, month);
    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.left + 30 * layout.step).toBeCloseTo(layout.right);
    expect(layout.right).toBeLessThanOrEqual(width);
    expect(layout.barWidth).toBeLessThanOrEqual(layout.step);
  });

  it('chọn sẵn ngày doanh thu cao nhất, hòa thì ngày sớm nhất', () => {
    expect(revenueChartLayout(760, month).defaultIndex).toBe(20);
    expect(revenueChartLayout(760, month.map((point) => ({ ...point, revenue: 0 }))).defaultIndex).toBe(0);
  });

  it('trục doanh thu dùng mức tròn', () => {
    expect(revenueChartLayout(760, [{ ...month[0], revenue: 2_481_000 }]).revenue.ticks)
      .toEqual([0, 1_000_000, 2_000_000, 3_000_000]);
  });
});

it('dòng chú thích nằm ngoài vùng vẽ', () => {
  const html = renderToStaticMarkup(<RevenueTransactionsChart points={month} groupBy="day" />);
  expect(html).not.toContain('series-chart-tooltip');
  expect(html).toMatch(/class="series-chart-readout"[^>]*>21\/11\/2026: 900\.000 đ/);
  expect(html.indexOf('series-chart-readout')).toBeLessThan(html.indexOf('<svg'));
});

it('đánh dấu cột chưa hết ngày', () => {
  const render = (today: string) => renderToStaticMarkup(<RevenueTransactionsChart points={points} groupBy="day" today={today} />);
  expect(render('2026-11-02')).toContain('02/11/2026: 0 đ · 1 giao dịch · chưa hết ngày');
  expect(render('2026-11-03')).not.toContain('hết ngày');
});

it('giá trị 0 không vẽ cột, giá trị rất nhỏ vẫn thấy được', () => {
  const html = renderToStaticMarkup(<RevenueTransactionsChart groupBy="day" points={[
    { ...points[0], revenue: 90_000_000 }, { ...points[1], revenue: 0 }, { ...points[1], bucketStart: '2026-11-03', bucketEnd: '2026-11-03', revenue: 1 },
  ]} />);
  expect([...html.matchAll(/class="revenue-transactions-bar"[^>]* height="([\d.]+)"/g)].map(([, value]) => Number(value) > 0))
    .toEqual([true, false, true]);
});

/** Số liệu thật trên taletale.site ngày 28/12/2026: 9 trên 30 ngày có giao dịch. */
const sparse = (() => {
  const sales: Record<number, [number, number]> = {
    0: [50, 1], 1: [150, 2], 2: [99, 1], 6: [198, 2], 9: [198, 2], 13: [198, 2], 14: [198, 2], 17: [99, 1], 26: [402, 1],
  };
  return Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 10, 29 + i)).toISOString().slice(0, 10);
    const [revenue, paidTransactions] = sales[i] ?? [0, 0];
    return { bucketStart: day, bucketEnd: day, revenue: revenue * 1000, paidTransactions };
  });
})();

describe('gộp theo tuần khi ít giao dịch', () => {
  it('gộp từ thứ Hai tới Chủ nhật và giữ nguyên tổng', () => {
    const weeks = mergeSparseDays(sparse, null)!.points;
    expect(weeks.map(({ bucketStart, bucketEnd, revenue, paidTransactions }) => [bucketStart, bucketEnd, revenue, paidTransactions])).toEqual([
      ['2026-11-29', '2026-11-29', 50_000, 1],
      ['2026-11-30', '2026-12-06', 447_000, 5],
      ['2026-12-07', '2026-12-13', 594_000, 6],
      ['2026-12-14', '2026-12-20', 99_000, 1],
      ['2026-12-21', '2026-12-27', 402_000, 1],
      ['2026-12-28', '2026-12-28', 0, 0],
    ]);
  });

  it('kỳ trước gộp theo cùng số ngày với cột đang so', () => {
    const previous = sparse.map((point) => ({ ...point, revenue: 1000, paidTransactions: 1 }));
    expect(mergeSparseDays(sparse, previous)!.previous!.map(({ revenue }) => revenue)).toEqual([1000, 7000, 7000, 7000, 7000, 1000]);
  });

  it('không gộp khi đủ ngày có giao dịch hoặc kỳ ngắn', () => {
    expect(mergeSparseDays(sparse.map((point, i) => (i % 2 ? point : { ...point, revenue: 1, paidTransactions: 1 })), null)).toBeNull();
    expect(mergeSparseDays(sparse.slice(0, 7), null)).toBeNull();
  });

  it('chỉ gộp khi ô Xem theo để Tự động', () => {
    const bars = (html: string) => (html.match(/class="revenue-transactions-bar"/g) ?? []).length;
    const auto = renderToStaticMarkup(<RevenueTransactionsChart points={sparse} groupBy="day" autoGroup today="2026-12-28" />);
    expect(bars(auto)).toBe(6);
    expect(auto).toContain('gộp theo tuần');
    const byDay = renderToStaticMarkup(<RevenueTransactionsChart points={sparse} groupBy="day" today="2026-12-28" />);
    expect(bars(byDay)).toBe(30);
    expect(byDay).not.toContain('gộp theo tuần');
  });

  it('ghi số tiền và số giao dịch trên cột', () => {
    const html = renderToStaticMarkup(<RevenueTransactionsChart points={sparse} groupBy="day" autoGroup today="2026-12-28" />);
    for (const text of ['>594k<', '>6 giao dịch<', '>30/11 – 06/12<', '>chưa hết tuần<']) expect(html).toContain(text);
  });
});

it.each([300, 375, 760, 1200])('ở %ipx số trên cột không rộng hơn ô của cột', (width) => {
  const { step, showValues, longCounts } = revenueChartLayout(width, month);
  if (showValues) expect(step).toBeGreaterThanOrEqual(40);
  if (longCounts) expect(step).toBeGreaterThanOrEqual(84);
});

it('chú giải "chưa hết" chỉ hiện khi cột cuối có số', () => {
  const legend = (revenue: number) => renderToStaticMarkup(
    <RevenueTransactionsChart points={[points[0], { ...points[1], revenue }]} groupBy="day" today="2026-11-02" />,
  ).includes('is-partial-bar');
  expect(legend(5000)).toBe(true);
  expect(legend(0)).toBe(false);
});
