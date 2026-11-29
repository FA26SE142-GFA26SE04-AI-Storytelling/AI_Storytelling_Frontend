import type { ParentListeningChoice } from "@/app/types/childReading";

// shortcut: nhãn riêng của phụ huynh; phía review (features/review) có map tương tự, sau này gom về một chỗ.
/** Tên tương tác khi nghe theo tài liệu "Tương tác truyện cho trẻ 6–10 tuổi". */
export const LISTENING_TYPE_LABEL: Record<string, string> = {
  Checkpoint: "Điểm dừng nghĩa đen",
  RolePlay: "Nói theo nhân vật",
  CharacterLetter: "Tên nhân vật và chữ cái",
  PicturePrediction: "Đoán tiếp bằng tranh",
  WhoSaidIt: "Chạm vào nhân vật nói câu đó",
  PictureSearch: "Tìm chi tiết trong tranh",
  TrueFalse: "Phân biệt đúng sai",
  FollowAction: "Làm theo hành động nhân vật",
  EventOrdering: "Sắp xếp 3 thẻ tranh",
  SentenceBuilder: "Ghép từ thành câu và đọc to",
  AlternateReading: "Đọc luân phiên với nhân vật",
  InferenceQuestion: "Suy luận từ chi tiết",
  CauseEffect: "Nối nguyên nhân và kết quả",
  SceneTitle: "Đặt tên cho một cảnh",
  ThoughtBubble: "Bong bóng suy nghĩ",
  CharacterTrial: "Phiên tòa nhân vật",
  FindWrongDetail: "Tìm chi tiết vô lý",
  RelationshipMap: "Bản đồ mối quan hệ nhân vật",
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

export const VERDICT_LABEL: Record<string, string> = {
  reasonable: "Hợp lý",
  notYet: "Chưa hợp lý",
  couldBeBetter: "Có thể làm tốt hơn",
};

export const STEP_LABEL: Record<string, string> = { sound: "Đọc âm", trace: "Vẽ chữ" };

/** Kết quả nhẹ nhàng của một chuỗi lần thử: lần đầu đúng ở đâu, hoặc chưa đúng lần nào. */
export function listeningOutcome(choices: ParentListeningChoice[]): { text: string; tone: string } | null {
  if (choices.length === 0) return null;
  const first = choices.findIndex((c) => c.isMatch === true);
  if (first === 0) return { text: "Đúng ngay", tone: "ok" };
  if (first > 0) return { text: `Đúng ở lần ${first + 1}`, tone: "wait" };
  return { text: "Đã xem đáp án", tone: "draft" };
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

