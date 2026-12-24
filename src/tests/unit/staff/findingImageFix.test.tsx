import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StoryMediaPackage } from '@/app/types/aiStory';
import type { FindingImageOptionsDto, ModerationFindingDto } from '@/app/types/backendContracts';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { ImageChoices, ImageFixButton, SceneImageCompare, currentSceneImages, imageAttemptsLabel, imageFixBlockedMessage, requestImageFix } from '@/app/features/staff/FindingImageFix';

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

describe('Tranh mới của cảnh bị đánh dấu', () => {
  const finding = { id: 5, storyVersionId: 40, partType: 'scene_image', sceneIndex: 0, snapshot: { url: 'https://cdn/old.png?sig=1' } } as unknown as ModerationFindingDto;
  const pack = (url: string | null, storyVersionId = 42, status = 'Ready') => ({ storyVersionId, scenes: [
    { sceneId: 1, sceneIndex: 0, illustrations: [{ beatId: 8, assetId: 21, status, url, visualFocus: 'Đám mây' }] },
    { sceneId: 2, sceneIndex: 1, illustrations: [{ beatId: 9, assetId: 22, status: 'Ready', url: 'https://cdn/other.png', visualFocus: 'Cánh đồng' }] },
  ] }) as unknown as StoryMediaPackage;

  it('nhận ra tranh mới, bỏ qua chữ ký trong link', () => {
    expect(currentSceneImages(finding, pack('https://cdn/new.png?sig=2'))).toEqual({ changed: true, images: [{ assetId: 21, url: 'https://cdn/new.png?sig=2', alt: 'Đám mây' }] });
    expect(currentSceneImages(finding, pack('https://cdn/old.png?sig=9'))?.changed).toBe(false);
  });
  it('chưa có bản sửa hoặc tranh chưa vẽ xong thì không có gì để so', () => {
    expect(currentSceneImages(finding, pack('https://cdn/new.png', 40))).toBeNull();
    expect(currentSceneImages(finding, pack(null, 42, 'Queued'))).toBeNull();
    expect(currentSceneImages(finding, null)).toBeNull();
  });
  it('hiện tranh cũ cạnh tranh mới', () => {
    const html = renderToStaticMarkup(<SceneImageCompare finding={finding} current={currentSceneImages(finding, pack('https://cdn/new.png'))!} />);
    expect(html).toContain('old.png');
    expect(html).toContain('new.png');
    expect(html).toContain('Tranh mới');
  });
});

describe('Tạo lại ảnh theo ghi chú', () => {
  it.each([
    ['AI_FIX_REVISION_REQUIRED', 'Tạo bản chỉnh sửa'],
    ['AI_FIX_MEDIA_NOT_READY', 'Dùng được ở bước 7'],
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

  it('chưa tới lúc sửa tranh thì không hiện nút; lý do khác thì nút mờ kèm lý do', () => {
    const render = (checked: boolean, blockedReason: string | null) =>
      renderToStaticMarkup(<ImageFixButton checked={checked} blockedReason={blockedReason} onClick={vi.fn()} />);
    expect(render(true, 'AI_FIX_MEDIA_NOT_READY')).toBe('');
    expect(render(true, 'AI_FIX_REVISION_REQUIRED')).toBe('');
    expect(render(true, 'AI_FIX_ATTEMPTS_EXHAUSTED')).toMatch(/<button[^>]*disabled/);
    expect(render(true, 'AI_FIX_ATTEMPTS_EXHAUSTED')).toContain('Đã dùng hết lượt');
    expect(render(false, null)).toMatch(/<button[^>]*disabled/);
    expect(render(true, null)).not.toContain('disabled');
  });

  it('dịch lỗi 409 khi hết lượt lúc đang chọn ảnh', async () => {
    vi.mocked(creatorPublicationService.regenerateFindingImage).mockResolvedValueOnce({
      success: false, status: 409, message: 'Conflict', errors: ['AI_FIX_ATTEMPTS_EXHAUSTED'], data: null,
    });
    expect(await requestImageFix(1, 2, options, 9)).toContain('Đã dùng hết lượt');
  });
});
