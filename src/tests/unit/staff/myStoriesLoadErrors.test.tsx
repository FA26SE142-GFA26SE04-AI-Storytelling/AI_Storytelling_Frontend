import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

const env = vi.hoisted(() => ({ tab: '', user: { id: 7 }, realtime: () => {} }));
const api = vi.hoisted(() => ({ list: vi.fn(), trash: vi.fn(), status: vi.fn(), aiStories: vi.fn(), mine: vi.fn(), parentTrash: vi.fn() }));

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: env.user }) }));
vi.mock('@/app/context/WorkspaceDataContext', () => ({ useWorkspaceData: () => ({ children: [] }) }));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccessLookup: () => () => ({ state: 'Hidden' }), useAccessReady: () => true }));
vi.mock('@/app/hooks/usePageState', () => ({ usePageState: () => [1, () => {}] }));
vi.mock('@/app/hooks/useRealtimeActivity', () => ({ useRealtimeActivity: (_: string[], fn: () => void) => { env.realtime = fn; } }));
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(env.tab ? { tab: env.tab } : {}), () => {}] }));
vi.mock('@/app/services/childProfileService', () => ({ childProfileService: { getContentCategoriesCached: async () => [] } }));
vi.mock('@/app/services/creatorService', () => ({
  creatorService: { list: api.list, listTrash: api.trash, creatorPublishedStories: async () => ({ success: false, data: null }) },
}));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorPublicationService: { status: api.status } }));
vi.mock('@/app/services/storyRatingService', () => ({ storyRatingService: { listForCreator: async () => ({ success: false }) } }));
vi.mock('@/app/services/storyService', () => ({ storyService: { getStories: api.aiStories } }));
vi.mock('@/app/services/parentAuthoringService', () => ({ parentAuthoringService: { mine: api.mine, trash: api.parentTrash } }));
vi.mock('@/app/components/Select', () => ({ default: () => null }));
vi.mock('@/app/components/shell/AsidePane', () => ({ default: ({ children }: { children: ReactNode }) => children, AsideContext: { Provider: 'div' } }));
vi.mock('@/app/features/created/StoryDetailDock', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/app/features/created/StoryShelves', () => ({
  default: ({ shelves }: { shelves: { id: string; title: string; items: { title: string }[] }[] }) =>
    shelves.map((s) => <p key={s.id}>{`[${s.title}] ${s.items.map((x) => x.title).join(', ')}`}</p>),
}));
vi.mock('@/app/features/review/StoryHistory', () => ({ default: () => null }));

import { CreatorMyStories } from '@/app/features/staff/CreatorMyStories';
import CreatedStories from '@/app/features/created/CreatedStories';

const page = (items: unknown[]) => ({ ok: true, success: true, status: 200, message: '', data: { items, hasNextPage: false, totalCount: items.length } });
const offline = { ok: false, success: false, status: 0, message: 'Không kết nối được máy chủ. Nội dung đang sửa vẫn còn; bấm thử lại.', data: null };
const story = (over: object) => ({
  storyId: 1, authorUserId: 7, title: 'Đàn Kiến Và Chiếc Cầu Lá', source: 'Manual', status: 'Draft', ageBand: '9-10', age: 9, genre: 'Ngụ ngôn',
  experienceMode: 'reading', selectedVersionId: 11, lastVersionNo: 1, isPublished: false, reviewStatus: 'None', createdAt: '2026-12-05T00:00:00Z', ...over,
});
const trashed = { storyId: 5, title: 'Mầm Xanh', source: 'Manual', lastVersionNo: 1, trashedAt: '2026-12-19T00:00:00Z', restoreDeadlineAt: '2099-01-01T00:00:00Z', canRestore: true, trashKind: 'Draft' };
const RETRY = 'Hãy kiểm tra mạng rồi bấm Thử lại.';

let host: ReturnType<typeof createHost>;
const settle = async () => { for (let i = 0; i < 4; i++) await host.settle(); };
const creator = async (target?: number) => { host = createHost(() => <CreatorMyStories go={() => {}} target={target as never} focusTick={0 as never} />); await settle(); };
const parent = async () => { host = createHost(() => <CreatedStories go={() => {}} onKid={() => {}} />); await settle(); };
const search = async (value: string) => { host.input('Tìm theo tên truyện')!.onChange({ target: { value } }); await settle(); };

beforeEach(() => {
  env.tab = '';
  api.list.mockReset().mockResolvedValue(page([story({})]));
  api.trash.mockReset().mockResolvedValue(page([trashed]));
  api.status.mockReset().mockResolvedValue({ success: false, status: 500, message: 'Không tải được trạng thái phát hành.', data: null });
  api.aiStories.mockReset().mockResolvedValue(page([]));
  api.mine.mockReset().mockResolvedValue(page([story({})]));
  api.parentTrash.mockReset().mockResolvedValue(page([trashed]));
  vi.stubGlobal('window', { setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {}, removeEventListener: () => {}, location: { search: '', pathname: '/' } });
});
afterEach(() => { host?.unmount(); vi.unstubAllGlobals(); });

describe.each([
  { name: 'Creator', open: () => creator(), list: api.list, trash: api.trash },
  { name: 'phụ huynh', open: parent, list: api.mine, trash: api.parentTrash },
])('Truyện của tôi ($name): tải lỗi', ({ open, list, trash }) => {
  it('lần đầu lỗi: báo lỗi và Thử lại, không ghi là chưa tạo truyện', async () => {
    list.mockResolvedValueOnce(offline);
    await open();
    expect(host.text()).toContain('Chưa tải được truyện của bạn');
    expect(host.text()).toContain(RETRY);
    expect(host.text()).not.toContain('Bạn chưa tạo truyện nào');
    host.button('Thử lại')!.onClick();
    await settle();
    expect(host.text()).toContain('Đàn Kiến');
    expect(host.text()).not.toContain(RETRY);
  });

  it('tải ngầm lỗi: giữ danh sách đang có', async () => {
    await open();
    list.mockResolvedValueOnce(offline);
    env.realtime();
    await settle();
    expect(host.text()).toContain('Đàn Kiến');
    expect(host.text()).toContain('có thể chưa phải mới nhất');
    host.button('Thử lại')!.onClick();
    await settle();
    expect(host.text()).not.toContain('có thể chưa phải mới nhất');
  });

  it('thùng rác lỗi: không ghi là đang trống', async () => {
    env.tab = 'trash';
    trash.mockResolvedValue(offline);
    await open();
    expect(host.text()).not.toContain('Thùng rác đang trống');
    expect(host.text()).toContain('Chưa tải được thùng rác');
    trash.mockResolvedValue(page([trashed]));
    host.button('Thử lại')!.onClick();
    await settle();
    expect(host.text()).toContain('Mầm Xanh');
  });

  it('chưa có truyện thật thì vẫn ghi như cũ', async () => {
    list.mockResolvedValue(page([]));
    await open();
    expect(host.text()).toContain('Bạn chưa tạo truyện nào');
  });

  it('tìm được tên khi gõ không dấu', async () => {
    await open();
    await search('dan kien');
    expect(host.text()).toContain('Đàn Kiến');
    await search('tho bong');
    expect(host.text()).toContain('Không có truyện phù hợp');
  });
});

describe('Truyện của tôi (Creator): trạng thái kiểm duyệt', () => {
  it('tải lỗi: báo trong khung chi tiết và thử lại được', async () => {
    await creator(1);
    expect(host.text()).toContain('Không tải được trạng thái phát hành.');
    expect(host.text()).toContain('Một số nút');
    api.status.mockResolvedValue({ success: true, status: 200, message: '', data: { storyId: 1, versionId: 11, isPublished: false, reviewStatus: 'None' } });
    host.button('Thử lại')!.onClick();
    await settle();
    expect(host.text()).not.toContain('Không tải được trạng thái phát hành.');
  });
});
