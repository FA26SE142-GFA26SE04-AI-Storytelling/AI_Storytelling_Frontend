import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type * as B from '@/app/types/backendContracts';
import type { ReviewPackage } from '@/app/services/moderationService';
import {
  MAX_CHANGE_PARTS,
  buildPublicChangeRequest,
  changePartConfigs,
  changeTargetOptions,
  newPartDraft,
  reportedPartConfigs,
  reportedTargetOptions,
  validateChangeParts,
  type ChangePartDraft,
  type ChangeReviewItem,
} from '@/app/features/staff/changeRequestOptions';
import ChangePartsEditor from '@/app/features/staff/ChangePartsEditor';
import FindingVerdictsSection, {
  FindingPreview,
  allVerdictsChosen,
  allVerdictsPassed,
  buildFindingVerdicts,
  findingLocationLabel,
  notPassedCount,
} from '@/app/features/staff/FindingVerdictsSection';
import { CreatorFindingsEntry, canSaveFindingResponse } from '@/app/features/staff/CreatorFindingsPanel';
import PublicStoryReviewPanel from '@/app/features/staff/PublicStoryReviewPanel';

const mockReviewItem = {
  item: null as ReviewPackage | null,
  message: '',
  claimBlocked: false,
  busy: false,
  act: vi.fn(async () => true),
  patch: vi.fn(),
  refresh: vi.fn(),
};
vi.mock('@/app/features/staff/useReviewItem', () => ({ useReviewItem: () => mockReviewItem }));

const finding = (over: Partial<B.ModerationFindingDto> = {}): B.ModerationFindingDto => ({
  id: 1, partType: 'scene_text', partId: 701, sceneIndex: 0, quote: 'Trời đổ cơn mưa rào.',
  snapshot: { sceneIndex: 0, sceneText: 'Trời đổ cơn mưa rào. Minh chạy vào nhà.', quote: 'Trời đổ cơn mưa rào.' },
  note: 'Tránh cảnh trẻ chạy dưới mưa một mình', creatorResponse: null, creatorResponseText: null, respondedAt: null,
  verdict: null, verdictAt: null, previousFindingId: null, ...over,
});

const data = (over: Partial<B.PublicReviewPackageDto> = {}): B.PublicReviewPackageDto => ({
  itemId: 19, storyId: 44, storyVersionId: 100, versionNo: 4, isResubmission: false, proposedLabels: [],
  story: { title: 'Mái Nhà Ấm Áp', description: null, genre: 'Gia đình', ageBand: '9-10', readingLevel: 2, vocabularyLevel: 'Trung bình', language: 'vi', moralLesson: null, coverImageUrl: null, labels: [] },
  version: { title: 'Mái Nhà Ấm Áp', outlineOpening: null, outlineDevelopment: null, outlineEnding: null, content: 'Nội dung', lesson: null },
  scenes: [
    { sceneId: 701, sceneIndex: 0, sceneText: 'Trời đổ cơn mưa rào.   Minh chạy vào nhà.', visualDescription: null, viewed: true, illustrations: [], segments: [] },
    { sceneId: 702, sceneIndex: 1, sceneText: 'Bà nấu cháo.', visualDescription: null, viewed: true, illustrations: [], segments: [] },
  ],
  vocabulary: [{ id: 301, term: 'ấm áp', definition: 'Dễ chịu' }],
  quizzes: [{ id: 401, type: 'MultipleChoice', question: 'Ai nấu cháo?', correctAnswer: 'Bà', choices: '["Bà","Ông"]' }],
  listeningInteractions: [],
  discussionQuestions: [],
  flags: [], allFlagsResolved: true,
  progress: { totalScenes: 2, missingSceneIds: [], audioHeardCount: 0, missingWarningSegmentIds: [], needsAtLeastOneAudio: false, requiredViewsComplete: true },
  checklist: { allPassed: true, safety: true, ageFit: true, education: true, language: true, copyright: true, image: true, audio: true, interaction: true },
  approveBlockers: [], canApprove: true, previousModeratorName: null, reviewHistory: [],
  ...over,
});

const publicItem = (over: Partial<B.PublicReviewPackageDto> = {}): ChangeReviewItem => ({ kind: 'PublicStoryReview', data: data(over) });
const row = (partType: string, targetId: string, note: string, quote = ''): ChangePartDraft => ({ ...newPartDraft(partType, targetId), note, quote });

describe('validateChangeParts / buildPublicChangeRequest', () => {
  const item = publicItem();
  const configs = changePartConfigs('PublicStoryReview');
  const targets = (partType: string) => changeTargetOptions(item, partType);

  it('builds several parts with cover, quote (whitespace collapsed) and per-part notes', () => {
    const result = validateChangeParts([
      row('scene_text', '701', 'Sửa câu này', '  Trời đổ cơn mưa rào.  Minh chạy '),
      row('scene_image', '702', 'Tranh chưa đúng'),
      row('cover', '', 'Bìa mờ'),
      row('metadata', '', 'Mô tả dài dòng'),
    ], configs, targets);
    expect(result).toEqual({
      ok: true,
      parts: [
        { partType: 'scene_text', partId: 701, quote: 'Trời đổ cơn mưa rào. Minh chạy', note: 'Sửa câu này' },
        { partType: 'scene_image', partId: 702, note: 'Tranh chưa đúng' },
        { partType: 'cover', partId: null, note: 'Bìa mờ' },
        { partType: 'metadata', partId: null, note: 'Mô tả dài dòng' },
      ],
    });
  });

  it('rejects missing parts, quotes outside the scene, empty notes and more than 50 parts (carried count included)', () => {
    expect(validateChangeParts([], configs, targets)).toEqual({ ok: false, error: 'Vui lòng thêm ít nhất một vị trí cần sửa.' });
    expect(validateChangeParts([], configs, targets, 2)).toEqual({ ok: true, parts: [] });
    expect(validateChangeParts([row('scene_text', '701', 'Sửa', 'Câu không có trong cảnh')], configs, targets))
      .toEqual({ ok: false, error: 'Vị trí 1: câu trích không có trong chữ của cảnh đã chọn.' });
    expect(validateChangeParts([row('scene_text', '701', 'Sửa', 'x'.repeat(501))], configs, targets))
      .toMatchObject({ ok: false, error: expect.stringContaining('tối đa 500') });
    expect(validateChangeParts([row('metadata', '', '   ')], configs, targets)).toMatchObject({ ok: false, error: expect.stringContaining('Vị trí 1') });
    expect(validateChangeParts([row('quiz', '', 'Sửa')], configs, targets)).toMatchObject({ ok: false, error: expect.stringContaining('chọn nội dung cần sửa') });
    expect(validateChangeParts([row('metadata', '', 'a'.repeat(1001))], configs, targets)).toMatchObject({ ok: false });
    const many = Array.from({ length: MAX_CHANGE_PARTS }, () => row('metadata', '', 'Sửa'));
    expect(validateChangeParts(many, configs, targets).ok).toBe(true);
    expect(validateChangeParts(many, configs, targets, 1)).toMatchObject({ ok: false, error: expect.stringContaining('Tối đa 50') });
  });

  it('ignores the quote for non-text parts and requires a separate general note', () => {
    const result = validateChangeParts([row('scene_image', '701', 'Tranh mờ', 'Trời đổ')], configs, targets);
    expect(result).toEqual({ ok: true, parts: [{ partType: 'scene_image', partId: 701, note: 'Tranh mờ' }] });
    expect(buildPublicChangeRequest(data(), { generalNote: '  ', parts: [row('cover', '', 'Bìa mờ')] })).toEqual({ ok: false, error: 'Vui lòng nhập ghi chú chung.' });
    expect(buildPublicChangeRequest(data(), { generalNote: 'x'.repeat(2001), parts: [row('cover', '', 'Bìa mờ')] })).toMatchObject({ ok: false });
  });

  it('sends findingVerdicts and allows zero new parts when a Chưa đạt finding is carried over', () => {
    const verdicts: B.FindingVerdictDto[] = [{ findingId: 1, verdict: 'NotPassed', noteOverride: 'Vẫn chưa sửa' }, { findingId: 2, verdict: 'Passed' }];
    expect(buildPublicChangeRequest(data(), { generalNote: 'Còn lỗi', parts: [], findingVerdicts: verdicts, carriedCount: 1 })).toEqual({
      ok: true,
      kind: 'PublicStoryReview',
      body: { generalNote: 'Còn lỗi', parts: [], targetVersionId: 100, findingVerdicts: verdicts },
    });
    expect(buildPublicChangeRequest(data(), { generalNote: 'Còn lỗi', parts: [], findingVerdicts: verdicts, carriedCount: 0 }).ok).toBe(false);
  });

  it('keeps reading-only stories away from learning parts', () => {
    const readingOnly = data({ readingMediaOnly: true });
    expect(changePartConfigs('PublicStoryReview', true).map(c => c.value)).toEqual(['metadata', 'cover', 'scene_text', 'scene_image', 'scene_audio']);
    expect(buildPublicChangeRequest(readingOnly, { generalNote: 'Sửa', parts: [row('quiz', '401', 'Sửa')], readingMediaOnlyVerified: true }).ok).toBe(false);
    expect(buildPublicChangeRequest(readingOnly, { generalNote: 'Sửa', parts: [row('cover', '', 'Bìa mờ')], readingMediaOnlyVerified: true }))
      .toMatchObject({ ok: true, body: { readingMediaOnlyVerified: true } });
  });
});

describe('Content report targets', () => {
  const detail = {
    itemId: 28, reportId: 8, reason: 'Other', description: null, attachmentUrl: null, isReviewItem: false, requestedByUserId: null, requestedByName: null,
    itemStatus: 'Claimed', createdAt: '2026-12-20T00:00:00Z', story: {} as B.ReportedStoryDto, version: null,
    scenes: [{ sceneIndex: 0, text: 'Cảnh một', imageUrls: [], audioUrls: [] }], vocabulary: [], quizzes: [], listening: [],
  } as B.ContentReportDetailDto;

  it('falls back to parts that need no id when an older report lacks scene or item ids', () => {
    expect(reportedPartConfigs(detail).map(c => c.value)).toEqual(['metadata', 'cover']);
  });

  it('offers scenes and learning items from the ids the report carries', () => {
    const withIds = {
      ...detail,
      scenes: [{ sceneId: 31, sceneIndex: 0, text: 'Cảnh một', imageUrls: [], audioUrls: [] }],
      quizzes: [{ id: 5, type: 'MultipleChoice', question: 'Ai?', correctAnswer: 'A', choices: null }],
    } as B.ContentReportDetailDto;
    expect(reportedPartConfigs(withIds).map(c => c.value)).toEqual(['metadata', 'cover', 'scene_text', 'scene_image', 'scene_audio', 'quiz']);
    expect(reportedTargetOptions(withIds, 'scene_text')).toMatchObject([{ id: 31, sceneText: 'Cảnh một' }]);
    const checked = validateChangeParts([row('scene_text', '31', 'Sửa', 'Cảnh một')], reportedPartConfigs(withIds), p => reportedTargetOptions(withIds, p));
    expect(checked).toEqual({ ok: true, parts: [{ partType: 'scene_text', partId: 31, quote: 'Cảnh một', note: 'Sửa' }] });
  });
});

describe('Finding verdict helpers', () => {
  const findings = [finding({ id: 1 }), finding({ id: 2, partType: 'cover', partId: null, sceneIndex: null })];

  it('tracks chosen / passed state and builds findingVerdicts', () => {
    expect(allVerdictsChosen(findings, {})).toBe(false);
    const half = { 1: { verdict: 'Passed' as const, noteOverride: '' } };
    expect(allVerdictsChosen(findings, half)).toBe(false);
    expect(buildFindingVerdicts(findings, half)).toEqual([{ findingId: 1, verdict: 'Passed' }]);
    const mixed = { ...half, 2: { verdict: 'NotPassed' as const, noteOverride: '  Bìa vẫn mờ  ' } };
    expect(allVerdictsChosen(findings, mixed)).toBe(true);
    expect(allVerdictsPassed(findings, mixed)).toBe(false);
    expect(notPassedCount(findings, mixed)).toBe(1);
    expect(buildFindingVerdicts(findings, mixed)).toEqual([{ findingId: 1, verdict: 'Passed' }, { findingId: 2, verdict: 'NotPassed' }]);
    expect(buildFindingVerdicts(findings, mixed, true)).toEqual([
      { findingId: 1, verdict: 'Passed' }, { findingId: 2, verdict: 'NotPassed', noteOverride: 'Bìa vẫn mờ' },
    ]);
    const passed = { 1: { verdict: 'Passed' as const, noteOverride: '' }, 2: { verdict: 'Passed' as const, noteOverride: 'bỏ qua' } };
    expect(allVerdictsPassed(findings, passed)).toBe(true);
    expect(buildFindingVerdicts(findings, passed, true).every(v => !('noteOverride' in v))).toBe(true);
  });

  it('validates the creator response', () => {
    expect(canSaveFindingResponse({ response: null, text: '' })).toBe(false);
    expect(canSaveFindingResponse({ response: 'Fixed', text: '' })).toBe(true);
    expect(canSaveFindingResponse({ response: 'Explained', text: '   ' })).toBe(false);
    expect(canSaveFindingResponse({ response: 'Explained', text: 'Vì cảnh này cần giữ' })).toBe(true);
    expect(canSaveFindingResponse({ response: 'Explained', text: 'x'.repeat(1001) })).toBe(false);
  });
});

describe('Findings UI', () => {
  it('previews every part type from the server snapshot', () => {
    const html = (f: B.ModerationFindingDto) => renderToStaticMarkup(<FindingPreview finding={f} />);
    expect(html(finding())).toContain('Trời đổ cơn mưa rào. Minh chạy vào nhà.');
    expect(html(finding({ partType: 'scene_image', snapshot: { url: 'https://cdn.example/a.png?sig=1' } }))).toContain('src="https://cdn.example/a.png?sig=1"');
    expect(html(finding({ partType: 'scene_image', snapshot: { sceneIndex: 0 } }))).toContain('chưa có tranh');
    expect(html(finding({ partType: 'scene_audio', snapshot: { url: 'https://cdn.example/a.mp3?sig=1' } }))).toContain('<audio');
    expect(html(finding({ partType: 'scene_audio', snapshot: { url: 'javascript:alert(1)' } }))).not.toContain('<audio');
    expect(html(finding({ partType: 'cover', snapshot: { coverImageUrl: 'https://cdn.example/c.png' } }))).toContain('c.png');
    expect(html(finding({ partType: 'metadata', snapshot: { title: 'Tên truyện', lesson: 'Biết ơn' } }))).toContain('Biết ơn');
    expect(html(finding({ partType: 'quiz', snapshot: { question: 'Ai nấu cháo?', choices: '["Bà","Ông"]', correctAnswer: 'Bà' } }))).toContain('Bà / Ông');
    expect(html(finding({ partType: 'vocabulary', snapshot: { term: 'ấm áp', definition: 'Dễ chịu' } }))).toContain('Dễ chịu');
    expect(findingLocationLabel(finding())).toBe('Cảnh 1 · Chữ của cảnh');
    expect(findingLocationLabel(finding({ partType: 'cover', sceneIndex: null }))).toBe('Ảnh bìa');
  });

  it('renders the verdict section with creator responses and the optional note only for Chưa đạt', () => {
    const findings = [
      finding({ id: 1, creatorResponse: 'Fixed' }),
      finding({ id: 2, partType: 'metadata', partId: null, sceneIndex: null, snapshot: { title: 'Tên' }, creatorResponse: 'Explained', creatorResponseText: 'Giữ nguyên vì phù hợp lứa tuổi' }),
    ];
    const html = renderToStaticMarkup(
      <FindingVerdictsSection
        findings={findings}
        value={{ 1: { verdict: 'NotPassed', noteOverride: '' }, 2: { verdict: 'Passed', noteOverride: '' } }}
        onChange={() => undefined}
      />,
    );
    expect(html).toContain('Mục lỗi vòng trước (2)');
    expect(html).toContain('Đã chọn 2/2 mục');
    expect(html).toContain('Creator báo đã sửa');
    expect(html).toContain('Giữ nguyên vì phù hợp lứa tuổi');
    expect(html).toContain('Ghi chú mới cho vòng sau');
    expect(html.match(/Ghi chú mới cho vòng sau/g)).toHaveLength(1);
    expect(renderToStaticMarkup(<FindingVerdictsSection findings={[]} value={{}} onChange={() => undefined} />)).toBe('');
  });

  it('renders ChangePartsEditor rows: quote only for scene text, remove disabled for the last row', () => {
    const item = publicItem();
    const rows = [row('scene_text', '701', 'Sửa'), row('cover', '', 'Bìa mờ')];
    const html = renderToStaticMarkup(
      <ChangePartsEditor rows={rows} onChange={() => undefined} configs={changePartConfigs('PublicStoryReview')} targetsFor={p => changeTargetOptions(item, p)} />,
    );
    expect(html).toContain('Vị trí 1');
    expect(html).toContain('Vị trí 2');
    expect(html.match(/Câu trích trong cảnh/g)).toHaveLength(1);
    expect(html).toContain('Thêm vị trí');
    expect(html).toContain('(2/50)');
    const single = renderToStaticMarkup(
      <ChangePartsEditor rows={[row('cover', '', '')]} onChange={() => undefined} configs={changePartConfigs('PublicStoryReview')} targetsFor={() => []} />,
    );
    expect(single).toMatch(/aria-label="Xoá vị trí 1"[^>]*disabled/);
    const carried = renderToStaticMarkup(
      <ChangePartsEditor rows={[]} onChange={() => undefined} configs={changePartConfigs('PublicStoryReview')} targetsFor={() => []} carriedCount={3} />,
    );
    expect(carried).toContain('3 mục Chưa đạt');
    expect(carried).toContain('(3/50)');
  });

  it('shows the creator answered x/y summary only when the latest round has findings', () => {
    expect(renderToStaticMarkup(<CreatorFindingsEntry storyId={9} findingCount={0} />)).toBe('');
    const html = renderToStaticMarkup(<CreatorFindingsEntry storyId={9} findingCount={4} answeredFindingCount={1} />);
    expect(html).toContain('Đã phản hồi 1/4');
    expect(html).toContain('Xem và phản hồi');
  });

  it('tells the creator responses are locked once the story was resubmitted', () => {
    const html = renderToStaticMarkup(<CreatorFindingsEntry storyId={9} findingCount={4} answeredFindingCount={1} locked />);
    expect(html).toContain('Đã phản hồi 1/4');
    expect(html).toContain('Truyện đã được gửi duyệt lại nên phản hồi đã bị khóa.');
    expect(html).not.toContain('Cần phản hồi đủ mọi mục');
    expect(html).toContain('Xem phản hồi');
  });
});

describe('PublicStoryReviewPanel with previous findings', () => {
  const previous = [finding({ id: 1, creatorResponse: 'Fixed' }), finding({ id: 2, partType: 'cover', partId: null, sceneIndex: null, snapshot: { coverImageUrl: null } })];
  const render = (over: Partial<B.PublicReviewPackageDto>) => {
    mockReviewItem.item = { kind: 'PublicStoryReview', data: data({ isResubmission: true, ...over }) };
    return renderToStaticMarkup(<PublicStoryReviewPanel id={19} onDecision={() => undefined} />);
  };

  it('blocks approving and explains why until every previous finding has a verdict', () => {
    const html = render({ previousFindings: previous });
    expect(html).toContain('Mục lỗi vòng trước (2)');
    expect(html).toContain('Chọn Đạt hoặc Chưa đạt cho đủ 2 mục lỗi vòng trước');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Duyệt và công khai/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Yêu cầu sửa/);
  });

  it('keeps the usual decision buttons enabled for a first submission and shows the item\'s own findings', () => {
    const html = render({ isResubmission: false, previousFindings: [], findings: [finding({ id: 9 })] });
    expect(html).not.toContain('Mục lỗi vòng trước');
    expect(html).toContain('Mục lỗi đã ghi cho hồ sơ này (1)');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Duyệt và công khai/);
  });
});
