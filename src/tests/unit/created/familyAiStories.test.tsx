import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import { countStories, toCard } from '@/app/lib/storyView';
import type { StoryDto } from '@/app/types/story';

const api = vi.hoisted(() => ({ aiStories: vi.fn(), getOutline: vi.fn() }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 7 } }) }));
vi.mock('@/app/context/WorkspaceDataContext', () => ({ useWorkspaceData: () => ({ children: [{ id: 11, nickname: 'Na', age: 6 }, { id: 12, nickname: 'Bin', age: 9 }] }) }));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccessLookup: () => () => ({ state: 'Allowed' }), useAccessReady: () => true }));
vi.mock('@/app/hooks/usePageState', () => ({ usePageState: () => [1, () => {}] }));
vi.mock('@/app/hooks/useRealtimeActivity', () => ({ useRealtimeActivity: () => {} }));
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(), () => {}] }));
vi.mock('@/app/services/childProfileService', () => ({ childProfileService: { getContentCategoriesCached: async () => [] } }));
vi.mock('@/app/services/storyService', () => ({ storyService: { getStories: api.aiStories } }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { getOutline: api.getOutline } }));
vi.mock('@/app/services/parentAuthoringService', () => ({ parentAuthoringService: { mine: async () => ({ success: true, data: { items: [], hasNextPage: false } }) } }));
vi.mock('@/app/components/Select', () => ({ default: () => null }));
vi.mock('@/app/components/shell/AsidePane', () => ({ default: ({ children }: { children: ReactNode }) => children, AsideContext: { Provider: 'div' } }));
vi.mock('@/app/features/created/StoryDetailDock', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/app/features/kid/StoryHandoverButton', () => ({ default: () => <button>Cho bé đọc</button> }));
vi.mock('@/app/features/created/StoryShelves', () => ({
  default: ({ shelves }: { shelves: { id: string; title: string; items: { title: string; statusLabel: string }[] }[] }) =>
    shelves.map((s) => <p key={s.id}>{`[${s.title}] ${s.items.map((x) => `${x.title}: ${x.statusLabel}`).join(', ')}`}</p>),
}));
import CreatedStories from '@/app/features/created/CreatedStories';

const story = (over: Partial<StoryDto>) => ({
  id: 5, title: 'Cáo nhỏ', ageBand: '6-8', status: 'ContentReview', source: 'Ai', isPublished: false, authorUserId: 7,
  createdAt: '2026-12-05T00:00:00Z', familyChildProfileIds: [11, 12], deliveredChildCount: 0, ...over,
}) as StoryDto;

describe('Truyện AI chung cho nhóm bé ở Truyện của tôi', () => {
  let host: ReturnType<typeof createHost>;
  const go = vi.fn();
  const show = async (over: Partial<StoryDto> = {}) => {
    api.aiStories.mockResolvedValue({ success: true, data: { items: [story(over)], totalCount: 1 } });
    host = createHost(() => <CreatedStories go={go} onKid={() => {}} resumeStoryId={5} />);
    for (let i = 0; i < 4; i++) await host.settle();
  };
  beforeEach(() => { vi.clearAllMocks(); api.getOutline.mockResolvedValue({ success: true, data: { childProfileId: null } }); });
  afterEach(() => host?.unmount());

  it('hiện tên các bé trong nhóm', async () => {
    await show();
    expect(host.text()).toContain('Na, Bin');
    expect(host.text()).toContain('[Chờ bạn duyệt] Cáo nhỏ');
    expect(host.button('Mở để duyệt')).toBeDefined();
  });

  it('đã giao thì nằm ở Đã xong, chỉ còn nút mở để quản lý', async () => {
    await show({ deliveredChildCount: 2 });
    expect(host.text()).toContain('[Đã xong] Cáo nhỏ: Đã giao cho 2 bé');
    for (const name of ['Cho bé đọc', 'Xem trước', 'Thêm vào lộ trình', 'Chọn ảnh bìa', 'Sửa thông tin']) expect(host.button(name)).toBeUndefined();
    host.button('Mở để giao và quản lý')!.onClick();
    expect(go).toHaveBeenCalledWith('studio', { storyId: 5 });
  });

  it('truyện AI của một bé giữ nguyên các nút', async () => {
    api.getOutline.mockResolvedValue({ success: true, data: { childProfileId: 11 } });
    await show({ status: 'Ready', familyChildProfileIds: null });
    expect(host.text()).toContain('Na');
    for (const name of ['Cho bé đọc', 'Xem trước', 'Thêm vào lộ trình', 'Chọn ảnh bìa', 'Sửa thông tin']) expect(host.button(name)).toBeDefined();
  });

  it('thẻ và số đếm coi truyện đã giao là xong, không còn chờ duyệt', () => {
    expect(toCard(story({ deliveredChildCount: 1 }))).toMatchObject({ tone: 'ok', statusLabel: 'Đã giao cho 1 bé', deliveredCount: 1, fromAi: true });
    expect(toCard(story({}))).toMatchObject({ tone: 'wait', statusLabel: 'Chờ bạn duyệt' });
    const group = { status: 'ContentReview', isPublished: false, source: 'Ai', count: 2 };
    expect(countStories([group, { ...group, count: 3, delivered: true }])).toMatchObject({ total: 5, ai: 5, ok: 3, wait: 2, review: 2 });
  });
});
