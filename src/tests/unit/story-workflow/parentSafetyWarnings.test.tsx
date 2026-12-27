import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { safetyHighlightRanges, splitParagraphHighlights } from '@/app/features/story-workflow/safetyWarnings';
import { paragraphsWithOffsets } from '@/app/features/story-workflow/storySelection';
import { LessonCard, ListenButtons, listeningParts, StoryEditor, StoryView } from '@/app/features/review/StoryTab';
import type { StoryReviewDto, StorySafetyWarningDto } from '@/app/types/aiStory';

const { mockUseStoryReview } = vi.hoisted(() => ({
  mockUseStoryReview: vi.fn(),
}));

vi.mock('@/app/features/story-workflow/useStoryReview', () => ({
  useStoryReview: mockUseStoryReview,
}));

vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccessLookup: () => () => ({ state: 'Enabled' }),
}));

vi.mock('@/app/features/story-workflow/approveSlot', () => ({
  useRegisterApprove: () => false,
}));

vi.mock('@/app/features/story-workflow/tabActions', () => ({
  useTabActions: () => null,
}));

import ReviewGate from '@/app/features/review/ReviewGate';

const sampleContent = 'Mở đầu nhẹ nhàng.\n\nBé lạc vào khu rừng tối.\n\nCuối cùng bé về nhà.';
const paragraphStart = sampleContent.indexOf('Bé lạc vào khu rừng tối.');
const paragraphEnd = paragraphStart + 'Bé lạc vào khu rừng tối.'.length;

const sampleWarnings: StorySafetyWarningDto[] = [
  {
    category: 'GZ03',
    reason: 'Chi tiết đi lạc trong rừng tối có thể làm trẻ nhỏ sợ.',
    kind: 'paragraph',
    name: 'paragraph:1',
    startOffset: paragraphStart,
    endOffset: paragraphEnd,
  },
  {
    category: 'GZ04',
    reason: 'Tiêu đề cần xem lại sắc thái.',
    kind: 'section',
    name: 'title',
    startOffset: null,
    endOffset: null,
  },
];

function makeStory(warnings?: StorySafetyWarningDto[]): StoryReviewDto {
  return {
    storyId: 10,
    outputMode: 'reading_media_only',
    versionId: 20,
    title: 'Đêm trong rừng',
    content: sampleContent,
    lesson: 'Luôn đi cùng người lớn.',
    readabilityAlgorithm: 'fkgl',
    readabilityFkgl: 2.1,
    readabilityFre: 85,
    safetyWarnings: warnings,
  };
}

function makeReviewState(warnings?: StorySafetyWarningDto[]) {
  return {
    bundle: {
      summary: {
        storyId: 10,
        outputMode: 'reading_media_only',
        storyVersionId: 20,
        storyStatus: 'ContentReview',
        title: 'Đêm trong rừng',
        content: sampleContent,
        lesson: 'Luôn đi cùng người lớn.',
        readabilityAlgorithm: 'fkgl',
        readabilityFkgl: 2.1,
        readabilityFre: 85,
        vocabulary: { state: 'skipped', itemCount: 0 },
        quiz: { state: 'skipped', itemCount: 0 },
        listening: { state: 'skipped', itemCount: 0 },
        canEdit: true,
        canApprove: true,
        canConfirmContent: false,
        canReject: true,
      },
      story: makeStory(warnings),
      vocabulary: { storyId: 10, versionId: 20, items: [] },
      quiz: { storyId: 10, versionId: 20, items: [] },
      listening: null,
    },
    busy: false,
    aiTask: null,
    error: null,
    validation: null,
    proposal: null,
    approve: vi.fn(),
    refresh: vi.fn(),
  };
}

describe('nhãn lỗi trên các tab của bước Duyệt', () => {
  const tabsHtml = (needsReview: boolean) => {
    const state = makeReviewState();
    const summary = { ...state.bundle.summary, outputMode: 'interactive' };
    mockUseStoryReview.mockReturnValue({
      ...state,
      bundle: {
        ...state.bundle, summary,
        vocabulary: { storyId: 10, versionId: 20, items: [{ id: 1, term: 'rừng', definition: 'Nơi nhiều cây', needsReview }] },
        quiz: { storyId: 10, versionId: 20, items: [{ id: 2, type: 'TrueFalse', question: 'Bé về nhà?', correctAnswer: 'true', choices: null }] },
      },
      validation: { canApprove: false, issues: [], checks: [{ name: 'learning_sources_current', passed: !needsReview, message: '' }] },
    });
    const html = renderToStaticMarkup(<ReviewGate storyId={10} ageBand="6-7" onApproved={() => undefined} />);
    return html.slice(html.indexOf('gate-tabs'), html.indexOf('gate-body'));
  };

  it('chỉ tab có mục cần xem lại mới có nhãn', () => {
    expect(tabsHtml(true).match(/cần xem lại/g)).toHaveLength(1);
    expect(tabsHtml(true)).toMatch(/Từ vựng(?:(?!<\/button>).)*1 cần xem lại/);
    expect(tabsHtml(false)).not.toContain('cần xem lại');
  });
});

describe('parent safety warnings in Studio review', () => {
  it('filters valid content offset ranges and ignores null or out-of-bounds offsets', () => {
    const ranges = safetyHighlightRanges(sampleContent, [
      ...sampleWarnings,
      { category: 'GZ01', reason: 'Âm', kind: 'paragraph', name: 'p', startOffset: -1, endOffset: 5 },
      { category: 'GZ01', reason: 'Vượt độ dài', kind: 'paragraph', name: 'p', startOffset: 0, endOffset: 9999 },
      { category: 'GZ01', reason: 'Rỗng', kind: 'paragraph', name: 'p', startOffset: 5, endOffset: 5 },
    ]);
    expect(ranges).toEqual([
      {
        start: paragraphStart,
        endExclusive: paragraphEnd,
        reasons: ['Chi tiết đi lạc trong rừng tối có thể làm trẻ nhỏ sợ.'],
      },
    ]);
  });

  it('splits paragraph highlights accurately without losing selection overlap', () => {
    const paragraphs = paragraphsWithOffsets(sampleContent);
    const ranges = safetyHighlightRanges(sampleContent, sampleWarnings);
    const segments = splitParagraphHighlights(
      paragraphs[1],
      { start: paragraphStart + 3, endExclusive: paragraphStart + 10, text: 'lạc vào' },
      ranges,
    );
    expect(segments.map((s) => s.text).join('')).toBe(paragraphs[1].text);
    expect(segments).toEqual([
      { text: 'Bé ', picked: false, warningReasons: ['Chi tiết đi lạc trong rừng tối có thể làm trẻ nhỏ sợ.'] },
      { text: 'lạc vào', picked: true, warningReasons: ['Chi tiết đi lạc trong rừng tối có thể làm trẻ nhỏ sợ.'] },
      { text: ' khu rừng tối.', picked: false, warningReasons: ['Chi tiết đi lạc trong rừng tối có thể làm trẻ nhỏ sợ.'] },
    ]);
  });

  it('highlights only matching offset span in StoryView and skips null offsets', () => {
    const html = renderToStaticMarkup(
      <StoryView story={makeStory(sampleWarnings)} selection={null} selectable={false} onSelect={() => {}} />,
    );
    expect(html).toContain('<mark class="safety-hl" data-safety-warning="true" title="Chi tiết đi lạc trong rừng tối có thể làm trẻ nhỏ sợ.">Bé lạc vào khu rừng tối.</mark>');
    expect(html).toContain('Mở đầu nhẹ nhàng.');
    expect(html).not.toContain('Tiêu đề cần xem lại sắc thái.</mark>');
  });

  it('does not highlight in StoryView when showSafetyWarnings is false', () => {
    const html = renderToStaticMarkup(
      <StoryView story={makeStory(sampleWarnings)} selection={null} selectable={false} showSafetyWarnings={false} onSelect={() => {}} />,
    );
    expect(html).not.toContain('safety-hl');
  });

  it('renders advisory box with all warnings (including null offsets) and no blocking controls for parent', () => {
    mockUseStoryReview.mockReturnValue(makeReviewState(sampleWarnings));
    const html = renderToStaticMarkup(
      <ReviewGate storyId={10} ageBand="6-8" actor="parent" onApproved={() => {}} />,
    );
    expect(html).toContain('Lưu ý an toàn (tham khảo)');
    expect(html).toContain('Chi tiết đi lạc trong rừng tối có thể làm trẻ nhỏ sợ.');
    expect(html).toContain('Tiêu đề cần xem lại sắc thái.');
    expect(html).toContain('Đoạn 2');
    expect(html).toContain('Tiêu đề truyện');
    expect(html).toContain('safety-hl');
    expect(html).not.toContain('type="checkbox"');
    expect(html).toContain('Duyệt và tạo minh hoạ');
    expect(html).toMatch(/<button class="btn btn-ok btn-c"[^>]*>(?:(?!<\/button>).)*Duyệt và tạo minh hoạ/);
    expect(html).not.toMatch(/<button class="btn btn-ok btn-c"[^>]*disabled[^>]*>/);
  });

  it('hides advisory box when story has no safety warnings or when actor is creator', () => {
    mockUseStoryReview.mockReturnValue(makeReviewState([]));
    const cleanHtml = renderToStaticMarkup(
      <ReviewGate storyId={10} ageBand="6-8" actor="parent" onApproved={() => {}} />,
    );
    expect(cleanHtml).not.toContain('Lưu ý an toàn (tham khảo)');

    mockUseStoryReview.mockReturnValue(makeReviewState(sampleWarnings));
    const creatorHtml = renderToStaticMarkup(
      <ReviewGate storyId={10} ageBand="6-8" actor="creator" onApproved={() => {}} />,
    );
    expect(creatorHtml).not.toContain('Lưu ý an toàn (tham khảo)');
    expect(creatorHtml).not.toContain('safety-hl');
  });

  it('formats coded reasons consistently in advisory box and highlight title, and handles whitespace reasons and overlapping ranges', () => {
    const codedAndOverlapWarnings: StorySafetyWarningDto[] = [
      {
        category: 'GZ03',
        reason: 'age_band_review',
        kind: 'paragraph',
        name: 'paragraph:1',
        startOffset: paragraphStart,
        endOffset: paragraphEnd,
      },
      {
        category: 'GZ01',
        reason: '   ',
        kind: 'paragraph',
        name: 'paragraph:1',
        startOffset: paragraphStart + 3,
        endOffset: paragraphStart + 10,
      },
    ];
    mockUseStoryReview.mockReturnValue(makeReviewState(codedAndOverlapWarnings));
    const html = renderToStaticMarkup(
      <ReviewGate storyId={10} ageBand="6-8" actor="parent" onApproved={() => {}} />,
    );
    expect(html).toContain('Cần rà soát mức độ phù hợp với nhóm tuổi mục tiêu.');
    expect(html).toContain('Bạn hãy đọc kỹ đoạn này để chắc chắn phù hợp với bé.');
    expect(html).not.toContain('kiểm duyệt viên');
    expect(html).toContain('title="Cần rà soát mức độ phù hợp với nhóm tuổi mục tiêu. • Bạn hãy đọc kỹ đoạn này để chắc chắn phù hợp với bé."');
  });
});

describe('nút tự sửa truyện ở bước duyệt', () => {
  const gate = (canEdit: boolean, locked = false) => {
    const state = makeReviewState();
    mockUseStoryReview.mockReturnValue({ ...state, bundle: { ...state.bundle, summary: { ...state.bundle.summary, canEdit } } });
    return renderToStaticMarkup(<ReviewGate storyId={10} ageBand="6-8" locked={locked} onApproved={() => {}} />);
  };

  it('nằm cạnh tên truyện, trước nội dung và chỉ có một nút', () => {
    const html = gate(true);
    expect(html).toMatch(/Đêm trong rừng<\/h2>.*Tự sửa truyện.*class="story-text/s);
    expect(html.match(/Tự sửa truyện/g)).toHaveLength(1);
  });

  it('không hiện khi truyện bị khoá hoặc không còn được sửa', () => {
    expect(gate(false)).not.toContain('Tự sửa truyện');
    expect(gate(true, true)).not.toContain('Tự sửa truyện');
  });
});

describe('nghe truyện ở bước duyệt', () => {
  const buttons = (at: number | null, speaking: boolean, loading = false) => renderToStaticMarkup(<ListenButtons at={at} speaking={speaking} loading={loading} toggle={() => {}} restart={() => {}} />);

  it('đọc tiêu đề, từng đoạn rồi bài học bé sẽ nghe', () => {
    const story = { ...makeStory(), lessonMessage: 'Bé đã đi cùng bố mẹ.' };
    expect(listeningParts(story)).toEqual(['Đêm trong rừng', 'Mở đầu nhẹ nhàng.', 'Bé lạc vào khu rừng tối.', 'Cuối cùng bé về nhà.', 'Bé đã đi cùng bố mẹ.']);
    expect(listeningParts({ ...story, lessonMessage: null }).at(-1)).toBe('Luôn đi cùng người lớn.');
  });

  it('nút đổi theo lúc chưa nghe, đang nghe và tạm dừng', () => {
    expect(buttons(null, false)).toContain('Nghe truyện');
    expect(buttons(null, false)).not.toContain('Nghe lại từ đầu');
    expect(buttons(0, false, true)).toContain('Đang tạo giọng…');
    expect(buttons(2, true)).toContain('Tạm dừng');
    expect(buttons(2, false)).toContain('Nghe tiếp');
    expect(buttons(2, false)).toContain('Nghe lại từ đầu');
  });

  it('chỉ tô phần đang đọc, và vẫn nghe được khi không còn quyền sửa', () => {
    const html = renderToStaticMarkup(<StoryView story={makeStory()} selection={null} selectable={false} readingIndex={1} onSelect={() => {}} />);
    expect(html.match(/class="reading"/g)).toHaveLength(1);
    expect(html).toMatch(/data-i="1"[^>]*class="reading"/);
    mockUseStoryReview.mockReturnValue(makeReviewState());
    expect(renderToStaticMarkup(<ReviewGate storyId={10} ageBand="6-8" locked onApproved={() => {}} />)).toContain('Nghe truyện');
  });

  it('tô đúng chữ đang đọc trong đoạn đang đọc, kể cả trong phần có lưu ý an toàn', () => {
    const view = (readingChar: number | null, warnings?: StorySafetyWarningDto[]) => renderToStaticMarkup(
      <StoryView story={makeStory(warnings)} selection={null} selectable={false} readingIndex={1} readingChar={readingChar} onSelect={() => {}} />);
    expect(view(3)).toContain('Bé <span class="spoken">lạc</span> vào');
    expect(view(3).match(/class="spoken"/g)).toHaveLength(1);
    expect(view(null)).not.toContain('spoken');
    const all = 'Bé lạc vào khu rừng tối.', start = sampleContent.indexOf(all);
    const warned = view(3, [{ ...sampleWarnings[0], startOffset: start, endOffset: start + all.length }]);
    expect(warned).toMatch(/<mark class="safety-hl"[^>]*>Bé <span class="spoken">lạc<\/span> vào/);
  });

  it('tô chữ đang đọc trong bài học', () => {
    const html = renderToStaticMarkup(<LessonCard message="Cáo nhỏ đã chia bánh." reading readingChar={4} />);
    expect(html).toContain('Cáo <span class="spoken">nhỏ</span> đã');
  });
});

describe('Bài học cho bé ở bước duyệt', () => {
  const story: StoryReviewDto = {
    storyId: 1, versionId: 1, title: 'Cáo nhỏ', content: 'Cáo nhỏ chia bánh.', lesson: 'Biết chia sẻ',
    readabilityAlgorithm: '', readabilityFkgl: null, readabilityFre: null,
  };
  const editor = (lessonMessage?: string | null) => renderToStaticMarkup(
    <StoryEditor story={{ ...story, lessonMessage }} actor="parent" busy={false} onSave={() => {}} onCancel={() => {}} />);

  it('chỉ hiện một bài học: đoạn bé sẽ nghe, hoặc câu ngắn với truyện cũ; nhắc khi còn thiếu', () => {
    const card = (message?: string | null) => renderToStaticMarkup(<LessonCard message={message} lesson="Biết chia sẻ" />);
    expect(card('Cáo nhỏ đã chia bánh cho Thỏ.')).toContain('Cáo nhỏ đã chia bánh cho Thỏ.');
    expect(card('Cáo nhỏ đã chia bánh cho Thỏ.')).not.toContain('Biết chia sẻ');
    expect(card('')).toContain('Truyện chưa có bài học cho bé');
    for (const old of [null, undefined]) expect(card(old)).toContain('<b>Bài học:</b> Biết chia sẻ');
  });

  it('tiêu đề sửa được, tối đa 200 ký tự', () => {
    expect(editor(null)).toMatch(/<input class="inp display" maxLength="200" value="Cáo nhỏ"/);
  });

  it('sửa được mô tả truyện, tối đa 1000 ký tự; máy chủ cũ không trả mô tả thì không hiện ô', () => {
    const withDescription = (description?: string | null) => renderToStaticMarkup(
      <StoryEditor story={{ ...story, description }} actor="creator" busy={false} onSave={() => {}} onCancel={() => {}} />);
    expect(withDescription('Cáo nhỏ đi chợ.')).toMatch(/Mô tả truyện<\/span><textarea[^>]*maxLength="1000"[^>]*>Cáo nhỏ đi chợ\.<\/textarea>/);
    expect(withDescription(null)).toContain('Mô tả truyện');
    expect(withDescription(undefined)).not.toContain('Mô tả truyện');
  });

  it('chỉ sửa Bài học cho bé; truyện cũ chưa có phần này thì viết thêm được, câu bài học ngắn vẫn sửa được', () => {
    expect(editor('Cáo nhỏ đã chia bánh.')).toContain('Cáo nhỏ đã chia bánh.</textarea>');
    expect(editor('')).toContain('Bài học cho bé');
    expect(editor('Cáo nhỏ đã chia bánh.')).not.toContain('Biết chia sẻ');
    expect(editor('')).not.toContain('Biết chia sẻ');
    for (const old of [null, undefined]) {
      expect(editor(old)).toContain('Biết chia sẻ</textarea>');
      expect(editor(old)).toMatch(/Bài học cho bé<\/span><textarea[^>]*maxLength="600"[^>]*><\/textarea>/);
      expect(editor(old)).toContain('Truyện này chưa có phần này');
    }
    expect(editor('')).not.toContain('Truyện này chưa có phần này');
  });
});
