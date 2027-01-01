/** Chế độ đầu ra của truyện: kèm học liệu, hoặc chỉ để đọc (không tạo từ vựng / câu đố). */
export type StoryOutputMode = 'learning' | 'reading_media_only';

/** Theo `StoryDto` của backend (`GET /Story`, `GET /Story/{id}`). */
export interface StoryDto {
  id: number;
  title: string;
  description?: string | null;
  content?: string | null;
  coverImageUrl?: string | null;
  genre?: string | null;
  /** Tên các chủ đề đã gắn cho truyện (xếp theo tên); thiếu trường (API cũ) coi như rỗng. */
  categories?: string[];
  moralLesson?: string | null;
  /** "Bài học cho bé" của bản hiện hành; null/không có (truyện cũ, API cũ) thì dùng `moralLesson`. */
  lessonMessage?: string | null;
  ageBand: string;
  /** Tuổi cụ thể (6–10) truyện được viết cho; null/không có với truyện chưa có tuổi cụ thể (chỉ có nhóm tuổi). */
  targetAge?: number | null;
  language?: string;
  source?: string;
  outputMode?: StoryOutputMode | string;
  status: string;
  isPublished: boolean;
  authorUserId?: number;
  authorName?: string | null;
  /** Tác giả hiện là nhà sáng tạo đối tác; thiếu trường (backend cũ) coi như không. */
  authorIsPartner?: boolean;
  /** Trung bình đánh giá đang hiện (truyện Creator); null khi chưa có. */
  averageRating?: number | null;
  ratingCount?: number;
  /** `GET /Story/community`: phiên bản công khai có câu đố. Không có trường (API cũ) thì coi như không có. */
  hasQuiz?: boolean;
  /** `GET /Story/community`: audio đọc có mốc thời gian từng chữ (bé được tô sáng chữ). Không có trường thì không hiện. */
  hasWordHighlight?: boolean;
  createdAt: string;
  updatedAt?: string | null;
  publishedAt?: string | null;
  /** `GET /Story`: các bé của truyện AI viết chung cho nhóm; null/không có với truyện khác. */
  familyChildProfileIds?: number[] | null;
  /** `GET /Story`: số bé đang có quyền đọc truyện AI viết chung (đã giao, chưa thu hồi). */
  deliveredChildCount?: number;
}

/** Theo `StoryFilterRequestDto` của backend. Backend chưa lọc được theo hồ sơ bé. */
export interface StoryFilterRequest {
  searchTerm?: string;
  genre?: string;
  ageBand?: string;
  /** Lọc theo tuổi cụ thể 6–10: truyện đúng tuổi đó và truyện chưa có tuổi cụ thể cùng nhóm. */
  targetAge?: number;
  status?: string;
  isPublished?: boolean;
  authorUserId?: number;
  isDescending?: boolean;
  pageIndex?: number;
  pageSize?: number;
}

/** Số truyện của người gọi theo trạng thái (`GET /Story/summary`). */
export interface StoryStatusGroup {
  status: string;
  isPublished: boolean;
  source: string;
  count: number;
  /** Truyện AI viết chung đã giao cho bé: trạng thái vẫn là chờ duyệt nhưng phụ huynh đã làm xong. */
  delivered?: boolean;
}

export interface StorySummary {
  groups: StoryStatusGroup[];
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageIndex: number;
  pageSize: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}
