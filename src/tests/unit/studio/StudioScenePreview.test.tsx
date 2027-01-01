import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StoryMediaPackage } from '@/app/types/aiStory';
import StudioScenePreview from '@/app/features/studio/StudioScenePreview';

type Scene = StoryMediaPackage['scenes'][number];
const scene = (imageStatus: string, audioStatus = 'Ready', imageUrl: string | null = null) => ({
  sceneId: 113, sceneIndex: 3, text: 'Nụ cười rực rỡ',
  illustrations: [{ beatId: 228, beatOrder: 0, assetId: 653, status: imageStatus, url: imageUrl }],
  audio: [{ segmentId: 111, segmentOrder: 0, assetId: 655, status: audioStatus, url: null }],
}) as unknown as Scene;
const actions = { busy: false, locked: false, replacements: [], regenerate: () => {}, keepCurrent: () => {} };
const render = (s: Scene, generating: boolean) => renderToStaticMarkup(
  <StudioScenePreview scene={s} text="" loading={false} onReload={() => {}} actions={actions} generating={generating}/>);

describe('StudioScenePreview per-item media state', () => {
  it('shows a failed illustration as failed while the rest of the package is still generating', () => {
    const html = render(scene('Failed'), true);
    expect(html).toContain('Chưa vẽ được tranh này');
    expect(html).not.toContain('Đang vẽ tranh');
    expect(html).toContain('Có thể thử lại sau khi hệ thống tạo xong các mục còn lại.');
  });
  it('tells the user to press Thử lại once the image branch has stopped, even while audio is still generating', () => {
    const html = renderToStaticMarkup(<StudioScenePreview scene={scene('Failed')} text="" loading={false} onReload={() => {}} actions={actions} generating imagesStopped/>);
    expect(html).toContain('Bấm &quot;Thử lại&quot; để AI vẽ lại tranh này.');
    expect(html).not.toContain('Có thể thử lại sau khi hệ thống tạo xong các mục còn lại.');
  });
  it('still shows the drawing state for illustrations that are only waiting', () => {
    const html = render(scene('Processing'), true);
    expect(html).toContain('Đang vẽ tranh');
    expect(html).not.toContain('Chưa vẽ được tranh này');
  });
  it('sends stopped illustrations to package retry, not to regenerate (backend only regenerates Ready assets)', () => {
    const html = render(scene('ManualReview'), false);
    expect(html).toContain('Chưa vẽ được tranh này');
    expect(html).toContain('Bấm &quot;Thử lại&quot; để AI vẽ lại tranh này.');
    expect(html).not.toContain('tranh này bằng AI');
  });
  it('offers regenerate for ready illustrations, locked while a media job is still running', () => {
    expect(render(scene('Ready', 'Ready', 'https://x/a.png'), false))
      .not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="Tạo lại tranh này bằng AI"/);
    expect(render(scene('Ready', 'Ready', 'https://x/a.png'), true))
      .toMatch(/<button[^>]*disabled=""[^>]*aria-label="Có thể tạo lại tranh này sau khi hệ thống tạo xong các mục còn lại"/);
  });
  it('shows a failed audio segment as failed instead of still generating', () => {
    const html = render(scene('Ready', 'Failed'), true);
    expect(html).toContain('Chưa tạo được giọng đọc đoạn này.');
    expect(html).not.toContain('giọng đọc đoạn này bằng AI');
  });
});

describe('StudioScenePreview whole-scene narration', () => {
  const withAudio = (...parts: { status?: string; url?: string | null }[]) => ({ ...scene('Ready', 'Ready', 'https://x/a.png'),
    audio: parts.map((p, i) => ({ segmentId: 200 + i, segmentOrder: i + 1, text: `Lời ${i + 1}`, assetId: 300 + i, status: 'Ready', url: `https://x/${i + 1}.wav`, ...p })),
  }) as unknown as Scene;

  it('offers one player for the scene and folds the separate parts, still allowing each to be redone', () => {
    const html = render(withAudio({}, {}, {}), false);
    expect(html).toContain('aria-label="Nghe cả cảnh"');
    expect(html.match(/type="range"/g)).toHaveLength(1);
    // Chưa biết đủ độ dài các file thì chưa cho tua.
    expect(html).toContain('0:00 / –:––');
    expect(html).not.toMatch(/<details[^>]*open/);
    expect(html).toMatch(/<details class="studio-audio-parts"><summary>/);
    expect(html.match(/Tạo lại giọng đọc đoạn này bằng AI/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('aria-label="Nghe cảnh 4, đoạn 1"');
    // Chưa bấm nghe thì chỉ đọc độ dài; bấm rồi mới tải sẵn file kế tiếp.
    expect(html.match(/preload="metadata"/g)).toHaveLength(3);
    expect(html).not.toContain('preload="auto"');
  });
  it('lists the parts openly while one is failed or unfinished, so it cannot be missed', () => {
    for (const part of [{ status: 'Failed', url: null }, { status: 'Processing', url: null }, { url: null }]) {
      const html = render(withAudio({}, part), false);
      expect(html).not.toContain('Nghe cả cảnh');
      expect(html).not.toContain('<details');
      expect(html).toContain('<b>Đoạn 2</b> Lời 2');
    }
  });
  it('uses the same player for a scene with one part, with nothing to unfold', () => {
    const html = render(withAudio({}), false);
    expect(html).toContain('aria-label="Nghe cả cảnh"');
    expect(html).not.toContain('<details');
    expect(html).not.toContain('Đoạn 1</b>');
    expect(html.match(/<audio/g)).toHaveLength(1);
  });
});
