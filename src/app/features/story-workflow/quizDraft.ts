import { normalizeQuizType, normalizeTrueFalse, type QuizTypeId } from "@/app/lib/storyRules";
import type { QuizQuestionDto } from "@/app/types/aiStory";

/** Backend chỉ cho duyệt khi có từ 3 câu và đủ cả ba dạng câu hỏi. */
const MIN_QUESTIONS = 3;
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 6;
/** Khớp MaxQuoteLength của LearningArtifactGrounding ở Backend. */
const MAX_QUOTE = 4000;

/** Mọi độ tuổi đều chọn được cả ba dạng: bước duyệt bắt buộc đủ ba, xoá nhầm một dạng phải thêm lại được. */
export const QUIZ_TYPE_OPTIONS: { id: QuizTypeId; label: string }[] = [
  { id: "MultipleChoice", label: "Trắc nghiệm" },
  { id: "TrueFalse", label: "Đúng / Sai" },
  { id: "ShortAnswer", label: "Trả lời ngắn" },
];

/** Hướng dẫn cho người tự viết câu hỏi: hiện ở tab Câu hỏi đọc hiểu và trong biểu mẫu, theo đúng luật lưu ở dưới. */
export const QUIZ_TYPE_GUIDE: Record<QuizTypeId, { how: string; example: string }> = {
  MultipleChoice: { how: `Viết ${MIN_CHOICES}–${MAX_CHOICES} phương án khác nhau, rồi chọn ô tròn ở phương án đúng.`, example: "“Ai giúp Thỏ tìm đường về nhà?” → Sóc / Rùa / Nhím" },
  TrueFalse: { how: "Viết một câu kể để bé xét đúng hay sai, rồi chọn Đúng hoặc Sai.", example: "“Thỏ về đến nhà trước khi trời tối.” → Đúng" },
  ShortAnswer: { how: "Hỏi điều bé trả lời được bằng vài từ, rồi nhập đáp án thật ngắn.", example: "“Thỏ mang gì về nhà?” → cà rốt" },
};

const typeCount = (items: QuizQuestionDto[], type: QuizTypeId) => items.filter((item) => normalizeQuizType(item.type) === type).length;
export const quizTypeCounts = (items: QuizQuestionDto[]) => QUIZ_TYPE_OPTIONS.map((t) => ({ ...t, count: typeCount(items, t.id) }));

/** Những việc còn thiếu để phần câu hỏi qua được bước duyệt; rỗng là đã đủ. */
export function quizMissing(items: QuizQuestionDto[]): string[] {
  const outdated = items.filter((item) => item.needsReview).length;
  return [
    ...(items.length < MIN_QUESTIONS ? [`thêm ${MIN_QUESTIONS - items.length} câu (ít nhất ${MIN_QUESTIONS} câu)`] : []),
    ...quizTypeCounts(items).filter((t) => t.count === 0).map((t) => `câu dạng ${t.label}`),
    ...(outdated > 0 ? [`xem lại ${outdated} câu “Cần xem lại”`] : []),
  ];
}

/** Câu hỏi đang sửa. `right` là vị trí phương án đúng của câu trắc nghiệm (-1: chưa chọn); `quote` là đoạn truyện làm căn cứ, rỗng nếu chưa chọn. */
export type QuizDraft = { index: number; type: QuizTypeId; question: string; answer: string; choices: string[]; right: number; hint: string; quote: string };

const key = (text: string) => text.trim().toLowerCase();

/** Đoạn căn cứ đang lưu; câu "Cần xem lại" thì đoạn đó không còn khớp truyện nên coi như chưa có. */
export const savedQuote = (item?: QuizQuestionDto) => (item && !item.needsReview ? item.sourceQuote ?? "" : "");

export function quizDraftOf(items: QuizQuestionDto[], index: number): QuizDraft {
  const item = items[index];
  if (!item) return { index: -1, type: "MultipleChoice", question: "", answer: "", choices: ["", "", "", ""], right: -1, hint: "", quote: "" };
  const type = normalizeQuizType(item.type) ?? "ShortAnswer";
  const saved = type === "MultipleChoice" ? item.choices ?? [] : [];
  const choices = saved.length >= MIN_CHOICES ? saved : ["", "", "", ""];
  const answer = item.correctAnswer ?? "";
  return { index, type, question: item.question, choices, hint: item.hint ?? "", quote: savedQuote(item),
    answer: type === "TrueFalse" ? normalizeTrueFalse(answer) ?? "" : type === "ShortAnswer" ? answer : "",
    right: answer.trim() ? choices.findIndex((c) => key(c) === key(answer)) : -1 };
}

/** Lý do chưa lưu được; null là hợp lệ. Cùng luật với backend, thêm chặn câu và phương án trùng nhau. */
export function quizDraftProblem(draft: QuizDraft, items: QuizQuestionDto[]): string | null {
  if (!draft.question.trim()) return "Nhập nội dung câu hỏi.";
  if (items.some((item, i) => i !== draft.index && key(item.question) === key(draft.question))) return "Câu hỏi này đã có trong danh sách.";
  if (draft.quote.length > MAX_QUOTE) return "Đoạn làm căn cứ dài quá. Bạn chọn một đoạn ngắn hơn nhé.";
  if (draft.type === "TrueFalse") return draft.answer ? null : "Chọn đáp án Đúng hoặc Sai.";
  if (draft.type === "ShortAnswer") return draft.answer.trim() ? null : "Nhập đáp án đúng.";
  const filled = draft.choices.map(key).filter(Boolean);
  if (filled.length < MIN_CHOICES) return `Câu trắc nghiệm cần ít nhất ${MIN_CHOICES} phương án.`;
  if (new Set(filled).size !== filled.length) return "Các phương án phải khác nhau.";
  return draft.choices[draft.right]?.trim() ? null : "Chọn đáp án đúng cho câu trắc nghiệm.";
}

/** Câu hỏi để gửi lên máy chủ. Gợi ý vừa bị xoá gửi chuỗi rỗng, vì null nghĩa là giữ gợi ý cũ. */
export function quizFromDraft(draft: QuizDraft, original?: QuizQuestionDto): QuizQuestionDto {
  const multiple = draft.type === "MultipleChoice";
  return {
    ...(original?.id != null && { id: original.id }),
    type: draft.type,
    question: draft.question.trim(),
    correctAnswer: (multiple ? draft.choices[draft.right] ?? "" : draft.answer).trim(),
    choices: multiple ? draft.choices.map((c) => c.trim()).filter(Boolean) : null,
    ...(draft.quote && { sourceQuote: draft.quote }),
    hint: draft.hint.trim() || (original?.hint ? "" : null),
    ...(original?.needsReview && { reviewed: true }),
  };
}

export const quizDraftChanged = (draft: QuizDraft, items: QuizQuestionDto[]) =>
  JSON.stringify(draft) !== JSON.stringify(quizDraftOf(items, draft.index));

/** Câu hỏi lại trước khi xoá; nói trước nếu xoá xong thì truyện chưa duyệt được. `confirmDialog` lấy phần đến dấu "?" đầu tiên làm tiêu đề. */
export function deleteQuizMessage(items: QuizQuestionDto[], index: number): string {
  const rest = items.filter((_, i) => i !== index);
  const type = normalizeQuizType(items[index].type);
  const lastOfType = !!type && !rest.some((item) => normalizeQuizType(item.type) === type);
  const why = [rest.length < MIN_QUESTIONS && `cần ít nhất ${MIN_QUESTIONS} câu`, lastOfType && `cần có câu dạng “${QUIZ_TYPE_OPTIONS.find((t) => t.id === type)?.label}”`].filter(Boolean);
  return `Xóa câu hỏi ${index + 1}? “${items[index].question}” sẽ bị xóa khỏi học liệu của phiên bản này.${why.length ? ` Sau đó truyện chưa duyệt được vì ${why.join(" và ")}; bạn có thể thêm câu khác.` : ""}`;
}

/** Đổi dữ liệu cũ hoặc do AI viết về dạng backend nhận. Câu đã đúng dạng giữ nguyên, để backend không coi là vừa bị sửa. */
export const quizItemsToSave = (items: QuizQuestionDto[]): QuizQuestionDto[] => items.map((item) => {
  const type = normalizeQuizType(item.type) ?? item.type;
  const answer = item.correctAnswer ?? "";
  const stored = type !== "TrueFalse" || /^(true|false)$/i.test(answer.trim());
  return { ...item, type, correctAnswer: stored ? item.correctAnswer : normalizeTrueFalse(answer) ?? item.correctAnswer };
});
