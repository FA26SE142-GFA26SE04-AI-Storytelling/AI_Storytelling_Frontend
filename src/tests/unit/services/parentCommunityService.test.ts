import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/authService', () => ({ authService: { authenticatedFetch: fetchMock } }));

import { parentCommunityService } from '@/app/services/parentCommunityService';

const last = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)! as [string, RequestInit];
  return { path: url.slice(url.indexOf('/parent')), method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined };
};

describe('parentCommunityService', () => {
  beforeEach(() => fetchMock.mockReset().mockResolvedValue(new Response(JSON.stringify({ success: true, message: '', data: null }))));

  it('tạo bản chia sẻ kèm khai báo và mã thao tác', async () => {
    const input = { sourceStoryId: 4, operationId: 'share-1', description: 'Mô tả', sourceDeclaration: 'Tự viết', rightsDeclaration: 'Cam kết' };
    await parentCommunityService.create(input);
    expect(last()).toEqual({ path: '/parent/community-stories', method: 'POST', body: input });
  });

  it('liệt kê, chỉ gửi truyện gốc khi có lọc', async () => {
    await parentCommunityService.list(2, 20);
    expect(last()).toEqual({ path: '/parent/community-stories?pageIndex=2&pageSize=20', method: 'GET', body: undefined });
    await parentCommunityService.list(1, 1, 9);
    expect(last().path).toBe('/parent/community-stories?pageIndex=1&pageSize=1&sourceStoryId=9');
  });

  it('đọc thông tin riêng và hạn mức', async () => {
    await parentCommunityService.personalInfo(7);
    expect(last()).toMatchObject({ path: '/parent/community-stories/7/personal-info', method: 'GET' });
    await parentCommunityService.quota();
    expect(last()).toMatchObject({ path: '/parent/community-stories/quota', method: 'GET' });
  });

  it('sửa phần giới thiệu', async () => {
    await parentCommunityService.updateDescription(7, 'Mới');
    expect(last()).toEqual({ path: '/parent/community-stories/7/description', method: 'PUT', body: { description: 'Mới' } });
  });

  it('gửi duyệt kèm đồng ý công khai', async () => {
    const input = { storyVersionId: 12, contentCategoryIds: [3], consentToPublish: true, acknowledgePersonalInfo: false };
    await parentCommunityService.submit(7, input);
    expect(last()).toEqual({ path: '/parent/community-stories/7/submit', method: 'POST', body: input });
  });
});
