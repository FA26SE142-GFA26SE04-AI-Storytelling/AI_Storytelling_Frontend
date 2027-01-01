import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const api = vi.hoisted(() => ({ updateQuizReview: vi.fn(), validateReview: vi.fn() }));
const load = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: api }));
vi.mock('@/app/lib/toast', () => ({ showToast: vi.fn() }));
vi.mock('@/app/features/story-workflow/storyReviewBundle', async (original) => ({
  ...await original<typeof import('@/app/features/story-workflow/storyReviewBundle')>(), loadStoryReviewBundle: load,
}));
import { useStoryReview } from '@/app/features/story-workflow/useStoryReview';

const item = { id: 1, type: 'TrueFalse', question: 'Đúng không?', correctAnswer: 'true', choices: [] };
const bundle = (canEdit = true) => ({ summary: { storyId: 7, storyVersionId: 31, canEdit }, quiz: { storyId: 7, versionId: 31, items: [item] }, vocabulary: { items: [] } });

describe('Lưu câu hỏi đọc hiểu', () => {
  let review: ReturnType<typeof useStoryReview>;
  beforeEach(() => { vi.clearAllMocks(); api.validateReview.mockResolvedValue({ success: true, message: '', data: {} }); });

  const mount = async (canEdit = true) => {
    load.mockResolvedValue(bundle(canEdit));
    const Probe = () => { review = useStoryReview(7); return null; };
    const { createElement } = await vi.importActual<typeof import('react')>('react');
    const host = createHost(() => createElement(Probe));
    await host.settle(); await host.settle();
    return host;
  };

  it('gửi cả danh sách của đúng phiên bản, báo xong rồi tải lại để kiểm tra', async () => {
    const host = await mount();
    api.updateQuizReview.mockResolvedValue({ success: true, message: '', data: { storyId: 7, versionId: 31, items: [{ ...item, id: 9 }] } });
    const done = vi.fn();
    await review.saveQuiz([item], done);
    expect(api.updateQuizReview).toHaveBeenCalledWith(7, { versionId: 31, items: [item] }, expect.anything());
    expect(done).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledTimes(2);
    host.unmount();
  });

  it('máy chủ từ chối thì giữ form và báo lý do', async () => {
    const host = await mount();
    api.updateQuizReview.mockResolvedValue({ success: false, message: 'Mỗi câu hỏi cần có nội dung.', data: null });
    const done = vi.fn();
    await review.saveQuiz([item], done);
    host.render();
    expect(done).not.toHaveBeenCalled();
    expect(review.error).toBe('Mỗi câu hỏi cần có nội dung.');
    host.unmount();
  });

  it('truyện không còn sửa được thì không gửi', async () => {
    const host = await mount(false);
    await review.saveQuiz([item], vi.fn());
    expect(api.updateQuizReview).not.toHaveBeenCalled();
    host.unmount();
  });
});
