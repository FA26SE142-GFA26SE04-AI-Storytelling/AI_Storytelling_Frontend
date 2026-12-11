import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RevenueTransactionsChart from '@/app/components/stats/RevenueTransactionsChart';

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
