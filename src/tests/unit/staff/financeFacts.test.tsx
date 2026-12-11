import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AccountFacts, RevenueFacts } from '@/app/features/staff/admin-statistics/FinanceFacts';
import type { RevenueStatisticsDto, UserAccountStatisticsDto } from '@/app/types/backendContracts';

vi.mock('@/app/lib/motion', () => ({
  usePop: () => ({ current: null }),
  useGrowBars: () => ({ current: null }),
  prefersReducedMotion: () => true,
}));

const revenue: RevenueStatisticsDto = {
  periodStart: '2026-11-01', periodEnd: '2026-11-30', totalRevenueVnd: 99000, paidTransactionCount: 3,
  transactionsByStatus: { paid: 3, pending: 2, expired: 1, mismatchAmount: 0 },
  revenueByPlan: [], revenueByPlanType: [], buyingParents: 3, repeatBuyingParents: 1,
  manuallyMarkedPaidCount: 1, manuallyMarkedPaidRevenueVnd: 33000,
  creditsGranted: 154, creditsGrantedBySource: [
    { source: 'Cycle', credits: 100 }, { source: 'AddOn', credits: 20 },
    { source: 'CreatorPack', credits: 24 }, { source: 'CreatorMonthly', credits: 10 },
  ],
  creditsUsed: 45, readingFundRate: 0.125, creativeFundRate: 0.2, creatorFundVnd: 12000,
};

it('hiện giao dịch theo trạng thái, lượt AI theo nguồn, mua lại và tỷ lệ trích quỹ', () => {
  const html = renderToStaticMarkup(<RevenueFacts revenue={revenue} />);
  for (const text of ['Giao dịch', 'Chờ thanh toán', 'Hết hạn', '33.000 đ', 'Lượt tạo truyện AI',
    'Tổng lượt AI đã cấp', 'Bằng tổng các nguồn bên dưới', 'Lượt AI đã dùng', 'Gồm cả lượt cấp từ trước kỳ', 'Lượt đã cấp theo nguồn',
    'Chu kỳ gói tháng của phụ huynh', 'Phụ huynh mua Gói bổ sung',
    'Nhà sáng tạo mua thêm lượt (Gói nhà sáng tạo)', 'Hạn mức miễn phí hằng tháng của nhà sáng tạo',
    'Phụ huynh mua lại', '12,5%', '20%']) {
    expect(html).toContain(text);
  }
  expect(html).not.toContain('stat-card-gold');
  expect(html).not.toContain('Tổng doanh thu');
});

it('Sai số tiền lớn hơn 0 dùng tông vàng, totals thêm nhóm Tổng quan', () => {
  const html = renderToStaticMarkup(
    <RevenueFacts revenue={{ ...revenue, transactionsByStatus: { ...revenue.transactionsByStatus, mismatchAmount: 2 } }} totals />,
  );
  expect(html).toContain('stat-card-gold');
  expect(html).toContain('Tổng quan');
  expect(html).toContain('99.000 đ');
});

const accounts: UserAccountStatisticsDto = {
  periodStart: '2026-11-01', periodEnd: '2026-11-30', totalParentAccounts: 50, newAccounts: 4,
  activeAccounts: 30, lockedOrDisabledAccounts: 0, childProfiles: 77,
};

it('khối Tài khoản hiện hồ sơ bé và ẩn số hoạt động khi skipActive', () => {
  const html = renderToStaticMarkup(<AccountFacts accounts={accounts} skipActive />);
  expect(html).toContain('Hồ sơ bé');
  expect(html).toContain('77');
  expect(html).not.toContain('Đang hoạt động');
  expect(renderToStaticMarkup(<AccountFacts accounts={accounts} />)).toContain('Đang hoạt động');
});
