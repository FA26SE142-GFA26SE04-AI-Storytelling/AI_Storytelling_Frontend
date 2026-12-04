import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PackageMediaPreview from '@/app/features/authoring/PackageMediaPreview';
import type { ParentPackagePreview } from '@/app/services/parentPackageService';

describe('PackageMediaPreview', () => {
  it('places each image and narration clip beside its scene text', () => {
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
    expect(html).toMatch(/Cảnh 1[\s\S]*Mở đầu[\s\S]*Tranh 1/);
    expect(html).toMatch(/Cảnh 2[\s\S]*Kết thúc[\s\S]*Đoạn đọc 1[\s\S]*Thử lại/);
  });
});
