import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RevenueTransactionsChart, { revenueChartLayout } from '@/app/components/stats/RevenueTransactionsChart';

const points = [
  { bucketStart: '2026-11-01', bucketEnd: '2026-11-01', revenue: 120000, paidTransactions: 3 },
  { bucketStart: '2026-11-02', bucketEnd: '2026-11-02', revenue: 0, paidTransactions: 1 },
];

describe('RevenueTransactionsChart', () => {
  it('renders one revenue bar and one transaction bar per bucket', () => {
    const html = renderToStaticMarkup(
      <RevenueTransactionsChart points={points} groupBy="day" />,
    );
    expect((html.match(/class="revenue-transactions-bar"/g) ?? []).length).toBe(2);
    expect((html.match(/class="revenue-transactions-count-bar"/g) ?? []).length).toBe(2);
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

  it.each([[0, 1], [1, 1], [5, 6], [12, 15]])('giao dịch cao nhất %i thì đỉnh trục là %i, các mức là số nguyên', (max, top) => {
    const { transactions } = revenueChartLayout(760, [{ ...month[0], paidTransactions: max }]);
    expect(transactions.top).toBe(top);
    expect(transactions.ticks.every(Number.isInteger)).toBe(true);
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

it('doanh thu và giao dịch nằm ở hai khung, mỗi khung có tên và trục riêng', () => {
  const html = renderToStaticMarkup(<RevenueTransactionsChart points={points} groupBy="day" />);
  expect(html).toContain('>Doanh thu<');
  expect(html).toContain('>Số giao dịch<');
  expect(html).not.toContain('revenue-transactions-line');
  const lowest = (cls: string) => Math.max(...[...html.matchAll(new RegExp(`class="${cls}"[^>]* y="([\\d.]+)"[^>]* height="([\\d.]+)"`, 'g'))]
    .map(([, y, height]) => Number(y) + Number(height)));
  const highest = Math.min(...[...html.matchAll(/class="revenue-transactions-count-bar"[^>]* y="([\d.]+)"/g)].map(([, y]) => Number(y)));
  expect(lowest('revenue-transactions-bar')).toBeLessThan(highest);
});

it('đánh dấu cột chưa hết ngày', () => {
  const render = (today: string) => renderToStaticMarkup(<RevenueTransactionsChart points={points} groupBy="day" today={today} />);
  expect(render('2026-11-02')).toContain('Chưa hết ngày');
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
