import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { authService } from '@/app/services/authService';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { childProfileService } from '@/app/services/childProfileService';
import { activePublicationLabelIds, creatorLabelSubmission } from '@/app/features/story-workflow/useCreatorPublicationLabels';
import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import CreatorPublicationLabels from '@/app/features/staff/CreatorPublicationLabels';

const categories = [
  { id: 1, code: 'ANIMALS', displayName: 'Động vật', isActive: true },
  { id: 5, code: 'FRIENDSHIP', displayName: 'Tình bạn', isActive: true },
  { id: 8, code: 'OLD', displayName: 'Nhãn cũ', isActive: false },
];
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, message: '', data: {} }), { status: 200 }));
  vi.stubGlobal('fetch', fetcher);
  vi.spyOn(authService, 'getStoredAccessToken').mockReturnValue('creator-fixture');
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Creator labels for public story submission', () => {
  const returned: CreatorPublicationStatus = { storyId: 48, versionId: 97, isPublished: false, reviewStatus: 'ChangesRequested',
    openItemId: null, openItemType: null, openItemStatus: null, canResubmitLabels: true,
    lastProposedLabels: [{ contentCategoryId: 1, code: 'ANIMALS', displayName: 'Động vật', source: 'Creator' }] };
  it('allows metadata-only resubmission on the same version and detects actual label changes', () => {
    expect(creatorLabelSubmission(returned, true, [5])).toEqual({ labelsOnly: true, canSubmit: true, labelsChanged: true });
    expect(creatorLabelSubmission(returned, true, [1, 1]).labelsChanged).toBe(false);
  });
  it('keeps content returns, pending reviews, published stories and unfinished media blocked', () => {
    expect(creatorLabelSubmission({ ...returned, canResubmitLabels: false }, true, [5]).canSubmit).toBe(false);
    expect(creatorLabelSubmission({ ...returned, canResubmitLabels: undefined }, true, [5]).canSubmit).toBe(false);
    expect(creatorLabelSubmission({ ...returned, openItemId: 18 }, true, [5]).canSubmit).toBe(false);
    expect(creatorLabelSubmission({ ...returned, isPublished: true }, true, [5]).canSubmit).toBe(false);
    expect(creatorLabelSubmission({ ...returned, reviewStatus: 'Rejected' }, true, [5]).canSubmit).toBe(false);
    expect(creatorLabelSubmission(returned, false, [5]).canSubmit).toBe(false);
  });
  it('loads the shared category catalog and carries the cancellation signal', async () => {
    const controller = new AbortController();
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, message: '', data: categories })));
    const response = await childProfileService.getContentCategories(controller.signal);
    expect(response.data).toEqual(categories);
    expect(fetcher.mock.calls[0][0]).toMatch(/\/ContentCategory$/);
    expect(fetcher.mock.calls[0][1].signal).toBe(controller.signal);
  });
  it('sends selected IDs with the exact story version and removes duplicate IDs', async () => {
    await creatorPublicationService.submit(47, 94, [1, 5, 1]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toMatch(/\/PublicStorySubmission\/submit$/);
    expect(fetcher.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ storyId: 47, storyVersionId: 94, contentCategoryIds: [1, 5] });
  });
  it.each([[], [0], [-1], [1.5], [NaN]].map(ids => ({ ids })))('does not submit missing or invalid labels: $ids', async ({ ids }) => {
    const response = await creatorPublicationService.submit(47, 94, ids);
    expect(response.success).toBe(false); expect(response.status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('keeps the backend rejection if a label was retired after loading', async () => {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, message: 'Nhãn không tồn tại hoặc không còn hoạt động: 5.', data: null }), { status: 400 }));
    const response = await creatorPublicationService.submit(47, 94, [5]);
    expect(response.success).toBe(false); expect(response.message).toContain('không còn hoạt động');
  });
  it('preserves valid previous labels without inventing a selection when none was chosen', () => {
    expect(activePublicationLabelIds([8, 1, 1, 99, 5], categories)).toEqual([1, 5]);
    expect(activePublicationLabelIds([], categories)).toEqual([]);
    expect(activePublicationLabelIds([8, 99], categories)).toEqual([]);
  });
  it('chọn sẵn theo thể loại, còn chỗ thì chọn thêm được, đủ 3 thì khoá các mục khác', () => {
    const list = ['Phiêu lưu', 'Động vật', 'Gia đình', 'Lịch sử'].map((displayName, i) => ({ id: i + 1, code: `C${i}`, displayName, group: 'Genre' as const, isActive: true }));
    const all = [{ id: 9, code: 'VIOLENCE', displayName: 'Bạo lực', group: 'SafetyWarning' as const, isActive: true }, ...list];
    const show = (selectedIds: number[], genre: string, categories: typeof all | null = all, needsPick = true) => renderToStaticMarkup(
      <CreatorPublicationLabels categories={categories} selectedIds={selectedIds} genre={genre} needsPick={needsPick} disabled={false} onToggle={() => {}}/>);
    const chip = (html: string, name: string) => html.match(new RegExp(`<button[^>]*aria-pressed[^>]*>(?:<svg.*?</svg>)?${name}</button>`))?.[0] ?? '';

    const one = show([1], 'Phiêu lưu');
    expect(one).toContain('Đã chọn 1/3');
    expect(one).toContain('Chọn thêm nếu muốn, tối đa 3 thể loại');
    expect(one).not.toContain('Nhãn');
    expect(one).toContain('aria-label="Bỏ thể loại Phiêu lưu"');
    expect(chip(one, 'Lịch sử')).not.toContain('disabled');
    // Cảnh báo an toàn nằm ở tab riêng, không lẫn với thể loại.
    expect(one).toContain('Cảnh báo an toàn');
    expect(one).not.toContain('Bạo lực');

    // Bước 1 đã có thể loại trong danh mục: chỉ hiện nhãn đó, không bày lại danh sách để chọn.
    const settled = show([1], 'Phiêu lưu', all, false);
    expect(settled).toContain('Phiêu lưu');
    expect(settled).toContain('không cần chọn lại');
    expect(settled).toContain('Chọn thêm hoặc đổi');
    expect(settled).toContain('hãy thêm mục trong nhóm Cảnh báo an toàn');
    expect(settled).not.toContain('role="tablist"');
    expect(settled).not.toContain('Lịch sử');
    // Nhãn khác với thể loại ở bước 1 thì không ghi là lấy từ thể loại.
    expect(show([1, 2], 'Phiêu lưu', all, false)).not.toContain('không cần chọn lại');

    const full = show([1, 2, 3], 'Phiêu lưu');
    expect(full).toContain('Đã chọn 3/3');
    expect(chip(full, 'Lịch sử')).toContain('disabled');
    expect(chip(full, 'Phiêu lưu')).not.toContain('disabled');

    // Thể loại tự nhập vẫn hiện, tính vào mức tối đa, và còn cần một thể loại có sẵn.
    const custom = show([], 'Trinh thám');
    expect(custom).toContain('Trinh thám (tự nhập)');
    expect(custom).toContain('Đã chọn 1/3');
    expect(custom).toContain('chọn thêm ít nhất một thể loại có sẵn');
    expect(chip(show([1, 2], 'Trinh thám'), 'Lịch sử')).toContain('disabled');
    expect(show([1, 2, 3, 4], '')).toContain('Hãy bỏ bớt 1 thể loại');
    expect(show([], '', null)).toContain('Đang tải thể loại');
    expect(show([], '', [])).toContain('Chưa có thể loại nào để chọn');
  });
});
