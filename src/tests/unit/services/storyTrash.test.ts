import { afterEach, expect, it, vi } from 'vitest';
import { authService } from '@/app/services/authService';
import { needsChildConfirm, storyTrashService } from '@/app/services/storyTrashService';
import { formatTrashTime } from '@/app/features/staff/creatorTrash';
import { moveStoryToTrash } from '@/app/features/trash/trashActions';

const ui = vi.hoisted(() => ({ confirmDialog: vi.fn(), showToast: vi.fn() }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: ui.confirmDialog }));
vi.mock('@/app/lib/toast', () => ({ showToast: ui.showToast }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const ok = (data: unknown = {}) => Promise.resolve(new Response(JSON.stringify({ success: true, message: '', data })));

it('calls the parent trash endpoints with confirm only when requested', async () => {
  vi.spyOn(authService, 'getStoredAccessToken').mockReturnValue('parent-fixture');
  const fetcher = vi.fn().mockImplementation(() => ok(true));
  vi.stubGlobal('fetch', fetcher);
  await storyTrashService.list('parent', 1, 50);
  await storyTrashService.move('parent', 7);
  await storyTrashService.move('parent', 7, true);
  await storyTrashService.restore('parent', 7);
  await storyTrashService.purge('parent', 7);
  await storyTrashService.purge('parent', 7, true);
  expect(fetcher.mock.calls.map((c) => `${c[1].method ?? 'GET'} ${new URL(c[0]).pathname}${new URL(c[0]).search}`)).toEqual([
    'GET /api/v1/parent/stories/trash?pageIndex=1&pageSize=50',
    'POST /api/v1/parent/stories/7/trash',
    'POST /api/v1/parent/stories/7/trash?confirm=true',
    'POST /api/v1/parent/stories/7/restore',
    'DELETE /api/v1/parent/stories/trash/7',
    'DELETE /api/v1/parent/stories/trash/7?confirm=true',
  ]);
});

it('never sends confirm for creators, who have no child warning', async () => {
  vi.spyOn(authService, 'getStoredAccessToken').mockReturnValue('creator-fixture');
  const fetcher = vi.fn().mockImplementation(() => ok(true));
  vi.stubGlobal('fetch', fetcher);
  await storyTrashService.move('creator', 9, true);
  await storyTrashService.purge('creator', 9, true);
  expect(fetcher.mock.calls.map((c) => `${c[1].method} ${new URL(c[0]).pathname}${new URL(c[0]).search}`)).toEqual([
    'POST /api/v1/creator/stories/9/trash',
    'DELETE /api/v1/creator/stories/trash/9',
  ]);
});

it('recognises the child-used conflict from the error code, not from the message', async () => {
  vi.spyOn(authService, 'getStoredAccessToken').mockReturnValue('parent-fixture');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, message: 'Truyện này đã được bé đọc.', data: null, errors: ['STORY_USED_BY_CHILD'] }), { status: 409 })));
  const r = await storyTrashService.move('parent', 7);
  expect(r.success).toBe(false);
  expect(needsChildConfirm(r)).toBe(true);
  expect(needsChildConfirm({ status: 409, errors: ['PARENT_TRASH_NOT_ELIGIBLE'] })).toBe(false);
  expect(needsChildConfirm({ status: 500, errors: ['STORY_USED_BY_CHILD'] })).toBe(false);
});

it.each([
  [{ restoreDeadlineAt: '2026-12-16T18:30:00Z' }, ` Khôi phục được đến ${formatTrashTime('2026-12-16T18:30:00Z')}.`],
  [true, ''],
])('tells the real restore deadline after moving a story to trash (%j)', async (data, note) => {
  ui.confirmDialog.mockReset().mockResolvedValue(true);
  ui.showToast.mockReset();
  vi.spyOn(authService, 'getStoredAccessToken').mockReturnValue('parent-fixture');
  vi.stubGlobal('fetch', vi.fn().mockImplementation(() => ok(data)));
  expect(await moveStoryToTrash('parent', 7, 'Chú ếch')).toBe(true);
  expect(ui.confirmDialog).toHaveBeenCalledWith('Chuyển truyện "Chú ếch" vào thùng rác? Bạn có thể khôi phục trước khi hết hạn lưu.');
  expect(ui.showToast).toHaveBeenCalledWith(`Đã chuyển truyện vào thùng rác.${note}`);
});
