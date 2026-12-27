import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

const env = vi.hoisted(() => ({ ready: true, hidden: [] as string[], user: { id: 7 }, realtime: () => {} }));
const api = vi.hoisted(() => ({ list: vi.fn(), trash: vi.fn(), published: vi.fn(), ratings: vi.fn() }));

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: env.user }) }));
// Hàm tra quyền đổi tham chiếu mỗi lần dựng, như khi quyền được tải lại lúc cửa sổ được focus.
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccessLookup: () => (code: string) => ({ state: env.hidden.includes(code) ? 'Hidden' : 'Allowed', reason: null }),
  useAccessReady: () => env.ready,
}));
vi.mock('@/app/hooks/usePageState', () => ({ usePageState: () => [1, () => {}] }));
vi.mock('@/app/hooks/useRealtimeActivity', () => ({ useRealtimeActivity: (_: string[], fn: () => void) => { env.realtime = fn; } }));
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(), () => {}] }));
vi.mock('@/app/services/childProfileService', () => ({ childProfileService: { getContentCategoriesCached: async () => [] } }));
vi.mock('@/app/services/creatorService', () => ({
  creatorService: { list: api.list, listTrash: api.trash, creatorPublishedStories: api.published },
}));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorPublicationService: { status: async () => ({ success: false, status: 500, message: '', data: null }) } }));
vi.mock('@/app/services/storyRatingService', () => ({ storyRatingService: { listForCreator: api.ratings } }));
vi.mock('@/app/components/Select', () => ({ default: () => null }));
vi.mock('@/app/components/StarRating', () => ({ StarRating: () => null }));
vi.mock('@/app/components/shell/AsidePane', () => ({ default: ({ children }: { children: ReactNode }) => children, AsideContext: { Provider: 'div' } }));
vi.mock('@/app/features/created/StoryDetailDock', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/app/features/created/StoryShelves', () => ({
  default: ({ shelves }: { shelves: { id: string; items: { title: string }[] }[] }) =>
    shelves.map((s) => <p key={s.id}>{s.items.map((x) => x.title).join(', ')}</p>),
}));
vi.mock('@/app/features/review/StoryHistory', () => ({ default: () => null }));

import { CreatorMyStories } from '@/app/features/staff/CreatorMyStories';

const page = (items: unknown[]) => ({ ok: true, success: true, status: 200, message: '', data: { items, hasNextPage: false, totalCount: items.length } });
const story = {
  storyId: 1, authorUserId: 7, title: 'Đàn Kiến Và Chiếc Cầu Lá', source: 'Manual', status: 'Completed', ageBand: '9-10', age: 9, genre: 'Ngụ ngôn',
  experienceMode: 'reading', selectedVersionId: 11, lastVersionNo: 1, isPublished: true, reviewStatus: 'None', createdAt: '2026-12-05T00:00:00Z',
};

let host: ReturnType<typeof createHost>;
const settle = async () => { for (let i = 0; i < 4; i++) await host.settle(); };
const open = async (hidden: string[] = [], ready = true) => {
  env.hidden = hidden; env.ready = ready;
  host = createHost(() => <CreatorMyStories go={() => {}} target={1 as never} focusTick={0 as never} />);
  await settle();
};
const ratingButton = () => host.nodes().some((n) => n.type === 'button' && [n.props.children].flat(9).includes('Xem đánh giá'));

beforeEach(() => {
  api.list.mockReset().mockResolvedValue(page([story]));
  api.trash.mockReset().mockResolvedValue(page([]));
  api.published.mockReset().mockResolvedValue(page([{ id: 1, viewCount: 12, favoriteCount: 3 }]));
  api.ratings.mockReset().mockResolvedValue({ success: true, data: { summary: { ratingCount: 2, averageRating: 4.5 } } });
  vi.stubGlobal('window', { setInterval: () => 0, clearInterval: () => {}, addEventListener: () => {}, removeEventListener: () => {}, location: { search: '', pathname: '/' } });
});
afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

it('có quyền: tải số liệu, điểm đánh giá và mở được đánh giá', async () => {
  await open();
  expect(api.published).toHaveBeenCalledTimes(1);
  expect(api.ratings).toHaveBeenCalledTimes(1);
  expect(ratingButton()).toBe(true);
  expect(host.nodes().some((n) => n.props.className === 'rating-line')).toBe(true);
});

it('thiếu quyền xem đánh giá: không gọi API, không có nút và dòng điểm', async () => {
  await open(['creator.rating.view_own']);
  expect(host.text()).toContain('Đàn Kiến');
  expect(api.ratings).not.toHaveBeenCalled();
  expect(ratingButton()).toBe(false);
  expect(host.nodes().some((n) => n.props.className === 'rating-line')).toBe(false);
});

it('thiếu quyền số liệu cộng đồng: vẫn tải danh sách, không gọi API số liệu và không báo lỗi', async () => {
  await open(['creator.community.manage']);
  env.realtime();
  await settle();
  expect(api.list).toHaveBeenCalledTimes(2);
  expect(api.published).not.toHaveBeenCalled();
  expect(host.text()).toContain('Đàn Kiến');
  expect(host.text()).not.toContain('Chưa tải được truyện của bạn');
});

it('quyền tải xong sau khi mở trang: chờ rồi tải đúng một lần', async () => {
  await open([], false);
  env.realtime();
  await settle();
  expect(api.list).not.toHaveBeenCalled();
  expect(host.text()).toContain('Đang tải truyện…');
  expect(host.text()).not.toContain('Bạn chưa tạo truyện nào');
  env.ready = true;
  await settle();
  expect(api.list).toHaveBeenCalledTimes(1);
  expect(api.published).toHaveBeenCalledTimes(1);
  expect(host.text()).toContain('Đàn Kiến');
});
