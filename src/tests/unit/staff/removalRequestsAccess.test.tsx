import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { createHost } from '../helpers/hookHost';

const env = vi.hoisted(() => ({ granted: [] as string[], item: null as object | null, claimItem: vi.fn(async () => true) }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../helpers/hookHost')).hooks,
}));
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccess: (code: string) => ({ state: env.granted.includes(code) ? 'Allowed' : 'Hidden', reason: null }),
}));
vi.mock('@/app/features/staff/useModerationSectionQueue', () => ({
  useModerationSectionQueue: () => {
    const item = env.item ?? { id: 5, status: 'Claimed', claimedByUserId: 7, storyId: 1 };
    return { items: [item], selectedItem: item, user: { id: 7 }, reload: () => {}, claimItem: env.claimItem };
  },
}));
vi.mock('@/app/features/staff/ModerationQueuePrimitives', () => ({
  ModerationWorkspaceShell: ({ banner, detail }: { banner: ReactNode; detail: ReactNode }) => <div>{banner}{detail}</div>,
  QueueSummaryCard: () => null,
}));
vi.mock('@/app/features/staff/PublicStoryRemovalPanel', () => ({
  default: ({ onDecision }: { onDecision: (outcome: 'Approved') => void }) => <button onClick={() => onDecision('Approved')}>Chấp thuận</button>,
}));
vi.mock('@/app/features/staff/RemovalStoryPreview', () => ({ default: () => null }));
vi.mock('@/app/features/staff/PublicStoryReviewPanel', () => ({ default: () => null }));

import CreatorStoryReviewWorkspace from '@/app/features/staff/CreatorStoryReviewWorkspace';
import RemovalRequestsWorkspace from '@/app/features/staff/RemovalRequestsWorkspace';

let host: ReturnType<typeof createHost>;
afterEach(() => host.unmount());

const go = vi.fn();
async function approve(granted: string[]) {
  env.granted = granted;
  host = createHost(() => <RemovalRequestsWorkspace go={go} />);
  host.button('Chấp thuận')!.onClick();
  await host.settle();
  expect(host.text()).toContain('Đã chấp thuận gỡ truyện khỏi thư viện công khai.');
}
const shortcut = () => host.nodes().find((n) => n.type === 'button' && host.text().includes('Mở Hồ sơ gỡ truyện') && String(n.props.className).includes('btn-s'));

it('có quyền xử lý báo cáo thì mở được Hồ sơ gỡ truyện', async () => {
  await approve(['moderation.queue.process', 'moderation.report.review']);
  (shortcut()!.props.onClick as () => void)();
  expect(go).toHaveBeenCalledWith('removal-records');
});

it('thiếu quyền thì không có nút sang trang không mở được', async () => {
  await approve(['moderation.queue.process']);
  expect(shortcut()).toBeUndefined();
});

it('mở truyện gửi lại dành cho mình thì tự nhận đúng một lần, truyện dành cho người khác thì không', async () => {
  const reserved = (reservedForUserId: number) => ({ id: 5, status: 'Pending', storyId: 1, reservedForUserId, reservedForName: 'Lan',
    reservedUntil: new Date(Date.now() + 3_600_000).toISOString() });
  env.item = reserved(8);
  host = createHost(() => <CreatorStoryReviewWorkspace />);
  expect(env.claimItem).not.toHaveBeenCalled();
  host.unmount();

  env.item = reserved(7);
  host = createHost(() => <CreatorStoryReviewWorkspace />);
  await host.settle();
  // Hết giờ giữ, truyện về lại hàng đợi khi trang vẫn mở: không tự nhận lần nữa.
  env.item = { ...reserved(7), status: 'Claimed', claimedByUserId: 7 };
  host.render();
  env.item = reserved(7);
  host.render();
  expect(env.claimItem).toHaveBeenCalledTimes(1);
  expect(env.claimItem).toHaveBeenCalledWith(5);
  env.item = null;
});
