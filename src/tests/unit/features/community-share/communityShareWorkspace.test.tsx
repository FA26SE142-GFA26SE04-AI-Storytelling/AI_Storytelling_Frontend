import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareList from '@/app/features/community-share/ShareList';
import RemovalDialog from '@/app/features/community-share/RemovalDialog';
import { WORKSPACES } from '@/app/components/shell/nav';
import { takesStoryId } from '@/app/lib/workspaceLocation';
import { createHost } from '../../helpers/hookHost';
import { ok, share } from './fixtures';

const api = vi.hoisted(() => ({ list: vi.fn(), quota: vi.fn(), withdraw: vi.fn(), remove: vi.fn() }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('../../helpers/hookHost')).hooks }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock('@/app/components/brand/Frog', () => ({ default: () => null }));
vi.mock('@/app/hooks/useRealtimeActivity', () => ({ useRealtimeActivity: () => {} }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: async () => true }));
vi.mock('@/app/services/parentCommunityService', () => ({ parentCommunityService: { list: api.list, quota: api.quota } }));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorPublicationService: { withdraw: api.withdraw, remove: api.remove } }));

let host: ReturnType<typeof createHost>;
const onOpen = vi.fn();
const show = async (over: Parameters<typeof share>[0]) => {
  api.list.mockResolvedValue(ok({ items: [share(over)], totalCount: 1 }));
  host = createHost(() => <ShareList onOpen={onOpen} onPick={() => {}} />);
  await host.settle(); await host.settle();
};
beforeEach(() => { vi.clearAllMocks(); api.quota.mockResolvedValue(ok({ monthlyAllowance: 2, remaining: 2, resetsAt: '' })); });
afterEach(() => host.unmount());

describe('danh sách chia sẻ', () => {
  it('chờ duyệt: hiện hạn mức và rút lại đúng yêu cầu', async () => {
    await show({ status: 'Ready', reviewStatus: 'Pending', openReviewItemId: 9 });
    expect(host.text()).toContain('Còn 2 lượt gửi duyệt tháng này');
    expect(host.text()).toContain('Chờ duyệt');
    api.withdraw.mockResolvedValue(ok(null));
    host.button('Rút lại')!.onClick();
    await host.settle();
    expect(api.withdraw).toHaveBeenCalledWith(9);
  });

  it('cần sửa: có nút Sửa và lý do', async () => {
    await show({ status: 'Ready', reviewStatus: 'ChangesRequested', lastDecisionReason: 'Đoạn 2 hơi đáng sợ' });
    expect(host.text()).toContain('Đoạn 2 hơi đáng sợ');
    host.button('Sửa')!.onClick();
    expect(onOpen).toHaveBeenCalledWith(70);
  });

  it('đã đăng: có Xin gỡ, không có thùng rác', async () => {
    await show({ status: 'Ready', reviewStatus: 'Approved', isPublished: true });
    expect(host.button('Xin gỡ')).toBeDefined();
    expect(host.button('Chuyển vào thùng rác')).toBeUndefined();
  });

  it('đã xin gỡ: báo đang chờ gỡ, không cho xin lần nữa', async () => {
    await show({ status: 'Ready', reviewStatus: 'Approved', isPublished: true, removalPending: true });
    expect(host.text()).toContain('Đã đăng, chờ gỡ');
    expect(host.button('Xin gỡ')).toBeUndefined();
    expect(host.button('Xem')).toBeDefined();
  });

  it('đã gỡ theo yêu cầu: không báo sẵn sàng gửi duyệt, có Sửa và thùng rác', async () => {
    await show({ status: 'Ready', reviewStatus: 'Approved', isPublished: false });
    expect(host.text()).toContain('Đã gỡ khỏi thư viện');
    expect(host.button('Gửi duyệt')).toBeUndefined();
    expect(host.button('Sửa')).toBeDefined();
    expect(host.button('Chuyển vào thùng rác')).toBeDefined();
  });

  it('bị khóa: không có thao tác sửa', async () => {
    await show({ status: 'Archived', isLocked: true, lastDecisionReason: 'Vi phạm' });
    for (const name of ['Sửa', 'Xem', 'Tiếp tục', 'Gửi duyệt', 'Xin gỡ']) expect(host.button(name)).toBeUndefined();
  });
});

it('xin gỡ bắt buộc có lý do', async () => {
  api.remove.mockResolvedValue(ok(null));
  host = createHost(() => <RemovalDialog storyId={70} onClose={() => {}} onSent={() => {}} />);
  expect(host.button('Gửi yêu cầu')!.disabled).toBe(true);
  (host.find((t) => t === 'textarea')!.onChange as (e: unknown) => void)({ target: { value: ' Đổi ý ' } });
  host.render();
  host.button('Gửi yêu cầu')!.onClick();
  expect(api.remove).toHaveBeenCalledWith(70, 'Đổi ý');
});

it('mục menu nằm ngay sau Truyện của tôi và cần quyền chia sẻ', () => {
  const at = WORKSPACES.findIndex((w) => w.id === 'community-share');
  expect(WORKSPACES[at - 1].id).toBe('created');
  expect(WORKSPACES[at]).toMatchObject({ label: 'Chia sẻ cộng đồng', needs: 'parent.community.publish' });
  expect(takesStoryId('community-share')).toBe(true);
});
