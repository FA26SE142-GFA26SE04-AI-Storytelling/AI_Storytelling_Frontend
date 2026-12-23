import type { ApiResponse } from '@/app/types/auth';
import type { PagedResult, StoryDto, StoryFilterRequest, StorySummary } from '@/app/types/story';
import type { ChildRecommendedStoriesDto, CommunityLibraryStoryDto, CommunityShowcaseStoryDto, CommunityStoryOrderBy } from '@/app/types/backendContracts';
import type { CommunityLearningPreviewDto, StoryMediaPackage } from '@/app/types/aiStory';
import { apiRequest } from './apiClient';

/**
 * Luồng 2 — danh sách và chi tiết truyện (`/Story`).
 * Tạo / sửa / duyệt truyện đi qua `ai-story-input`, `stories/import` và `stories/{id}/review`;
 * các API cũ `POST/PUT /Story`, `PATCH /Story/{id}/publish` không còn dùng.
 * `DELETE /Story/{id}` vẫn còn: xóa mềm truyện AI của phụ huynh (chỉ tác giả; truyện thủ công không xóa được qua API này).
 */
export const storyService = {
  /**
   * Backend chưa có bộ lọc theo hồ sơ bé (`StoryDto` không có `childProfileId`), nên gọi theo người tạo truyện.
   */
  getStories(filter: StoryFilterRequest = {}): Promise<ApiResponse<PagedResult<StoryDto>>> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== null && value !== '') params.append(key, String(value));
    }
    const query = params.toString();
    return apiRequest(`/Story${query ? `?${query}` : ''}`, 'Không tải được danh sách truyện.');
  },

  /** `GET /Story/summary`: số truyện của tôi theo trạng thái, cùng tập truyện với `GET /Story`. */
  getStorySummary(): Promise<ApiResponse<StorySummary>> {
    return apiRequest('/Story/summary', 'Không tải được số lượng truyện.');
  },

  /** `GET /Story/community/showcase`: truyện cộng đồng xem nhiều nhất cho trang giới thiệu, không cần đăng nhập. */
  getCommunityShowcase(pageSize = 12): Promise<ApiResponse<CommunityShowcaseStoryDto[]>> {
    return apiRequest(`/Story/community/showcase?pageSize=${pageSize}`, 'Không tải được truyện cộng đồng.', { anonymous: true });
  },

  /**
   * `GET /Story/community`: truyện của Creator đã được duyệt và công khai, cho mọi vai trò đăng nhập (User, Creator, Moderator, Admin).
   * Hỗ trợ `orderBy` (`'views'` | `'favorites'`) kèm `isDescending`; bỏ trống thì theo ngày tạo.
   */
  getCommunityStories(
    filter: StoryFilterRequest & { orderBy?: CommunityStoryOrderBy } = {}
  ): Promise<ApiResponse<PagedResult<CommunityLibraryStoryDto>>> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== null && value !== '') params.append(key, String(value));
    }
    const query = params.toString();
    return apiRequest(`/Story/community${query ? `?${query}` : ''}`, 'Không tải được thư viện cộng đồng.');
  },

  /**
   * `GET /Story/community/recommended`: truyện cộng đồng khớp "Bé thích đọc về" của một bé, đúng tuổi và không thuộc
   * danh mục phụ huynh đã chặn. Chỉ phụ huynh sở hữu hồ sơ bé gọi được (403 nếu không).
   */
  getRecommendedForChild(
    childProfileId: number,
    { pageSize = 6, signal }: { pageSize?: number; signal?: AbortSignal } = {}
  ): Promise<ApiResponse<ChildRecommendedStoriesDto>> {
    const params = new URLSearchParams({ childProfileId: String(childProfileId), pageIndex: '1', pageSize: String(pageSize) });
    return apiRequest(`/Story/community/recommended?${params}`, 'Không tải được truyện đề xuất cho bé.', { signal });
  },

  /**
   * `PUT /stories/{id}/cover`: chọn một ảnh minh họa của chính truyện làm ảnh bìa (tác giả, hoặc phụ huynh chủ truyện).
   * `mediaAssetId = null` là gỡ ảnh bìa. `crop` là vùng hiển thị (0–1 so với cả tấm ảnh). Truyện Creator đã công khai thì backend từ chối (409).
   */
  setCover(id: number, mediaAssetId: number | null, crop?: { x: number; y: number; w: number; h: number } | null): Promise<ApiResponse<null>> {
    return apiRequest(`/stories/${id}/cover`,'Không lưu được ảnh bìa.', {
      method: 'PUT',
      body: mediaAssetId === null ? { mediaAssetId: null } : { mediaAssetId, ...(crop ? { x: crop.x, y: crop.y, w: crop.w, h: crop.h } : {}) },
    });
  },

  /** `GET /Story/community/{id}/media`: ảnh minh họa và giọng đọc (chỉ đọc) của truyện Creator đã công khai. */
  getCommunityStoryMedia(id: number, signal?: AbortSignal): Promise<ApiResponse<StoryMediaPackage>> {
    return apiRequest(`/Story/community/${id}/media`, 'Không tải được tranh và giọng đọc.', { signal });
  },

  getCommunityLearning(id: number, signal?: AbortSignal): Promise<ApiResponse<CommunityLearningPreviewDto>> {
    return apiRequest(`/Story/community/${id}/learning`, 'Không tải được phần tương tác và câu đố.', { signal });
  },

  getStoryById(id: number, signal?: AbortSignal): Promise<ApiResponse<StoryDto>> {
    return apiRequest(`/Story/${id}`, 'Không tìm thấy truyện.', {signal});
  },

  /**
   * `PUT /Story/{id}`: sửa thông tin chung của truyện AI do chính phụ huynh tạo. Gửi tên, mô tả, thể loại, ảnh bìa, độ tuổi, ngôn ngữ;
   * ảnh bìa chỉ gửi khi đổi (chuỗi rỗng = gỡ ảnh, backend coi null là giữ nguyên); nội dung và bài học để null nên backend giữ nguyên (nội dung phải sửa qua màn duyệt để tạo phiên bản mới).
   */
  updateStoryInfo(story: Pick<StoryDto, 'id' | 'ageBand' | 'language' | 'coverImageUrl'>, info: { title: string; description: string; genre: string; cover: string }): Promise<ApiResponse<StoryDto>> {
    return apiRequest(`/Story/${story.id}`, 'Không lưu được thông tin truyện.', {
      method: 'PUT',
      body: { title: info.title, description: info.description || null, genre: info.genre || null, content: null, coverImageUrl: info.cover === (story.coverImageUrl ?? '') ? null : info.cover, moralLesson: null, ageBand: story.ageBand, language: story.language || 'vi' },
    });
  },

  deleteStory(id: number): Promise<ApiResponse<boolean>> {
    return apiRequest(`/Story/${id}`, 'Không xóa được truyện.', { method: 'DELETE' });
  },
};
