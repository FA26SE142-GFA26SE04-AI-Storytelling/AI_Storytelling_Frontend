import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { MediaGenerationIssue, MediaProgressDto, StoryMediaPackage } from '@/app/types/aiStory';
import { mediaIssueLabel, mediaIssueMessage, mediaIssuesOf, mediaWaitNotice } from '@/app/features/story-workflow/mediaIssues';
import { createHost } from '@/tests/unit/helpers/hookHost';

const api = vi.hoisted(() => ({ listening: vi.fn() }));
vi.mock('react', async (original) => {
  const { hooks } = await import('@/tests/unit/helpers/hookHost');
  return { ...await original<typeof import('react')>(), ...hooks };
});
vi.mock('react-dom', async (original) => ({ ...await original<typeof import('react-dom')>(), createPortal: (node: ReactNode) => node }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { getListeningMedia: api.listening } }));
import MediaIssues, { ListeningMediaRows } from '@/app/features/studio/MediaIssues';

const issue: MediaGenerationIssue = { sceneId: 12, sceneIndex: 1, assetId: 42, type: 'Illustration', targetId: 7,
  itemNumber: 2, status: 'Failed', errorCode: 'MEDIA_PROVIDER_TIMEOUT', attemptCount: 3, nextRetryAt: null };
const progress = { storyId: 33, approvedStoryVersionId: 49, packageRevision: 1, errorCode: 'MEDIA_PROVIDER_TIMEOUT', issues: [issue] } as MediaProgressDto;
const pack = { storyId: 33, storyVersionId: 49, packageRevision: 1, scenes: [{ sceneId: 12, sceneIndex: 1,
  illustrations: [{ beatId: 7, beatOrder: 1, assetId: 42, status: 'Failed' }],
  audio: [{ segmentId: 8, segmentOrder: 0, assetId: 43, status: 'Failed' }],
}] } as StoryMediaPackage;

describe('Media diagnostics tied to backend scene and asset IDs', () => {
  it('renders scene, picture number, actionable navigation and timeout explanation', () => {
    expect(mediaIssueLabel(issue)).toBe('Cảnh 2 · Tranh 2');
    const html = renderToStaticMarkup(<MediaIssues progress={progress} onSelectScene={() => {}}/>);
    expect(html).toContain('Cảnh 2 · Tranh 2');
    expect(html).toContain('Xử lý quá thời gian chờ.');
    expect(html).toContain('Dịch vụ AI phản hồi quá chậm.');
    expect(html).not.toContain('MEDIA_PROVIDER_TIMEOUT');
    expect(html).not.toContain('Asset #42');
    expect(html).toContain('<button');
  });
  it('distinguishes queued and processing retries from terminal failures', () => {
    expect(mediaIssueMessage({ ...issue, status: 'Pending' })).toContain('tự thử lại');
    expect(mediaIssueMessage({ ...issue, status: 'Processing' })).toContain('Đang xử lý lại');
    expect(mediaIssueLabel({ ...issue, type: 'TtsAudio', itemNumber: 1 })).toBe('Cảnh 2 · Giọng đọc đoạn 1');
  });
  it('distinguishes storage failures from AI quotas and audio validation', () => {
    const failed = { ...issue, status: 'Failed', type: 'TtsAudio' as const };
    expect(mediaIssueMessage({ ...failed, errorCode: 'MEDIA_STORAGE_UPLOAD_RATE_LIMITED' }))
      .toBe('Kho media đang giới hạn lượt tải lên.');
    expect(mediaIssueMessage({ ...failed, errorCode: 'MEDIA_STORAGE_UPLOAD_QUOTA_EXCEEDED' }))
      .toBe('Kho media đã hết hạn mức. Hãy nâng gói hoặc dọn kho rồi thử lại.');
    expect(mediaIssueMessage({ ...failed, errorCode: 'GEMINI_TTS_HTTP_429' }))
      .toBe('Dịch vụ AI đang giới hạn lượt yêu cầu.');
    expect(mediaIssueMessage({ ...failed, errorCode: 'AUDIO_QUALITY_GATE_FAILED' }))
      .toBe('Giọng đọc không đạt kiểm tra chất lượng.');
  });
  it('shows manual review even when the API returns a generic generation error', () => {
    expect(mediaIssueMessage({ ...issue, status: 'ManualReview', errorCode: 'IMAGE_GENERATION_FAILED' }))
      .toBe('Cần kiểm tra thủ công trước khi sử dụng.');
  });
  it('uses failed package assets only for older servers and does not invent individual error codes', () => {
    const old = { ...progress, issues: undefined };
    expect(mediaIssuesOf(old, pack).map(x => [x.type, x.itemNumber, x.errorCode])).toEqual([
      ['Illustration', 1, 'MEDIA_ITEM_INCOMPLETE'], ['TtsAudio', 1, 'MEDIA_ITEM_INCOMPLETE'],
    ]);
    expect(mediaIssuesOf(old, { ...pack, packageRevision: 2 })).toEqual([]);
    expect(mediaIssuesOf(old, { ...pack, storyVersionId: 50 })).toEqual([]);
    expect(mediaIssuesOf({ ...progress, issues: [] }, pack)).toEqual([]);
  });
  it('does not show old errors after media is generated or ready', () => {
    expect(mediaIssuesOf({ ...progress, isGenerated: true }, pack)).toEqual([]);
    expect(renderToStaticMarkup(<MediaIssues progress={{ ...progress, isReady: true }}/>)).toBe('');
  });
  it('tells the user after five minutes that pictures are waiting for a busy AI service', () => {
    const since = Date.parse('2026-12-22T06:00:00Z');
    const images = { waitingCount: 2, waitingSince: '2026-12-22T06:00:00Z', stopsWaitingAt: '2026-12-22T06:30:00Z' };
    const waiting = { ...progress, issues: [], errorCode: null, images } as unknown as MediaProgressDto;
    expect(mediaWaitNotice(waiting, since + 4 * 60_000)).toBeNull();
    expect(mediaWaitNotice(waiting, since + 7 * 60_000)).toContain('2 ảnh đã chờ 7 phút. Hệ thống vẫn tự thử lại tới');
    expect(mediaWaitNotice(waiting, since + 31 * 60_000)).toContain('lần cuối');
    expect(mediaWaitNotice({ ...waiting, isGenerated: true }, since + 7 * 60_000)).toBeNull();
    expect(mediaWaitNotice(progress, since)).toBeNull();
    expect(renderToStaticMarkup(<MediaIssues progress={waiting}/>)).toContain('Dịch vụ AI đang quá tải');
    expect(mediaIssueMessage({ ...issue, errorCode: 'MEDIA_PROVIDER_WAIT_EXCEEDED' })).toContain('ngừng tự thử');
  });
  it('names a listening picture that stopped, and stays quiet while it is still retrying', () => {
    const listeningIssues = [{ interactionId: 174, assetId: 9, canSkip: true, errorCode: 'GEMINI_IMAGE_LIKENESS_REFUSED', message: 'Chưa vẽ được tranh “Chó Đốm” cho tương tác “Sơ đồ quan hệ nhân vật” ở cảnh 7.' }];
    const stopped = { ...progress, issues: [], jobStatus: 'Failed', errorCode: 'GEMINI_IMAGE_LIKENESS_REFUSED', listeningIssues };
    const html = renderToStaticMarkup(<MediaIssues progress={stopped}/>);
    expect(html).toContain('1 mục media cần kiểm tra');
    expect(html).toContain('“Chó Đốm”');
    expect(html).toContain('giống một nhân vật có bản quyền');
    expect(html).not.toContain('chưa thể xác định cảnh');
    expect(renderToStaticMarkup(<MediaIssues progress={{ ...stopped, jobStatus: 'Processing', errorCode: null }}/>)).toBe('');
    expect(html).not.toContain('Bỏ tương tác này');
    const skip = { busy: false, note: '', run: () => {} };
    const twice = { ...stopped, listeningIssues: [...listeningIssues, { ...listeningIssues[0], assetId: 10 }] };
    expect(renderToStaticMarkup(<MediaIssues progress={twice} skip={skip}/>).split('Bỏ tương tác này').length).toBe(2);
    const last = { ...stopped, listeningIssues: [{ ...listeningIssues[0], canSkip: false }] };
    expect(renderToStaticMarkup(<MediaIssues progress={last} skip={skip}/>)).not.toContain('Bỏ tương tác này');
  });
  it('explains illustrations rejected for containing text after retries are exhausted', () => {
    expect(mediaIssueMessage({ ...issue, errorCode: 'ILLUSTRATION_RETRY_EXHAUSTED' }))
      .toBe('AI đã vẽ lại nhiều lần nhưng tranh vẫn chưa đạt.');
    expect(mediaIssueMessage({ ...issue, status: 'ManualReview', errorCode: 'ILLUSTRATION_CONTAINS_TEXT' }))
      .toBe('Tranh AI vẽ có chữ nên không dùng được. Hãy tạo lại mục này.');
    expect(mediaIssueMessage({ ...issue, errorCode: 'SOMETHING_NEW' })).toBe('Chưa vẽ được tranh này.');
  });
  it('offers package retry for stopped items, locked with a reason while other media is still generating', () => {
    const exhausted = { ...progress, issues: [{ ...issue, errorCode: 'ILLUSTRATION_RETRY_EXHAUSTED' }] };
    const open = renderToStaticMarkup(<MediaIssues progress={exhausted} retry={{ run: () => {}, disabled: false, blockedReason: null }}/>);
    expect(open).toContain('Vẽ lại tranh lỗi');
    expect(open).not.toMatch(/<button[^>]*disabled=""[^>]*><svg[^]*?<\/svg>Vẽ lại tranh lỗi/);
    const reason = 'Có thể thử lại sau khi hệ thống tạo xong các mục còn lại.';
    const blocked = renderToStaticMarkup(<MediaIssues progress={exhausted} retry={{ run: () => {}, disabled: false, blockedReason: reason }}/>);
    expect(blocked).toMatch(/<button[^>]*disabled=""[^>]*><svg[^]*?<\/svg>Vẽ lại tranh lỗi/);
    expect(blocked).toContain(reason);
    const mixed = renderToStaticMarkup(<MediaIssues progress={{ ...progress, issues: [{ ...issue, errorCode: 'X' }, { ...issue, assetId: 43, type: 'TtsAudio', errorCode: 'X' }] }} retry={{ run: () => {}, disabled: false, blockedReason: null }}/>);
    expect(mixed).toContain('Thử lại mục lỗi');
    const waiting = renderToStaticMarkup(<MediaIssues progress={{ ...progress, issues: [{ ...issue, status: 'Pending' }] }} retry={{ run: () => {}, disabled: false, blockedReason: null }}/>);
    expect(waiting).not.toContain('Vẽ lại tranh lỗi');
  });
  it('names the missing age-specific listening sets instead of a generic media failure', () => {
    const html = renderToStaticMarkup(<MediaIssues progress={{ ...progress, errorCode: 'MEDIA_PACKAGE_INCOMPLETE', issues: [],
      missingListeningAges: [6, 7, 8] }}/>);
    expect(html).toContain('Thiếu bộ tương tác nghe cho bé 6, 7, 8 tuổi');
    expect(html).not.toContain('Hệ thống chưa hoàn tất tạo hình ảnh và giọng đọc');
    expect(html).not.toContain('chưa thể xác định cảnh');
    expect(html).toContain('Bấm Thử lại để hệ thống tạo bổ sung');
  });
  it('tells the user missing listening sets are being generated while the backend recovers them', () => {
    const html = renderToStaticMarkup(<MediaIssues progress={{ ...progress, jobStatus: 'Pending', errorCode: null, issues: [],
      missingListeningAges: [7, 8] }}/>);
    expect(html).toContain('Đang tạo bổ sung bộ tương tác nghe cho bé 7, 8 tuổi');
    expect(html).not.toContain('Bấm Thử lại');
  });
  it('explains when the API cannot identify a scene instead of guessing one', () => {
    const html = renderToStaticMarkup(<MediaIssues progress={{ ...progress, issues: [] }}/>);
    expect(html).toContain('chưa thể xác định cảnh');
    expect(html).not.toContain('Cảnh 1');
  });
});

describe('Xem thử ảnh và âm thanh tương tác', () => {
  const ready = (over: object) => ({ status: 'Ready', ...over });
  const items = [
    { interactionId: 1, type: 'TrueFalse', targetAge: 6, sceneIndex: 0, prompt: null, images: [], audio: [ready({ optionId: null, partKey: 'match', text: 'Giỏi quá!', url: 'https://x/match' })] },
    { interactionId: 2, type: 'PicturePrediction', targetAge: 6, sceneIndex: 2, prompt: 'Ai đến giúp Thỏ?',
      images: [ready({ optionId: 9, text: 'Bác Gấu', url: 'https://x/gau' }), { optionId: 10, text: 'Chim Sẻ', status: 'Failed', url: null }],
      audio: [ready({ optionId: null, partKey: 'prompt', text: 'Ai đến giúp Thỏ?', url: 'https://x/prompt' }), { optionId: 10, partKey: 'text', text: 'Chim Sẻ', status: 'Processing', url: null }] },
  ];
  const withListening = { ...progress, listening: { requiredImages: 2, readyImages: 1, requiredAudio: 3, readyAudio: 2 } } as MediaProgressDto;
  const row = (label: string) => host.nodes().find(n => n.type === 'button' && String(n.props.className).includes('prep-open') && JSON.stringify(n.props.children).includes(label))!.props as { onClick: () => void };
  const click = async (props: { onClick: () => void }) => { props.onClick(); await host.settle(); await host.settle(); };
  const images = () => host.nodes().filter(n => n.type === 'img').map(n => n.props.src);
  let host: ReturnType<typeof createHost>;
  let sounds: { src: string; pause: ReturnType<typeof vi.fn>; play: () => Promise<void>; onended?: () => void; onerror?: () => void }[];

  beforeEach(() => {
    sounds = [];
    vi.stubGlobal('document', { body: {}, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, removeEventListener: () => {} });
    vi.stubGlobal('Audio', class { pause = vi.fn(); play = () => Promise.resolve(); constructor(public src: string) { sounds.push(this); } });
    api.listening.mockReset().mockResolvedValue({ success: true, data: { storyId: 33, storyVersionId: 49, items } });
    host = createHost(() => <ListeningMediaRows storyId={33} progress={withListening} />);
  });
  afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

  it('chỉ tải khi bấm vào dòng; dòng ảnh hiện tương tác có ảnh', async () => {
    expect(api.listening).not.toHaveBeenCalled();
    await click(row('Ảnh tương tác'));
    expect(api.listening).toHaveBeenCalledWith(33, expect.anything());
    expect(images()).toEqual(['https://x/gau']);
    expect(host.text()).toContain('Đoán tiếp bằng tranh');
    expect(host.text()).toContain('Tạo bị lỗi');
    expect(host.text()).not.toContain('Phân biệt đúng sai');
  });

  it('nghe từng câu: bấm câu khác thì câu trước dừng, câu chưa có tệp thì khoá', async () => {
    await click(row('Âm thanh tương tác'));
    expect(host.text()).toContain('Phân biệt đúng sai');
    await click(host.button('Nghe: Giỏi quá!')!);
    expect(sounds.map(s => s.src)).toEqual(['https://x/match']);
    await click(host.button('Nghe: Ai đến giúp Thỏ?')!);
    expect(sounds[0].pause).toHaveBeenCalled();
    expect(host.button('Dừng: Giỏi quá!')).toBeUndefined();
    sounds[1].onended!(); await host.settle();
    expect(host.button('Dừng: Ai đến giúp Thỏ?')).toBeUndefined();
    expect(host.button('Nghe: Chim Sẻ')!.disabled).toBe(true);
  });

  it('đóng hộp thì dừng tiếng đang phát', async () => {
    await click(row('Âm thanh tương tác'));
    await click(host.button('Nghe: Giỏi quá!')!);
    await click(host.button('Đóng')!);
    expect(sounds[0].pause).toHaveBeenCalled();
    expect(host.button('Dừng: Giỏi quá!')).toBeUndefined();
  });

  it('không phát được hoặc không tải được thì báo và cho tải lại', async () => {
    await click(row('Âm thanh tương tác'));
    await click(host.button('Nghe: Giỏi quá!')!);
    sounds[0].onerror!(); await host.settle();
    expect(host.text()).toContain('Không phát được câu này');
    api.listening.mockResolvedValue({ success: false, message: 'Máy chủ bận.' });
    await click(host.button('Tải lại')!); await host.settle();
    expect(api.listening).toHaveBeenCalledTimes(2);
    expect(host.text()).toContain('Máy chủ bận.');
  });
});
