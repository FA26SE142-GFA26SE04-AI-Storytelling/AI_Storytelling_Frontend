import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ListeningList } from '@/app/features/staff/PublicReviewEvidence';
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
  FindingBeforeAfter,
  FindingPreview,
  allVerdictsChosen,
  allVerdictsPassed,
  buildFindingVerdicts,
  findingLocationLabel,
  notPassedCount,
} from '@/app/features/staff/FindingVerdictsSection';
import { CreatorFindingsEntry, CreatorRevisionGuide, canSaveFindingResponse, canMarkFixed, keepsOldMediaNotice, confirmReminder, firstOpenFindingId, findingHighlightRanges, openFindingTabs } from '@/app/features/staff/CreatorFindingsPanel';
import { PartMarker } from '@/app/features/staff/ChangePartsEditor';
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
  storyVersionId: 10,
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
    expect(changePartConfigs('PublicStoryReview', true).map(c => c.value)).toEqual(['metadata', 'cover', 'scene_text', 'scene_image']);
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
    expect(reportedPartConfigs(withIds).map(c => c.value)).toEqual(['metadata', 'cover', 'scene_text', 'scene_image', 'quiz']);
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
    const merged = html(finding({ partType: 'metadata', snapshot: { title: 'Tên truyện', lesson: 'Biết ơn', lessonMessage: 'Bé nhớ cảm ơn bà nhé.' } }));
    expect(merged).toContain('Bé nhớ cảm ơn bà nhé.');
    expect(merged).not.toContain('Biết ơn');
    expect(html(finding({ partType: 'quiz', snapshot: { question: 'Ai nấu cháo?', choices: '["Bà","Ông"]', correctAnswer: 'Bà' } }))).toContain('Bà / Ông');
    expect(html(finding({ partType: 'vocabulary', snapshot: { term: 'ấm áp', definition: 'Dễ chịu' } }))).toContain('Dễ chịu');
    expect(findingLocationLabel(finding())).toBe('Cảnh 1 · Chữ của cảnh');
    expect(findingLocationLabel(finding({ partType: 'cover', sceneIndex: null }))).toBe('Ảnh bìa');
  });

  it('ghi rõ vai trò trong tương tác nghe và đổi mã câu đố sang tiếng Việt', () => {
    const html = (f: B.ModerationFindingDto) => renderToStaticMarkup(<FindingPreview finding={f} />);
    const follow = html(finding({ partType: 'listening', snapshot: { type: 'FollowAction', prompt: 'Bé giúp Vy dán giấy nhé!', options: [
      { text: 'Giấy xanh', isMatch: true, role: 'Item' }, { text: 'Chiếc lá', isMatch: false, role: 'Item' }, { text: 'Bảng gỗ', isMatch: false, role: 'Target' }] } }));
    for (const label of ['Làm theo lời kể', 'Yêu cầu cho bé:', 'Đáp án đúng:', 'Lựa chọn sai:', 'Nơi cần đặt vào:']) expect(follow).toContain(label);
    expect(html(finding({ partType: 'listening', snapshot: { type: 'TrueFalse' } }))).toContain('Phân biệt đúng sai');
    const quiz = html(finding({ partType: 'quiz', snapshot: { type: 'TrueFalse', question: 'Na tưới cây.', correctAnswer: 'false' } }));
    expect(quiz).toContain('Đúng / Sai');
    expect(quiz).toContain('Đáp án đúng:</b> <span class="mod-pre">Sai');
    const list = renderToStaticMarkup(<ListeningList items={[{ type: 'FollowAction', prompt: 'Bé giúp Vy nhé!', characterName: null, sourceQuote: null, hiddenWord: null, hint: null, explanation: null,
      options: [{ text: 'Giấy xanh', isMatch: true, role: 'Item', correctOrder: null, imageUrl: null, imageDescription: null }, { text: 'Bảng gỗ', isMatch: false, role: 'Target', correctOrder: null, imageUrl: null, imageDescription: null }] }]} />);
    expect(list).toContain('Yêu cầu cho bé:');
    expect(list).toContain('Nơi cần đặt vào:</b> Bảng gỗ');
  });

  it('shows what the creator changed next to the marked text and picture', () => {
    const scene = { sceneIndex: 0, sceneText: 'Bông rất hiền.', illustrations: [{ assetId: 2, url: 'https://cdn/new.png?sig=2', visualFocus: 'Bông' }] };
    const current = { scenes: [scene], story: { coverImageUrl: 'https://cdn/bia-moi.png' } } as unknown as B.PublicReviewPackageDto;
    const show = (f: B.ModerationFindingDto, mark?: B.FindingChangeMarkDto) =>
      renderToStaticMarkup(<FindingBeforeAfter finding={f} mark={mark} current={current} />);

    const changedText = show(finding({ sceneIndex: 0, quote: null, snapshot: { sceneText: 'Bông rất thân thiện.' } }));
    expect(changedText).toContain('<ins>hiền</ins>');
    expect(changedText).toContain('Bông rất ');
    expect(show(finding({ sceneIndex: 0, quote: null, snapshot: { sceneText: 'Bông rất hiền.' } }))).not.toContain('<ins>');

    const image = (url: string) => show(finding({ partType: 'scene_image', sceneIndex: 0, snapshot: { url } }));
    expect(image('https://cdn/old.png?sig=1')).toContain('Tranh mới');
    expect(image('https://cdn/old.png?sig=1')).toContain('old.png');
    expect(image('https://cdn/new.png?sig=1')).not.toContain('Tranh mới');

    expect(show(finding({ partType: 'cover', sceneIndex: null, snapshot: { coverImageUrl: 'https://cdn/bia-cu.png' } }))).toContain('Bìa mới');
    expect(show(finding({ partType: 'cover', sceneIndex: null, snapshot: { coverImageUrl: 'https://cdn/bia-moi.png?sig=3' } }))).not.toContain('Bìa mới');

    const word = finding({ partType: 'vocabulary', sceneIndex: null, snapshot: { term: 'ấm áp' } });
    const mark = { status: 'Changed', before: 'Nghĩa · Dễ chịu', after: 'Nghĩa · Êm ái' } as B.FindingChangeMarkDto;
    expect(show(word, mark)).toContain('<ins>Êm</ins>');
    expect(show(word, { ...mark, status: 'Unchanged' })).not.toContain('<ins>');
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
    expect(html).toContain('Đã xác nhận 1/4');
    expect(html).toContain('Xem và phản hồi');
  });

  it('tells the creator responses are locked once the story was resubmitted', () => {
    const html = renderToStaticMarkup(<CreatorFindingsEntry storyId={9} findingCount={4} answeredFindingCount={1} locked />);
    expect(html).toContain('Đã xác nhận 1/4');
    expect(html).toContain('Truyện đã được gửi duyệt lại nên phản hồi đã bị khóa.');
    expect(html).not.toContain('Cần xác nhận đủ mọi mục');
    expect(html).toContain('Xem phản hồi');
  });
});

describe('Đánh dấu lỗi câu đố, từ vựng, tương tác khi nghe', () => {
  const listening = { id: 501, type: 'Checkpoint', prompt: 'Bạn nhỏ thấy thế nào?', sourceQuote: 'Bà nấu cháo.', options: [] } as unknown as B.PublicReviewListeningDto;
  const render = (over: Partial<B.PublicReviewPackageDto> = {}) => {
    mockReviewItem.item = { kind: 'PublicStoryReview', data: data({ listeningInteractions: [listening], ...over }) };
    return renderToStaticMarkup(<PublicStoryReviewPanel id={19} onDecision={() => undefined} />);
  };

  it('mỗi mục học liệu có nút đánh dấu riêng', () => {
    const html = render();
    expect(html).toContain('Đánh dấu lỗi câu đố 1');
    expect(html).toContain('Đánh dấu lỗi từ “ấm áp”');
    expect(html).toContain('Đánh dấu lỗi tương tác 1');
  });

  it('truyện Chỉ đọc/nghe không có học liệu nên không có các nút này', () => {
    expect(render({ readingMediaOnly: true })).not.toMatch(/Đánh dấu lỗi (câu đố|từ|tương tác)/);
  });

  it.each([['quiz', 401], ['vocabulary', 301], ['listening', 501]] as const)('đánh dấu %s kèm ghi chú mẫu gửi được đúng mục', (partType, targetId) => {
    let marks: ChangePartDraft[] = [];
    const press = (match: (label: string) => boolean) => {
      const buttons: ReactElement<{ onClick: () => void; children?: unknown }>[] = [];
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(walk);
        if (!node || typeof node !== 'object' || !('props' in node)) return;
        const el = node as ReactElement<{ onClick: () => void; children?: unknown }>;
        if (el.type === 'button') buttons.push(el);
        walk(el.props.children);
      };
      walk(PartMarker({ partType, targetId, label: 'mục', marks, onChange: next => { marks = next; }, disabled: false }));
      buttons.find(b => match(renderToStaticMarkup(b)))!.props.onClick();
    };

    press(html => html.includes('Đánh dấu lỗi mục'));
    press(html => !/đánh dấu/i.test(html)); // ghi chú mẫu đầu tiên
    const built = buildPublicChangeRequest(data({ listeningInteractions: [listening] }), { generalNote: 'Sửa giúp', parts: marks });
    expect(built).toMatchObject({ ok: true, body: { parts: [{ partType, partId: targetId, note: marks[0].note }] } });
    expect(marks[0].note).not.toBe('');
    // Mức độ lỗi chọn ngay tại chỗ đánh dấu.
    const marker = () => renderToStaticMarkup(<PartMarker partType={partType} targetId={targetId} label="mục" marks={marks} onChange={() => undefined} disabled={false} />);
    expect(marker()).toContain('Mức độ lỗi');
    expect(marker()).not.toContain('Chọn ít nhất một lý do an toàn');
    marks = [{ ...marks[0], severity: 'Safety', safetyReasons: [] }];
    expect(marker()).toContain('Chọn ít nhất một lý do an toàn');
    press(html => html.includes('Bấm để bỏ'));
    expect(marks).toEqual([]);
  });
});

describe('openFindingTabs', () => {
  it('chỉ giữ tab còn mục Kiểm duyệt viên yêu cầu mà chưa trả lời', () => {
    const tabs = openFindingTabs([
      finding({ id: 1, partType: 'scene_text', creatorResponse: 'Fixed' }),
      finding({ id: 2, partType: 'quiz', creatorResponse: null }),
      finding({ id: 3, partType: 'quiz', creatorResponse: 'Explained' }),
      finding({ id: 4, partType: 'cover', creatorResponse: null }),
    ]);
    expect([...tabs]).toEqual(['quiz']);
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

import {
  FINDING_SAFETY_CODES, FINDING_SAFETY_OPTIONS, SeverityBadge, RevisionDueBanner,
  dueSummaryLine, daysLeft, sortSafetyFirst, severityOf, formatDueDate, changesRequestedBannerText,
} from '@/app/features/staff/findingSeverity';

describe('findingSeverity helpers', () => {
  it('has exactly the 10 safety codes and options for each', () => {
    expect(FINDING_SAFETY_CODES).toHaveLength(10);
    expect(FINDING_SAFETY_OPTIONS.map((o) => o.value).sort()).toEqual([...FINDING_SAFETY_CODES].sort());
    expect(FINDING_SAFETY_OPTIONS.map((o) => o.value)).not.toContain('idea_deviation');
  });
  it('treats missing severity as Minor and sorts Safety first (stable)', () => {
    expect(severityOf({})).toBe('Minor');
    const sorted = sortSafetyFirst([
      { id: 1, severity: 'Minor' }, { id: 2, severity: 'Safety' }, { id: 3 }, { id: 4, severity: 'Safety' },
    ]);
    expect(sorted.map((x) => x.id)).toEqual([2, 4, 1, 3]);
  });
  it('renders a Safety badge with reason labels', () => {
    const html = renderToStaticMarkup(<SeverityBadge severity="Safety" reasons={['self_harm']} />);
    expect(html).toContain('An toàn');
  });
  it('summary line: any Safety on a published story => removed now', () => {
    expect(dueSummaryLine({ hasSafety: true, storyPublished: true, deadlineDays: 14, now: new Date('2026-12-20T00:00:00Z') }))
      .toBe('Truyện sẽ bị gỡ khỏi thư viện ngay');
  });
  it('summary line: only Minor on a published story => stays public with due date', () => {
    expect(dueSummaryLine({ hasSafety: false, storyPublished: true, deadlineDays: 14, now: new Date('2026-12-20T12:00:00Z') }))
      .toBe('Truyện vẫn công khai, hạn sửa đến 03/01/2027');
  });
  it('summary line: unpublished story => no extra sentence', () => {
    expect(dueSummaryLine({ hasSafety: false, storyPublished: false, deadlineDays: 14, now: new Date() })).toBeNull();
  });
  it('banner shows due date and days left only while the story is public', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    const html = renderToStaticMarkup(<RevisionDueBanner revisionDueAt="2026-12-30T12:00:00Z" isPublished now={now} />);
    expect(html).toContain('Truyện vẫn đang công khai, cần gửi lại trước 30/12/2026 (còn 10 ngày)');
    expect(html).toContain('creator-report-callout wait');
    expect(renderToStaticMarkup(<RevisionDueBanner revisionDueAt="2026-12-30T12:00:00Z" isPublished={false} now={now} />))
      .not.toContain('còn');
    expect(daysLeft('2026-12-30T12:00:00Z', now)).toBe(10);
  });
  it('banner explains the removal reason once the due date has passed and the story is unpublished', () => {
    const html = renderToStaticMarkup(
      <RevisionDueBanner revisionDueAt="2026-12-10T00:00:00Z" isPublished={false} now={new Date('2026-12-20T00:00:00Z')} />);
    expect(html).toContain('quá hạn');
    expect(html).toContain('creator-report-callout flag');
  });
  it('formats the due date in the viewer\'s local calendar day, like the notification text', () => {
    const iso = '2026-12-30T20:30:00Z';
    const d = new Date(iso);
    expect(formatDueDate(iso)).toBe(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`);
    expect(formatDueDate(d)).toBe(formatDueDate(iso));
  });
  it('moderator banner: kept public shows the due date, otherwise the removed wording', () => {
    const due = new Date(2026, 11, 28, 9, 0).toISOString();
    expect(changesRequestedBannerText({ keptPublic: true, revisionDueAt: due }))
      .toBe('Truyện vẫn công khai, hạn sửa đến 28/12/2026. Đã yêu cầu nhà sáng tạo chỉnh sửa & gửi lại.');
    expect(changesRequestedBannerText({ keptPublic: false, revisionDueAt: null }))
      .toBe('Đã tạm gỡ công khai (nếu có) và yêu cầu nhà sáng tạo chỉnh sửa & gửi lại.');
    expect(changesRequestedBannerText({})).toContain('Đã tạm gỡ công khai');
  });
});

it('validates safety reasons and omits severity for minor findings', () => {
  const draft = row('metadata', '', 'Sửa');
  const validate = (part: ChangePartDraft) => validateChangeParts([part], changePartConfigs('PublicStoryReview'), () => []);
  expect(validate(draft)).toEqual({ ok: true, parts: [{ partType: 'metadata', note: 'Sửa', partId: null }] });
  expect(validate({ ...draft, severity: 'Safety' })).toMatchObject({ ok: false, error: expect.stringContaining('lý do') });
  expect(validate({ ...draft, severity: 'Safety', safetyReasons: ['self_harm'] })).toMatchObject({
    ok: true, parts: [{ severity: 'Safety', safetyReasons: ['self_harm'] }],
  });
});

it('does not report a deadline removal for a revision started early', () => {
  const html = renderToStaticMarkup(<RevisionDueBanner revisionDueAt="2026-12-10T00:00:00Z"
    isPublished={false} expired={false} now={new Date('2026-12-20T00:00:00Z')} />);
  expect(html).not.toContain('quá hạn');
});

describe('ChangePartsEditor severity controls', () => {
  type El = ReactElement<Record<string, unknown>>;
  const deep = (node: unknown): El[] => {
    if (Array.isArray(node)) return node.flatMap(deep);
    if (!node || typeof node !== 'object' || !('props' in node)) return [];
    const el = node as El;
    return [el, ...Object.values(el.props).flatMap(deep)];
  };
  const configs = changePartConfigs('PublicStoryReview');
  const editor = (rows: ChangePartDraft[], onChange: (r: ChangePartDraft[]) => void = () => undefined) =>
    ChangePartsEditor({ rows, onChange, configs, targetsFor: () => [] });
  const radios = (tree: unknown) => deep(tree).filter(el => el.type === 'input' && el.props.type === 'radio');
  const reasonBoxes = (tree: unknown) => deep(tree).filter(el => el.type === 'input' && el.props.type === 'checkbox');

  it('shows Nhẹ/An toàn radios for every row, Nhẹ checked by default, and hides the reason picker', () => {
    const rows = [row('cover', '', 'Bìa mờ'), row('metadata', '', 'Mô tả')];
    const html = renderToStaticMarkup(<ChangePartsEditor rows={rows} onChange={() => undefined} configs={configs} targetsFor={() => []} />);
    expect(html.match(/Mức độ lỗi/g)).toHaveLength(2);
    expect(html.match(/>Nhẹ</g)).toHaveLength(2);
    expect(html.match(/>An toàn</g)).toHaveLength(2);
    expect(html).not.toContain('Chọn ít nhất một lý do an toàn');
    expect(reasonBoxes(editor(rows))).toHaveLength(0);
    expect(radios(editor(rows)).filter(r => r.props.checked === true)).toHaveLength(2);
  });

  it('shows the 10-reason picker only for rows set to An toàn', () => {
    const rows = [{ ...row('cover', '', 'Bìa'), severity: 'Safety' as const, safetyReasons: [] }, row('metadata', '', 'Mô tả')];
    const html = renderToStaticMarkup(<ChangePartsEditor rows={rows} onChange={() => undefined} configs={configs} targetsFor={() => []} />);
    expect(html.match(/Chọn ít nhất một lý do an toàn/g)).toHaveLength(1);
    expect(reasonBoxes(editor(rows))).toHaveLength(10);
  });

  it('clears the chosen reasons when switching back to Nhẹ and emits severity only for Safety', () => {
    const emitted: ChangePartDraft[][] = [];
    const base = [row('cover', '', 'Bìa mờ')];
    // Chọn "An toàn": radio thứ hai của dòng đầu.
    (radios(editor(base, r => emitted.push(r)))[1].props.onChange as () => void)();
    expect(emitted[0][0]).toMatchObject({ severity: 'Safety', safetyReasons: [] });
    // Tick một lý do.
    const safetyRows = [{ ...base[0], severity: 'Safety' as const, safetyReasons: [] as string[] }];
    (reasonBoxes(editor(safetyRows, r => emitted.push(r)))[0].props.onChange as (e: { target: { checked: boolean } }) => void)({ target: { checked: true } });
    const withReason = emitted[1];
    expect(withReason[0].safetyReasons).toEqual([FINDING_SAFETY_CODES[0]]);
    const validate = (rows: ChangePartDraft[]) => validateChangeParts(rows, configs, () => []);
    expect(validate(withReason)).toEqual({
      ok: true,
      parts: [{ partType: 'cover', partId: null, note: 'Bìa mờ', severity: 'Safety', safetyReasons: [FINDING_SAFETY_CODES[0]] }],
    });
    // Quay lại "Nhẹ": lý do bị xoá, payload không còn severity/safetyReasons.
    (radios(editor(withReason, r => emitted.push(r)))[0].props.onChange as () => void)();
    const back = emitted[2];
    expect(back[0]).toMatchObject({ severity: 'Minor', safetyReasons: [] });
    expect(validate(back)).toEqual({ ok: true, parts: [{ partType: 'cover', partId: null, note: 'Bìa mờ' }] });
    expect(renderToStaticMarkup(<ChangePartsEditor rows={back} onChange={() => undefined} configs={configs} targetsFor={() => []} />))
      .not.toContain('Chọn ít nhất một lý do an toàn');
  });
});

describe('Bước Duyệt của bản chỉnh sửa chỉ rõ phần cần sửa', () => {
  const publication = {
    moderationOutcome: 'RequestEditAndResubmit', latestDecisionReason: 'Cần làm rõ hơn', violatedParts: [],
    findingCount: 3, answeredFindingCount: 0,
  } as unknown as B.CreatorPublicationStatus;

  it('liệt kê vị trí, ghi chú và chỗ sửa của từng mục', () => {
    const html = renderToStaticMarkup(<CreatorRevisionGuide storyId={1} publication={publication} onShow={() => {}}
      findings={[finding(), finding({ id: 2, partType: 'vocabulary', sceneIndex: null, note: 'Nghĩa khó hiểu' }),
        finding({ id: 3, partType: 'scene_image', sceneIndex: 1, note: 'Tranh sai nhân vật' })]} />);
    expect(html).toContain('Cảnh 1 · Chữ của cảnh');
    expect(html).toContain('Tránh cảnh trẻ chạy dưới mưa một mình');
    expect(html).toContain('Nghĩa khó hiểu');
    expect(html.split('Xem chỗ cần sửa')).toHaveLength(3);
    expect(html).toContain('bước 7');
    expect(html).toContain('Cần làm rõ hơn');
  });

  it('mục đã trả lời đổi sang xanh hoặc vàng, chỉ mục chưa trả lời còn đỏ', () => {
    const html = renderToStaticMarkup(<CreatorRevisionGuide storyId={1} publication={publication} onShow={() => {}}
      findings={[finding({ creatorResponse: null }), finding({ id: 2, creatorResponse: 'Fixed' }), finding({ id: 3, creatorResponse: 'Explained' })]} />);
    expect(html.match(/pill flag/g)).toHaveLength(1);
    expect(html.match(/pill ok/g)).toHaveLength(2);
    expect(html.match(/pill wait/g)).toHaveLength(2);
    expect(html).toContain('Đã sửa</span>');
    expect(html).toContain('Giải trình</span>');
    expect(html.match(/Xem chỗ cần sửa/g)).toHaveLength(1);
    expect(html.match(/Xem lại/g)).toHaveLength(2);
  });

  it('tô đúng đoạn chữ bị đánh dấu, bỏ qua mục không còn khớp', () => {
    const content = 'Mở đầu. Trời đổ cơn mưa rào. Kết thúc.';
    const ranges = findingHighlightRanges(content, [finding(), finding({ id: 2, quote: 'Câu đã xoá' })]);
    expect(ranges.map(r => content.slice(r.start, r.endExclusive))).toEqual(['Trời đổ cơn mưa rào.']);
    expect(ranges[0].reasons[0]).toContain('Tránh cảnh trẻ chạy dưới mưa một mình');
  });
});

describe('Nhắc người viết xác nhận từng mục', () => {
  const image = finding({ partType: 'scene_image', quote: null, creatorResponse: null, creatorResponseText: null });
  const none = { response: null, text: '' };
  it('chưa phản hồi thì nhắc bấm Đã sửa, có tranh mới thì nói rõ', () => {
    expect(confirmReminder(image, none, true)).toContain('“Đã sửa”');
    expect(confirmReminder(image, none, true, true)).toContain('đã có tranh mới');
    expect(confirmReminder(image, none, false)).toBeNull();
  });
  it('đã chọn mà chưa lưu thì nhắc lưu, lưu rồi thì thôi', () => {
    const fixed = { response: 'Fixed' as const, text: '' };
    expect(confirmReminder(image, fixed, true)).toContain('Chưa lưu');
    expect(confirmReminder({ ...image, creatorResponse: 'Fixed' }, fixed, true)).toBeNull();
  });
});

describe('Mục mở ra khi bấm Xác nhận gói media', () => {
  it('chọn mục đầu tiên chưa lưu phản hồi theo thứ tự hiện trong hộp', () => {
    const done = finding({ id: 1, creatorResponse: 'Fixed' });
    const open = finding({ id: 2, creatorResponse: null });
    const safety = finding({ id: 3, creatorResponse: null, severity: 'Safety' });
    expect(firstOpenFindingId([done, open])).toBe(2);
    expect(firstOpenFindingId([done, open, safety])).toBe(3);
    expect(firstOpenFindingId([done, finding({ id: 4, creatorResponse: 'Explained' })])).toBeNull();
    expect(firstOpenFindingId([])).toBeNull();
  });
});

describe('Báo trước Giải trình là giữ bản cũ', () => {
  const image = finding({ partType: 'scene_image', quote: null, creatorResponse: null, creatorResponseText: null });
  const explained = { response: 'Explained' as const, text: 'Lý do' };
  it('chọn Giải trình cho tranh hoặc giọng đọc trước bước 7 thì báo trước và chỉ cách để có bản mới', () => {
    expect(keepsOldMediaNotice(image, explained, false)).toContain('giữ tranh cũ');
    expect(keepsOldMediaNotice(image, explained, false)).toContain('“Bỏ chọn”');
    expect(keepsOldMediaNotice({ ...image, partType: 'scene_audio' }, explained, false)).toContain('giữ giọng đọc cũ');
  });
  it('đã lưu Giải trình thì chỉ cách làm lại ở bước 7, không nhắc nút Bỏ chọn', () => {
    const saved = keepsOldMediaNotice({ ...image, creatorResponse: 'Explained', creatorResponseText: 'Lý do' }, explained, false);
    expect(saved).toContain('giữ tranh cũ');
    expect(saved).toContain('bước 7');
    expect(saved).not.toContain('Bỏ chọn');
  });
  it('không báo khi chưa chọn, khi đã ở bước 7 hoặc với phần chữ', () => {
    expect(keepsOldMediaNotice(image, { response: null, text: '' }, false)).toBeNull();
    expect(keepsOldMediaNotice(image, explained, true)).toBeNull();
    expect(keepsOldMediaNotice({ ...image, partType: 'scene_text' }, explained, true)).toBeNull();
  });
});

describe('canMarkFixed', () => {
  it('tranh và giọng đọc chưa tới bước 7 thì chưa khai "Đã sửa" được; phần chữ thì được', () => {
    expect(canMarkFixed('scene_image', true)).toBe(false);
    expect(canMarkFixed('scene_audio', true)).toBe(false);
    expect(canMarkFixed('scene_image', false, 'AI_FIX_MEDIA_NOT_READY')).toBe(false);
    expect(canMarkFixed('scene_image', false, 'AI_FIX_ATTEMPTS_EXHAUSTED')).toBe(true);
    expect(canMarkFixed('scene_image', false)).toBe(true);
    expect(canMarkFixed('scene_text', true)).toBe(true);
  });
});
