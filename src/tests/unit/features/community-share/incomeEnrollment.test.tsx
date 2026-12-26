import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AddOnCard from '@/app/features/account/AddOnCard';
import ShareIncomeTab from '@/app/features/community-share/ShareIncomeTab';
import ShareReadingTab from '@/app/features/community-share/ShareReadingTab';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';
import { INCOME_TERMS, type ParentIncomeEnrollment } from '@/app/types/parentIncome';
import { createHost } from '../../helpers/hookHost';
import { fail, ok } from './fixtures';

const api = vi.hoisted(() => ({ enrollment: vi.fn(), submit: vi.fn() }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('../../helpers/hookHost')).hooks }));
vi.mock('@/app/services/parentIncomeService', () => ({ parentIncomeService: api }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock('@/app/components/stats/PeriodPicker', () => ({ default: () => null }));
vi.mock('@/app/features/staff/CreatorIncomeTab', () => ({ CreatorIncomeTab: () => null }));
vi.mock('@/app/features/staff/CreatorReadingTab', () => ({ CreatorReadingTab: () => null }));
vi.mock('@/app/features/staff/CreatorPayoutsTab', () => ({ CreatorPayoutsTab: () => <p>số dư của tôi</p> }));
vi.mock('@/app/features/account/PlanArt', () => ({ default: () => null }));

const RIGHTS = 'Tôi có quyền chia sẻ truyện, tranh và giọng đọc trong các truyện của mình';
const TERMS = 'Tôi đồng ý điều khoản nhận thu nhập';
const REGISTER = 'Đăng ký nhận thu nhập';
const INTRO = 'Mình viết truyện ngắn cho con mỗi tối.';
const base: ParentIncomeEnrollment = {
  status: 'None', canApply: true, blockedReason: null, penName: null, transitionEndsAt: null, earningSince: null,
  suspendedReason: null, termsVersion: '2026-12', showPayouts: false, latestApplication: null,
};
const application = (status: 'Pending' | 'Rejected' | 'Approved', rejectionReason: string | null = null) => ({
  id: 3, penName: 'Mẹ Sóc', introduction: INTRO, status, createdAt: '2027-01-02T03:00:00Z', reviewedAt: null, rejectionReason,
});

let host: ReturnType<typeof createHost>;
const show = async (enrollment: Partial<ParentIncomeEnrollment>, tab = <ShareIncomeTab />) => {
  api.enrollment.mockResolvedValue(ok({ ...base, ...enrollment }));
  host = createHost(() => tab);
  await host.settle(); await host.settle();
};
const write = (label: string, value: string) => {
  (host.find((_, p) => p['aria-label'] === label)!.onChange as (e: unknown) => void)({ target: { value } }); host.render();
};
const tick = (label: string) => { (host.input(label)!.onChange as unknown as (e: unknown) => void)({ target: { checked: true } }); host.render(); };
const openForm = (button = REGISTER) => { host.button(button)!.onClick(); host.render(); };
const send = async () => { host.button('Gửi đơn')!.onClick(); await host.settle(); await host.settle(); };

beforeEach(() => vi.clearAllMocks());
afterEach(() => host.unmount());

describe('thẻ nhận thu nhập', () => {
  it('chưa đăng ký và đủ điều kiện: mời đăng ký, không hỏi ngân hàng', async () => {
    await show({});
    expect(host.text()).toContain('Nhận thu nhập từ truyện của bạn');
    expect(host.text()).toContain('Truyện vẫn ở thư viện dù bạn không đăng ký.');
    expect(host.button(REGISTER)).toBeDefined();
    expect(host.text()).not.toContain('Nhận tiền');
    expect(host.text()).not.toContain('số dư của tôi');
  });

  it('chưa có truyện đăng: nói rõ điều kiện, không có nút', async () => {
    await show({ canApply: false, blockedReason: 'published_story_required' });
    expect(host.text()).toContain('Bạn cần ít nhất 1 truyện đang ở thư viện cộng đồng.');
    expect(host.button(REGISTER)).toBeUndefined();
  });

  it('đang chờ duyệt', async () => {
    await show({ status: 'Pending', canApply: false, latestApplication: application('Pending') });
    expect(host.text()).toContain('Đơn đang chờ quản trị viên duyệt. Lượt đọc chưa được tính tiền.');
    expect(host.button(REGISTER)).toBeUndefined();
  });

  it('đang chờ duyệt khi còn chuyển tiếp: nói ngày hết hạn theo giờ Việt Nam', async () => {
    await show({ status: 'Pending', canApply: false, transitionEndsAt: '2027-01-25T17:00:00Z', latestApplication: application('Pending') });
    expect(host.text()).toContain('Đơn đang chờ quản trị viên duyệt. Bạn vẫn được tính tiền đến hết 25/01/2027.');
    expect(host.text()).not.toContain('chưa được tính tiền');
  });

  it('còn chuyển tiếp, chưa nộp: nhắc hạn', async () => {
    await show({ transitionEndsAt: '2027-01-25T17:00:00Z', showPayouts: true });
    expect(host.text()).toContain('Bạn vẫn được tính tiền đến hết 25/01/2027. Hãy đăng ký trước ngày này.');
    expect(host.button(REGISTER)).toBeDefined();
    expect(host.text()).toContain('số dư của tôi');
  });

  it('đã duyệt', async () => {
    await show({ status: 'Approved', canApply: false, penName: 'Mẹ Sóc', earningSince: '2027-01-04T18:00:00Z', showPayouts: true });
    expect(host.text()).toContain('Bút danh: Mẹ Sóc');
    expect(host.text()).toContain('Được tính tiền từ 05/01/2027');
  });

  it('tạm dừng: có lý do và yên tâm về số dư', async () => {
    await show({ status: 'Suspended', canApply: false, suspendedReason: 'Lượt đọc bất thường', showPayouts: true });
    expect(host.text()).toContain('Lượt đọc bất thường');
    expect(host.text()).toContain('Số dư đã có vẫn được chi trả.');
    expect(host.button(REGISTER)).toBeUndefined();
  });

  it('không tải được trạng thái: có nút Thử lại và không che số dư', async () => {
    api.enrollment.mockResolvedValue(fail(500, 'Mất mạng'));
    host = createHost(() => <ShareIncomeTab />);
    await host.settle(); await host.settle();
    expect(host.text()).toContain('Mất mạng');
    expect(host.text()).toContain('số dư của tôi');
    api.enrollment.mockResolvedValue(ok(base));
    host.button('Thử lại')!.onClick(); await host.settle(); await host.settle();
    expect(host.text()).not.toContain('Mất mạng');
    expect(host.button(REGISTER)).toBeDefined();
  });
});

describe('đơn đăng ký', () => {
  it('khóa nút gửi tới khi điền đủ, cho xem trước tên tác giả và đủ điều khoản', async () => {
    await show({}); openForm();
    expect(host.text()).toContain('Bút danh hiện công khai trong thư viện.');
    for (const item of INCOME_TERMS.items) expect(host.text()).toContain(item);
    const disabled = () => host.button('Gửi đơn')!.disabled;
    expect(disabled()).toBe(true);
    write('Bút danh', 'Mẹ Sóc'); expect(host.text()).toContain('Tác giả: Mẹ Sóc');
    write('Giới thiệu bản thân', 'Ngắn quá'); tick(RIGHTS); tick(TERMS);
    expect(disabled()).toBe(true);
    write('Giới thiệu bản thân', INTRO);
    expect(disabled()).toBe(false);
    write('Bút danh', ' ');
    expect(disabled()).toBe(true);
  });

  it('gửi xong hiện trạng thái chờ duyệt', async () => {
    await show({}); openForm();
    write('Bút danh', ' Mẹ Sóc '); write('Giới thiệu bản thân', INTRO); tick(RIGHTS); tick(TERMS);
    api.submit.mockResolvedValue(ok({ ...base, status: 'Pending', canApply: false, latestApplication: application('Pending') }));
    await send();
    expect(api.submit).toHaveBeenCalledWith({ penName: 'Mẹ Sóc', introduction: INTRO, rightsConfirmed: true, termsVersion: '2026-12', termsAccepted: true });
    expect(host.text()).toContain('Đơn đang chờ quản trị viên duyệt.');
    expect(host.button('Gửi đơn')).toBeUndefined();
  });

  it('bị từ chối: thấy lý do, gửi lại điền sẵn đơn cũ nhưng phải xác nhận lại', async () => {
    await show({ status: 'Rejected', latestApplication: application('Rejected', 'Giới thiệu chưa rõ') });
    expect(host.text()).toContain('Giới thiệu chưa rõ');
    openForm('Sửa và gửi lại');
    expect(host.find((_, p) => p['aria-label'] === 'Bút danh')!.value).toBe('Mẹ Sóc');
    expect(host.find((_, p) => p['aria-label'] === 'Giới thiệu bản thân')!.value).toBe(INTRO);
    expect(host.button('Gửi đơn')!.disabled).toBe(true);
  });

  it('gửi lỗi: hiện câu của máy chủ trong hộp thoại và giữ nội dung', async () => {
    await show({}); openForm();
    write('Bút danh', 'Mẹ Sóc'); write('Giới thiệu bản thân', INTRO); tick(RIGHTS); tick(TERMS);
    api.submit.mockResolvedValue(fail(409, 'Bút danh này đã có người dùng.'));
    await send();
    expect(host.text()).toContain('Bút danh này đã có người dùng.');
    expect(host.find((_, p) => p['aria-label'] === 'Bút danh')!.value).toBe('Mẹ Sóc');
    expect(host.button('Gửi đơn')!.disabled).toBe(false);
  });
});

describe('nơi khác nhắc về việc duyệt nhận thu nhập', () => {
  const NOTE = 'Lượt đọc hợp lệ chỉ được đếm khi bạn đã được duyệt nhận thu nhập.';

  it('tab Lượt đọc giải thích khi chưa được tính tiền', async () => {
    await show({}, <ShareReadingTab />);
    expect(host.text()).toContain(NOTE);
  });

  it.each([{ status: 'Approved' as const }, { transitionEndsAt: '2027-01-25T17:00:00Z' }])('tab Lượt đọc không giải thích khi đang được tính tiền', async (state) => {
    await show(state, <ShareReadingTab />);
    expect(host.text()).not.toContain(NOTE);
  });

  it('mua thêm lượt gửi duyệt không giúp được duyệt', () => {
    const plan = { id: 9, name: 'Thêm lượt gửi duyệt', priceVnd: 5000, submitCredits: 1, submitCreditsValidDays: 60, maxQuantity: 50, planType: 'AddOn' } as unknown as SubscriptionPlanDto;
    host = createHost(() => <AddOnCard plan={plan} reason={null} busy={false} label="Mua" onBuy={() => {}} />);
    expect(host.text()).toContain('Mua thêm lượt không giúp truyện hoặc đơn nhận thu nhập được duyệt.');
  });
});
