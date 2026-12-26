import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminCreators } from '@/app/features/staff/AdminCreators';
import { auditActionLabel, auditEntityLabel } from '@/app/lib/auditLabels';
import type { AdminParentIncomeApplication } from '@/app/types/parentIncome';
import { createHost } from '../helpers/hookHost';

const api = vi.hoisted(() => ({
  query: '', setQuery: vi.fn(), creators: vi.fn(), confirm: vi.fn(), toast: vi.fn(), changed: vi.fn(),
  svc: { applications: vi.fn(), application: vi.fn(), approve: vi.fn(), reject: vi.fn(), suspend: vi.fn(), resume: vi.fn() },
}));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('../helpers/hookHost')).hooks }));
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(api.query), api.setQuery] }));
vi.mock('@/app/lib/motion', () => ({ useRiseIn: () => null }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: api.confirm }));
vi.mock('@/app/lib/toast', () => ({ showToast: api.toast }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccessLookup: () => () => ({ state: 'Allowed' }) }));
vi.mock('@/app/features/staff/CreatorApplicationsTab', () => ({ CreatorApplicationsTab: () => <p>đơn nhà sáng tạo</p> }));
vi.mock('@/app/features/staff/CreatorAccountsTab', () => ({ CreatorAccountsTab: () => null }));
vi.mock('@/app/features/staff/AdminCreatorPayouts', () => ({ AdminCreatorPayouts: () => null }));
vi.mock('@/app/services/adminCreatorService', () => ({ adminCreatorService: { applications: api.creators } }));
vi.mock('@/app/services/parentIncomeService', () => ({ parentIncomeAdminService: api.svc }));

const ok = <T,>(data: T) => ({ success: true, status: 200, message: '', data });
const app = (over: Partial<AdminParentIncomeApplication> = {}): AdminParentIncomeApplication => ({
  id: 3, applicantUserId: 10, applicantUsername: 'lan', applicantFullName: 'Lan', applicantEmail: 'lan@example.test', applicantStatus: 'Active',
  penName: 'Mẹ Sóc', introduction: 'Mình viết truyện cho con.', status: 'Pending', createdAt: '2027-01-02T03:00:00Z', reviewedAt: null,
  reviewedByName: null, rejectionReason: null, incomeStatus: 'None', incomeSince: null, suspendedReason: null, publishedStories: null,
  removedForViolationCount: null, ...over,
});
const page = (items: unknown[], totalCount = items.length) =>
  ok({ items, pageIndex: 1, pageSize: 20, totalCount, totalPages: 1, hasPreviousPage: false, hasNextPage: false });

let host: ReturnType<typeof createHost>;
const settle = async () => { for (let i = 0; i < 4; i++) await host.settle(); };
const click = async (name: string) => { host.button(name)!.onClick(); await settle(); };
const reason = (value: string) => {
  (host.find((type) => type === 'textarea')!.onChange as (e: unknown) => void)({ target: { value } }); host.render();
};
const open = async (over: Partial<AdminParentIncomeApplication> = {}) => {
  api.svc.applications.mockResolvedValue(page([app(over)]));
  api.svc.application.mockResolvedValue(ok(app({ ...over, publishedStories: [{ storyId: 70, title: 'Ếch con' }], removedForViolationCount: 1 })));
  host = createHost(() => <AdminCreators />);
  await settle();
  await click('Xem đơn của Lan');
};

beforeEach(() => {
  vi.clearAllMocks();
  api.query = 'kind=parents';
  api.creators.mockResolvedValue(page([], 4));
  api.svc.applications.mockResolvedValue(page([], 2));
  api.confirm.mockResolvedValue(true);
  vi.stubGlobal('window', { dispatchEvent: api.changed });
  for (const call of [api.svc.approve, api.svc.reject, api.svc.suspend, api.svc.resume]) call.mockResolvedValue(ok(app()));
});
afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

describe('chọn loại đơn', () => {
  it('mặc định là đơn nhà sáng tạo, địa chỉ không có kind', async () => {
    api.query = '';
    host = createHost(() => <AdminCreators />); await settle();
    expect(host.text()).toContain('đơn nhà sáng tạo');
    (host.find((_, p) => p['data-kind'] === 'parents')!.onClick as () => void)();
    expect(api.setQuery).toHaveBeenLastCalledWith({ kind: 'parents' });
    (host.find((_, p) => p['data-kind'] === 'creators')!.onClick as () => void)();
    expect(api.setQuery).toHaveBeenLastCalledWith({ kind: null });
  });

  it('kind=parents mở danh sách đơn phụ huynh; mỗi lựa chọn có số đơn chờ, tab có tổng', async () => {
    host = createHost(() => <AdminCreators />); await settle();
    expect(host.text()).not.toContain('đơn nhà sáng tạo');
    expect(host.text()).toContain('Không có đơn nào chờ duyệt.');
    for (const label of ['4 đơn nhà sáng tạo chờ duyệt', '2 đơn phụ huynh chờ duyệt', '6 đơn chờ duyệt'])
      expect(host.find((_, p) => p['aria-label'] === label), label).toBeDefined();
  });
});

describe('xử lý đơn', () => {
  it('đơn chờ: xem truyện, số vi phạm, duyệt sau khi xác nhận', async () => {
    await open();
    for (const text of ['Mẹ Sóc', 'Mình viết truyện cho con.', 'Ếch con', 'Truyện từng bị gỡ vì vi phạm: 1']) expect(host.text()).toContain(text);
    await click('Duyệt');
    expect(api.confirm).toHaveBeenCalledWith('Duyệt đơn của Lan? Lượt đọc từ lúc này được tính tiền từ quỹ tác giả.');
    expect(api.svc.approve).toHaveBeenCalledWith(3);
    expect(api.changed.mock.calls[0][0].type).toBe('admin-todo-changed');
    expect(host.button('Duyệt')).toBeUndefined();
  });

  it('không xác nhận thì không duyệt', async () => {
    api.confirm.mockResolvedValue(false);
    await open(); await click('Duyệt');
    expect(api.svc.approve).not.toHaveBeenCalled();
  });

  it('từ chối bắt buộc lý do', async () => {
    await open();
    // Bộ lọc danh sách cũng có nút "Từ chối"; lấy nút trong hộp thoại.
    (host.find((type, p) => type === 'button' && String(p.className).includes('btn-no'))!.onClick as () => void)(); await settle();
    expect(host.button('Gửi từ chối')!.disabled).toBe(true);
    reason(' Giới thiệu chưa rõ '); await click('Gửi từ chối');
    expect(api.svc.reject).toHaveBeenCalledWith(3, 'Giới thiệu chưa rõ');
  });

  it('đang nhận tiền: tạm dừng bắt buộc lý do', async () => {
    await open({ status: 'Approved', incomeStatus: 'Active', incomeSince: '2027-01-05T03:00:00Z' });
    expect(host.button('Duyệt')).toBeUndefined();
    await click('Tạm dừng thu nhập');
    expect(host.button('Xác nhận tạm dừng')!.disabled).toBe(true);
    reason('Lượt đọc bất thường'); await click('Xác nhận tạm dừng');
    expect(api.svc.suspend).toHaveBeenCalledWith(10, 'Lượt đọc bất thường');
  });

  it('đang tạm dừng: thấy lý do cũ và mở lại được', async () => {
    await open({ status: 'Approved', incomeStatus: 'Suspended', suspendedReason: 'Đang kiểm tra' });
    expect(host.text()).toContain('Đang kiểm tra');
    await click('Mở lại thu nhập');
    expect(api.svc.resume).toHaveBeenCalledWith(10);
  });

  it('đơn vừa được người khác xử lý: hiện câu của máy chủ và tải lại danh sách', async () => {
    await open();
    const loads = api.svc.applications.mock.calls.filter(([q]) => q.pageSize === 20).length;
    api.svc.approve.mockResolvedValue({ success: false, status: 409, message: 'Đơn này đã được xử lý.', data: null });
    await click('Duyệt');
    expect(api.toast).toHaveBeenCalledWith('Đơn này đã được xử lý.', 'err');
    expect(api.svc.applications.mock.calls.filter(([q]) => q.pageSize === 20).length).toBe(loads + 1);
  });

  it('không tải được chi tiết: không cho quyết định khi chưa thấy truyện', async () => {
    api.svc.applications.mockResolvedValue(page([app()]));
    api.svc.application.mockResolvedValue({ success: false, status: 500, message: 'Mất mạng', data: null });
    host = createHost(() => <AdminCreators />); await settle(); await click('Xem đơn của Lan');
    expect(host.text()).toContain('Mất mạng');
    expect(host.button('Duyệt')).toBeUndefined();
  });
});

it('nhật ký thao tác có nhãn tiếng Việt', () => {
  expect(['ParentIncomeApproved', 'ParentIncomeRejected', 'ParentIncomeSuspended', 'ParentIncomeResumed'].map((x) => auditActionLabel(x, 'ParentIncomeApplication'))).toEqual([
    'Duyệt phụ huynh nhận thu nhập', 'Từ chối đơn nhận thu nhập', 'Tạm dừng thu nhập của phụ huynh', 'Mở lại thu nhập của phụ huynh']);
  expect(auditEntityLabel('ParentIncomeApplication')).toBe('Đơn nhận thu nhập của phụ huynh');
});
