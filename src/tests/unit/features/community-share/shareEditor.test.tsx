import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareEditor from '@/app/features/community-share/ShareEditor';
import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { CreatorDraft } from '@/app/types/creator';
import { createHost } from '../../helpers/hookHost';
import { draft, fail, ok, publication, version } from './fixtures';

const api = vi.hoisted(() => ({
  get: vi.fn(), version: vi.fn(), save: vi.fn(), status: vi.fn(), check: vi.fn(), confirmManual: vi.fn(), withdraw: vi.fn(),
  personalInfo: vi.fn(), quota: vi.fn(), suggestions: vi.fn(),
}));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('../../helpers/hookHost')).hooks }));
vi.mock('@/app/hooks/useRealtimeActivity', () => ({ useRealtimeActivity: () => {} }));
vi.mock('@/app/lib/leaveGuard', () => ({ useUnsavedGuard: () => {} }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: async () => true }));
vi.mock('@/app/services/paymentService', () => ({ notifyCreatorQuotaChanged: () => {} }));
vi.mock('@/app/features/studio/NarrationModePicker', () => ({ default: () => null, narrationModeField: () => ({}) }));
vi.mock('@/app/features/staff/CreatorManualMedia', () => ({ default: () => <p>bước media</p> }));
vi.mock('@/app/features/community-share/ShareSubmitStep', () => ({ default: () => <p>bước gửi</p> }));
vi.mock('@/app/services/creatorService', () => ({ newOperationId: () => 'op', creatorService: { get: api.get, version: api.version, save: api.save, versions: vi.fn() } }));
vi.mock('@/app/services/parentCommunityService', () => ({ parentCommunityService: { personalInfo: api.personalInfo, quota: api.quota } }));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorPublicationService: { status: api.status, check: api.check, confirmManual: api.confirmManual, withdraw: api.withdraw, suggestions: api.suggestions } }));

const cr = <T,>(data: T) => ({ ok: true, status: 200, message: '', data });
let host: ReturnType<typeof createHost>;
const onBack = vi.fn();
const open = async (d: Partial<CreatorDraft>, p: Partial<CreatorPublicationStatus> = {}) => {
  api.get.mockResolvedValue(cr(draft(d)));
  api.status.mockResolvedValue(ok(publication(p)));
  host = createHost(() => <ShareEditor storyId={70} onBack={onBack} />);
  for (let i = 0; i < 4; i++) await host.settle();
};
beforeEach(() => {
  vi.clearAllMocks();
  api.version.mockResolvedValue(cr(version()));
  api.personalInfo.mockResolvedValue(ok({ storyVersionId: 700, hasContactInfo: false, warnings: [] }));
  api.quota.mockResolvedValue(ok({ monthlyAllowance: 2, remaining: 2, resetsAt: '' }));
});
afterEach(() => host.unmount());

describe('ShareEditor', () => {
  it.each([['MediaProcessing', 'bước media'], ['MediaReview', 'bước media'], ['Ready', 'bước gửi']])('%s mở %s', async (status, text) => {
    await open({ status });
    expect(host.text()).toContain(text);
  });

  it('bản nháp mở bước nội dung, báo tốn lượt AI và không có phần chỉ dành cho nhà sáng tạo', async () => {
    await open({ status: 'Draft' });
    expect(host.find((t, p) => t === 'textarea' && p.value === 'Hôm nay Bống đi chơi.')).toBeDefined();
    expect(host.text()).toContain('Tạo tranh và giọng đọc dùng 1 lượt AI của bạn.');
    expect(host.text()).not.toMatch(/Creator|học liệu|nhà sáng tạo|Mua lượt|Gợi ý/i);
  });

  it('chỉ ra tên riêng đúng chỗ; có số điện thoại thì không kiểm tra, không chốt được', async () => {
    api.personalInfo.mockResolvedValue(ok({ storyVersionId: 700, hasContactInfo: true, warnings: [{ field: 'content', start: 8, length: 4, text: 'Bống' }] }));
    await open({ status: 'Draft' });
    expect(host.find((t, p) => t === 'mark' && p.children === 'Bống')).toBeDefined();
    expect(host.text()).toContain('Hãy bỏ thông tin này trước khi chia sẻ công khai.');
    expect(host.button('Kiểm tra')!.disabled).toBe(true);
  });

  it('hết lượt AI: hiện lời backend và giữ nguyên nội dung', async () => {
    api.check.mockResolvedValue(ok({ storyVersionId: 700, status: 'Safe', findings: [], waitingForModeration: false }));
    api.confirmManual.mockResolvedValue(fail(409, 'Bạn đã hết lượt tạo truyện AI.'));
    await open({ status: 'Draft' });
    host.button('Kiểm tra')!.onClick(); await host.settle();
    const confirm = host.find((t, p) => t === 'button' && p.className === 'btn btn-p' && JSON.stringify(p.children)?.includes('Chốt'));
    (confirm!.onClick as () => void)(); await host.settle(); await host.settle();
    expect(api.confirmManual).toHaveBeenCalledTimes(1);
    expect(host.text()).toContain('Bạn đã hết lượt tạo truyện AI.');
    expect(host.find((t, p) => t === 'textarea' && p.value === 'Hôm nay Bống đi chơi.')).toBeDefined();
  });

  it('sửa chữ thì phải lưu trước khi kiểm tra; lưu đúng bản đang sửa', async () => {
    await open({ status: 'Draft' });
    expect(host.button('Lưu nội dung')).toBeUndefined();
    (host.find((t) => t === 'textarea')!.onChange as (e: unknown) => void)({ target: { value: 'Nội dung mới' } });
    host.render();
    expect(host.button('Kiểm tra')!.disabled).toBe(true);
    api.save.mockResolvedValue(cr({ story: draft(), version: version({ versionId: 701, content: 'Nội dung mới' }) }));
    host.button('Lưu nội dung')!.onClick(); await host.settle();
    expect(api.save).toHaveBeenCalledWith(70, 'op', 'r1', 700, expect.objectContaining({ content: 'Nội dung mới' }));
  });

  it('đang chờ duyệt: chỉ xem, có Rút lại', async () => {
    await open({ status: 'Ready' }, { reviewStatus: 'Pending', openItemId: 9, openItemType: 'PublicStoryReview', openItemStatus: 'Pending' });
    expect(host.text()).not.toContain('bước gửi');
    api.withdraw.mockResolvedValue(ok(null));
    host.button('Rút lại')!.onClick(); await host.settle();
    expect(api.withdraw).toHaveBeenCalledWith(9);
  });

  it('kiểm duyệt viên đã nhận thì không còn Rút lại', async () => {
    await open({ status: 'Ready' }, { reviewStatus: 'Pending', openItemId: 9, openItemType: 'PublicStoryReview', openItemStatus: 'Claimed' });
    expect(host.button('Rút lại')).toBeUndefined();
  });

  it('bị yêu cầu sửa: hiện lý do, cho tạo bản sửa theo quyền của backend', async () => {
    await open({ status: 'Ready' }, { reviewStatus: 'ChangesRequested', latestDecisionReason: 'Đoạn 2 đáng sợ', latestDecisionStatus: 'ChangesRequested', allowedActions: { canCreateRevision: true } });
    expect(host.text()).toContain('Đoạn 2 đáng sợ');
    expect(host.button('Sửa truyện')).toBeDefined();
    expect(host.text()).not.toContain('bước gửi');
  });

  it('đang công khai mà được phép sửa thì báo truyện sẽ rời thư viện', async () => {
    await open({ status: 'Ready' }, { isPublished: true, reviewStatus: 'ChangesRequested', allowedActions: { canCreateRevision: true } });
    expect(host.text()).toContain('Truyện sẽ rời thư viện cho đến khi bản mới được duyệt.');
    expect(host.button('Xin gỡ')).toBeDefined();
  });

  it('mã truyện lạ thì báo và cho quay về danh sách', async () => {
    api.status.mockResolvedValue(fail(404));
    api.get.mockResolvedValue({ ok: false, status: 404, message: '', data: null });
    host = createHost(() => <ShareEditor storyId={1} onBack={onBack} />);
    await host.settle(); await host.settle();
    expect(host.text()).toContain('Không tìm thấy bản chia sẻ này.');
    host.button('Danh sách chia sẻ')!.onClick(); await host.settle();
    expect(onBack).toHaveBeenCalled();
  });
});
