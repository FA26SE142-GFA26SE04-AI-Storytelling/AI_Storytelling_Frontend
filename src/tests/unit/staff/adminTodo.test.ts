import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  applications: vi.fn(),
  parentIncome: vi.fn(),
  transactions: vi.fn(),
  reconciliation: vi.fn(),
  payoutsDue: vi.fn(),
  staff: vi.fn(),
  badges: vi.fn(),
}));

vi.mock('@/app/services/adminCreatorService', () => ({ adminCreatorService: { applications: api.applications } }));
vi.mock('@/app/services/parentIncomeService', () => ({ parentIncomeAdminService: { applications: api.parentIncome } }));
vi.mock('@/app/services/paymentService', () => ({ adminPaymentService: { transactions: api.transactions, reconciliation: api.reconciliation } }));
vi.mock('@/app/services/creatorAdminService', () => ({ creatorAdminService: { payoutsDue: api.payoutsDue } }));
vi.mock('@/app/services/staffService', () => ({ staffService: { staff: api.staff } }));
vi.mock('@/app/services/badgeService', () => ({ adminBadgeService: { list: api.badges } }));

import { adminNavBadges, loadAdminTodo, resetAdminTodoCache } from '@/app/features/staff/adminTodo';

const ok = <T,>(data: T) => Promise.resolve({ success: true, message: '', data });
const fail = () => Promise.resolve({ success: false, message: 'Lỗi', data: null });
const paged = (totalCount: number) => ok({ items: [], pageIndex: 1, pageSize: 1, totalCount, totalPages: 1, hasPreviousPage: false, hasNextPage: false });

describe('adminTodo', () => {
  beforeEach(() => {
    resetAdminTodoCache();
    vi.clearAllMocks();
    api.applications.mockImplementation(() => paged(4));
    api.parentIncome.mockImplementation(() => paged(7));
    api.transactions.mockImplementation(() => paged(2));
    api.reconciliation.mockImplementation(() => paged(5));
    api.payoutsDue.mockImplementation(() => ok([
      { creatorUserId: 1, hasPayoutAccount: true }, { creatorUserId: 2, hasPayoutAccount: true },
      { creatorUserId: 3, hasPayoutAccount: true },
    ]));
    api.staff.mockImplementation(() => ok([{ status: 'invited' }, { status: 'active' }, { status: 'deactivated' }]));
    api.badges.mockImplementation(() => paged(6));
  });

  it('counts pending work from the existing admin endpoints', async () => {
    await expect(loadAdminTodo()).resolves.toEqual({
      pendingApplications: 4, pendingParentIncome: 7, mismatchedPayments: 2, openReconciliations: 5, payoutsDue: 3, pendingInvites: 1, pendingBadges: 6,
    });
    expect(api.badges).toHaveBeenCalledWith({ status: 'PendingApproval', pageIndex: 1, pageSize: 1 });
    expect(api.applications).toHaveBeenCalledWith({ status: 'Pending', pageSize: 1 });
    expect(api.transactions).toHaveBeenCalledWith({ pageIndex: 1, pageSize: 1, status: 'MismatchAmount' });
    expect(api.reconciliation).toHaveBeenCalledWith('Open', 1);
  });

  it('counts only payouts that can be paid now, not creators still missing payout details', async () => {
    api.payoutsDue.mockImplementation(() => ok([
      { creatorUserId: 1, hasPayoutAccount: true }, { creatorUserId: 2, hasPayoutAccount: false },
      { creatorUserId: 3, hasPayoutAccount: true },
    ]));
    expect((await loadAdminTodo()).payoutsDue).toBe(2);
  });

  it('marks only the failed item as unknown', async () => {
    api.payoutsDue.mockImplementation(fail);
    api.staff.mockImplementation(() => Promise.reject(new Error('network')));
    const todo = await loadAdminTodo();
    expect(todo.payoutsDue).toBeNull();
    expect(todo.pendingInvites).toBeNull();
    expect(todo.pendingApplications).toBe(4);
  });

  it('does not call endpoints the account has no permission for', async () => {
    const todo = await loadAdminTodo(1000, (code) => code === 'payment.manage');
    expect(todo).toEqual({ pendingApplications: null, pendingParentIncome: null, mismatchedPayments: 2, openReconciliations: 5, payoutsDue: null, pendingInvites: null, pendingBadges: null });
    expect(api.badges).not.toHaveBeenCalled();
    expect(api.applications).not.toHaveBeenCalled();
    expect(api.parentIncome).not.toHaveBeenCalled();
    expect(api.payoutsDue).not.toHaveBeenCalled();
    expect(api.staff).not.toHaveBeenCalled();
    // Đổi quyền thì tải lại ngay, không dùng lại lượt gọi cũ.
    await loadAdminTodo(1500);
    expect(api.staff).toHaveBeenCalledTimes(1);
  });

  it('shares one round of calls between sidebar and overview', async () => {
    await Promise.all([loadAdminTodo(1000), loadAdminTodo(2000)]);
    expect(api.applications).toHaveBeenCalledTimes(1);
    await loadAdminTodo(10_000);
    expect(api.applications).toHaveBeenCalledTimes(2);
  });

  it('groups badges by the page that handles the work and hides zero counts', () => {
    expect(adminNavBadges({ pendingApplications: 4, pendingParentIncome: 0, mismatchedPayments: 2, openReconciliations: null, payoutsDue: 3, pendingInvites: 0, pendingBadges: 0 }))
      .toEqual({ creators: 7, payments: 2 });
    // Huy hiệu chờ duyệt đếm trên mục "Duyệt huy hiệu".
    expect(adminNavBadges({ pendingApplications: 0, pendingParentIncome: 0, mismatchedPayments: 0, openReconciliations: 0, payoutsDue: 0, pendingInvites: 0, pendingBadges: 3 }))
      .toEqual({ badges: 3 });
    expect(adminNavBadges({ pendingApplications: 1, pendingParentIncome: 2, mismatchedPayments: 0, openReconciliations: 0, payoutsDue: 3, pendingInvites: 0, pendingBadges: 0 }))
      .toEqual({ creators: 6 });
    expect(adminNavBadges(null)).toEqual({});
  });
});
