import type { LucideIcon } from "lucide-react";
import { Ear, Flag, Drama, CaseSensitive, Image as ImageIcon, MessageCircle, Search, CheckCheck, Hand, ListOrdered, Blocks, Users, Lightbulb, Link as LinkIcon, Tag, Cloud, Scale, ScanSearch, Network, PenLine, Sparkles, TextCursorInput, Mic, Puzzle, Columns2, ListChecks, Workflow, GitMerge } from "lucide-react";
import type { ParentListeningChoice, ParentListeningFeedback } from "@/app/types/childReading";

// shortcut: nhãn riêng của phụ huynh; phía review (features/review) có map tương tự, sau này gom về một chỗ.
/** Tên tương tác khi nghe theo tài liệu "Tương tác truyện cho trẻ 6–10 tuổi". */
export const LISTENING_TYPE_LABEL: Record<string, string> = {
  Checkpoint: "Điểm dừng nghĩa đen",
  RolePlay: "Nhập vai",
  CharacterLetter: "Chữ cái trong tên nhân vật",
  PicturePrediction: "Đoán tiếp bằng tranh",
  WhoSaidIt: "Ai đã nói câu này",
  PictureSearch: "Tìm chi tiết trong tranh",
  TrueFalse: "Phân biệt đúng sai",
  FollowAction: "Làm theo lời kể",
  EventOrdering: "Sắp xếp 3 thẻ tranh",
  SentenceBuilder: "Ghép từ thành câu và đọc to",
  AlternateReading: "Đọc luân phiên",
  InferenceQuestion: "Suy luận từ chi tiết",
  CauseEffect: "Nối nguyên nhân và kết quả",
  SceneTitle: "Đặt tên cho một cảnh",
  ThoughtBubble: "Bong bóng suy nghĩ",
  CharacterTrial: "Phiên tòa nhân vật",
  FindWrongDetail: "Tìm chi tiết vô lý",
  RelationshipMap: "Sơ đồ quan hệ nhân vật",
  StoryEditor: "Biên tập viên nhí",
  WhatIf: "Nếu… thì…",
  FillBlank: "Điền từ còn thiếu",
  ReadAloud: "Đọc to",
  LogicPuzzle: "Câu đố logic",
  CompareTable: "Bảng so sánh giống và khác",
  ProblemPlan: "Lập kế hoạch giải quyết vấn đề",
  ConsequenceChain: "Khám phá chuỗi hệ quả",
  ParallelTracks: "Ghép các tuyến truyện",
};

export const LISTENING_TYPE_ICON: Record<string, LucideIcon> = { Checkpoint: Flag, RolePlay: Drama, CharacterLetter: CaseSensitive, PicturePrediction: ImageIcon, WhoSaidIt: MessageCircle, PictureSearch: Search, TrueFalse: CheckCheck, FollowAction: Hand, EventOrdering: ListOrdered, SentenceBuilder: Blocks, AlternateReading: Users, InferenceQuestion: Lightbulb, CauseEffect: LinkIcon, SceneTitle: Tag, ThoughtBubble: Cloud, CharacterTrial: Scale, FindWrongDetail: ScanSearch, RelationshipMap: Network, StoryEditor: PenLine, WhatIf: Sparkles, FillBlank: TextCursorInput, ReadAloud: Mic, LogicPuzzle: Puzzle, CompareTable: Columns2, ProblemPlan: ListChecks, ConsequenceChain: Workflow, ParallelTracks: GitMerge };
export const DEFAULT_LISTENING_ICON: LucideIcon = Ear;

export const VERDICT_LABEL: Record<string, string> = {
  reasonable: "Hợp lý",
  notYet: "Chưa hợp lý",
  couldBeBetter: "Có thể làm tốt hơn",
};

export const STEP_LABEL: Record<string, string> = { sound: "Đọc âm", trace: "Vẽ chữ" };

/** Kết quả nhẹ nhàng của một chuỗi lần thử: tự tìm ra ngay, tìm ra ở lần sau, hoặc cùng xem gợi ý. */
export function listeningOutcome(choices: ParentListeningChoice[]): { text: string; tone: string } | null {
  if (choices.length === 0) return null;
  const first = choices.findIndex((c) => c.isMatch === true);
  if (first === 0) return { text: "⭐ Tự tìm ra", tone: "ok" };
  if (first > 0) return { text: `🌱 Tìm ra ở lần ${first + 1}`, tone: "wait" };
  return { text: "💡 Cùng xem gợi ý", tone: "draft" };
}

// Mỗi thẻ (câu đúng/sai, cặp nguyên nhân) có lượt thử riêng nên chấm theo từng thẻ, không có kết quả chung.
export const PER_CARD = new Set(["TrueFalse", "CauseEffect"]);

/** Kết quả hiện ở huy hiệu của cả tương tác; null khi không chấm hoặc chấm theo từng thẻ. */
export function listeningOutcomeOf(it: ParentListeningFeedback) {
  return it.graded && !PER_CARD.has(it.type) ? listeningOutcome(it.choices) : null;
}

/** Chuyển đổi mã vị trí (slotKey) sang nhãn tiếng Việt dễ hiểu. */
export function slotLabel(slotKey: string): string | null {
  if (!slotKey) return null;
  if (slotKey === "column:1") return "Chỉ có ở nhân vật thứ nhất";
  if (slotKey === "column:2") return "Cả hai";
  if (slotKey === "column:3") return "Chỉ có ở nhân vật thứ hai";
  if (slotKey === "meet") return "Điểm gặp nhau";

  const slotMatch = slotKey.match(/^slot:(\d+)$/);
  if (slotMatch) return `Bước ${slotMatch[1]}`;

  const trackMatch = slotKey.match(/^track:(\d+):(\d+)$/);
  if (trackMatch) return `Hàng ${trackMatch[1]}, ô ${trackMatch[2]}`;

  return null;
}

