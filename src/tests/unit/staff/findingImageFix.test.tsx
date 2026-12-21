import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { FindingImageOptionsDto } from '@/app/types/backendContracts';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { ImageChoices, imageAttemptsLabel, imageFixBlockedMessage, requestImageFix } from '@/app/features/staff/FindingImageFix';

vi.mock('@/app/services/creatorPublicationService', () => ({
  creatorPublicationService: { regenerateFindingImage: vi.fn() },
}));

const options: FindingImageOptionsDto = {
  eligible: true, blockedReason: null, attemptsUsed: 1, attemptsMax: 2,
  storyVersionId: 42, packageRevision: 0, confirmed: false,
  items: [
    { beatId: 8, beatOrder: 0, visualFocus: 'Cánh đồng', assetId: 21 },
    { beatId: 9, beatOrder: 1, visualFocus: 'Dòng suối', assetId: 22 },
  ],
};

describe('Tạo lại ảnh theo ghi chú', () => {
  it.each([
    ['AI_FIX_REVISION_REQUIRED', 'Tạo bản chỉnh sửa'],
    ['AI_FIX_MEDIA_NOT_READY', 'chuẩn bị và duyệt media'],
    ['AI_FIX_TARGET_CHANGED', 'Cảnh này đã thay đổi'],
    ['AI_FIX_ATTEMPTS_EXHAUSTED', 'Đã dùng hết lượt'],
  ])('khóa nút và giải thích %s', (code, text) => {
    expect(imageFixBlockedMessage(code)).toContain(text);
    const html = renderToStaticMarkup(<ImageChoices options={{ ...options, eligible: false, blockedReason: code, items: [] }}
      urls={{}} selected={null} onSelect={vi.fn()} onSubmit={vi.fn()} busy={false} />);
    expect(html).toContain(text);
    expect(html).toMatch(/<button[^>]*disabled/);
  });

  it('hiện ảnh và gửi đúng lựa chọn thứ hai, giữ cả false và 0', async () => {
    expect(imageAttemptsLabel(1, 2)).toBe('Còn 1/2 lần');
    const html = renderToStaticMarkup(<ImageChoices options={options} urls={{21: '/a.jpg', 22: '/b.jpg'}}
      selected={9} onSelect={vi.fn()} onSubmit={vi.fn()} busy={false} />);
    expect(html).toContain('Dòng suối');
    expect(html).toContain('/b.jpg');
    expect(html).toMatch(/<input[^>]*checked[^>]*value="9"/);
    vi.mocked(creatorPublicationService.regenerateFindingImage).mockResolvedValueOnce({ success: true, status: 202, message: '', data: null });
    expect(await requestImageFix(1, 2, options, 9)).toBeNull();
    expect(creatorPublicationService.regenerateFindingImage).toHaveBeenCalledWith(1, 2, {
      beatId: 9, storyVersionId: 42, packageRevision: 0, expectedConfirmed: false, operationId: expect.stringMatching(/.+/),
    });
  });

  it('dịch lỗi 409 khi hết lượt lúc đang chọn ảnh', async () => {
    vi.mocked(creatorPublicationService.regenerateFindingImage).mockResolvedValueOnce({
      success: false, status: 409, message: 'Conflict', errors: ['AI_FIX_ATTEMPTS_EXHAUSTED'], data: null,
    });
    expect(await requestImageFix(1, 2, options, 9)).toContain('Đã dùng hết lượt');
  });
});
