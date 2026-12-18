/** Mã lỗi/cảnh báo của bước kiểm tra tự động đổi sang câu tiếng Việt nói rõ lỗi gì và cần làm gì. Mã lạ giữ nguyên. */
const ISSUE_VI: Record<string, string> = {
  OUTLINE_INVALID: 'Dàn ý chưa hợp lệ. Kiểm tra độ dài và số ý rồi thử lại.',
  OUTLINE_SECTION_NOT_FOUND: 'Đoạn này chưa có ý nào. Hãy điền ít nhất một ý.',
  OUTLINE_SECTION_EMPTY: 'Đoạn này chưa có ý nào. Hãy điền ít nhất một ý.',
  STORY_LENGTH_LIMIT_REACHED: 'Truyện đã đạt độ dài tối đa theo cài đặt an toàn của bé.',
  EDITOR_CONTEXT_STALE: 'Bài đã thay đổi. Bấm Viết lại để AI đọc bản hiện tại.',
  STORY_REVISION_CONFLICT: 'Bài đã thay đổi. Bấm Viết lại để AI đọc bản hiện tại.',
  ASSISTANCE_RATE_LIMIT: 'Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại.',
  ASSISTANCE_DAILY_LIMIT: 'Hôm nay bạn đã dùng hết lượt AI hỗ trợ viết của gói hiện tại.',
  OUTLINE_SECTION_DRAFT_LIMIT: 'Đoạn này đã viết lại 3 lần hôm nay. Mai thử lại hoặc tự chỉnh bản gần nhất.',
  AI_TIMEOUT: 'AI trả lời quá lâu. Bấm Thử lại.',
  AI_OUTPUT_INVALID: 'AI chưa viết được đoạn phù hợp. Bạn thử lại hoặc chỉnh dàn ý.',
  AI_OUTPUT_REJECTED: 'AI chưa viết được đoạn phù hợp. Bạn thử lại hoặc chỉnh dàn ý.',
  AI_SERVICE_UNAVAILABLE: 'AI chưa viết được đoạn phù hợp. Bạn thử lại hoặc chỉnh dàn ý.',
  TASK_BUSY: 'Đang có một lần viết khác chạy. Bấm Tải lại.',
  TASK_REVISION_CONFLICT: 'Đang có một lần viết khác chạy. Bấm Tải lại.',
  RECIPIENT_SELECTION_REQUIRED: 'Chọn bé nhận truyện trước khi nhờ AI viết.',
  TARGET_CHILD_REQUIRED: 'Truyện đang giao cho nhiều bé, AI chỉ viết được khi truyện dành cho một bé.',
  CHILD_REFERENCE_UNAVAILABLE: 'Không đọc được hồ sơ bé. Hãy tải lại trang.',
  PARENT_STORY_FINALIZED: 'Truyện đang bị khóa. Mở lại để sửa rồi thử lại.',
  PARENT_CONTENT_REOPEN_REQUIRED: 'Truyện đang bị khóa. Mở lại để sửa rồi thử lại.',
  MEDIA_JOB_ACTIVE: 'Truyện đang bị khóa. Mở lại để sửa rồi thử lại.',
  CONSENT_REQUIRED: 'Cần xác nhận lại đồng ý dùng AI trong Cài đặt an toàn.',
  CONSENT_OUTDATED: 'Cần xác nhận lại đồng ý dùng AI trong Cài đặt an toàn.',
  ASSISTANCE_ACCESS_REVOKED: 'Cần xác nhận lại đồng ý dùng AI trong Cài đặt an toàn.',
  SAFETY_MODERATION_REQUIRED: 'Truyện đang chờ kiểm duyệt an toàn. Đợi kiểm duyệt viên xử lý xong rồi kiểm tra lại.',
  CHILD_CONTEXT_SETUP_REQUIRED: 'Ngôn ngữ hoặc độ tuổi của truyện không khớp hồ sơ bé. Hãy cập nhật hồ sơ bé hoặc thiết lập lại truyện.',
  TITLE_REQUIRED: 'Truyện chưa có tiêu đề. Hãy nhập tiêu đề rồi lưu.',
  CONTENT_REQUIRED: 'Truyện chưa có nội dung. Hãy viết nội dung rồi lưu.',
  SAFETY_POLICY_REQUIRED: 'Bé chưa có chính sách an toàn. Hãy thiết lập chính sách cho bé trước.',
  STORY_LENGTH_POLICY_INVALID: 'Giới hạn độ dài truyện trong chính sách của bé chưa hợp lệ. Hãy kiểm tra lại chính sách.',
  STORY_TOO_LONG: 'Truyện dài hơn giới hạn cho phép của bé. Hãy rút gọn nội dung.',
  SEMANTIC_SAFETY_REVIEW_REQUIRED: 'Chính sách của bé yêu cầu điểm an toàn theo ý nghĩa, nhưng bước kiểm tra tự động chưa chấm được. Hãy tự đọc kỹ truyện hoặc bỏ yêu cầu điểm an toàn trong chính sách.',
  READABILITY_POLICY_INVALID: 'Ngưỡng độ dễ đọc trong chính sách của bé chưa hợp lệ. Hãy kiểm tra lại chính sách.',
  READABILITY_POLICY_NOT_MET: 'Truyện chưa đủ dễ đọc theo mức đọc của bé. Hãy dùng câu ngắn và từ đơn giản hơn.',
  UNFILLED_PLACEHOLDER: 'Còn chỗ trống chưa điền (dấu ___ hoặc {{ }}). Hãy điền hoặc xoá.',
  // Kiểm tra gói từng bé (AI chấm an toàn theo cài đặt chủ đề của bé, rồi kiểm duyệt tự động).
  CONTENT_SAFETY_NOT_PASSED: 'Truyện chưa phù hợp với cài đặt an toàn của bé.',
  MODERATION_HARD_BLOCK: 'Truyện có nội dung không an toàn cho trẻ nên bị chặn. Hãy sửa nội dung.',
  GRAY_ZONE_REVIEW_REQUIRED: 'Truyện có chỗ cần kiểm duyệt viên xem lại. Đợi kiểm duyệt xong rồi tiếp tục.',
  LANGUAGE_CONTEXT_MISMATCH: 'Ngôn ngữ của truyện khác ngôn ngữ trong hồ sơ của bé.',
  INTERACTIVE_STORIES_DISABLED: 'Bé đang tắt truyện tương tác. Bỏ chọn "Tương tác khi nghe" hoặc bật lại trong cài đặt của bé.',
  PACKAGE_ASSESSMENT_ACKNOWLEDGEMENT_REQUIRED: 'Bạn cần đọc lại truyện, xem cảnh báo và tích xác nhận trước khi chốt gói cho bé.',
  CONTENT_SAFETY_UNAVAILABLE: 'AI đánh giá an toàn tạm thời không khả dụng.',
  MODERATION_UNAVAILABLE: 'AI kiểm tra vùng xám tạm thời không khả dụng.',
  GRAY_ZONE_WARNING: 'Nội dung có chi tiết cần phụ huynh tự đọc lại và xác nhận.',
};
/** Tên chủ đề vi phạm (bỏ mã viết hoa như FANTASY, giữ tên hiển thị như "Cổ tích - Kỳ ảo"). */
export const topicNames = (violations?: string[] | null) => [...new Set((violations ?? []).filter((v) => !/^[A-Z0-9_]+$/.test(v)))];
export function issueText(code: string) {
  const [key, detail] = code.split(':');
  if (key === 'BLOCKED_CATEGORY') return `Nội dung chứa chủ đề bị chặn${detail ? ` (${detail})` : ''}. Hãy sửa hoặc bỏ phần đó.`;
  if (key === 'POLICY_REVIEW_REQUIRED') return `Nội dung có chủ đề cần bạn xem xét${detail ? ` (${detail})` : ''}. Hãy đọc lại kỹ trước khi tiếp tục.`;
  return ISSUE_VI[key] ?? code;
}
