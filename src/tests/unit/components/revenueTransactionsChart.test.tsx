import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RevenueTransactionsChart, { revenueChartLayout } from '@/app/components/stats/RevenueTransactionsChart';

const points = [
  { bucketStart: '2026-11-01', bucketEnd: '2026-11-01', revenue: 120000, paidTransactions: 3 },
  { bucketStart: '2026-11-02', bucketEnd: '2026-11-02', revenue: 0, paidTransactions: 1 },
];

describe('RevenueTransactionsChart', () => {
  it('renders one revenue bar and one transaction point per bucket', () => {
    const html = renderToStaticMarkup(
      <RevenueTransactionsChart points={points} groupBy="day" />,
    );
    expect((html.match(/revenue-transactions-bar/g) ?? []).length).toBe(2);
    expect((html.match(/revenue-transactions-dot/g) ?? []).length).toBe(2);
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
  it.each([300, 375, 760, 1200])('ở %ipx mọi cột và trục phải nằm trong khung', (width) => {
    const layout = revenueChartLayout(width, month);
    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.left + 30 * layout.step).toBeCloseTo(layout.right);
    expect(layout.right + 46).toBeLessThanOrEqual(width);
    expect(layout.barWidth).toBeLessThanOrEqual(layout.step);
  });

  it('chọn sẵn ngày doanh thu cao nhất, hòa thì ngày sớm nhất', () => {
    expect(revenueChartLayout(760, month).defaultIndex).toBe(20);
    expect(revenueChartLayout(760, month.map((point) => ({ ...point, revenue: 0 }))).defaultIndex).toBe(0);
  });

  it.each([[0, 4], [1, 4], [5, 8], [12, 12]])('giao dịch cao nhất %i thì đỉnh trục là %i', (max, top) => {
    expect(revenueChartLayout(760, [{ ...month[0], paidTransactions: max }]).transactionsMax).toBe(top);
  });
});

it('dòng chú thích nằm ngoài vùng vẽ', () => {
  const html = renderToStaticMarkup(<RevenueTransactionsChart points={month} groupBy="day" />);
  expect(html).not.toContain('series-chart-tooltip');
  expect(html).toMatch(/class="revenue-transactions-readout"[^>]*>21\/11\/2026: 900\.000 đ/);
  expect(html.indexOf('revenue-transactions-readout')).toBeLessThan(html.indexOf('<svg'));
});
