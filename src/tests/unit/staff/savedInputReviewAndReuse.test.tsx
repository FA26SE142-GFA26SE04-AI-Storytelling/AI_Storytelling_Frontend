import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type * as B from '@/app/types/backendContracts';
import SavedInputReviewCard, {
  canEnableIdeaReuse,
  hasInputViolation,
  validateSavedInputReview,
} from '@/app/features/staff/SavedInputReviewCard';
import RemovalReasonDialog from '@/app/features/staff/RemovalReasonDialog';
import CreatorBrief from '@/app/features/staff/CreatorBrief';
import {
  buildReuseBriefSeed,
  canReuseStoryIdea,
  isIdeaReuseDeniedResponse,
} from '@/app/features/staff/creatorIdeaReuse';
import {
  readCreatorIdeaReuse,
  writeCreatorIdeaReuse,
} from '@/app/features/story-workflow/storyStudioSession';

const storageMock = (() => {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
})();

afterEach(() => {
  storageMock.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const baseDetail = (over: Partial<B.SavedInputReviewDetailDto> = {}): B.SavedInputReviewDetailDto => ({
  storyId: 44,
  title: 'Ngôi Nhà Trên Đồi',
  storyLocked: true,
  hasSavedInput: true,
  savedInput: {
    topic: 'Sóc nhỏ giúp bạn qua cầu tre',
    lesson: 'Biết giúp đỡ bạn bè lúc khó khăn',
    genre: 'Tình bạn',
    characters: ['Sóc Bông', 'Thỏ Trắng'],
    setting: 'Rừng tre bên suối',
  },
  violatedParts: ['illustration'],
  currentReview: null,
  history: [],
  ...over,
});

describe('Wave 2 SavedInputReviewCard & Idea Reuse', () => {
  it('enforces copyright + sensitive-content gates and blocks input-violated or missing-input stories', () => {
    const coverOnlyDetail = baseDetail({ violatedParts: ['cover', 'audio'] });
    expect(hasInputViolation(coverOnlyDetail.violatedParts)).toBe(false);
    expect(canEnableIdeaReuse(coverOnlyDetail, false, false)).toBe(false);
    expect(canEnableIdeaReuse(coverOnlyDetail, true, false)).toBe(false);
    expect(canEnableIdeaReuse(coverOnlyDetail, false, true)).toBe(false);
    expect(canEnableIdeaReuse(coverOnlyDetail, true, true)).toBe(true);

    const inputViolatedDetail = baseDetail({ violatedParts: ['input', 'content'] });
    expect(hasInputViolation(inputViolatedDetail.violatedParts)).toBe(true);
    expect(canEnableIdeaReuse(inputViolatedDetail, true, true)).toBe(false);
    expect(validateSavedInputReview({
      detail: inputViolatedDetail,
      noCopyrightInfringement: true,
      noBlockedSensitiveContent: true,
      allowReuse: true,
      reason: 'Thử bật',
    })).toContain('Đầu vào / ý tưởng');

    const missingInputDetail = baseDetail({ hasSavedInput: false, savedInput: null });
    expect(canEnableIdeaReuse(missingInputDetail, true, true)).toBe(false);
    expect(validateSavedInputReview({
      detail: missingInputDetail,
      noCopyrightInfringement: true,
      noBlockedSensitiveContent: true,
      allowReuse: true,
      reason: 'Thử bật',
    })).toContain('không có đầu vào');

    expect(validateSavedInputReview({
      detail: coverOnlyDetail,
      noCopyrightInfringement: true,
      noBlockedSensitiveContent: true,
      allowReuse: true,
      reason: '   ',
    })).toContain('nhập lý do');

    expect(validateSavedInputReview({
      detail: coverOnlyDetail,
      noCopyrightInfringement: true,
      noBlockedSensitiveContent: true,
      allowReuse: true,
      reason: 'Đầu vào sạch, chỉ tranh minh họa vi phạm',
    })).toBeNull();
  });

  it('renders SavedInputReviewCard cleanly for missing saved input, legacy locked stories, and input violations', () => {
    const missingHtml = renderToStaticMarkup(
      <SavedInputReviewCard storyId={44} initialDetail={baseDetail({ hasSavedInput: false, savedInput: null })} />,
    );
    expect(missingHtml).toContain('Truyện gốc đã gỡ &amp; khóa');
    expect(missingHtml).toContain('không có dữ liệu đầu vào AI đã lưu');
    expect(missingHtml).not.toContain('Cho phép Creator dùng lại ý tưởng');

    const legacyHtml = renderToStaticMarkup(
      <SavedInputReviewCard
        storyId={44}
        storyTitle="Truyện Cũ"
        initialDetail={baseDetail({
          violatedParts: [],
          currentReview: {
            reviewId: 9,
            storyId: 44,
            storyGenerationRequestId: 77,
            noCopyrightInfringement: true,
            noBlockedSensitiveContent: true,
            isAllowed: true,
            reviewerUserId: 2,
            reviewerName: 'Mod Lan',
            reviewedAt: '2026-11-20T09:00:00Z',
            reason: 'Đã rà soát lại truyện cũ',
          },
          history: [
            {
              reviewId: 9,
              storyId: 44,
              storyGenerationRequestId: 77,
              noCopyrightInfringement: true,
              noBlockedSensitiveContent: true,
              isAllowed: true,
              reviewerUserId: 2,
              reviewerName: 'Mod Lan',
              reviewedAt: '2026-11-20T09:00:00Z',
              reason: 'Đã rà soát lại truyện cũ',
            },
          ],
        })}
      />,
    );
    expect(legacyHtml).toContain('Sóc nhỏ giúp bạn qua cầu tre');
    expect(legacyHtml).toContain('Không vi phạm bản quyền');
    expect(legacyHtml).toContain('Không chứa nội dung nhạy cảm bị chặn');
    expect(legacyHtml).toContain('Cho phép Creator dùng lại ý tưởng');
    expect(legacyHtml).toContain('Mod Lan');
    expect(legacyHtml).toContain('Truyện gốc vẫn giữ nguyên trạng thái Đã gỡ &amp; khóa');

    const inputBlockedHtml = renderToStaticMarkup(
      <SavedInputReviewCard storyId={44} initialDetail={baseDetail({ violatedParts: ['input'] })} />,
    );
    expect(inputBlockedHtml).toContain('bao gồm Đầu vào / ý tưởng');
  });

  it('requires a removed and locked AI story with saved input and permission', () => {
    const approved = { source: 'Ai', isLocked: true, hasSavedInput: true, canReuseIdea: true };
    expect(canReuseStoryIdea(approved)).toBe(true);
    expect(canReuseStoryIdea({ ...approved, isLocked: undefined, moderationOutcome: 'RemoveAndLock' })).toBe(true);
    expect(canReuseStoryIdea({ ...approved, isLocked: false })).toBe(false);
    expect(canReuseStoryIdea({ ...approved, isTrashed: true })).toBe(false);
    expect(canReuseStoryIdea({ ...approved, allowedActions: { hasSavedInput: false, canReuseIdea: true } })).toBe(false);
    expect(canReuseStoryIdea({ ...approved, allowedActions: { hasSavedInput: true, canReuseIdea: false } })).toBe(false);
    expect(canReuseStoryIdea({ ...approved, source: 'Manual' })).toBe(false);

    const hiddenDlg = renderToStaticMarkup(
      <RemovalReasonDialog
        open
        title="Truyện bị khóa"
        pub={null}
        canReuseIdea={false}
        onReuseIdea={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(hiddenDlg).not.toContain('Dùng lại ý tưởng');

    const shownDlg = renderToStaticMarkup(
      <RemovalReasonDialog
        open
        title="Truyện cho phép dùng lại"
        pub={null}
        canReuseIdea
        onReuseIdea={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(shownDlg).toContain('Dùng lại ý tưởng');
  });

  it('prefills only the 5 input fields + sourceStoryId, persists session reuse, and renders revoked recovery notice in CreatorBrief', () => {
    vi.stubGlobal('sessionStorage', storageMock);
    const seed = buildReuseBriefSeed({
      topic: 'Rùa Bông đi hội đèn lồng',
      lesson: 'Biết chia sẻ',
      genre: 'Tình bạn',
      characters: ['Rùa Bông', 'Cáo Nhỏ'],
      setting: 'Làng ven sông',
    }, 44);
    expect(seed).toEqual({
      sourceStoryId: 44,
      topic: 'Rùa Bông đi hội đèn lồng',
      lesson: 'Biết chia sẻ',
      genre: 'Tình bạn',
      charactersText: 'Rùa Bông, Cáo Nhỏ',
      setting: 'Làng ven sông',
    });

    writeCreatorIdeaReuse(7, {
      sourceStoryId: 44,
      input: {
        topic: 'Rùa Bông đi hội đèn lồng',
        lesson: 'Biết chia sẻ',
        genre: 'Tình bạn',
        characters: ['Rùa Bông', 'Cáo Nhỏ'],
        setting: 'Làng ven sông',
      },
    });
    expect(readCreatorIdeaReuse(7)?.sourceStoryId).toBe(44);
    writeCreatorIdeaReuse(7, null);
    expect(readCreatorIdeaReuse(7)).toBeNull();

    expect(isIdeaReuseDeniedResponse({ status: 403, errors: ['IDEA_REUSE_NOT_PERMITTED'] })).toBe(true);
    expect(isIdeaReuseDeniedResponse({ status: 403, message: 'Bạn không còn quyền dùng lại ý tưởng từ truyện này.' })).toBe(true);
    expect(isIdeaReuseDeniedResponse({ status: 400, message: 'Thiếu dữ liệu' })).toBe(false);

    const briefHtml = renderToStaticMarkup(
      <CreatorBrief
        values={{
          topic: seed.topic,
          lesson: seed.lesson,
          genre: seed.genre,
          charactersText: seed.charactersText,
          setting: seed.setting,
          targetLength: 500,
          vocabularyLevel: 'basic',
          outputMode: 'reading_media_only',
          generationMode: 'standard',
          quizQuestionCount: 3,
        }}
        context={{
          availableVocabularyLevels: ['basic'],
          availableLanguages: ['vi'],
          availableOutputModes: ['reading_media_only', 'learning'],
          maximumLength: 1000,
          readingLevel: 2,
          recommendedTargetLength: 500,
          ageBand: '6-8',
          defaultVocabularyLevel: 'basic',
          defaultLanguage: 'vi',
          allowedCategoryCodes: [],
          restrictedCategoryCodes: [],
          blockedCategoryCodes: [],
          characterModes: ['specified'],
          settingModes: ['specified'],
        }}
        contextError=""
        busy={false}
        ageBand="6-8"
        age={6}
        onAge={vi.fn()}
        readingLevel={2}
        onAudience={vi.fn()}
        onChange={vi.fn()}
        onSubmit={vi.fn()}
        sourceStoryId={44}
        reuseError="Bạn không còn quyền dùng lại ý tưởng từ truyện này."
        onExitReuse={vi.fn()}
      />,
    );
    expect(briefHtml).toContain('Đang dùng lại ý tưởng từ truyện #44');
    expect(briefHtml).toContain('Rùa Bông đi hội đèn lồng');
    expect(briefHtml).not.toContain('Xoá liên kết nguồn');
    expect(briefHtml).toContain('Bạn không còn quyền dùng lại ý tưởng từ truyện này.');
    expect(briefHtml).not.toContain('Tạo mới không gắn nguồn cũ');
    expect(briefHtml).toContain('Quay lại Truyện của tôi');
  });
});
