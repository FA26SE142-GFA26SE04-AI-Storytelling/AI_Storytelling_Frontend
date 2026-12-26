/**
 * Đổi câu lỗi Backend còn lẫn từ kỹ thuật tiếng Anh (StoryVersion, Child Profile, mã BR-xx…) sang câu tiếng Việt dễ hiểu.
 * Bảng này giống hệt Mobile: lib/core/network/backend_messages.dart. Danh sách đầy đủ: src/docs/backend-error-messages.md.
 */
const EXACT: Record<string, string> = {
  "Base version chưa có nội dung.": "Phiên bản gốc của truyện chưa có nội dung.",
  "BaseStoryVersionId không hợp lệ.": "Phiên bản truyện không hợp lệ. Bạn tải lại trang rồi thử lại nhé.",
  "Bộ lọc nhiệm vụ không hợp lệ: minReadSeconds phải >= 0 và ID truyện/thể loại phải dương.": "Bộ lọc nhiệm vụ không hợp lệ: thời gian đọc tối thiểu không được âm và truyện/thể loại phải hợp lệ.",
  "Chỉ có thể lưu trữ hồ sơ đang Active hoặc đã tạm dừng.": "Chỉ lưu trữ được hồ sơ đang hoạt động hoặc đã tạm dừng.",
  "Chỉ có thể tạm dừng hồ sơ đang Active.": "Chỉ tạm dừng được hồ sơ đang hoạt động.",
  "Child Profile chưa có Learning Profile hợp lệ.": "Hồ sơ bé chưa có hồ sơ học tập hợp lệ.",
  "Child Profile chưa có Safety Policy.": "Hồ sơ bé chưa có cài đặt an toàn.",
  "ChildProfile chưa ở trạng thái Active.": "Hồ sơ bé chưa ở trạng thái hoạt động.",
  "ChildProfileId không hợp lệ.": "Hồ sơ bé không hợp lệ.",
  "Có tiêu chí không hợp lệ (order, theme, name_description, age_level).": "Có tiêu chí không hợp lệ (thứ tự, chủ đề, tên và mô tả, độ tuổi).",
  "Child Profile chưa có consent hợp lệ để sử dụng AI.": "Hồ sơ bé chưa được đồng ý cho dùng AI.",
  "Đoạn audio không tồn tại hoặc chưa có file trong phiên bản đang duyệt.": "Đoạn âm thanh không tồn tại hoặc chưa có tệp trong phiên bản đang duyệt.",
  "InputMethod không được hỗ trợ (chỉ 'paste', 'txt' hoặc 'docx').": "Cách nhập chưa được hỗ trợ. Chỉ dán văn bản hoặc tải tệp .txt, .docx.",
  "Không thể cập nhật trực tiếp content của Story nhập tay. Hãy dùng API /existing/content để tạo version mới.": "Không sửa trực tiếp nội dung truyện nhập tay được. Hãy lưu thành phiên bản mới.",
  "Không thể cập nhật trực tiếp MoralLesson của Story nhập tay. Hãy dùng API /existing/content.": "Không sửa trực tiếp bài học của truyện nhập tay được. Hãy lưu thành phiên bản mới.",
  "Không thể xóa Safety Policy của hồ sơ đang Active — trẻ đang dùng quy tắc này.": "Không xoá được cài đặt an toàn của hồ sơ đang hoạt động vì bé đang dùng.",
  "Lý do gỡ phải là SafetyConcern, Copyright hoặc Inappropriate.": "Lý do gỡ phải là: không an toàn, vi phạm bản quyền hoặc không phù hợp.",
  "Mã EasyLogin không hợp lệ hoặc đã bị thu hồi.": "Mã đăng nhập nhanh không hợp lệ hoặc đã bị thu hồi.",
  "Ngôn ngữ đã chọn chưa được cấu hình cho Child Profile.": "Ngôn ngữ đã chọn chưa được thiết lập trong hồ sơ bé.",
  "Ngôn ngữ truyện không khớp cấu hình Child Profile.": "Ngôn ngữ truyện không khớp thiết lập trong hồ sơ bé.",
  "OperationId cần từ 1 đến 100 ký tự.": "Thông tin gửi lên chưa hợp lệ. Bạn tải lại trang rồi thử lại nhé.",
  "outputMode phải là 'learning' hoặc 'reading_media_only'.": "Kiểu truyện chưa hợp lệ. Hãy chọn truyện học tập hoặc truyện chỉ để đọc.",
  "OverrideReason là bắt buộc.": "Bạn cần nhập lý do.",
  "PartType phải là scene hoặc audio.": "Phần đánh giá phải là cảnh hoặc âm thanh.",
  "PeriodEnd không được trước PeriodStart.": "Ngày kết thúc không được trước ngày bắt đầu.",
  "PreviewToken không hợp lệ.": "Bản xem trước đã hết hạn. Bạn tải tệp lên lại nhé.",
  "PublishedFrom không được sau PublishedTo.": "Ngày bắt đầu không được sau ngày kết thúc.",
  "Reading Level của Child Profile phải nằm trong thang 1-5.": "Mức đọc trong hồ sơ bé phải từ 1 đến 5.",
  "Safety Policy chưa có Maximum Story Length hợp lệ.": "Cài đặt an toàn chưa có độ dài truyện tối đa hợp lệ.",
  "Source phải là PublicLibrary hoặc RoadmapTemplate.": "Nguồn phải là thư viện công khai hoặc bộ truyện mẫu.",
  "SourceTab phải là published_content hoặc roadmap_templates.": "Mục phải là nội dung đã công khai hoặc bộ truyện mẫu.",
  "Story không thuộc nhánh Existing.": "Truyện này không phải truyện nhập tay.",
  "Story OutputMode không hợp lệ.": "Kiểu truyện không hợp lệ.",
  "StoryVersion AI Story thiếu OutlineApprovedAt.": "Dàn ý của truyện AI chưa được duyệt.",
  "StoryVersion chưa có nội dung.": "Phiên bản truyện chưa có nội dung.",
  "StoryVersion không phải current.": "Đây không phải phiên bản hiện tại của truyện. Bạn tải lại trang nhé.",
  "StoryVersion không thuộc Story.": "Phiên bản không thuộc truyện này.",
  "Tab bộ truyện mẫu chỉ cần ReadingRoadmapId.": "Thông tin gửi lên chưa hợp lệ. Bạn tải lại trang rồi thử lại nhé.",
  "Tab nội dung đã công khai cần StoryId và không có ReadingRoadmapId.": "Thông tin gửi lên chưa hợp lệ. Bạn tải lại trang rồi thử lại nhé.",
  "TargetValue của mỗi nhiệm vụ phải >= 1 (BR-TK02).": "Chỉ tiêu của mỗi nhiệm vụ phải từ 1 trở lên.",
  "Token đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu lại.": "Liên kết đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu lại.",
  "Token đặt lại mật khẩu không hợp lệ.": "Liên kết đặt lại mật khẩu không hợp lệ.",
  "VersionId phải lớn hơn 0.": "Phiên bản truyện không hợp lệ.",
  "Vị trí phải là NextUp (đọc tiếp theo) hoặc End (thêm vào cuối).": "Vị trí phải là đọc tiếp theo hoặc thêm vào cuối.",
  "Vị trí phải là NextUp (đọc tiếp theo), End (thêm vào cuối) hoặc Stage (chọn chặng).": "Vị trí phải là đọc tiếp theo, thêm vào cuối hoặc chọn chặng.",
  "Event phải có ít nhất 1 nhiệm vụ hợp lệ (BR-TK01).": "Sự kiện phải có ít nhất 1 nhiệm vụ hợp lệ.",
  "Event phải có ít nhất một nhánh tham gia (EV-02).": "Sự kiện phải có ít nhất một nhánh tham gia.",
  "Bạn không có quyền duyệt hoặc lưu trữ Story này.": "Bạn không có quyền duyệt hoặc lưu trữ truyện này.",
  "Bạn không phải người quản lý Child Profile này.": "Bạn không quản lý hồ sơ bé này.",
  "Không hỗ trợ khiếu nại đối với bài dự thi bị từ chối ở kiểm duyệt an toàn F-10 (BR-AP07).": "Không hỗ trợ khiếu nại bài dự thi bị từ chối ở bước kiểm duyệt an toàn.",
  "Tài khoản không đủ điều kiện tạo truyện cho Child Profile.": "Tài khoản không đủ điều kiện tạo truyện cho hồ sơ bé này.",
  "Chưa có Business Report nào được publish.": "Chưa có báo cáo nào được công bố.",
  "StoryVersion hiện tại không tồn tại.": "Không tìm thấy phiên bản hiện tại của truyện.",
  "Approval key đã được sử dụng cho StoryVersion khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "Business Report đã được publish trước đó.": "Báo cáo này đã được công bố trước đó.",
  "Chỉ có thể tiếp tục một AI Story đang ở trạng thái draft.": "Chỉ tiếp tục được truyện AI đang là bản nháp.",
  "Chỉ gửi duyệt được sự kiện ở trạng thái Draft.": "Chỉ gửi duyệt được sự kiện đang là bản nháp.",
  "Chỉ outline chưa có content mới được approve trong Phase 2.": "Chỉ duyệt được dàn ý khi truyện chưa có nội dung.",
  "Chỉ Story AI đang ở trạng thái outline_review mới có thể retry sinh nội dung.": "Chỉ thử lại việc viết nội dung khi truyện AI đang chờ duyệt dàn ý.",
  "Chỉ Story draft chưa có outline mới có thể retry initial generation.": "Chỉ thử lại việc tạo dàn ý khi bản nháp chưa có dàn ý.",
  "Child Profile phải đang Active để tạo truyện.": "Hồ sơ bé phải đang hoạt động mới tạo được truyện.",
  "Đang có một thao tác outline khác hoạt động cho Story này.": "Truyện này đang có một thao tác dàn ý khác. Bạn đợi một lát rồi thử lại nhé.",
  "StoryVersion có trạng thái đánh giá Blocked, không thể Keep Original.": "Phiên bản này bị chặn khi đánh giá nên không thể giữ bản gốc.",
  "Idempotency key đã được sử dụng cho Child Profile, ngôn ngữ hoặc outputMode khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "Idempotency key đã được sử dụng cho một nội dung khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "Idempotency key đã được sử dụng cho nội dung hoặc outputMode khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "Idempotency key thuộc luồng tạo truyện khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "hãy tạo request mới trên cùng Story draft.": "Nội dung vừa thay đổi. Bạn gửi lại yêu cầu tạo truyện nhé.",
  "Không thể phát hành khi Event và giải thưởng chưa được Admin phê duyệt (EV-03).": "Không thể phát hành khi sự kiện và giải thưởng chưa được Admin phê duyệt.",
  "Kỳ báo cáo này trùng hoặc chồng lên một Business Report đã có.": "Kỳ báo cáo này trùng hoặc chồng lên một báo cáo đã có.",
  "Operation key đã được sử dụng cho Story hoặc base version khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "Operation key đã được sử dụng cho Story khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "OperationId đã được dùng cho yêu cầu khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "Outline đã duyệt và bàn giao; không thể chỉnh sửa trong Phase 2.": "Dàn ý đã duyệt và bàn giao nên không sửa được nữa.",
  "learning job đã tồn tại cho version này.": "Phiên bản này đang được tạo phần học tập. Bạn đợi một lát nhé.",
  "Story draft đã có generation job.": "Bản nháp này đang được tạo truyện. Bạn đợi một lát nhé.",
  "Retry key đã được sử dụng cho Story hoặc outline version khác.": "Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé.",
  "Story draft đang có một yêu cầu input hoạt động hoặc đang chờ Generate Outline.": "Bản nháp đang có yêu cầu khác hoặc đang chờ tạo dàn ý. Bạn đợi một lát nhé.",
  "Story đang có content generation job hoạt động.": "Truyện đang được viết nội dung. Bạn đợi một lát nhé.",
  "Story không có Accepted Input Snapshot hợp lệ.": "Truyện chưa có thông tin đầu vào hợp lệ để tạo dàn ý.",
  "Story không có content generation thất bại hợp lệ để retry.": "Truyện không có lần viết nội dung lỗi nào để thử lại.",
  "Story không có initial outline generation thất bại để retry.": "Truyện không có lần tạo dàn ý lỗi nào để thử lại.",
  "Story không có outline hiện hành đã được duyệt để retry sinh nội dung.": "Truyện chưa có dàn ý đã duyệt để thử lại việc viết nội dung.",
  "Story không ở trạng thái outline_review.": "Truyện không ở bước duyệt dàn ý.",
  "StoryVersion không còn là current version.": "Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé.",
  "StoryVersion này đã được approve bằng một approval key khác.": "Phiên bản truyện này đã được duyệt trước đó. Bạn tải lại trang nhé.",
  "CONTENT_REPORT_UNDER_REVIEW": "Truyện đang bị báo cáo và chờ kiểm duyệt viên xem xét. Bạn chưa thể yêu cầu gỡ hay tạo bản sửa cho tới khi có quyết định.",
  "STORY_REMOVED_AND_LOCKED": "Truyện đã bị gỡ và khóa sau kiểm duyệt, không thể chỉnh sửa hoặc gửi duyệt lại.",
  "EDIT_LOCKED_BY_MODERATION": "Truyện đang bị khóa chỉnh sửa theo quyết định kiểm duyệt.",
  "MODERATION_DECISION_INVALID": "Quyết định kiểm duyệt không hợp lệ. Vui lòng kiểm tra phần vi phạm, phiên bản và lý do.",
  "READING_MEDIA_ONLY_DECISION_VERIFICATION_REQUIRED": "Hãy xác nhận lý do xử lý theo chế độ Chỉ đọc/nghe.",
  "READING_MEDIA_ONLY_LEARNING_NOT_APPLICABLE": "Học liệu không thuộc phạm vi của truyện Chỉ đọc/nghe.",
  "VIOLATED_PARTS_REQUIRED": "Vui lòng chọn ít nhất một phần vi phạm.",
  "TARGET_VERSION_INVALID": "Phiên bản được chọn không thuộc truyện này hoặc không hợp lệ.",
  "STORY_IN_TRASH": "Truyện đang nằm trong thùng rác, không thể thao tác.",
  "IDEA_REUSE_NOT_PERMITTED": "Bạn không còn quyền dùng lại ý tưởng từ truyện này.",
  "IDEA_REUSE_CHECK_REQUIRED": "Cần xác nhận không vi phạm bản quyền và không chứa nội dung nhạy cảm bị chặn trước khi cho phép dùng lại ý tưởng.",
  "IDEA_REUSE_INPUT_VIOLATED": "Không thể cho phép dùng lại ý tưởng vì phần đầu vào / ý tưởng đã bị đánh dấu vi phạm.",
  "SAVED_INPUT_MISSING": "Truyện này không có dữ liệu đầu vào AI đã lưu để dùng lại.",
  "TRASH_NOT_ELIGIBLE": "Chỉ chuyển được vào thùng rác bản nháp chưa từng gửi duyệt hoặc truyện đã gỡ & khóa.",
  "PARENT_TRASH_PUBLISHED": "Truyện này đang công khai nên chưa thể bỏ.",
  "PARENT_TRASH_MEDIA_PROCESSING": "Truyện đang tạo tranh và giọng đọc nên chưa bỏ được. Hãy đợi tạo xong hoặc xác nhận rồi bỏ sau.",
  "PARENT_TRASH_PACKAGE_RUNNING": "Truyện đang kiểm tra hoặc tạo học liệu cho bé nên chưa bỏ được. Hãy đợi xong rồi bỏ sau.",
  "PARENT_TRASH_NOT_ELIGIBLE": "Truyện còn việc đang chạy nền (hoặc đang chờ xử lý) nên chưa thể chuyển vào thùng rác.",
  "TRASH_OPEN_RECORDS": "Truyện đang có phiên kiểm duyệt, báo cáo, sự kiện hoặc tiến trình xử lý đang mở nên chưa chuyển vào thùng rác được.",
  "TRASH_RESTORE_EXPIRED": "Truyện đã hết hạn khôi phục trong thùng rác.",
  "TRASH_ALREADY_ACTIVE": "Truyện hiện không nằm trong thùng rác.",
  // Thông báo thao tác do controller trả về (không phải câu lỗi).
  "Input đã được chấp nhận và đang chờ bàn giao Generate Outline.": "Ý tưởng đã được chấp nhận. AI đang chuẩn bị viết dàn ý.",
  "Input bị chặn bởi Safety Policy.": "Ý tưởng chưa phù hợp với quy tắc an toàn.",
  "Không thể hoàn tất kiểm tra input.": "Không thể hoàn tất kiểm tra ý tưởng.",
  "Input đang được kiểm tra.": "Ý tưởng đang được kiểm tra.",
  "Đã tạo phiên bản outline chỉnh sửa mới.": "Đã lưu bản dàn ý mới.",
  "Đã ghi nhận yêu cầu regenerate outline.": "Đã nhận yêu cầu viết lại dàn ý.",
  "Đã ghi nhận yêu cầu retry initial outline.": "Đã nhận yêu cầu thử viết lại dàn ý.",
  "Outline đã được duyệt và đang chờ Phase 3.": "Đã duyệt dàn ý. AI đang chuẩn bị viết truyện.",
  "Outline đã bị từ chối.": "Đã từ chối dàn ý.",
  "Tạo learning artifacts thành công.": "Đã tạo học liệu.",
  "Story đã được cập nhật.": "Đã cập nhật truyện.",
  "Story review đã hoàn tất.": "Đã duyệt xong nội dung truyện.",
  "Vocabulary review đã hoàn tất.": "Đã duyệt xong từ vựng.",
  "Quiz review đã hoàn tất.": "Đã duyệt xong câu đố.",
  "Story đã đủ điều kiện auto-publish và được chuyển sang trạng thái Approved.": "Truyện đủ điều kiện duyệt tự động và đã được duyệt.",
  "Story giữ nguyên trạng thái ContentReview để review thủ công.": "Truyện cần được duyệt thủ công.",
  "Story đã được phê duyệt.": "Truyện đã được duyệt.",
  "Đã xác nhận nội dung và xếp hàng tạo media. Truyện chưa được duyệt công khai.": "Đã xác nhận nội dung và đang chờ tạo tranh, giọng đọc. Truyện chưa được duyệt công khai.",
  "Đã xác nhận gói nội dung và xếp hàng media; chưa phát hành hoặc giao cho trẻ.": "Đã xác nhận nội dung và đang chờ tạo tranh, giọng đọc. Truyện chưa được phát hành hoặc giao cho bé.",
  "Đã đưa tác vụ media vào hàng đợi xử lý lại.": "Đã nhận yêu cầu tạo lại tranh và giọng đọc.",
  "Tổng hợp Business Report thành công.": "Đã tổng hợp báo cáo kinh doanh.",
  "Publish Business Report thành công.": "Đã công bố báo cáo kinh doanh.",
  "Tạo Content Category thành công.": "Đã tạo thể loại.",
  "Cập nhật Content Category thành công.": "Đã cập nhật thể loại.",
  "Xoá Content Category thành công.": "Đã xoá thể loại.",
  "Tạo Learning Profile thành công.": "Đã tạo hồ sơ học tập.",
  "Lưu Learning Profile thành công.": "Đã lưu hồ sơ học tập.",
  "Xoá Learning Profile thành công.": "Đã xoá hồ sơ học tập.",
  "Tạo Safety Policy thành công.": "Đã tạo cài đặt an toàn.",
  "Lưu Safety Policy thành công.": "Đã lưu cài đặt an toàn.",
  "Xoá Safety Policy thành công.": "Đã xoá cài đặt an toàn.",
};

const PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/^Không tìm thấy Role với mã định danh \[.*\]\.?$/, "Không tìm thấy vai trò này."],
  [/^Nội dung vượt Maximum Story Length (\d+) từ Safety Policy\.$/, "Nội dung dài quá giới hạn $1 từ trong cài đặt an toàn."],
  [/^PartType ".*" không hợp lệ.*$/, "Phần đánh giá không hợp lệ."],
  [/^Phần "(.*)" không có StoryId hoặc Action\.$/, "Phần \"$1\" thiếu truyện hoặc hành động."],
  [/^Story\.Source không được hỗ trợ:.*$/, "Nguồn truyện chưa được hỗ trợ."],
];

/** Mã quy tắc nghiệp vụ như "(BR-TK01)", "(EV-02)" không có nghĩa với người dùng. */
const RULE_CODE = /\s*\((?:BR|EV)-[A-Z0-9/]+\)/g;

export function viBackendMessage(message: string): string;
export function viBackendMessage(message: string | null | undefined): string | null | undefined;
export function viBackendMessage(message: string | null | undefined) {
  if (!message) return message;
  const text = message.trim();
  if (EXACT[text]) return EXACT[text];
  const hit = PATTERNS.find(([re]) => re.test(text));
  return hit ? text.replace(hit[0], hit[1]) : text.replace(RULE_CODE, '');
}

/** Câu chung Backend trả khi dữ liệu gửi lên sai; lý do từng ô nằm trong `errors`. */
const GENERIC_INVALID = "Dữ liệu đầu vào không hợp lệ.";
const ERROR_CODE = /^[A-Z][A-Z0-9_]+$/;

/** Như `viBackendMessage`, nhưng thay câu chung bằng các lý do cụ thể trong `errors` (bỏ mã lỗi và câu trùng). */
export function detailedBackendMessage(message: string, errors: readonly string[] | null | undefined): string {
  if (message.trim() !== GENERIC_INVALID) return viBackendMessage(message);
  const details = (errors ?? []).map((e) => e.trim())
    .filter((e) => e && e !== GENERIC_INVALID && !ERROR_CODE.test(e))
    .map((e) => viBackendMessage(e));
  return [...new Set(details)].join(" ") || GENERIC_INVALID;
}

/** Câu báo đã đủ số truyện AI làm cùng lúc; biết giới hạn (Admin đặt) thì nêu số, không thì nói chung. */
export function aiStoryConcurrencyMessage(limit?: number): string {
  const lead = limit === undefined ? "Bạn đã đạt số truyện AI được làm cùng lúc." : `Mỗi tài khoản được làm tối đa ${limit} truyện AI cùng lúc.`;
  return `${lead} Hãy hoàn tất hoặc bỏ bớt truyện đang làm rồi bắt đầu truyện mới.`;
}

/** Lỗi 409 vượt giới hạn: ưu tiên câu của Backend vì có số đang áp dụng. */
export function aiStoryConcurrencyText(message: unknown): string {
  return typeof message === "string" && message.trim() ? viBackendMessage(message) : aiStoryConcurrencyMessage();
}
