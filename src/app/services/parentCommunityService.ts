import type { PagedResult } from '@/app/types/story';
import type { PublicStorySubmissionResultDto } from '@/app/types/backendContracts';
import type {
  CommunityShare, CreateCommunityShareInput, ParentSubmitQuota, PersonalInfoReport, SubmitCommunityShareInput,
} from '@/app/types/parentCommunity';
import { apiQuery, apiRequest } from './apiClient';

/** Mã lỗi backend: truyện đã có bản chia sẻ. */
export const SHARE_EXISTS = 'COMMUNITY_SHARE_EXISTS';

/** Phụ huynh chia sẻ truyện lên thư viện cộng đồng; truyện chỉ công khai sau khi kiểm duyệt viên duyệt. */
export const parentCommunityService = {
  create: (input: CreateCommunityShareInput) =>
    apiRequest<CommunityShare>('/parent/community-stories', 'Không tạo được bản chia sẻ.', { method: 'POST', body: input }),
  list: (pageIndex: number, pageSize: number, sourceStoryId?: number) =>
    apiRequest<PagedResult<CommunityShare>>(`/parent/community-stories${apiQuery({ pageIndex, pageSize, sourceStoryId })}`, 'Không tải được truyện chia sẻ.'),
  personalInfo: (storyId: number) =>
    apiRequest<PersonalInfoReport>(`/parent/community-stories/${storyId}/personal-info`, 'Không kiểm tra được thông tin riêng trong truyện.'),
  updateDescription: (storyId: number, description: string) =>
    apiRequest<CommunityShare>(`/parent/community-stories/${storyId}/description`, 'Không lưu được phần giới thiệu.', { method: 'PUT', body: { description } }),
  submit: (storyId: number, input: SubmitCommunityShareInput) =>
    apiRequest<PublicStorySubmissionResultDto>(`/parent/community-stories/${storyId}/submit`, 'Không gửi được truyện đi duyệt.', { method: 'POST', body: input }),
  quota: () => apiRequest<ParentSubmitQuota>('/parent/community-stories/quota', 'Không tải được lượt gửi duyệt.'),
};
