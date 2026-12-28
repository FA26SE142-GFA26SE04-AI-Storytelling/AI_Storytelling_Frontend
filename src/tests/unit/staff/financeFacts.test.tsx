import { Children, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AccountFacts, AiCreditFacts } from '@/app/features/staff/admin-statistics/FinanceFacts';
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

it('khối lượt AI hiện số đã cấp, đã dùng và nguồn, không lặp số của tab Doanh thu', () => {
  const html = renderToStaticMarkup(<AiCreditFacts revenue={revenue} />);
  for (const text of ['Lượt tạo truyện AI', 'Tổng lượt AI đã cấp', 'Bằng tổng các nguồn bên dưới', 'Lượt AI đã dùng',
    'Gồm cả lượt cấp từ trước kỳ', 'Lượt đã cấp theo nguồn', 'Chu kỳ gói tháng', 'Mua Gói bổ sung',
    'Nhà sáng tạo mua thêm lượt (Gói nhà sáng tạo)', 'Hạn mức miễn phí hằng tháng của nhà sáng tạo',
    'Không áp dụng bộ lọc phạm vi.']) {
    expect(html).toContain(text);
  }
  for (const text of ['Giao dịch', 'Admin đánh dấu tay', 'Phụ huynh mua lại', 'Trích quỹ Gói Đọc']) {
    expect(html).not.toContain(text);
  }
});

type FactProps = { children?: ReactNode; label?: string; detail?: { onOpen: () => void } };
const facts = (node: ReactNode): FactProps[] => Children.toArray(node).flatMap((child) =>
  isValidElement<FactProps>(child) ? [child.props, ...facts(child.props.children)] : []);

const accounts: UserAccountStatisticsDto = {
  periodStart: '2026-11-01', periodEnd: '2026-11-30', totalParentAccounts: 50, newAccounts: 4,
  activeAccounts: 30, lockedOrDisabledAccounts: 0, childProfiles: 77,
};

it('khối Tài khoản không lặp số đăng ký mới và số hoạt động đã có ở trên trang', () => {
  const html = renderToStaticMarkup(<AccountFacts accounts={accounts} />);
  for (const text of ['Tổng phụ huynh', 'Bị khoá', 'Hồ sơ bé', '77']) expect(html).toContain(text);
  expect(html).not.toContain('Đăng ký mới');
  expect(html).not.toContain('Đang hoạt động');
});

it('bấm số ở khối Tài khoản thì mở trang Tài khoản phụ huynh; Bị khoá và Hồ sơ bé mở sẵn bộ lọc', () => {
  const go = vi.fn();
  const open = (label: string) => facts(AccountFacts({ accounts, go })).find((props) => props.label === label)!.detail!.onOpen();
  open('Tổng phụ huynh');
  expect(go).toHaveBeenLastCalledWith('parents');
  open('Bị khoá');
  expect(go).toHaveBeenLastCalledWith('parents', null, { status: 'Suspended' });
  open('Hồ sơ bé');
  expect(go).toHaveBeenLastCalledWith('parents', null, { children: 'yes' });
  expect(renderToStaticMarkup(<AccountFacts accounts={accounts} />)).not.toContain('<button');
});
