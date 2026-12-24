import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareStoryButton, { canShareStory } from '@/app/features/community-share/ShareStoryButton';
import { familyToCard, toCard, type StoryCard } from '@/app/lib/storyView';
import { createHost } from '../helpers/hookHost';
import { ok, share } from '../features/community-share/fixtures';

const mock = vi.hoisted(() => ({ list: vi.fn(), access: 'Enabled' }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('../helpers/hookHost')).hooks }));
vi.mock('@/app/services/parentCommunityService', () => ({ SHARE_EXISTS: '', parentCommunityService: { list: mock.list } }));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccessLookup: () => () => ({ state: mock.access }) }));

const ai = (status: string, isPublished = false) => toCard({ id: 5, title: 'A', description: '', genre: '', ageBand: 'Age_6_8', language: 'vi', source: 'AI', status, isPublished, createdAt: '' } as never);
const own = (selectedVersionId: number | null, status = 'Draft') => familyToCard({ storyId: 5, authorUserId: 1, title: 'A', description: '', language: 'vi', ageBand: '6-8', genre: '', createdAt: '', updatedAt: null, source: 'Manual', status, selectedVersionId });

let host: ReturnType<typeof createHost> | undefined;
const go = vi.fn();
const show = async (story: StoryCard) => { host = createHost(() => <ShareStoryButton story={story} go={go} />); await host.settle(); };
beforeEach(() => { vi.clearAllMocks(); mock.access = 'Enabled'; mock.list.mockResolvedValue(ok({ items: [], totalCount: 0 })); });
afterEach(() => { host?.unmount(); host = undefined; });

describe('nút chia sẻ', () => {
  it('chỉ có ở truyện AI đã xong hoặc truyện tự viết đã có nội dung', () => {
    expect(canShareStory(ai('Ready'))).toBe(true);
    // Cờ xuất bản của truyện gia đình không đưa truyện vào thư viện cộng đồng.
    expect(canShareStory(ai('Ready', true))).toBe(true);
    expect(canShareStory(own(3))).toBe(true);
    expect(canShareStory(own(null))).toBe(false);
    for (const status of ['Draft', 'ContentGenerating', 'MediaProcessing', 'Blocked', 'Rejected', 'Archived']) expect(canShareStory(ai(status)), status).toBe(false);
  });

  it('chưa chia sẻ thì mời chia sẻ', async () => {
    await show(ai('Ready'));
    expect(mock.list).toHaveBeenCalledWith(1, 1, 5);
    expect(host!.button('Chia sẻ lên cộng đồng')!.disabled).toBe(false);
  });

  it('đã có bản chia sẻ thì ghi trạng thái và mở thẳng bản đó', async () => {
    mock.list.mockResolvedValue(ok({ items: [share({ status: 'Ready', reviewStatus: 'Pending', openReviewItemId: 1 })], totalCount: 1 }));
    await show(ai('Ready'));
    host!.button('Bản chia sẻ: Chờ duyệt')!.onClick();
    expect(go).toHaveBeenCalledWith('community-share', { storyId: 70 });
  });

  it('không có quyền thì ẩn và không gọi API', async () => {
    mock.access = 'Hidden';
    await show(ai('Ready'));
    expect(host!.button('Chia sẻ lên cộng đồng')).toBeUndefined();
    expect(mock.list).not.toHaveBeenCalled();
  });
});
