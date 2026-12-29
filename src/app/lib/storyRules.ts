import type { StoryOutputMode, VocabularyLevel } from "@/app/types/aiStory";
import type { ContentCategory } from "@/app/types/childProfile";
import { groupCategories, type CategoryGroupId } from "@/app/lib/guardian";

/** Quy tắc dùng chung cho Luồng 2 (sinh truyện, nhập truyện, duyệt). */

/** Luồng 2 mục 3.1 — danh sách thể loại dự phòng khi chưa tải được danh mục chủ đề. */
export const GENRES = ["Cổ tích", "Phiêu lưu", "Động vật", "Khoa học vui", "Đời sống hằng ngày", "Ngụ ngôn"];

/** Creator chọn nhiều thể loại, lưu chung một chuỗi "A, B" vì backend chỉ có một trường Genre (tối đa 50 ký tự). */
export const GENRE_MAX_LENGTH = 50;
export const GENRE_SEPARATOR = ", ";
/** Cả ô thể loại (mọi nhóm cộng lại) chọn tối đa 3 mục. */
export const GENRE_MAX_PICKS = 3;
export const splitGenres = (genre: string | null | undefined) => (genre ?? "").split(",").map((g) => g.trim()).filter(Boolean);

/**
 * Thể loại chọn được khi viết truyện cho một bé, chia theo nhóm danh mục: danh mục đang bật, không bị chặn,
 * và nằm trong danh sách cho phép nếu phụ huynh có giới hạn. Bỏ nhóm "Cảnh báo an toàn" (không phải thể loại truyện).
 */
export function genreGroupsFor(cats: ContentCategory[], allowedCodes: string[], blockedCodes: string[]): { id: CategoryGroupId; label: string; names: string[] }[] {
  const upper = (code: string) => code.toUpperCase();
  const allowed = new Set(allowedCodes.map(upper));
  const blocked = new Set(blockedCodes.map(upper));
  const usable = cats.filter((c) => c.isActive && c.group !== "SafetyWarning" && !blocked.has(upper(c.code))
    && (allowed.size === 0 || allowed.has(upper(c.code))));
  return groupCategories(usable).map((g) => ({ id: g.id, label: g.label, names: g.items.map((c) => c.displayName) }));
}

/**
 * Lý do không dùng được một thể loại/chủ đề (chọn sẵn hoặc tự nhập) cho bé; null là dùng được. Cùng quy tắc với backend:
 * tên trùng danh mục phải được phép; tên tự nhập không được chứa tên chủ đề đang bị chặn.
 */
export function topicProblem(name: string, cats: ContentCategory[], allowedCodes: string[], blockedCodes: string[]): string | null {
  const key = (text: string) => text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  const topic = key(name);
  if (!topic) return null;
  const has = (codes: string[], c: ContentCategory) => codes.some((code) => key(code) === key(c.code));
  const active = cats.filter((c) => c.isActive);
  const same = active.find((c) => key(c.displayName) === topic || key(c.code) === topic);
  if (same) {
    if (same.group === "SafetyWarning" || has(blockedCodes, same)) return `Chủ đề “${same.displayName}” không phù hợp với cài đặt an toàn của bé. Hãy chọn chủ đề khác.`;
    if (allowedCodes.length > 0 && !has(allowedCodes, same)) return `Chủ đề “${same.displayName}” chưa được Cho phép trong Cài đặt an toàn của bé.`;
    return null;
  }
  const words = ` ${topic.replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const blocked = active.find((c) => has(blockedCodes, c) && words.includes(` ${key(c.displayName).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `));
  return blocked ? `Chủ đề này có “${blocked.displayName}” đang bị chặn trong Cài đặt an toàn của bé.` : null;
}


/** Chế độ đầu ra của truyện (Studio và Nhập truyện có sẵn). */
export const OUTPUT_MODE: Record<StoryOutputMode, { label: string; hint: string }> = {
  learning: { label: "Kèm học liệu", hint: "Có truyện, tranh, giọng đọc cùng từ vựng, câu đố và tương tác lúc nghe theo kế hoạch của truyện." },
  reading_media_only: { label: "Chỉ đọc/nghe", hint: "Có truyện, tranh và giọng đọc; không tạo từ vựng, câu đố hoặc tương tác lúc nghe." },
};
/** Một bài học duy nhất để hiện: đoạn bé sẽ nghe; câu bài học ngắn chỉ dùng cho truyện không có đoạn đó. */
export const lessonToShow = (lessonMessage?: string | null, lesson?: string | null): { label: string; text: string } =>
  lessonMessage?.trim() ? { label: "Bài học cho bé", text: lessonMessage.trim() } : { label: "Bài học", text: lesson?.trim() ?? "" };

export const isReadingOnly = (mode?: string | null) => mode === "reading_media_only";

/** Backend báo hết lượt sinh lại dạng "REGENERATION_LIMIT_REACHED: <câu tiếng Việt>": bỏ mã, giữ câu cho toast. */
export const regenerationMessage = (message: string) => {
  const text = message.replace(/^REGENERATION_LIMIT_REACHED:\s*/, "");
  return text === message ? message : text.charAt(0).toUpperCase() + text.slice(1);
};

/** Luồng 2 mục 5.3b — độ dài truyện (tiếng) theo mức đọc. */
export const LEVEL_LENGTH: Record<number, [number, number]> = { 1: [200, 400], 2: [400, 700], 3: [700, 1100], 4: [1100, 1600], 5: [1600, 2400] };

export type LengthChoice = "short" | "medium" | "long";
export const LENGTHS: { id: LengthChoice; label: string }[] = [
  { id: "short", label: "Ngắn" },
  { id: "medium", label: "Vừa" },
  { id: "long", label: "Dài" },
];

/** Ngắn/vừa/dài = phần ba thấp/giữa/cao của khoảng độ dài; không vượt độ dài tối đa của bé. */
export function lengthTarget(choice: LengthChoice, readingLevel: number, maximum: number): number {
  const [min, max] = LEVEL_LENGTH[Math.min(5, Math.max(1, readingLevel))];
  const third = (max - min) / 3;
  const mid = { short: min + third / 2, medium: min + third * 1.5, long: min + third * 2.5 }[choice];
  return Math.max(1, Math.min(Math.round(mid / 10) * 10, maximum));
}

export function lengthChoiceOf(target: number, readingLevel: number): LengthChoice {
  const [min, max] = LEVEL_LENGTH[Math.min(5, Math.max(1, readingLevel))];
  const third = (max - min) / 3;
  return target < min + third ? "short" : target < min + third * 2 ? "medium" : "long";
}

/** Luồng 2 mục 3.1 — mức từ vựng. */
export type VocabChoice = "familiar" | "default" | "extended";
export const VOCAB_CHOICES: { id: VocabChoice; label: string; hint: string }[] = [
  { id: "familiar", label: "Quen thuộc", hint: "Không thêm từ mới" },
  { id: "default", label: "Theo trình độ", hint: "Số từ mới theo mức đọc" },
  { id: "extended", label: "Mở rộng", hint: "Thêm tối đa 2 từ mới" },
];
export function vocabularyLevelFor(choice: VocabChoice | undefined, fallback: VocabularyLevel, readingLevel: number): VocabularyLevel {
  if (!choice || choice === "default") return fallback;
  const n = Math.min(5, Math.max(1, readingLevel + (choice === "familiar" ? -1 : 1)));
  return `level_${n}` as VocabularyLevel;
}

/** Luồng 2 BR-2.20 — trường tự do tối đa 200 ký tự. */
export const FREE_TEXT_MAX = 200;

/** Luồng 2 mục 3.3c — một số nhân vật/thương hiệu có bản quyền phổ biến. */
const COPYRIGHTED = ["doraemon", "nobita", "pikachu", "pokemon", "elsa", "frozen", "mickey", "spider-man", "spiderman", "người nhện", "batman", "superman", "conan", "peppa", "hello kitty", "minion", "harry potter", "naruto", "shin", "doremon"];
export function copyrightHits(text: string): string[] {
  const t = text.toLowerCase();
  return COPYRIGHTED.filter((name) => t.includes(name));
}

/** Luồng 2 mục 3.3b — phát hiện thông tin có thể định danh bé/gia đình (bằng quy tắc, không dùng AI). */
export type PiiHit = { kind: string; text: string };
const PII_RULES: { kind: string; re: RegExp }[] = [
  { kind: "số điện thoại", re: /(?:\+?84|0)(?:[\s.-]?\d){9,10}\b/g },
  { kind: "email", re: /[\w.+-]+@[\w-]+\.[\w.-]+/g },
  { kind: "đường dẫn mạng", re: /\b(?:https?:\/\/|www\.)\S+|(?:facebook|fb|zalo|tiktok)\.com\/\S+/gi },
  { kind: "địa chỉ", re: /\b(?:số\s*)?\d{1,4}[A-Za-z]?\s*(?:\/\d+\s*)?(?:đường|phố|ngõ|hẻm|kiệt)\s+[\p{L}\s]{2,30}/giu },
  { kind: "tên trường", re: /trường\s+(?:tiểu học|mầm non|thcs|trung học)\s+[\p{L}\s]{2,30}|\blớp\s+\d[A-Za-z]\d?\b/giu },
];
export function detectPii(text: string, nickname?: string): PiiHit[] {
  const hits: PiiHit[] = [];
  for (const { kind, re } of PII_RULES) for (const m of text.matchAll(re)) hits.push({ kind, text: m[0].trim() });
  const nick = nickname?.trim();
  if (nick && nick.length >= 2 && text.toLowerCase().includes(nick.toLowerCase())) hits.push({ kind: "biệt danh của bé", text: nick });
  return hits;
}

/** Luồng 2 mục 5.8 — danh sách mục đích chỉnh sửa cố định, đổi thành chỉ dẫn gửi cho AI. */
export type RevisionIntent = "simplify" | "shorten" | "lengthen" | "more_dialogue" | "less_scary" | "emphasize_lesson" | "age_fit" | "change_ending" | "custom";
export const REVISION_INTENTS: { id: RevisionIntent; label: string; instruction: string }[] = [
  { id: "simplify", label: "Đơn giản hơn", instruction: "Viết lại đơn giản hơn: câu ngắn hơn, ít từ khó hơn, giữ nguyên nhân vật, diễn biến và bài học." },
  { id: "shorten", label: "Ngắn hơn", instruction: "Rút ngắn khoảng 30%, giữ đủ các sự kiện chính, nhân vật và bài học." },
  { id: "lengthen", label: "Dài hơn", instruction: "Thêm chi tiết miêu tả cho sinh động hơn, không thêm sự kiện mới, giữ bài học." },
  { id: "more_dialogue", label: "Thêm hội thoại", instruction: "Chuyển một phần lời kể thành lời thoại giữa các nhân vật, giữ nguyên diễn biến." },
  { id: "less_scary", label: "Bớt đáng sợ", instruction: "Giảm căng thẳng, xung đột và yếu tố gây sợ cho trẻ nhỏ, giữ nguyên diễn biến chính và bài học." },
  { id: "emphasize_lesson", label: "Nhấn mạnh bài học", instruction: "Làm rõ bài học ở cuối đoạn một cách nhẹ nhàng, tự nhiên, không giảng giải dài." },
  { id: "age_fit", label: "Phù hợp lứa tuổi hơn", instruction: "Viết lại cho hợp với lứa tuổi và mức đọc của bé: bỏ chi tiết vượt tuổi, chỉnh từ ngữ và độ dài câu." },
  { id: "change_ending", label: "Đổi kết thúc", instruction: "Viết lại phần kết theo hướng khác nhưng vẫn tích cực và giữ bài học." },
  { id: "custom", label: "Khác", instruction: "" },
];
export function revisionInstruction(intent: RevisionIntent, note: string): string {
  const base = REVISION_INTENTS.find((i) => i.id === intent)?.instruction ?? "";
  const extra = note.trim().slice(0, FREE_TEXT_MAX);
  return [base, extra && `Ghi chú của phụ huynh: ${extra}`].filter(Boolean).join(" ");
}

/**
 * Luồng 2 mục 6.3 — loại câu hỏi đọc hiểu; nhóm 6–8 tuổi không có tự luận ngắn.
 * Mã loại theo enum `QuizType` của backend (MultipleChoice, TrueFalse, ShortAnswer): backend đọc/ghi đúng dạng này
 * và `Enum.Parse` không nhận `multiple_choice`. Dữ liệu AI hoặc dữ liệu cũ có thể ở dạng snake_case nên luôn qua `normalizeQuizType`.
 */
export const QUIZ_TYPES = [
  { id: "MultipleChoice", label: "Trắc nghiệm" },
  { id: "TrueFalse", label: "Đúng / Sai" },
  { id: "ShortAnswer", label: "Tự luận ngắn" },
] as const;
export type QuizTypeId = (typeof QUIZ_TYPES)[number]["id"];
/** Đưa mọi cách viết (multiple_choice, MultipleChoice, multiple-choice…) về mã của backend; không nhận ra thì trả null. */
export function normalizeQuizType(type?: string | null): QuizTypeId | null {
  const key = (type ?? "").toLowerCase().replace(/[^a-z]/g, "");
  return key === "multiplechoice" ? "MultipleChoice" : key === "truefalse" ? "TrueFalse" : key === "shortanswer" ? "ShortAnswer" : null;
}
export const quizTypeLabel = (type?: string | null): string => QUIZ_TYPES.find((t) => t.id === normalizeQuizType(type))?.label ?? type ?? "";
/** Đáp án Đúng/Sai backend lưu là "true"/"false" (kiểm tra bằng bool.TryParse); AI hoặc dữ liệu cũ có thể là "Đúng"/"Sai". */
export function normalizeTrueFalse(answer?: string | null): "true" | "false" | null {
  const a = (answer ?? "").trim().toLowerCase();
  if (a === "true" || a === "đúng" || a === "dung") return "true";
  if (a === "false" || a === "sai") return "false";
  return null;
}
/** Đáp án để hiển thị: câu Đúng/Sai được lưu là "true"/"false" nên đổi sang chữ cho người đọc. */
export function quizAnswerText(answer?: string | null): string {
  const a = (answer ?? "").trim();
  return a.toLowerCase() === "true" ? "Đúng" : a.toLowerCase() === "false" ? "Sai" : a;
}
/** Lựa chọn có trùng đáp án không; câu Đúng/Sai lưu "true"/"false" nhưng lựa chọn ghi "Đúng"/"Sai". */
export function isQuizAnswer(choice: string, answer?: string | null): boolean {
  if (!answer) return false;
  if (choice === answer) return true;
  const stored = answer.trim().toLowerCase();
  return (stored === "true" || stored === "false") && normalizeTrueFalse(choice) === stored;
}
export const quizTypesFor = (ageBand: string) => QUIZ_TYPES.filter((t) => ageBand !== "Age_6_8" || t.id !== "ShortAnswer");
