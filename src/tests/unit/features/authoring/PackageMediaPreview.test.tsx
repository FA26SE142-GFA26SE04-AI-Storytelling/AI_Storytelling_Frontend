import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PackageMediaPreview from '@/app/features/authoring/PackageMediaPreview';
import type { ParentPackagePreview } from '@/app/services/parentPackageService';

describe('PackageMediaPreview', () => {
  it('shows the active scene with its image area and lists every scene in the side rail', () => {
    const data = {
      content: 'Mở đầu\n\nKết thúc',
      package: { status: 'Review', components: { images: true, narration: true } },
      scenes: [{ sceneIndex: 0, text: 'Mở đầu' }, { sceneIndex: 1, text: 'Kết thúc' }],
      media: [
        { assetId: 10, type: 'Illustration', status: 'Ready', sceneIndex: 0, order: 1, excerpt: 'Mở đầu', previewUrl: '/image' },
        { assetId: 11, type: 'TtsAudio', status: 'Failed', sceneIndex: 1, order: 1, excerpt: 'Kết thúc', previewUrl: null },
      ],
    } as ParentPackagePreview;
    const html = renderToStaticMarkup(<PackageMediaPreview data={data} storyId={1} packageId={2} />);
    // Chỉ cảnh đang chọn (cảnh 1) hiện khung tranh, lời truyện và phần giọng đọc; cảnh 1 chưa có giọng đọc.
    expect(html).toMatch(/studio-media-art[\s\S]*<div class="studio-media-text">Mở đầu<\/div>[\s\S]*Chưa có giọng đọc cho cảnh này/);
    // Cột bên liệt kê mọi cảnh để bấm chuyển; tóm tắt đếm đúng tranh và đoạn đọc đã tạo.
    expect(html).toMatch(/aria-label="Cảnh 1"[\s\S]*Mở đầu[\s\S]*aria-label="Cảnh 2"[\s\S]*Kết thúc/);
    expect(html).toContain('Tranh AI đã tạo: <b>1</b>');
    expect(html).toContain('Đoạn đọc đã tạo: <b>0</b>');
  });
});
