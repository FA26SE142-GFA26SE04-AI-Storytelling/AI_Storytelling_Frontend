import type { StoryDto, StoryStatusGroup } from "@/app/types/story";
import { normalizeStoryStatus } from "@/app/features/story-workflow/storyGenerationFlow";
import { splitGenres } from "@/app/lib/storyRules";

export type StoryTone = "ok" | "wait" | "draft" | "flag";

export type StoryCard = {
  id: number;
  title: string;
  ageBand: string;
  topic: string;
  /** Thể loại Creator chọn thêm lúc gửi duyệt, chưa có trong `topic`; không gồm nhóm Cảnh báo an toàn. */
  extraGenres?: string[];
  fromAi: boolean;
  words: number;
  tone: StoryTone;
  statusLabel: string;
  by: string;
  /** Giá trị CSS background của bìa truyện (xem coverFor). */
  cover: string;
  createdAt: string;
  raw: StoryDto;
  /** Truyện tự soạn (trang "Thủ công"): chỉ mở và sửa qua API /parent/stories. */
  family?: boolean;
  /** Truyện tự soạn hoặc truyện AI viết chung đã giao cho bé qua gói: trạng thái truyện chưa đổi nhưng bé đã đọc được. */
  deliveredCount?: number;
  /** Truyện của Creator đã duyệt, lấy từ GET /Story/community. */
  creator?: boolean;
  /** Số phiên đọc của truyện cộng đồng (viewCount từ GET /Story/community). Không có với truyện gia đình/AI. */
  viewCount?: number;
  /** Số lượt yêu thích của truyện cộng đồng (favoriteCount từ GET /Story/community). Không có với truyện gia đình/AI. */
  favoriteCount?: number;
};

/** Ảnh bìa mẫu dùng chung cho mọi truyện chưa có ảnh bìa (public/default-cover.svg). */
export const DEFAULT_COVER = 'center / cover no-repeat url("/default-cover.svg")';

/** Tỉ lệ khung bìa truyện (rộng/cao): thẻ truyện và khung chi tiết đều dùng 3:4 (dọc). */
export const COVER_RATIO = 3 / 4;

/**
 * Vùng ảnh được giữ làm bìa, tính theo tỉ lệ của cả tấm ảnh (0–1): góc trái-trên (x, y) và kích thước (w, h).
 * Backend chỉ lưu một chuỗi đường dẫn nên vùng cắt được ghi ngay sau dấu # của đường dẫn (phần sau # không gửi lên máy chủ ảnh):
 * `https://…/anh.jpg#crop=0.1,0.05,0.6,0.8`.
 */
export type CoverCrop = { x: number; y: number; w: number; h: number };
const CROP_TAIL = /#crop=(-?[\d.]+),(-?[\d.]+),([\d.]+),([\d.]+)$/;

export function splitCover(value?: string | null): { src: string; crop: CoverCrop | null } {
  const v = (value ?? "").trim();
  const m = CROP_TAIL.exec(v);
  if (!m) return { src: v, crop: null };
  const [x, y, w, h] = m.slice(1).map(Number);
  const ok = [x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 && w <= 1 && h <= 1;
  return { src: v.slice(0, m.index), crop: ok ? { x: Math.min(Math.max(x, 0), 1 - w), y: Math.min(Math.max(y, 0), 1 - h), w, h } : null };
}

export function joinCover(src: string, crop: CoverCrop | null): string {
  if (!src || !crop) return src;
  const f = (n: number) => String(Math.round(n * 10000) / 10000);
  return `${src}#crop=${f(crop.x)},${f(crop.y)},${f(crop.w)},${f(crop.h)}`;
}

/** Giá trị CSS `background` của bìa truyện: ảnh bìa thật (có vùng cắt thì phóng đúng vùng đó) nếu có, không thì (hoặc khi ảnh lỗi) dùng ảnh mẫu chung. */
export const coverFor = (url?: string | null) => {
  const { src, crop } = splitCover(url);
  if (!src) return DEFAULT_COVER;
  const pct = (n: number) => `${Math.round(Math.min(Math.max(n, 0), 1) * 10000) / 100}%`;
  const layout = crop
    ? `${crop.w >= 1 ? "0%" : pct(crop.x / (1 - crop.w))} ${crop.h >= 1 ? "0%" : pct(crop.y / (1 - crop.h))} / ${Math.round(10000 / crop.w) / 100}% ${Math.round(10000 / crop.h) / 100}% no-repeat`
    : "center / cover no-repeat";
  return `${layout} url("${src}"), ${DEFAULT_COVER}`;
};

/** Bìa cho khung ngang (banner, thẻ thể loại, khung 16:9): bỏ vùng cắt 3:4 vì phóng vùng đó vào khung ngang làm méo ảnh; dùng cả tấm ảnh gốc. */
export const uncroppedCover = (url?: string | null) => {
  const { src } = splitCover(url);
  // Bìa mẫu là ảnh đứng: phóng tràn khung ngang sẽ chỉ còn một mảng hoa sen, nên hiện trọn ảnh.
  // Nền hai bên là đúng gradient "sky" trong default-cover.svg (màu của tệp ảnh, không theo theme) để không lộ mép.
  if (!src) return 'center / contain no-repeat url("/default-cover.svg"), linear-gradient(#7fd3a6, #2fa866)';
  return coverFor(src);
};

const STATUS: Record<string, [StoryTone, string]> = {
  published: ["ok", "Đã xuất bản"],
  ready: ["ok", "Sẵn sàng"],
  approved: ["ok", "Đã duyệt"],
  media_processing: ["wait", "Đang tạo minh hoạ"],
  media_review: ["wait", "Chờ xác nhận tranh và giọng đọc"],
  content_review: ["wait", "Chờ bạn duyệt"],
  outline_review: ["wait", "Chờ bạn duyệt dàn ý"],
  input_accepted: ["wait", "Đang xử lý"],
  generating: ["wait", "Đang viết truyện"],
  // Phụ huynh chỉ thấy "đang kiểm duyệt", không thấy điểm rủi ro hay lý do (Luồng 2 mục 3.4).
  moderation_review: ["wait", "Đang kiểm duyệt an toàn"],
  blocked: ["flag", "Bị chặn"],
  rejected: ["draft", "Bị từ chối"],
  archived: ["draft", "Lưu trữ"],
  draft: ["draft", "Bản nháp"],
};

export function statusKey(story: Pick<StoryDto, "status" | "isPublished">): string {
  return story.isPublished ? "published" : normalizeStoryStatus(story.status || "draft");
}

/** Màu và nhãn tiếng Việt của một trạng thái truyện (dùng cho .pill). */
export function statusBadge(status: string): [StoryTone, string] {
  return STATUS[normalizeStoryStatus(status || "draft")] ?? ["draft", status || "Bản nháp"];
}

const isAiSource = (source?: string | null) => /ai/i.test(source ?? "");

/** Đã giao cho bé thì hiện "Đã giao cho n bé" như một truyện đã xong, không theo trạng thái soạn. */
const deliveredBadge = (count = 0): Pick<StoryCard, "deliveredCount" | "tone" | "statusLabel"> | null =>
  count > 0 ? { deliveredCount: count, tone: "ok", statusLabel: `Đã giao cho ${count} bé` } : null;

export function toCard(s: StoryDto): StoryCard {
  const [tone, statusLabel] = STATUS[statusKey(s)] ?? ["draft", s.status || "Bản nháp"];
  const text = s.content ?? "";
  return {
    id: s.id,
    title: s.title,
    ageBand: s.ageBand,
    topic: s.genre || "Khác",
    fromAi: isAiSource(s.source),
    words: text.trim() ? text.trim().split(/\s+/).length : 0,
    tone,
    statusLabel,
    by: s.authorName || "Bạn",
    cover: coverFor(s.coverImageUrl),
    createdAt: s.createdAt,
    raw: s,
    ...deliveredBadge(s.deliveredChildCount),
  };
}

/** Số truyện theo tông màu của thẻ truyện; `review` là số truyện chờ bạn duyệt. Truyện bị chặn chỉ tính vào `total` và `ai`. */
export type StoryCounts = { total: number; ai: number; ok: number; wait: number; draft: number; review: number };
export const EMPTY_STORY_COUNTS: StoryCounts = { total: 0, ai: 0, ok: 0, wait: 0, draft: 0, review: 0 };

export function countStories(groups: readonly StoryStatusGroup[]): StoryCounts {
  const counts = { ...EMPTY_STORY_COUNTS };
  for (const group of groups) {
    const key = statusKey(group);
    const tone = group.delivered ? "ok" : STATUS[key]?.[0] ?? "draft";
    counts.total += group.count;
    if (isAiSource(group.source)) counts.ai += group.count;
    if (tone !== "flag") counts[tone] += group.count;
    if (key === "content_review" && !group.delivered) counts.review += group.count;
  }
  return counts;
}

/** Bản nháp tự soạn (GET /parent/stories) đổi sang thẻ truyện để hiện chung trong Thư viện. */
export function familyToCard(d: { storyId: number; authorUserId: number; title: string; description: string; language: string; ageBand: string; genre: string; createdAt: string; updatedAt: string | null; source: string; status: string; coverImageUrl?: string | null; deliveredChildCount?: number; age?: number | null }): StoryCard {
  const card = toCard({ id: d.storyId, title: d.title, description: d.description, genre: d.genre, coverImageUrl: d.coverImageUrl, ageBand: d.ageBand, language: d.language, source: d.source || "Manual", status: d.status, isPublished: false, authorUserId: d.authorUserId, authorName: null, targetAge: d.age ?? null, createdAt: d.createdAt, updatedAt: d.updatedAt });
  return { ...card, family: true, fromAi: false, ...deliveredBadge(d.deliveredChildCount) };
}

/** Tách nội dung truyện thành các cảnh: theo đoạn, nếu chỉ có một đoạn thì gom mỗi 3 câu. */
export function splitScenes(content: string): string[] {
  const paragraphs = content.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length > 1) return paragraphs;
  const sentences = (paragraphs[0] ?? "").match(/[^.!?…]+[.!?…]+["”']?\s*|[^.!?…]+$/g) ?? [];
  const out: string[] = [];
  for (let i = 0; i < sentences.length; i += 3) out.push(sentences.slice(i, i + 3).join("").trim());
  return out.filter(Boolean);
}

export const AGE_LABEL: Record<string, string> = { Age_6_8: "6–8 tuổi", Age_9_10: "9–10 tuổi" };
export const ageLabel = (band: string) => AGE_LABEL[band] ?? band.replace(/^Age_/, "").replace(/[_-]/, "–") + " tuổi";
/** Tuổi cụ thể của truyện ("7 tuổi"); truyện chỉ có nhóm tuổi thì trả "" để không hiện. */
export const storyAgeLabel = (s: { targetAge?: number | null }) => (s.targetAge ? `${s.targetAge} tuổi` : "");

/** Ô lọc độ tuổi của trang "Truyện của tôi": từng tuổi 6–10, "" là mọi độ tuổi. */
export const AGE_FILTER_OPTIONS = [{ value: "", label: "Mọi độ tuổi" }, ...[6, 7, 8, 9, 10].map((age) => ({ value: String(age), label: `${age} tuổi` }))];

/**
 * Truyện có hợp tuổi đang lọc không: có tuổi đích thì so đúng tuổi; truyện cũ chỉ có nhóm tuổi ("Age_6_8", "6-8")
 * thì hiện khi tuổi được chọn nằm trong nhóm. `wanted` rỗng là mọi độ tuổi.
 */
export function matchesAgeFilter(story: { targetAge?: number | null; ageBand?: string | null }, wanted: string): boolean {
  if (!wanted) return true;
  const age = Number(wanted);
  if (story.targetAge) return story.targetAge === age;
  const m = /(\d+)\D+(\d+)/.exec(story.ageBand ?? "");
  return !!m && age >= Number(m[1]) && age <= Number(m[2]);
}

/**
 * Ô lọc chủ đề (trường genre): mọi chủ đề trong danh mục (`catalog`, giữ thứ tự nhóm của danh mục), rồi tới chủ đề
 * chỉ có trong truyện đã tải mà danh mục không còn (truyện cũ). Truyện có thể mang nhiều chủ đề, ngăn bằng dấu phẩy.
 */
export function genreFilterOptions(catalog: string[], genres: (string | null | undefined)[]): { value: string; label: string }[] {
  const known = new Set(catalog);
  const extra = [...new Set(genres.flatMap(splitGenres))].filter((g) => !known.has(g)).sort((a, b) => a.localeCompare(b, "vi"));
  return [{ value: "", label: "Mọi chủ đề" }, ...[...known, ...extra].map((g) => ({ value: g, label: g }))];
}

/** Truyện khớp khi mang ít nhất một chủ đề đã chọn; chưa chọn chủ đề nào là mọi chủ đề. */
export const matchesGenreFilter = (genre: string | null | undefined, wanted: string[]) => {
  if (wanted.length === 0) return true;
  const own = splitGenres(genre);
  return wanted.some((g) => own.includes(g));
};

/**
 * Lựa chọn mới của ô lọc chủ đề (chọn nhiều). `shown` là các giá trị ô đang tích, gồm "" (Mọi chủ đề) khi chưa chọn gì.
 * Vừa tích "Mọi chủ đề" thì bỏ hết chủ đề; vừa tích một chủ đề thì bỏ "Mọi chủ đề".
 */
export function nextGenreFilter(shown: string[], next: string[]): string[] {
  if (next.includes("") && !shown.includes("")) return [];
  return next.filter((g) => g !== "");
}
/** Tuổi của bé kèm nhóm tuổi, ví dụ "7 tuổi · Nhóm 6–8 tuổi"; bé chưa chọn tuổi cụ thể thì chỉ ghi nhóm. */
export const childAgeLabel = (child: { age?: number | null; ageBand: string }) =>
  child.age ? `${child.age} tuổi · Nhóm ${ageLabel(child.ageBand)}` : `Nhóm ${ageLabel(child.ageBand)}`;
