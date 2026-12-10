import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ParentManualMedia from '@/app/features/authoring/ParentManualMedia';
import NarrationModePicker, { narrationModeField } from '@/app/features/studio/NarrationModePicker';
import StudioScenePreview from '@/app/features/studio/StudioScenePreview';

describe('Tùy chọn chế độ giọng kể (Phương án 2)', () => {
  it('hiển thị hai lựa chọn Giọng kể chuẩn và Đạo diễn giọng kể AI đúng trạng thái', () => {
    const standardHtml = renderToStaticMarkup(<NarrationModePicker value="standard" onChange={() => {}} />);
    expect(standardHtml).toContain('aria-label="Chế độ giọng kể"');
    expect(standardHtml).toMatch(/aria-checked="true"[^>]*>.*Giọng kể chuẩn/);
    expect(standardHtml).toMatch(/aria-checked="false"[^>]*>.*Đạo diễn giọng kể AI/);

    const directedHtml = renderToStaticMarkup(<NarrationModePicker value="directed" disabled onChange={() => {}} />);
    expect(directedHtml).toMatch(/aria-checked="false"[^>]*>.*Giọng kể chuẩn/);
    expect(directedHtml).toMatch(/aria-checked="true"[^>]*>.*Đạo diễn giọng kể AI/);
    expect(directedHtml).toContain('disabled=""');
  });

  it('chỉ gắn trường narrationMode vào payload khi chọn directed', () => {
    expect(narrationModeField('standard')).toEqual({});
    expect(narrationModeField('directed')).toEqual({ narrationMode: 'directed' });
  });

  it('ParentManualMedia hiển thị bộ chọn chế độ giọng kể ở trạng thái chưa tạo media', () => {
    const html = renderToStaticMarkup(
      <ParentManualMedia storyId={7} versionId={11} active={false} disabled={false} onGenerate={() => {}} onChanged={() => {}} />,
    );
    expect(html).toContain('Chế độ giọng kể');
    expect(html).toContain('Giọng kể chuẩn');
    expect(html).toContain('Đạo diễn giọng kể AI');
  });

  it('StudioScenePreview phân biệt nhãn Bản kể diễn cảm · AI và ẩn nút nghe thử khi đã đạo diễn cả truyện', () => {
    const baseAudio = {
      segmentId: 34,
      segmentOrder: 0,
      text: 'Lời kể',
      assetId: 173,
      status: 'Ready',
      url: 'https://media.test/narration.wav',
      wordTimings: null,
    };
    const scene = (override: Record<string, unknown>) => ({
      sceneId: 36,
      sceneIndex: 0,
      illustrations: [],
      audio: [{ ...baseAudio, ...override }],
    });
    const actions = { busy: false, locked: false, replacements: [], regenerate: () => {}, keepCurrent: () => {} };

    const aiDirectedHtml = renderToStaticMarkup(
      <StudioScenePreview
        scene={scene({ narrationDirectionSource: 'ai', canPreviewNarration: false })}
        text="Truyện"
        loading={false}
        onReload={() => {}}
        actions={actions}
      />,
    );
    expect(aiDirectedHtml).toContain('Bản kể diễn cảm · AI');
    expect(aiDirectedHtml).not.toContain('Thử giọng kể diễn cảm');

    const ruleDirectedHtml = renderToStaticMarkup(
      <StudioScenePreview
        scene={scene({ narrationDirectionSource: 'rule', canPreviewNarration: false })}
        text="Truyện"
        loading={false}
        onReload={() => {}}
        actions={actions}
      />,
    );
    expect(ruleDirectedHtml).toContain('Bản kể diễn cảm');
    expect(ruleDirectedHtml).not.toContain('Bản kể diễn cảm · AI');
    expect(ruleDirectedHtml).not.toContain('Thử giọng kể diễn cảm');
  });
});
