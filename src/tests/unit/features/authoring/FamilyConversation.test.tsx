import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PartPicker } from '@/app/features/authoring/PackageReselectForm';

const parts = { vocabulary: true, quiz: true, listening: false, images: true, narration: true, conversation: true };

describe('Trò chuyện với Tale trong gói gia đình', () => {
  it('phụ huynh không phải chọn hay chuẩn bị hội thoại', () => {
    const html = renderToStaticMarkup(<PartPicker value={parts} onChange={() => {}} />);
    expect(html).toContain('Giọng đọc');
    expect(html).not.toContain('Hội thoại');
  });
});
