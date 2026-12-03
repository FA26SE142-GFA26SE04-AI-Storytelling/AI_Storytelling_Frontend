import { afterEach, expect, it, vi } from 'vitest';
import { authService } from '@/app/services/authService';
import { needsChildConfirm, storyTrashService } from '@/app/services/storyTrashService';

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
