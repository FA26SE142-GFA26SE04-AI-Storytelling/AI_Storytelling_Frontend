# Câu lỗi Backend và câu người dùng thấy

Cập nhật: 30/11/2026. Bảng do script đọc mã nguồn Backend (`AI_Storytelling_Backend/src`, bỏ qua tests) sinh ra.

## Lỗi đi qua những bước nào

1. Service Backend ném `BadRequest/Unauthorized/Forbidden/NotFound/ConflictException` với một câu hoặc mã lỗi.
2. `ExceptionHandlingMiddleware` gọi `UserFacingMessages.Translate`:
   - câu có dấu tiếng Việt → giữ nguyên;
   - mã dạng `MÃ_LỖI` hoặc `MÃ_LỖI: chi tiết` → lấy phần chi tiết tiếng Việt, hoặc tra bảng mã, hoặc đoán theo đuôi mã (`_NOT_FOUND`, `_INVALID`…);
   - còn lại (câu tiếng Anh) → câu chung *“Yêu cầu chưa thực hiện được…”*.
   - Lỗi 5xx luôn là câu chung, không lộ lỗi kỹ thuật.
3. Web (`app/lib/backendMessages.ts`) và Mobile (`lib/core/network/backend_messages.dart`) đổi tiếp các câu còn lẫn từ kỹ thuật tiếng Anh và bỏ mã quy tắc như `(BR-TK01)`, `(EV-02)`. Hai bảng phải giống nhau.

Ký hiệu: ✏️ = câu đã được Web/Mobile đổi lại. Chữ `…` là giá trị thay đổi theo từng lần (tên, số, mã).

## Tổng quan

- 1020 câu lỗi 4xx trích được, 100 câu được Web/Mobile đổi lại.
- 4 câu chỉ hiện câu chung vì Backend viết bằng tiếng Anh/mã chưa có trong bảng (Web/Mobile không phân biệt được, cần sửa ở Backend):
  - `…: …` (OutlineService.cs)
  - `A valid text selection and edit instruction are required.` (StoryReviewService.cs)
  - `LISTENING_SENTENCE_NOT_BUILT` (ChildReadAloudService.cs)
  - `LISTENING_STEPS_BEFORE_ANSWER` (ChildListeningService.cs)
- Khoảng 250 chỗ ném lỗi bằng biến/hằng (không phải câu viết sẵn) nên không có trong bảng.

## 400 — Dữ liệu chưa hợp lệ

| Câu Backend ném ra | Người dùng thấy | Nơi ném (service) |
|---|---|---|
| … của hoạt động … phải nằm trong thời gian sự kiện. | … của hoạt động … phải nằm trong thời gian sự kiện. | EventManagementService.Activities |
| … vượt … ký tự. | … vượt … ký tự. | ManualAuthoringService |
| …: … | Yêu cầu chưa thực hiện được. Bạn vui lòng thử lại; nếu vẫn lỗi, hãy tải lại trang hoặc liên hệ quản trị viên. | OutlineService |
| A valid text selection and edit instruction are required. | Yêu cầu chưa thực hiện được. Bạn vui lòng thử lại; nếu vẫn lỗi, hãy tải lại trang hoặc liên hệ quản trị viên. | StoryReviewService |
| against phải là previous hoặc public. | against phải là previous hoặc public. | PublicStoryReviewService.Resubmission |
| AGE_BAND_INVALID | Độ tuổi đã chọn không hợp lệ. | ParentAuthoringService |
| Ảnh này không thuộc truyện hoặc chưa sẵn sàng để làm ảnh bìa. | Ảnh này không thuộc truyện hoặc chưa sẵn sàng để làm ảnh bìa. | StoryCoverService |
| Bạn cần nhập đủ tiêu đề, nội dung và bài học. | Bạn cần nhập đủ tiêu đề, nội dung và bài học. | StoryReviewService |
| Bạn cần xác nhận cam kết bảo mật dữ liệu trẻ em và quy tắc kiểm duyệt. | Bạn cần xác nhận cam kết bảo mật dữ liệu trẻ em và quy tắc kiểm duyệt. | StaffActivationService |
| Bạn còn … hồ sơ trẻ sẽ bị xóa cùng tài khoản. Hãy xác nhận xóa các hồ sơ này để tiếp tục. | Bạn còn … hồ sơ trẻ sẽ bị xóa cùng tài khoản. Hãy xác nhận xóa các hồ sơ này để tiếp tục. | AccountDeletionService |
| Bạn đã nhập sai quá nhiều lần. Vui lòng gửi lại yêu cầu đổi email. | Bạn đã nhập sai quá nhiều lần. Vui lòng gửi lại yêu cầu đổi email. | AuthService |
| Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu gửi lại mã xác thực. | Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu gửi lại mã xác thực. | AuthService |
| Bạn phải chấp nhận thể lệ sự kiện (EV-11). | ✏️ Bạn phải chấp nhận thể lệ sự kiện. | EventParticipationService |
| Base version chưa có nội dung. | ✏️ Phiên bản gốc của truyện chưa có nội dung. | ExistingStoryService |
| BaseStoryVersionId không hợp lệ. | ✏️ Phiên bản truyện không hợp lệ. Bạn tải lại trang rồi thử lại nhé. | ExistingStoryService |
| Biệt danh của trẻ không được để trống. | Biệt danh của trẻ không được để trống. | ChildProfileService |
| Bộ lọc nhiệm vụ không hợp lệ: minReadSeconds phải >= 0 và ID truyện/thể loại phải dương. | ✏️ Bộ lọc nhiệm vụ không hợp lệ: thời gian đọc tối thiểu không được âm và truyện/thể loại phải hợp lệ. | EventTaskFilters |
| Bộ nhãn chưa thay đổi so với lần bị trả về. | Bộ nhãn chưa thay đổi so với lần bị trả về. | PublicStorySubmissionService |
| Bộ truyện mẫu không còn công khai. | Bộ truyện mẫu không còn công khai. | ContentReportService |
| Cách tính điểm hoặc ngưỡng phiếu tối thiểu không hợp lệ. | Cách tính điểm hoặc ngưỡng phiếu tối thiểu không hợp lệ. | EventManagementService.Validation |
| Cần bật cả hai nhóm tham gia để Creator bình chọn. | Cần bật cả hai nhóm tham gia để Creator bình chọn. | EventManagementService.Validation |
| Cần có ít nhất một hồ sơ bé đang hoạt động để tham gia hoạt động gia đình. | Cần có ít nhất một hồ sơ bé đang hoạt động để tham gia hoạt động gia đình. | EventParticipationService.Activities |
| Cần có ít nhất một hồ sơ bé đang hoạt động để tham gia nhánh gia đình. | Cần có ít nhất một hồ sơ bé đang hoạt động để tham gia nhánh gia đình. | EventParticipationService |
| Cần đặt cả ngày mở và ngày kết thúc sự kiện. | Cần đặt cả ngày mở và ngày kết thúc sự kiện. | EventManagementService.Activities |
| Cần đồng ý chia sẻ bản văn dự thi trong sự kiện. | Cần đồng ý chia sẻ bản văn dự thi trong sự kiện. | EventParticipationService.Activities |
| Cần đồng ý chia sẻ bản văn dự thi với Creator trong sự kiện. | Cần đồng ý chia sẻ bản văn dự thi với Creator trong sự kiện. | EventParticipationService.ParentSubmission |
| Cần ghi lý do điều chỉnh lượt. | Cần ghi lý do điều chỉnh lượt. | TokenQuotaService |
| Cần ghi lý do huỷ lần chi. | Cần ghi lý do huỷ lần chi. | CreatorPayoutService |
| Cần ghi lý do khóa. | Cần ghi lý do khóa. | ParentAccountService |
| Cần ghi lý do thu hồi. | Cần ghi lý do thu hồi. | CreatorTierService |
| Cần ghi lý do từ chối. | Cần ghi lý do từ chối. | CreatorApplicationService |
| Cần ghi lý do vô hiệu hoá. | Cần ghi lý do vô hiệu hoá. | CreatorAccountService |
| Cần ghi rõ lý do trả sự kiện về bản nháp. | Cần ghi rõ lý do trả sự kiện về bản nháp. | EventManagementService |
| Cần khai báo nguồn và quyền sử dụng. | Cần khai báo nguồn và quyền sử dụng. | ManualAuthoringService.Imports |
| Cần lịch riêng cho hoạt động Parent nộp truyện và Creator bình chọn. | Cần lịch riêng cho hoạt động Parent nộp truyện và Creator bình chọn. | EventManagementService.Validation |
| Cần lưu nhánh tham gia ở mục Điều kiện và lịch trước khi cấu hình phần thưởng. | Cần lưu nhánh tham gia ở mục Điều kiện và lịch trước khi cấu hình phần thưởng. | EventManagementService.Validation |
| Cần nhập điểm từ 0 đến 100 cho tất cả tiêu chí của thể lệ đã đăng ký. | Cần nhập điểm từ 0 đến 100 cho tất cả tiêu chí của thể lệ đã đăng ký. | EventRewardService |
| Cần nhập họ tên, số điện thoại và địa chỉ nhận quà. | Cần nhập họ tên, số điện thoại và địa chỉ nhận quà. | EventRewardService |
| Cần nhập mã giao dịch ngân hàng. | Cần nhập mã giao dịch ngân hàng. | CreatorPayoutService |
| Cần nhập ngày chuyển khoản. | Cần nhập ngày chuyển khoản. | CreatorPayoutService |
| Cần nhập ngân hàng, số tài khoản và tên chủ tài khoản. | Cần nhập ngân hàng, số tài khoản và tên chủ tài khoản. | EventRewardService |
| Cấu hình giải thưởng không hợp lệ. | Cấu hình giải thưởng không hợp lệ. | EventManagementService.Validation |
| Cấu hình hạng giải không hợp lệ. | Cấu hình hạng giải không hợp lệ. | EventManagementService.Activities |
| Cấu hình lịch và nhánh tham gia không hợp lệ. | Cấu hình lịch và nhánh tham gia không hợp lệ. | EventManagementService.Validation |
| Cấu hình nhánh tham gia không hợp lệ. | Cấu hình nhánh tham gia không hợp lệ. | EventManagementService.Validation |
| Cấu hình nhiệm vụ không hợp lệ hoặc mã nhiệm vụ bị trùng. | Cấu hình nhiệm vụ không hợp lệ hoặc mã nhiệm vụ bị trùng. | EventManagementService.Validation |
| Câu hỏi đúng/sai cần chọn đáp án Đúng hoặc Sai. | Câu hỏi đúng/sai cần chọn đáp án Đúng hoặc Sai. | StoryReviewService |
| Câu hỏi trả lời ngắn cần có đáp án đúng. | Câu hỏi trả lời ngắn cần có đáp án đúng. | StoryReviewService |
| Câu hỏi trắc nghiệm cần ít nhất hai lựa chọn và một đáp án đúng nằm trong các lựa chọn. | Câu hỏi trắc nghiệm cần ít nhất hai lựa chọn và một đáp án đúng nằm trong các lựa chọn. | StoryReviewService |
| Character mode 'specified' yêu cầu ít nhất một mô tả nhân vật. | Character mode 'specified' yêu cầu ít nhất một mô tả nhân vật. | AIStoryInputService |
| Chặng … không còn nhận thêm truyện. | Chặng … không còn nhận thêm truyện. | ChildRoadmapInserter |
| Chế độ duyệt truyện bé sáng tác không hợp lệ. | Chế độ duyệt truyện bé sáng tác không hợp lệ. | SafetyPolicyService |
| Chế độ đọc không hợp lệ. | Chế độ đọc không hợp lệ. | LearningProfileService, ChildReadingService |
| Chế độ phê duyệt không hợp lệ. | Chế độ phê duyệt không hợp lệ. | SafetyPolicyService |
| Chế độ trải nghiệm không hợp lệ. | Chế độ trải nghiệm không hợp lệ. | ManualAuthoringService |
| Chỉ báo cáo được đánh giá đang hiển thị. | Chỉ báo cáo được đánh giá đang hiển thị. | StoryRatingService.Reports |
| Chỉ chọn được chặng khi thêm truyện cho một bé. | Chỉ chọn được chặng khi thêm truyện cho một bé. | ChildRoadmapService |
| Chỉ chọn được hồ sơ trẻ đang hoạt động của chính tài khoản. | Chỉ chọn được hồ sơ trẻ đang hoạt động của chính tài khoản. | ReadingSlotService |
| Chỉ có thể lưu trữ hồ sơ đang Active hoặc đã tạm dừng. | ✏️ Chỉ lưu trữ được hồ sơ đang hoạt động hoặc đã tạm dừng. | ChildProfileService |
| Chỉ có thể phân công các Moderator đang hoạt động. | Chỉ có thể phân công các Moderator đang hoạt động. | EventManagementService.Moderators |
| Chỉ có thể tạm dừng hồ sơ đang Active. | ✏️ Chỉ tạm dừng được hồ sơ đang hoạt động. | ChildProfileService |
| Chỉ điều chỉnh được lượt của tài khoản phụ huynh. | Chỉ điều chỉnh được lượt của tài khoản phụ huynh. | TokenQuotaService |
| Chỉ gắn được thẻ nhân vật, nơi chốn, thử thách hoặc bài học. | Chỉ gắn được thẻ nhân vật, nơi chốn, thử thách hoặc bài học. | WishCardMatchService |
| Chỉ hỗ trợ file .txt hoặc .docx. | Chỉ hỗ trợ file .txt hoặc .docx. | ExistingStoryService |
| Chỉ hỗ trợ sao chép từ sự kiện theo mô hình cũ sang mô hình hoạt động. | Chỉ hỗ trợ sao chép từ sự kiện theo mô hình cũ sang mô hình hoạt động. | EventManagementService.Activities |
| Chỉ hỗ trợ TXT UTF-8 hoặc DOCX. | Chỉ hỗ trợ TXT UTF-8 hoặc DOCX. | ManualAuthoringService.Imports |
| Chỉ lọc được theo vai trò kiểm duyệt viên hoặc quản trị viên. | Chỉ lọc được theo vai trò kiểm duyệt viên hoặc quản trị viên. | StaffAccountService |
| Chỉ tạo mục rà soát cho nội dung thư viện công khai đang công khai. | Chỉ tạo mục rà soát cho nội dung thư viện công khai đang công khai. | ContentReportService |
| Chỉ xem để rà soát được bộ truyện mẫu đang công khai. | Chỉ xem để rà soát được bộ truyện mẫu đang công khai. | ModerationReviewViewService |
| Chỉ xem để rà soát được nội dung đã công khai. | Chỉ xem để rà soát được nội dung đã công khai. | ModerationReviewViewService |
| Chỉ xem được bộ truyện mẫu đang công khai. | Chỉ xem được bộ truyện mẫu đang công khai. | PublishedContentReviewService |
| Chỉ xem được truyện thư viện công khai đang công khai. | Chỉ xem được truyện thư viện công khai đang công khai. | PublishedContentReviewService |
| Child Profile chưa có Learning Profile hợp lệ. | ✏️ Hồ sơ bé chưa có hồ sơ học tập hợp lệ. | AIStoryInputService, ExistingStoryService |
| Child Profile chưa có Safety Policy. | ✏️ Hồ sơ bé chưa có cài đặt an toàn. | AIStoryInputService, ExistingStoryService |
| CHILD_CONTEXT_MISMATCH | Truyện không thuộc về bé đang chọn. | ParentManualAuthoringPolicy |
| CHILD_REQUIRED | Bạn cần chọn bé. | AIStoryInputService, ParentManualAuthoringPolicy |
| ChildProfile chưa ở trạng thái Active. | ✏️ Hồ sơ bé chưa ở trạng thái hoạt động. | ExistingStoryService |
| ChildProfileId không hợp lệ. | ✏️ Hồ sơ bé không hợp lệ. | ExistingStoryService |
| Chọn từ 1 đến … hồ sơ được đọc. | Chọn từ 1 đến … hồ sơ được đọc. | ReadingSlotService |
| Chủ đề chính không tồn tại hoặc không còn hoạt động. | Chủ đề chính không tồn tại hoặc không còn hoạt động. | RoadmapTemplateService |
| Chuyên môn không được để trống khi mời kiểm duyệt viên. | Chuyên môn không được để trống khi mời kiểm duyệt viên. | StaffAccountService |
| Chưa hỗ trợ cấp các quyền này cho …: {string.Join( | Chưa hỗ trợ cấp các quyền này cho …: {string.Join( | RolePermissionAdminService |
| Chưa thể Approve:  | Chưa thể Approve: | PublicStoryReviewService.Decision, RoadmapReviewService.Decision |
| Chưa thể gửi duyệt:  | Chưa thể gửi duyệt: | RoadmapTemplateService.Submission |
| Có phần cần sửa bị trùng. | Có phần cần sửa bị trùng. | RoadmapReviewService.Decision |
| Có tiêu chí không hợp lệ (order, theme, name_description, age_level). | ✏️ Có tiêu chí không hợp lệ (thứ tự, chủ đề, tên và mô tả, độ tuổi). | RoadmapReviewService |
| CONSENT_OUTDATED: Điều khoản đồng thuận đã thay đổi — Owner cần đồng ý lại trước khi tạo truyện mới. | Điều khoản đồng thuận đã thay đổi — Owner cần đồng ý lại trước khi tạo truyện mới. | AIStoryInputService |
| CONSENT_REQUIRED: Child Profile chưa có consent hợp lệ để sử dụng AI. | ✏️ Hồ sơ bé chưa được đồng ý cho dùng AI. | AIStoryInputService, ExistingStoryEvaluationService, ExistingStoryService |
| CONTENT_REQUIRED | Truyện chưa có nội dung. | ParentStoryPackageService |
| CONTENT_SAFETY_SCORE_NOT_MET | Nội dung chưa đạt mức an toàn tối thiểu cho lứa tuổi đã chọn. | StoryReviewService |
| CREATOR_AUDIENCE_INVALID | Độ tuổi hoặc trình độ đọc đã chọn không hợp lệ. | AIStoryInputService |
| Dạng câu hỏi "…" chưa được hỗ trợ. | Dạng câu hỏi "…" chưa được hỗ trợ. | ProposalService |
| Danh mục chính của sự kiện không hợp lệ. | Danh mục chính của sự kiện không hợp lệ. | EventManagementService.Validation |
| Danh sách nhân vật tối đa 10 mục và mỗi mục tối đa 100 ký tự. | Danh sách nhân vật tối đa 10 mục và mỗi mục tối đa 100 ký tự. | AIStoryInputService |
| Danh sách phải gồm đúng các truyện đang chờ, chia theo chặng, mỗi truyện một lần; truyện đang mở không kéo thả được. | Danh sách phải gồm đúng các truyện đang chờ, chia theo chặng, mỗi truyện một lần; truyện đang mở không kéo thả được. | ChildRoadmapService.Manage |
| Danh sách quyền không hợp lệ. | Danh sách quyền không hợp lệ. | RolePermissionAdminService |
| Danh sách truyện không hợp lệ. | Danh sách truyện không hợp lệ. | RoadmapTemplateService.Items |
| DECISION_REASON_REQUIRED | Bạn cần nhập lý do cho quyết định này. | CreatorPublicationService |
| Đề xuất này đã được xử lý rồi. Bạn tải lại trang để xem kết quả mới nhất. | Đề xuất này đã được xử lý rồi. Bạn tải lại trang để xem kết quả mới nhất. | ProposalService |
| Địa chỉ ảnh đại diện phải là đường dẫn http hoặc https. | Địa chỉ ảnh đại diện phải là đường dẫn http hoặc https. | AuthService |
| Điểm bình chọn phải từ 1 đến 5 sao. | Điểm bình chọn phải từ 1 đến 5 sao. | EventParticipationService |
| Điều khoản đồng thuận đã thay đổi — Owner cần đồng ý bản mới để tiếp tục. | Điều khoản đồng thuận đã thay đổi — Owner cần đồng ý bản mới để tiếp tục. | ChildProfileService |
| Điều khoản đồng thuận đã thay đổi — Owner cần đồng ý bản mới trước khi kích hoạt. | Điều khoản đồng thuận đã thay đổi — Owner cần đồng ý bản mới trước khi kích hoạt. | ChildProfileService |
| Đoạn audio không tồn tại hoặc chưa có file trong phiên bản đang duyệt. | ✏️ Đoạn âm thanh không tồn tại hoặc chưa có tệp trong phiên bản đang duyệt. | PublicStoryReviewService.Work |
| Đoạn bạn chọn không còn khớp với nội dung truyện hiện tại. Bạn tải lại trang rồi chọn lại nhé. | Đoạn bạn chọn không còn khớp với nội dung truyện hiện tại. Bạn tải lại trang rồi chọn lại nhé. | StoryReviewService |
| Độ dài truyện chỉ được từ … đến … từ (mặc định theo tuổi và mức đọc của bé). | Độ dài truyện chỉ được từ … đến … từ (mặc định theo tuổi và mức đọc của bé). | SafetyPolicyService |
| Độ dài truyện phải từ … từ trở lên. | Độ dài truyện phải từ … từ trở lên. | SafetyPolicyService |
| Độ dài truyện tối đa phải từ 100 đến 20000 ký tự. | Độ dài truyện tối đa phải từ 100 đến 20000 ký tự. | SafetyPolicyService |
| Độ tuổi không khớp tuổi mục tiêu. | Độ tuổi không khớp tuổi mục tiêu. | RoadmapTemplateService |
| Độ tuổi phải là 6-8 hoặc 9-10. | Độ tuổi phải là 6-8 hoặc 9-10. | PublishedContentReviewService, RoadmapTemplatePolicy |
| Đối tượng hoặc loại gói không hợp lệ. | Đối tượng hoặc loại gói không hợp lệ. | PaymentService |
| Đối tượng nhận của hạng giải '…' vượt quá phạm vi đối tượng của hoạt động nguồn. | Đối tượng nhận của hạng giải '…' vượt quá phạm vi đối tượng của hoạt động nguồn. | EventManagementService.Activities |
| Đường dẫn âm thanh của thẻ không hợp lệ. | Đường dẫn âm thanh của thẻ không hợp lệ. | WishCardManagementService |
| Đường dẫn hình thẻ không hợp lệ. | Đường dẫn hình thẻ không hợp lệ. | WishCardManagementService |
| Email '…' đã được sử dụng trong hệ thống. | Email '…' đã được sử dụng trong hệ thống. | AuthService, UserProvisioningService |
| Email hoặc mật khẩu không chính xác. | Email hoặc mật khẩu không chính xác. | ParentalGateService |
| Email không đúng định dạng. | Email không đúng định dạng. | AuthService |
| Email mới phải khác email hiện tại. | Email mới phải khác email hiện tại. | AuthService |
| Email này đã được sử dụng bởi tài khoản khác. | Email này đã được sử dụng bởi tài khoản khác. | AuthService |
| Endpoint này chỉ áp dụng cho sự kiện theo mô hình hoạt động. | Endpoint này chỉ áp dụng cho sự kiện theo mô hình hoạt động. | EventParticipationService.Activities |
| Event phải có ít nhất 1 nhiệm vụ hợp lệ (BR-TK01). | ✏️ Sự kiện phải có ít nhất 1 nhiệm vụ hợp lệ. | EventManagementService |
| Event phải có ít nhất một nhánh tham gia (EV-02). | ✏️ Sự kiện phải có ít nhất một nhánh tham gia. | EventManagementService |
| EXPERIENCE_MODE_INVALID | Chế độ trải nghiệm đã chọn không hợp lệ. | ParentAuthoringService |
| FIELD_NOT_EDITABLE | Trường thông tin này không được phép chỉnh sửa. | StoryReviewService.Listening |
| File DOCX không có nội dung word/document.xml hợp lệ. | File DOCX không có nội dung word/document.xml hợp lệ. | DocxTextExtractor |
| File DOCX không hợp lệ: … | File DOCX không hợp lệ: … | DocxTextExtractor |
| File upload không hợp lệ. | File upload không hợp lệ. | ExistingStoryService |
| File upload vượt quá giới hạn 5 MB. | File upload vượt quá giới hạn 5 MB. | ExistingStoryService |
| GENRE_BLOCKED_FOR_CHILD | Thể loại này đang bị chặn trong cấu hình an toàn của bé. | ParentAuthoringService |
| GENRE_INVALID | Thể loại đã chọn không có trong danh sách. | ParentAuthoringService |
| GENERATION_MODE_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | AIStoryInputService |
| Ghi chú báo cáo tối đa 500 ký tự. | Ghi chú báo cáo tối đa 500 ký tự. | StoryRatingService.Reports |
| Ghi chú chung tối đa … ký tự. | Ghi chú chung tối đa … ký tự. | PublicStoryReviewService.Decision |
| Ghi chú của mỗi phần cần sửa bắt buộc và tối đa  | Ghi chú của mỗi phần cần sửa bắt buộc và tối đa | RoadmapReviewService.Decision |
| Ghi chú tối đa … ký tự. | Ghi chú tối đa … ký tự. | RoadmapReviewService |
| Giá gói phải lớn hơn 0. | Giá gói phải lớn hơn 0. | PaymentService |
| Giai đoạn hoặc tương tác trọng tâm không hợp lệ: {string.Join( | Giai đoạn hoặc tương tác trọng tâm không hợp lệ: {string.Join( | RoadmapTemplateService.Items |
| Giải tín dụng phải cấp ít nhất 1 lượt. | Giải tín dụng phải cấp ít nhất 1 lượt. | EventManagementService.Activities, EventManagementService.Validation |
| Giờ mở và đóng bình chọn phải nằm trong lịch Parent, với giờ đóng sau giờ mở. | Giờ mở và đóng bình chọn phải nằm trong lịch Parent, với giờ đóng sau giờ mở. | EventManagementService.Validation |
| Giới hạn đăng ký Parent phải lớn hơn 0. | Giới hạn đăng ký Parent phải lớn hơn 0. | EventManagementService.Validation |
| Giới hạn sinh lại phải từ 0 đến … lần. | Giới hạn sinh lại phải từ 0 đến … lần. | PlanSettingsService |
| Giới thiệu bản thân từ 20 đến 1000 ký tự. | Giới thiệu bản thân từ 20 đến 1000 ký tự. | CreatorApplicationService |
| Gói Creator chỉ áp dụng cho giải có đối tượng nhận là Creator. | Gói Creator chỉ áp dụng cho giải có đối tượng nhận là Creator. | EventManagementService.Activities |
| Gói Creator chỉ dành cho nhánh Creator. | Gói Creator chỉ dành cho nhánh Creator. | EventManagementService.Validation |
| Gói Đọc và Gói Sáng tạo phải có quyền lợi. | Gói Đọc và Gói Sáng tạo phải có quyền lợi. | PaymentService |
| Gói này hiện không còn hoạt động. | Gói này hiện không còn hoạt động. | PaymentService |
| Gói Personal cũ đã ngừng bán và không thể mở bán lại. | Gói Personal cũ đã ngừng bán và không thể mở bán lại. | PaymentService |
| Gói phải cho phép ít nhất 1 hồ sơ trẻ. | Gói phải cho phép ít nhất 1 hồ sơ trẻ. | PaymentService |
| Gói phải là Free, Reading hoặc Creative. | Gói phải là Free, Reading hoặc Creative. | ParentAccountService |
| GRAY_ZONE_DECISION_INVALID | Quyết định kiểm duyệt không hợp lệ. | GrayZoneWorkflowService |
| GUIDE_AUDIENCE_INVALID | Đối tượng của hướng dẫn chưa hợp lệ. | AuthoringGuideCatalogValidator |
| GUIDE_CATALOG_EMPTY | Chưa có hướng dẫn viết nào. | AuthoringGuideManagementService.Publish |
| GUIDE_FIELD_REQUIRED | Còn thiếu thông tin cần thiết. Bạn kiểm tra lại các mục bắt buộc nhé. | AuthoringGuideCatalogValidator |
| GUIDE_GROUP_INVALID | Nhóm hướng dẫn chưa hợp lệ. | AuthoringGuideCatalogValidator |
| GUIDE_HAS_NO_TEMPLATE | Mục hướng dẫn này không có mẫu câu. | AuthoringGuideCatalogQuery |
| GUIDE_ID_DUPLICATED | Mã mục hướng dẫn bị trùng. | AuthoringGuideCatalogValidator |
| GUIDE_ID_INVALID | Mã mục hướng dẫn chưa hợp lệ. | AuthoringGuideCatalogValidator |
| GUIDE_ITEM_TYPE_INVALID | Loại mục hướng dẫn chưa hợp lệ. | AuthoringGuideCatalogValidator |
| GUIDE_PLACEHOLDER_LABEL_INVALID | Tên ô điền trong mẫu câu chưa hợp lệ. | AuthoringGuideCatalogValidator |
| GUIDE_PLACEHOLDERS_MISMATCH | Các ô điền trong mẫu câu không khớp. | AuthoringGuideCatalogValidator |
| GUIDE_PURPOSE_INVALID | Mục đích của hướng dẫn chưa hợp lệ. | AuthoringGuideCatalogValidator |
| GUIDE_QUESTION_HAS_TEMPLATE | Mục dạng câu hỏi không được có mẫu câu. | AuthoringGuideCatalogValidator |
| GUIDE_REVISION_TOKEN_REQUIRED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | AuthoringGuideManagementService |
| GUIDE_SOURCE_VERSION_INVALID | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | AuthoringGuideManagementService.Draft |
| GUIDE_TEMPLATE_REQUIRED | Mục hướng dẫn cần có mẫu câu. | AuthoringGuideCatalogValidator |
| Hạn duyệt bài phải từ mốc đóng nhận bài trở đi. | Hạn duyệt bài phải từ mốc đóng nhận bài trở đi. | EventManagementService.Activities |
| Hạn duyệt truyện phải từ hạn nộp truyện trở đi. | Hạn duyệt truyện phải từ hạn nộp truyện trở đi. | EventManagementService.Validation |
| Hạn nộp phải sau giờ mở và trong lịch tham gia của Creator. | Hạn nộp phải sau giờ mở và trong lịch tham gia của Creator. | EventManagementService.Validation |
| Hạng giải '…' chọn nguồn …, nhưng hoạt động … chưa được bật. | Hạng giải '…' chọn nguồn …, nhưng hoạt động … chưa được bật. | EventManagementService.Activities |
| Hạng giải '…' chưa chọn nguồn kết quả xét giải. | Hạng giải '…' chưa chọn nguồn kết quả xét giải. | EventManagementService.Activities |
| Hạng giải '…' liên kết không khớp với hoạt động nguồn kết quả. | Hạng giải '…' liên kết không khớp với hoạt động nguồn kết quả. | EventManagementService.Activities |
| Hãy chọn đúng một truyện để đọc. | Hãy chọn đúng một truyện để đọc. | ChildReadingService |
| Hãy chọn truyện và xác nhận hoạt động đã thực hiện. | Hãy chọn truyện và xác nhận hoạt động đã thực hiện. | EventParticipationService |
| Hãy đổi chiều bình chọn trong form chỉnh sửa sự kiện. | Hãy đổi chiều bình chọn trong form chỉnh sửa sự kiện. | EventManagementService.Validation |
| Hãy nhập lý do khiếu nại. | Hãy nhập lý do khiếu nại. | EventParticipationService |
| Hãy sửa lịch bình chọn trong form chỉnh sửa sự kiện. | Hãy sửa lịch bình chọn trong form chỉnh sửa sự kiện. | EventManagementService.Validation |
| Họ và tên không được để trống. | Họ và tên không được để trống. | AuthService |
| Hoạt động bình chọn của Parent cần nguồn bài đã duyệt mà bé đọc được trên nền tảng (Creator tham gia sáng tác). | Hoạt động bình chọn của Parent cần nguồn bài đã duyệt mà bé đọc được trên nền tảng (Creator tham gia sáng tác). | EventManagementService.Activities |
| Hoạt động Bình chọn yêu cầu phải bật hoạt động Sáng tác/Nộp bài. | Hoạt động Bình chọn yêu cầu phải bật hoạt động Sáng tác/Nộp bài. | EventManagementService.Activities |
| Hoạt động đọc/nhiệm vụ và bình chọn hiện chỉ hỗ trợ đối tượng Parent. | Hoạt động đọc/nhiệm vụ và bình chọn hiện chỉ hỗ trợ đối tượng Parent. | EventManagementService.Activities |
| Hoạt động Sáng tác cần có hạn duyệt bài sau hoặc bằng hạn đóng nhận bài trước khi mở bình chọn. | Hoạt động Sáng tác cần có hạn duyệt bài sau hoặc bằng hạn đóng nhận bài trước khi mở bình chọn. | EventManagementService.Activities |
| Hồ sơ chưa có consent ban đầu — hãy lưu Safety Policy kèm xác nhận đồng thuận. | Hồ sơ chưa có consent ban đầu — hãy lưu Safety Policy kèm xác nhận đồng thuận. | SafetyPolicyService |
| Hồ sơ trẻ chưa có consent hợp lệ — không thể kích hoạt lại. | Hồ sơ trẻ chưa có consent hợp lệ — không thể kích hoạt lại. | ChildProfileService |
| Hồ sơ trẻ chưa có Learning Profile không thể kích hoạt. | Hồ sơ trẻ chưa có Learning Profile không thể kích hoạt. | ChildProfileService |
| Hồ sơ trẻ chưa có Safety Policy — không thể kích hoạt. | Hồ sơ trẻ chưa có Safety Policy — không thể kích hoạt. | ChildProfileService |
| InputMethod không được hỗ trợ (chỉ 'paste', 'txt' hoặc 'docx'). | ✏️ Cách nhập chưa được hỗ trợ. Chỉ dán văn bản hoặc tải tệp .txt, .docx. | ExistingStoryService |
| Khi bật cấp thưởng cho mọi gia đình hoàn thành nhiệm vụ, cần đặt giới hạn đăng ký cho hoạt động đọc. | Khi bật cấp thưởng cho mọi gia đình hoàn thành nhiệm vụ, cần đặt giới hạn đăng ký cho hoạt động đọc. | EventManagementService.Activities |
| Khi bật giải thưởng cấp cho mọi gia đình hoàn thành nhiệm vụ, cần công bố giới hạn đăng ký Parent. | Khi bật giải thưởng cấp cho mọi gia đình hoàn thành nhiệm vụ, cần công bố giới hạn đăng ký Parent. | EventManagementService |
| Khi bật hoạt động Đọc & Làm nhiệm vụ, cần cấu hình ít nhất một nhiệm vụ. | Khi bật hoạt động Đọc & Làm nhiệm vụ, cần cấu hình ít nhất một nhiệm vụ. | EventManagementService.Activities |
| Khi bật phần thưởng cho vai trò …, cần cấu hình ít nhất một nhiệm vụ cho vai trò này trước khi gửi duyệt. | Khi bật phần thưởng cho vai trò …, cần cấu hình ít nhất một nhiệm vụ cho vai trò này trước khi gửi duyệt. | EventManagementService |
| Khi chỉ dùng bài dự thi làm nguồn đọc, lịch đọc phải bắt đầu sau mốc duyệt bài. | Khi chỉ dùng bài dự thi làm nguồn đọc, lịch đọc phải bắt đầu sau mốc duyệt bài. | EventManagementService.Activities |
| Khoảng reading level phải thỏa … ≤ nhỏ nhất ≤ lớn nhất ≤  | Khoảng reading level phải thỏa … ≤ nhỏ nhất ≤ lớn nhất ≤ | RoadmapTemplateService |
| Khoảng thời gian hoạt động … không hợp lệ. | Khoảng thời gian hoạt động … không hợp lệ. | EventManagementService.Activities |
| Không có cờ này trong phiên bản đang duyệt. | Không có cờ này trong phiên bản đang duyệt. | PublicStoryReviewService.Work |
| Không có yêu cầu đổi email nào đang chờ xác thực. | Không có yêu cầu đổi email nào đang chờ xác thực. | AuthService |
| Không lọc cùng lúc theo người làm và log của hệ thống. | Không lọc cùng lúc theo người làm và log của hệ thống. | AuditLogQueryService |
| Không thể báo cáo đánh giá của chính mình. | Không thể báo cáo đánh giá của chính mình. | StoryRatingService.Reports |
| Không thể cập nhật trực tiếp content của Story nhập tay. Hãy dùng API /existing/content để tạo version mới. | ✏️ Không sửa trực tiếp nội dung truyện nhập tay được. Hãy lưu thành phiên bản mới. | StoryService |
| Không thể cập nhật trực tiếp MoralLesson của Story nhập tay. Hãy dùng API /existing/content. | ✏️ Không sửa trực tiếp bài học của truyện nhập tay được. Hãy lưu thành phiên bản mới. | StoryService |
| Không thể gửi lại bản y nguyên. Hãy sửa nội dung, artifact hoặc media rồi tạo phiên bản mới. | Không thể gửi lại bản y nguyên. Hãy sửa nội dung, artifact hoặc media rồi tạo phiên bản mới. | PublicStorySubmissionService |
| Không thể kích hoạt hồ sơ trẻ đang bị đình chỉ hoặc đã lưu trữ. | Không thể kích hoạt hồ sơ trẻ đang bị đình chỉ hoặc đã lưu trữ. | ChildProfileService |
| Không thể trừ … lượt: tài khoản chỉ còn … lượt. | Không thể trừ … lượt: tài khoản chỉ còn … lượt. | TokenQuotaService |
| Không thể xóa Safety Policy của hồ sơ đang Active — trẻ đang dùng quy tắc này. | ✏️ Không xoá được cài đặt an toàn của hồ sơ đang hoạt động vì bé đang dùng. | SafetyPolicyService |
| Không trích xuất được nội dung văn bản từ file. | Không trích xuất được nội dung văn bản từ file. | ExistingStoryService |
| Kiểm tra hạn nộp, hạn duyệt và giờ bình chọn của Creator theo lịch hai nhóm. | Kiểm tra hạn nộp, hạn duyệt và giờ bình chọn của Creator theo lịch hai nhóm. | EventManagementService.Validation |
| Kỳ bình chọn chỉ được mở sau hạn duyệt bài. | Kỳ bình chọn chỉ được mở sau hạn duyệt bài. | EventManagementService.Activities |
| Kỹ năng không hợp lệ. | Kỹ năng không hợp lệ. | RoadmapLibraryService |
| Kỹ năng không thuộc tuổi … và lĩnh vực …: {string.Join( | Kỹ năng không thuộc tuổi … và lĩnh vực …: {string.Join( | RoadmapTemplateService |
| LANGUAGE_CONTEXT_MISMATCH | Ngôn ngữ của truyện không khớp với thiết lập hiện tại. | ParentAuthoringService |
| LEARNING_EVIDENCE_NOT_IN_STORY | Câu hỏi hoặc từ vựng tham chiếu đoạn không có trong truyện. | LearningArtifactDetails |
| Lịch của hoạt động … không hợp lệ. | Lịch của hoạt động … không hợp lệ. | EventManagementService.Activities |
| Lĩnh vực không có kỹ năng cho bé … tuổi. | Lĩnh vực không có kỹ năng cho bé … tuổi. | RoadmapTemplateService |
| Lĩnh vực không hợp lệ. | Lĩnh vực không hợp lệ. | RoadmapLibraryService |
| LISTENING_OPTION_NOT_FOUND | Không tìm thấy lựa chọn luyện nghe. | StoryReviewService.Listening |
| LISTENING_TEXT_INVALID: | Nội dung luyện nghe chưa hợp lệ. | StoryReviewService.Listening |
| Loại đề xuất này chưa được hỗ trợ. | Loại đề xuất này chưa được hỗ trợ. | ProposalService, StoryReviewService.Listening |
| Loại gói không phù hợp với đối tượng của gói. | Loại gói không phù hợp với đối tượng của gói. | PaymentService |
| Loại hoạt động hoặc đối tượng tham gia không hợp lệ. | Loại hoạt động hoặc đối tượng tham gia không hợp lệ. | EventManagementService.Activities |
| Loại phần "…" chưa được hỗ trợ. | Loại phần "…" chưa được hỗ trợ. | PublicStoryReviewService.Decision |
| Loại tương tác không hợp lệ. | Loại tương tác không hợp lệ. | RoadmapTemplateService.Items |
| Lộ trình mẫu chỉ thêm được vào Đọc tiếp theo hoặc Cuối lộ trình. | Lộ trình mẫu chỉ thêm được vào Đọc tiếp theo hoặc Cuối lộ trình. | RoadmapLibraryService.Copy |
| Lời nhắn tối đa … ký tự. | Lời nhắn tối đa … ký tự. | ChildRoadmapService |
| Lý do Archive bắt buộc, từ 3 đến 500 ký tự. | Lý do Archive bắt buộc, từ 3 đến 500 ký tự. | RoadmapTemplateService.Lifecycle |
| Lý do ẩn đánh giá là bắt buộc. | Lý do ẩn đánh giá là bắt buộc. | StoryRatingModerationService |
| Lý do ẩn đánh giá tối đa 1000 ký tự. | Lý do ẩn đánh giá tối đa 1000 ký tự. | StoryRatingModerationService |
| Lý do báo cáo không hợp lệ. | Lý do báo cáo không hợp lệ. | ContentReportService, StoryRatingService.Reports |
| Lý do điều chỉnh không được quá 500 ký tự. | Lý do điều chỉnh không được quá 500 ký tự. | TokenQuotaService |
| Lý do gỡ phải là SafetyConcern, Copyright hoặc Inappropriate. | ✏️ Lý do gỡ phải là: không an toàn, vi phạm bản quyền hoặc không phù hợp. | ContentReportReviewService.Decision |
| Lý do huỷ tối đa 500 ký tự. | Lý do huỷ tối đa 500 ký tự. | CreatorPayoutService |
| Lý do khóa tối đa 500 ký tự. | Lý do khóa tối đa 500 ký tự. | ParentAccountService |
| Lý do thu hồi tối đa 500 ký tự. | Lý do thu hồi tối đa 500 ký tự. | CreatorTierService |
| Lý do tối đa … ký tự. | Lý do tối đa … ký tự. | ContentReportReviewService.Decision, PublicStoryReviewService.Decision, PublicStoryReviewService.Work |
| Lý do từ chối bắt buộc và tối đa … ký tự. | Lý do từ chối bắt buộc và tối đa … ký tự. | RoadmapReviewService.Decision |
| Lý do từ chối tối đa 500 ký tự. | Lý do từ chối tối đa 500 ký tự. | CreatorApplicationService |
| Lý do vô hiệu hóa phải có ít nhất 3 ký tự. | Lý do vô hiệu hóa phải có ít nhất 3 ký tự. | StaffAccountService |
| Lý do vô hiệu hoá tối đa 500 ký tự. | Lý do vô hiệu hoá tối đa 500 ký tự. | CreatorAccountService |
| Mã định danh không hợp lệ. | Mã định danh không hợp lệ. | ManualAuthoringService |
| Mã EasyLogin không hợp lệ hoặc đã bị thu hồi. | ✏️ Mã đăng nhập nhanh không hợp lệ hoặc đã bị thu hồi. | ChildAccessCredentialService |
| Mã giao dịch tối đa 100 ký tự. | Mã giao dịch tối đa 100 ký tự. | CreatorPayoutService |
| Mã ngôn ngữ tối đa 10 ký tự. | Mã ngôn ngữ tối đa 10 ký tự. | ChildProfileService |
| Mã xác thực đã hết hạn. Vui lòng gửi lại yêu cầu đổi email. | Mã xác thực đã hết hạn. Vui lòng gửi lại yêu cầu đổi email. | AuthService |
| Mã xác thực email đã hết hạn. Vui lòng yêu cầu gửi lại mã. | Mã xác thực email đã hết hạn. Vui lòng yêu cầu gửi lại mã. | AuthService |
| Mã xác thực không hợp lệ. | Mã xác thực không hợp lệ. | AuthService |
| MANUAL_CONTENT_INCOMPLETE | Truyện còn thiếu nội dung. Bạn điền đủ các phần rồi thử lại nhé. | CreatorManualMediaService |
| MANUAL_CONTENT_INVALID | Nội dung truyện chưa hợp lệ. Bạn kiểm tra lại nhé. | CreatorManualMediaService |
| Mật khẩu hiện tại không chính xác. | Mật khẩu hiện tại không chính xác. | AccountDeletionService, AuthService |
| Mật khẩu mới không được trùng với mật khẩu hiện tại. | Mật khẩu mới không được trùng với mật khẩu hiện tại. | AuthService |
| Mật khẩu xác nhận không khớp. | Mật khẩu xác nhận không khớp. | AuthService, StaffActivationService |
| Media của phiên bản chưa hoàn tất nên chưa thể gửi duyệt. | Media của phiên bản chưa hoàn tất nên chưa thể gửi duyệt. | PublicStorySubmissionService |
| MEDIA_FILE_REQUIRED | Bạn chưa chọn tệp hình ảnh hoặc âm thanh. | MediaGenerationService.CreatorUploads |
| MEDIA_FILE_SIZE_INVALID | Dung lượng tệp vượt quá giới hạn cho phép. | CreatorMediaUploadsController, CreatorMediaUploadValidator |
| MEDIA_FILE_TYPE_INVALID | Định dạng tệp chưa được hỗ trợ. Bạn chọn tệp ảnh hoặc âm thanh hợp lệ nhé. | CreatorMediaUploadValidator |
| MEDIA_MODE_INVALID | Cách tạo hình ảnh đã chọn không hợp lệ. | CreatorManualMediaService |
| MEDIA_OPERATION_ID_REQUIRED | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | MediaGenerationService.CreatorUploads, MediaGenerationService.Replacements |
| MEDIA_RIGHTS_DECLARATION_REQUIRED | Bạn cần cam kết quyền sử dụng hình ảnh hoặc âm thanh trước khi tải lên. | MediaGenerationService.CreatorUploads |
| Moderator phụ trách chính không thể đồng thời là người hỗ trợ. | Moderator phụ trách chính không thể đồng thời là người hỗ trợ. | EventManagementService.Moderators |
| Mô tả sự kiện không được vượt quá … ký tự. | Mô tả sự kiện không được vượt quá … ký tự. | EventManagementService |
| Mô tả tối đa … ký tự. | Mô tả tối đa … ký tự. | ContentReportService, RoadmapTemplateService |
| Mốc tham gia của … không hợp lệ. Thời điểm kết thúc phải sau thời điểm bắt đầu. | Mốc tham gia của … không hợp lệ. Thời điểm kết thúc phải sau thời điểm bắt đầu. | EventManagementService.Validation |
| Mỗi câu hỏi cần có dạng câu hỏi và nội dung câu hỏi hợp lệ. | Mỗi câu hỏi cần có dạng câu hỏi và nội dung câu hỏi hợp lệ. | StoryReviewService |
| Mỗi Content Category chỉ được khai báo một lần. | Mỗi Content Category chỉ được khai báo một lần. | SafetyPolicyService |
| Mỗi loại hoạt động chỉ được bật tối đa một lần trong cùng sự kiện. | Mỗi loại hoạt động chỉ được bật tối đa một lần trong cùng sự kiện. | EventManagementService.Activities |
| Mỗi phần cần sửa phải có ghi chú (tối đa … ký tự). | Mỗi phần cần sửa phải có ghi chú (tối đa … ký tự). | PublicStoryReviewService.Decision |
| Mỗi tiêu chí chỉ được gửi một lần. | Mỗi tiêu chí chỉ được gửi một lần. | RoadmapReviewService |
| Mỗi truyện chỉ được chọn một lần: {string.Join( | Mỗi truyện chỉ được chọn một lần: {string.Join( | RoadmapTemplateService.Items |
| Mỗi từ vựng cần có từ và giải nghĩa, và các từ không được trùng nhau. | Mỗi từ vựng cần có từ và giải nghĩa, và các từ không được trùng nhau. | StoryReviewService |
| Mỗi từ vựng phải xuất hiện trong nội dung truyện. | Mỗi từ vựng phải xuất hiện trong nội dung truyện. | StoryReviewService |
| Mục chưa gắn báo cáo để xử lý. | Mục chưa gắn báo cáo để xử lý. | ContentReportReviewService |
| Mục chưa gắn truyện hoặc phiên bản để duyệt. | Mục chưa gắn truyện hoặc phiên bản để duyệt. | PublicStoryReviewService |
| Mục này không phải bản gửi lại nên chưa có bản đã gửi trước để so sánh. | Mục này không phải bản gửi lại nên chưa có bản đã gửi trước để so sánh. | PublicStoryReviewService.Resubmission |
| Mục này không phải mục duyệt bộ truyện mẫu. | Mục này không phải mục duyệt bộ truyện mẫu. | RoadmapReviewService |
| Mục này không phải mục duyệt truyện thư viện công khai. | Mục này không phải mục duyệt truyện thư viện công khai. | PublicStoryReviewService |
| Mục này không phải mục kiểm duyệt đánh giá. | Mục này không phải mục kiểm duyệt đánh giá. | StoryRatingModerationService |
| Mục này không phải mục xử lý báo cáo. | Mục này không phải mục xử lý báo cáo. | ContentReportReviewService |
| Mục này không phải yêu cầu duyệt truyện thư viện công khai. | Mục này không phải yêu cầu duyệt truyện thư viện công khai. | PublicStorySubmissionService |
| Mục tiêu đầu ra tối đa … ký tự. | Mục tiêu đầu ra tối đa … ký tự. | RoadmapTemplateService |
| Mục tiêu đọc hiểu tối đa 500 ký tự. | Mục tiêu đọc hiểu tối đa 500 ký tự. | LearningProfileService |
| Mục trước không cùng truyện hoặc không có phiên bản để so sánh. | Mục trước không cùng truyện hoặc không có phiên bản để so sánh. | PublicStoryReviewService.Resubmission |
| Mức chi tối thiểu cho nhà sáng tạo phải từ 0 đến … đ. | Mức chi tối thiểu cho nhà sáng tạo phải từ 0 đến … đ. | PlanSettingsService |
| Mức Miễn phí phải cho phép ít nhất 1 hồ sơ trẻ. | Mức Miễn phí phải cho phép ít nhất 1 hồ sơ trẻ. | PlanSettingsService |
| Nền tảng hiện chỉ hỗ trợ tiếng Việt. | Nền tảng hiện chỉ hỗ trợ tiếng Việt. | ChildProfileService |
| Ngày chốt kỳ thu nhập nhà sáng tạo phải từ 1 đến …. | Ngày chốt kỳ thu nhập nhà sáng tạo phải từ 1 đến …. | PlanSettingsService |
| Ngày chuyển khoản không được sau hôm nay. | Ngày chuyển khoản không được sau hôm nay. | CreatorPayoutService |
| Ngày kết thúc sự kiện phải sau mốc mở. API yêu cầu thời điểm UTC. | Ngày kết thúc sự kiện phải sau mốc mở. API yêu cầu thời điểm UTC. | EventManagementService.Activities |
| Ngân sách hoặc nhánh tham gia không hợp lệ. | Ngân sách hoặc nhánh tham gia không hợp lệ. | EventManagementService.Validation |
| Ngân sách sự kiện không được âm. | Ngân sách sự kiện không được âm. | EventManagementService.Activities |
| Ngân sách sự kiện không hợp lệ. | Ngân sách sự kiện không hợp lệ. | EventManagementService.Validation |
| Ngôn ngữ đã chọn chưa được cấu hình cho Child Profile. | ✏️ Ngôn ngữ đã chọn chưa được thiết lập trong hồ sơ bé. | AIStoryInputService |
| Ngôn ngữ hoặc nhóm tuổi không được hỗ trợ. | Ngôn ngữ hoặc nhóm tuổi không được hỗ trợ. | ManualAuthoringService |
| Ngôn ngữ truyện không khớp cấu hình Child Profile. | ✏️ Ngôn ngữ truyện không khớp thiết lập trong hồ sơ bé. | ExistingStoryService |
| Nguồn chỉ dùng bài dự thi cần có Creator tham gia để cung cấp truyện bé có thể đọc. | Nguồn chỉ dùng bài dự thi cần có Creator tham gia để cung cấp truyện bé có thể đọc. | EventManagementService.Activities |
| Nguồn đính kèm phải là đường dẫn http hoặc https hợp lệ. | Nguồn đính kèm phải là đường dẫn http hoặc https hợp lệ. | ContentReportService |
| Nguồn đính kèm tối đa … ký tự. | Nguồn đính kèm tối đa … ký tự. | ContentReportService |
| Nguồn kết quả xét giải không hợp lệ. | Nguồn kết quả xét giải không hợp lệ. | EventManagementService.Activities |
| Nguồn truyện từ bài dự thi yêu cầu phải bật hoạt động Sáng tác/Nộp bài. | Nguồn truyện từ bài dự thi yêu cầu phải bật hoạt động Sáng tác/Nộp bài. | EventManagementService.Activities |
| Ngưỡng điểm không hợp lệ hoặc vượt tổng điểm nhiệm vụ. | Ngưỡng điểm không hợp lệ hoặc vượt tổng điểm nhiệm vụ. | EventManagementService.Validation |
| Ngưỡng readability phải nằm trong khoảng 0 đến 100. | Ngưỡng readability phải nằm trong khoảng 0 đến 100. | SafetyPolicyService |
| Ngưỡng safety phải nằm trong khoảng 0 đến 100. | Ngưỡng safety phải nằm trong khoảng 0 đến 100. | SafetyPolicyService |
| Ngưỡng số nhiệm vụ phải nằm trong tổng số nhiệm vụ và bao gồm nhiệm vụ bắt buộc. | Ngưỡng số nhiệm vụ phải nằm trong tổng số nhiệm vụ và bao gồm nhiệm vụ bắt buộc. | EventManagementService.Validation |
| Nhãn không tồn tại hoặc không còn hoạt động: {string.Join( | Nhãn không tồn tại hoặc không còn hoạt động: {string.Join( | PublicStoryLabels |
| Nhãn nội dung không tồn tại hoặc đã tắt. | Nhãn nội dung không tồn tại hoặc đã tắt. | WishCardManagementService |
| Nhãn thẻ là bắt buộc và tối đa … ký tự. | Nhãn thẻ là bắt buộc và tối đa … ký tự. | WishCardManagementService |
| Nhận xét chung bắt buộc và tối đa … ký tự. | Nhận xét chung bắt buộc và tối đa … ký tự. | RoadmapReviewService.Decision |
| Nhận xét không được vượt quá 2000 ký tự. | Nhận xét không được vượt quá 2000 ký tự. | EventParticipationService |
| Nhiệm vụ bình chọn phải gán cho nhóm được phép bình chọn. | Nhiệm vụ bình chọn phải gán cho nhóm được phép bình chọn. | EventManagementService |
| Nhiệm vụ không thuộc phiên bản thể lệ bạn đã đăng ký. | Nhiệm vụ không thuộc phiên bản thể lệ bạn đã đăng ký. | EventParticipationService |
| Nhiệm vụ này được xác minh từ hoạt động thực tế, không thể tự xác nhận. | Nhiệm vụ này được xác minh từ hoạt động thực tế, không thể tự xác nhận. | EventParticipationService |
| Nhóm nhãn không hợp lệ. | Nhóm nhãn không hợp lệ. | ContentCategoryService |
| Nhóm phải là Drafts, Pending, Published, Archived hoặc Orphaned. | Nhóm phải là Drafts, Pending, Published, Archived hoặc Orphaned. | RoadmapTemplateService.List |
| Nhóm thẻ không hợp lệ. | Nhóm thẻ không hợp lệ. | WishCardManagementService |
| Nhóm thông báo không hợp lệ. | Nhóm thông báo không hợp lệ. | NotificationService |
| Nhóm tuổi '…' không hợp lệ. | Nhóm tuổi '…' không hợp lệ. | ContentCategoryService |
| Nhóm tuổi không hợp lệ. | Nhóm tuổi không hợp lệ. | ReadingScheduleService |
| Nhóm tuổi nhận thức không hợp lệ. | Nhóm tuổi nhận thức không hợp lệ. | ChildProfileService |
| NOT_A_REMOVAL_REQUEST | Mục này không phải yêu cầu gỡ truyện. | CreatorPublicationService |
| Nội dung dự thi phải có từ 1 đến 50.000 ký tự. | Nội dung dự thi phải có từ 1 đến 50.000 ký tự. | EventParticipationService.Activities, EventParticipationService.ParentSubmission |
| Nội dung khác bản xem trước; cần preview lại. | Nội dung khác bản xem trước; cần preview lại. | ManualAuthoringService.Imports |
| Nội dung nhập không được để trống. | Nội dung nhập không được để trống. | ManualAuthoringService |
| Nội dung sự kiện quá dài. | Nội dung sự kiện quá dài. | ChildReadingService |
| Nội dung thể lệ không được để trống. | Nội dung thể lệ không được để trống. | EventManagementService.Validation |
| Nội dung trích xuất từ DOCX vượt quá 200000 ký tự. | Nội dung trích xuất từ DOCX vượt quá 200000 ký tự. | DocxTextExtractor |
| Nội dung trích xuất từ TXT vượt quá 200000 ký tự. | Nội dung trích xuất từ TXT vượt quá 200000 ký tự. | ExistingStoryService |
| Nội dung truyện rỗng sau khi chuẩn hoá. | Nội dung truyện rỗng sau khi chuẩn hoá. | ExistingStoryService |
| Nội dung truyện rỗng. | Nội dung truyện rỗng. | ExistingStoryService |
| Nội dung vượt giới hạn cho phép. | Nội dung vượt giới hạn cho phép. | ManualAuthoringService |
| Nội dung vượt Maximum Story Length … từ Safety Policy. | Nội dung vượt Maximum Story Length … từ Safety Policy. | ExistingStoryService |
| Nội dung vượt quá giới hạn (200000 ký tự). | Nội dung vượt quá giới hạn (200000 ký tự). | ExistingStoryService |
| Nội dung XML trong DOCX vượt quá giới hạn cho phép. | Nội dung XML trong DOCX vượt quá giới hạn cho phép. | DocxTextExtractor |
| OPERATION_ID_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | ParentAuthoringService, ParentStoryPackageService |
| OperationId cần từ 1 đến 100 ký tự. | ✏️ Thông tin gửi lên chưa hợp lệ. Bạn tải lại trang rồi thử lại nhé. | ManualAuthoringService |
| outputMode phải là 'learning' hoặc 'reading_media_only'. | ✏️ Kiểu truyện chưa hợp lệ. Hãy chọn truyện học tập hoặc truyện chỉ để đọc. | StoryOutputModeContract |
| OverrideReason là bắt buộc. | ✏️ Bạn cần nhập lý do. | ExistingStoryService |
| Owner cần đồng ý mục (e) về nhận dạng giọng nói trước khi bật. | Owner cần đồng ý mục (e) về nhận dạng giọng nói trước khi bật. | SafetyPolicyService |
| PACKAGE_COMPONENT_INVALID | Thành phần đã chọn cho gói truyện không hợp lệ. | ParentStoryPackageService |
| PACKAGE_COMPONENTS_REQUIRED | Bạn cần chọn ít nhất một thành phần cho gói truyện. | ParentStoryPackageService |
| PACKAGE_RECIPIENTS_INVALID | Danh sách bé nhận truyện chưa hợp lệ. | ParentStoryPackageService, ParentStoryPackageService.Delivery |
| PACKAGE_RETRY_COMPONENT_INVALID | Thành phần cần làm lại không hợp lệ. | ParentStoryPackageService |
| PAGINATION_INVALID | Trang dữ liệu yêu cầu không hợp lệ. | AuthoringGuideManagementService, AuthoringGuideCatalogQuery |
| PARENT_SELF_CHECK_REQUIRED | Bạn cần tự kiểm tra nội dung trước khi tiếp tục. | ParentAuthoringService |
| PartType "…" không hợp lệ (order, story, name_description, age_level). | ✏️ Phần đánh giá không hợp lệ. | RoadmapReviewService.Decision |
| PartType "…" không hợp lệ. | ✏️ Phần đánh giá không hợp lệ. | PublicStoryReviewService.Decision |
| PartType phải là scene hoặc audio. | ✏️ Phần đánh giá phải là cảnh hoặc âm thanh. | PublicStoryReviewService.Work |
| PeriodEnd không được trước PeriodStart. | ✏️ Ngày kết thúc không được trước ngày bắt đầu. | RevenueStatisticsService |
| Phải chấm ít nhất một tiêu chí. | Phải chấm ít nhất một tiêu chí. | PublicStoryReviewService.Work |
| Phải chọn chặng muốn thêm vào. | Phải chọn chặng muốn thêm vào. | ChildRoadmapService |
| Phải chọn ít nhất một kỹ năng mục tiêu. | Phải chọn ít nhất một kỹ năng mục tiêu. | RoadmapTemplateService |
| Phải chọn tuổi mục tiêu để lọc theo loại tương tác. | Phải chọn tuổi mục tiêu để lọc theo loại tương tác. | RoadmapTemplateService.Items |
| Phải chọn tuổi mục tiêu từ 6 đến 10. | Phải chọn tuổi mục tiêu từ 6 đến 10. | RoadmapTemplateService |
| Phải chọn từ 1 đến … con. | Phải chọn từ 1 đến … con. | ChildRoadmapService, RoadmapLibraryService.Copy |
| Phải có ít nhất một nhiệm vụ bắt buộc. | Phải có ít nhất một nhiệm vụ bắt buộc. | EventManagementService.Validation |
| Phải có thể lệ, chế độ hoàn thành và ít nhất một nhiệm vụ hợp lệ. | Phải có thể lệ, chế độ hoàn thành và ít nhất một nhiệm vụ hợp lệ. | EventManagementService.Validation |
| Phải đánh dấu ít nhất một phần cần sửa. | Phải đánh dấu ít nhất một phần cần sửa. | PublicStoryReviewService.Decision |
| Phải ghi chú chung khi Yêu cầu sửa. | Phải ghi chú chung khi Yêu cầu sửa. | PublicStoryReviewService.Decision |
| Phải ghi lý do khi đánh dấu "Đã xem — an toàn". | Phải ghi lý do khi đánh dấu "Đã xem — an toàn". | PublicStoryReviewService.Work |
| Phải ghi lý do khi quyết định xử lý báo cáo. | Phải ghi lý do khi quyết định xử lý báo cáo. | ContentReportReviewService.Decision |
| Phải ghi lý do khi Từ chối. | Phải ghi lý do khi Từ chối. | PublicStoryReviewService.Decision |
| Phải gửi ít nhất một tiêu chí. | Phải gửi ít nhất một tiêu chí. | RoadmapReviewService |
| Phải nhập lý do kết luận xử lý khiếu nại (BR-AP05). | ✏️ Phải nhập lý do kết luận xử lý khiếu nại. | EventParticipationService |
| Phải nhập lý do loại phiếu bình chọn. | Phải nhập lý do loại phiếu bình chọn. | EventParticipationService |
| Phải thiết lập nội dung thể lệ trước khi gửi duyệt. | Phải thiết lập nội dung thể lệ trước khi gửi duyệt. | EventManagementService.Activities |
| Phải thiết lập thể lệ và ít nhất 1 nhiệm vụ trước khi gửi duyệt. | Phải thiết lập thể lệ và ít nhất 1 nhiệm vụ trước khi gửi duyệt. | EventManagementService |
| Phải xác nhận đồng thuận (consent) trước khi lưu quy tắc an toàn. | Phải xác nhận đồng thuận (consent) trước khi lưu quy tắc an toàn. | SafetyPolicyService |
| Phần "…" không có StoryId hoặc Action. | ✏️ Phần "…" thiếu truyện hoặc hành động. | RoadmapReviewService.Decision |
| Phần "story" phải chỉ một truyện thuộc bộ. | Phần "story" phải chỉ một truyện thuộc bộ. | RoadmapReviewService.Decision |
| Phần "story" phải có Action là remove hoặc replace. | Phần "story" phải có Action là remove hoặc replace. | RoadmapReviewService.Decision |
| Phân trang không hợp lệ. | Phân trang không hợp lệ. | ManualAuthoringService |
| Phiên bản không thuộc truyện của mục này. | Phiên bản không thuộc truyện của mục này. | PublicStoryReviewService |
| Phiên bản không thuộc truyện này. | Phiên bản không thuộc truyện này. | ModerationReviewViewService, PublicStorySubmissionService |
| Phiên bản này đã bị trả về. Hãy sửa thành phiên bản mới rồi gửi lại. | Phiên bản này đã bị trả về. Hãy sửa thành phiên bản mới rồi gửi lại. | PublicStorySubmissionService |
| Phiên bản này đã được duyệt. | Phiên bản này đã được duyệt. | PublicStorySubmissionService |
| Phiên bản này không thuộc truyện đang mở. | Phiên bản này không thuộc truyện đang mở. | LearningArtifactService |
| Phiên bản truyện chưa có nội dung để tạo học liệu. | Phiên bản truyện chưa có nội dung để tạo học liệu. | LearningArtifactService |
| PLACEHOLDER_VALUES_INVALID | Các ô điền trong mẫu chưa hợp lệ. Bạn kiểm tra lại nhé. | AuthoringGuideCatalogQuery |
| PreviewToken không hợp lệ. | ✏️ Bản xem trước đã hết hạn. Bạn tải tệp lên lại nhé. | ManualAuthoringService.Imports |
| PublishedFrom không được sau PublishedTo. | ✏️ Ngày bắt đầu không được sau ngày kết thúc. | PublishedContentReviewService |
| Quan hệ chủ đề không hợp lệ. | Quan hệ chủ đề không hợp lệ. | LearningProfileService |
| QUIZ_OPTION_FEEDBACK_INVALID | Phản hồi của các đáp án câu đố chưa hợp lệ. | LearningArtifactDetails |
| QUIZ_QUESTION_COUNT_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | AIStoryInputService |
| Quy tắc danh mục chỉ gồm Allowed hoặc Blocked (không có mức Restricted). | Quy tắc danh mục chỉ gồm Allowed hoặc Blocked (không có mức Restricted). | SafetyPolicyService |
| Quy tắc danh mục nội dung không hợp lệ. | Quy tắc danh mục nội dung không hợp lệ. | SafetyPolicyService |
| Quyền không hợp lệ: {string.Join( | Quyền không hợp lệ: {string.Join( | RolePermissionAdminService |
| Quyết định xử lý khiếu nại không hợp lệ. | Quyết định xử lý khiếu nại không hợp lệ. | EventParticipationService |
| Reading Level của Child Profile phải nằm trong thang 1-5. | ✏️ Mức đọc trong hồ sơ bé phải từ 1 đến 5. | AIStoryInputService, ExistingStoryService |
| Reading level phải từ 1 đến 5. | Reading level phải từ 1 đến 5. | LearningProfileService |
| REMOVAL_REASON_REQUIRED | Bạn cần nhập lý do gỡ truyện. | CreatorPublicationService |
| Rubric cần có tiêu chí chính và các tiêu chí duy nhất với tổng trọng số 100. | Rubric cần có tiêu chí chính và các tiêu chí duy nhất với tổng trọng số 100. | EventCreatorRubric |
| RUBRIC_DEFINITION_INVALID | Bộ tiêu chí kiểm duyệt chưa hợp lệ. | ModerationRubricService |
| RUBRIC_EVALUATION_INPUT_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | ModerationRubricService |
| RUBRIC_METADATA_INVALID | Thông tin bộ tiêu chí chưa hợp lệ. | ModerationRubricService |
| RUBRIC_QUERY_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | ModerationRubricService |
| RUBRIC_VERSION_NUMBER_IMMUTABLE | Không thể đổi số phiên bản của bộ tiêu chí. | ModerationRubricService |
| Safety Policy chưa có consent hợp lệ theo phiên bản hiện tại — không thể kích hoạt. | Safety Policy chưa có consent hợp lệ theo phiên bản hiện tại — không thể kích hoạt. | ChildProfileService |
| Safety Policy chưa có Maximum Story Length hợp lệ. | ✏️ Cài đặt an toàn chưa có độ dài truyện tối đa hợp lệ. | AIStoryInputService, ExistingStoryService |
| Safety Score Threshold phải nằm trong khoảng 0 đến 100. | Safety Score Threshold phải nằm trong khoảng 0 đến 100. | AIStoryInputService, ExistingStoryService |
| Scene không thuộc phiên bản đang duyệt. | Scene không thuộc phiên bản đang duyệt. | PublicStoryReviewService.Work |
| SEGMENT_BOUNDARY_INVALID | Cách chia đoạn của truyện chưa hợp lệ. | ParentAuthoringService |
| SEGMENT_COVERAGE_INVALID | Các đoạn chưa bao phủ hết nội dung truyện. | ParentAuthoringService |
| Setting mode 'specified' yêu cầu mô tả bối cảnh. | Setting mode 'specified' yêu cầu mô tả bối cảnh. | AIStoryInputService |
| Source phải là PublicLibrary hoặc RoadmapTemplate. | ✏️ Nguồn phải là thư viện công khai hoặc bộ truyện mẫu. | PublishedContentReviewService |
| SourceTab phải là published_content hoặc roadmap_templates. | ✏️ Mục phải là nội dung đã công khai hoặc bộ truyện mẫu. | ModerationReviewViewService |
| Số lần trong quyền lợi không được âm. | Số lần trong quyền lợi không được âm. | PaymentService |
| Số lượt điều chỉnh phải khác 0. | Số lượt điều chỉnh phải khác 0. | TokenQuotaService |
| Số lượt không được âm. | Số lượt không được âm. | PaymentService |
| Số lượt mỗi gia đình mỗi tháng phải từ 1 đến …. | Số lượt mỗi gia đình mỗi tháng phải từ 1 đến …. | PlanSettingsService |
| Số lượt mỗi trẻ mỗi ngày phải từ 1 đến …. | Số lượt mỗi trẻ mỗi ngày phải từ 1 đến …. | PlanSettingsService |
| Số lượt mỗi truyện của một trẻ mỗi ngày phải từ 1 đến …. | Số lượt mỗi truyện của một trẻ mỗi ngày phải từ 1 đến …. | PlanSettingsService |
| Số lượt và số lần không được âm. | Số lượt và số lần không được âm. | PlanSettingsService |
| Số ngày của truyện phải từ … đến  | Số ngày của truyện phải từ … đến | RoadmapTemplateService.Items |
| Số ngày mặc định mỗi truyện từ … đến  | Số ngày mặc định mỗi truyện từ … đến | RoadmapTemplateService |
| Số ngày mong đọc xong từ … đến …. | Số ngày mong đọc xong từ … đến …. | ChildRoadmapService |
| Số ngày mỗi truyện từ … đến …. | Số ngày mỗi truyện từ … đến …. | RoadmapLibraryService.Copy |
| Số sao phải từ 1 đến 5. | Số sao phải từ 1 đến 5. | StoryRatingService |
| Số suất giải nhiệm vụ (…) phải đủ theo giới hạn đăng ký (…). | Số suất giải nhiệm vụ (…) phải đủ theo giới hạn đăng ký (…). | EventManagementService.Activities |
| Số suất giải Parent (…) phải đủ theo giới hạn đăng ký Parent đã công bố (…). | Số suất giải Parent (…) phải đủ theo giới hạn đăng ký Parent đã công bố (…). | EventManagementService |
| Số tài khoản chỉ gồm chữ số (6 đến 20 số). | Số tài khoản chỉ gồm chữ số (6 đến 20 số). | CreatorPayoutService |
| Story không thuộc nhánh Existing. | ✏️ Truyện này không phải truyện nhập tay. | ExistingStoryService |
| Story OutputMode không hợp lệ. | ✏️ Kiểu truyện không hợp lệ. | StoryOutputModeContract |
| STORY_REQUIRED | Bạn cần chọn một truyện. | PublicStorySubmissionService |
| Story.Source không được hỗ trợ: … | ✏️ Nguồn truyện chưa được hỗ trợ. | StableVersionArtifactHandoffService |
| StoryVersion AI Story thiếu OutlineApprovedAt. | ✏️ Dàn ý của truyện AI chưa được duyệt. | StableVersionArtifactHandoffService |
| StoryVersion chưa có nội dung. | ✏️ Phiên bản truyện chưa có nội dung. | ExistingStoryEvaluationService, StableVersionArtifactHandoffService |
| StoryVersion không phải current. | ✏️ Đây không phải phiên bản hiện tại của truyện. Bạn tải lại trang nhé. | ExistingStoryEvaluationService, ExistingStoryService, StableVersionArtifactHandoffService |
| StoryVersion không thuộc Story. | ✏️ Phiên bản không thuộc truyện này. | ExistingStoryEvaluationService, ExistingStoryService, StableVersionArtifactHandoffService |
| Suất giải bị khiếu nại không thuộc sự kiện này. | Suất giải bị khiếu nại không thuộc sự kiện này. | EventParticipationService |
| Sự kiện không có hoạt động này. | Sự kiện không có hoạt động này. | EventParticipationService.Activities |
| Sự kiện không có nhánh tham gia này. | Sự kiện không có nhánh tham gia này. | EventParticipationService |
| Sự kiện này không được gửi từ ứng dụng của trẻ. | Sự kiện này không được gửi từ ứng dụng của trẻ. | ChildReadingService |
| Sự kiện phải bật ít nhất một hoạt động trước khi gửi duyệt. | Sự kiện phải bật ít nhất một hoạt động trước khi gửi duyệt. | EventManagementService.Activities |
| Tab bộ truyện mẫu chỉ cần ReadingRoadmapId. | ✏️ Thông tin gửi lên chưa hợp lệ. Bạn tải lại trang rồi thử lại nhé. | ModerationReviewViewService |
| Tab nội dung đã công khai cần StoryId và không có ReadingRoadmapId. | ✏️ Thông tin gửi lên chưa hợp lệ. Bạn tải lại trang rồi thử lại nhé. | ModerationReviewViewService |
| Tài khoản chưa kích hoạt. Hãy hủy lời mời thay vì vô hiệu hóa. | Tài khoản chưa kích hoạt. Hãy hủy lời mời thay vì vô hiệu hóa. | StaffAccountService |
| Tài khoản kiểm duyệt viên cần được kích hoạt qua trang kích hoạt tài khoản bằng mã mời. | Tài khoản kiểm duyệt viên cần được kích hoạt qua trang kích hoạt tài khoản bằng mã mời. | AuthService |
| Target Length không được vượt Maximum Length … từ Safety Policy. | Target Length không được vượt Maximum Length … từ Safety Policy. | AIStoryInputService |
| Target Length phải từ 0 đến 10000; 0 dùng độ dài theo nhóm tuổi. | Target Length phải từ 0 đến 10000; 0 dùng độ dài theo nhóm tuổi. | AIStoryInputService |
| TargetValue của mỗi nhiệm vụ phải >= 1 (BR-TK02). | ✏️ Chỉ tiêu của mỗi nhiệm vụ phải từ 1 trở lên. | EventManagementService |
| Tên bộ bắt buộc và tối đa … ký tự. | Tên bộ bắt buộc và tối đa … ký tự. | RoadmapTemplateService |
| Tên chủ đề phải từ 1 đến 150 ký tự. | Tên chủ đề phải từ 1 đến 150 ký tự. | LearningProfileService |
| Tên chủ tài khoản từ 2 đến 100 ký tự. | Tên chủ tài khoản từ 2 đến 100 ký tự. | CreatorPayoutService |
| Tên đăng nhập '…' đã tồn tại. | Tên đăng nhập '…' đã tồn tại. | AuthService, UserProvisioningService |
| Tên đăng nhập hoặc mật khẩu không chính xác. | Tên đăng nhập hoặc mật khẩu không chính xác. | AuthService |
| Tên giải phải khớp với một Gói Creator đang hoạt động. | Tên giải phải khớp với một Gói Creator đang hoạt động. | EventManagementService.Validation |
| Tên gói phải có từ 1 đến 150 ký tự. | Tên gói phải có từ 1 đến 150 ký tự. | PaymentService |
| Tên hạng giải bị trùng trong cùng hoạt động. | Tên hạng giải bị trùng trong cùng hoạt động. | EventManagementService.Activities |
| Tên ngân hàng từ 2 đến 100 ký tự. | Tên ngân hàng từ 2 đến 100 ký tự. | CreatorPayoutService |
| Tên sự kiện không được để trống. | Tên sự kiện không được để trống. | EventManagementService |
| Tên sự kiện không được vượt quá … ký tự. | Tên sự kiện không được vượt quá … ký tự. | EventManagementService |
| Tên tệp không hợp lệ. | Tên tệp không hợp lệ. | ManualAuthoringService.Imports |
| Tệp không có nội dung. | Tệp không có nội dung. | ManualAuthoringService.Imports |
| Tệp TXT phải dùng mã hóa UTF-8 hợp lệ. | Tệp TXT phải dùng mã hóa UTF-8 hợp lệ. | ManualAuthoringService.Imports |
| Tệp vượt giới hạn dung lượng cho phép. | Tệp vượt giới hạn dung lượng cho phép. | ManualAuthoringService.Imports |
| Thiếu body request. | Thiếu body request. | ExistingStoryService |
| Thiếu nhánh tham gia. | Thiếu nhánh tham gia. | EventParticipationService |
| Thông số hoạt động không hợp lệ. | Thông số hoạt động không hợp lệ. | EventManagementService.Activities |
| Thông tin tài khoản nhận tiền vượt quá độ dài cho phép. | Thông tin tài khoản nhận tiền vượt quá độ dài cho phép. | EventRewardService |
| Thời điểm kết thúc không được trước thời điểm bắt đầu. | Thời điểm kết thúc không được trước thời điểm bắt đầu. | AuditLogQueryService |
| Thời gian đọc tối thiểu phải từ 1 đến 3600 giây. | Thời gian đọc tối thiểu phải từ 1 đến 3600 giây. | PlanSettingsService |
| Title và Content là bắt buộc. | Title và Content là bắt buộc. | ExistingStoryService |
| Token đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu lại. | ✏️ Liên kết đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu lại. | AuthService |
| Token đặt lại mật khẩu không hợp lệ. | ✏️ Liên kết đặt lại mật khẩu không hợp lệ. | AuthService |
| Topic và Lesson là bắt buộc và phải nằm trong giới hạn cho phép. | Topic và Lesson là bắt buộc và phải nằm trong giới hạn cho phép. | AIStoryInputService |
| Tối đa … phần cần sửa trong một lần. | Tối đa … phần cần sửa trong một lần. | PublicStoryReviewService.Decision |
| Tối đa … phần cần sửa. | Tối đa … phần cần sửa. | RoadmapReviewService.Decision |
| Tổng giá trị giải thưởng vượt ngân sách sự kiện. | Tổng giá trị giải thưởng vượt ngân sách sự kiện. | EventManagementService.Activities |
| Tổng giá trị giải thưởng vượt ngân sách. | Tổng giá trị giải thưởng vượt ngân sách. | EventManagementService.Activities, EventManagementService.Validation |
| Trang này không có trong truyện. | Trang này không có trong truyện. | ChildReadingService |
| Trạng thái giao dịch không hợp lệ. | Trạng thái giao dịch không hợp lệ. | PaymentService |
| Trạng thái không hợp lệ. | Trạng thái không hợp lệ. | ChildRoadmapEnrollmentService |
| Trạng thái ngoại lệ phải là 'Open' hoặc 'Resolved'. | Trạng thái ngoại lệ phải là 'Open' hoặc 'Resolved'. | PaymentReconciliationService |
| Truyện cần có ảnh bìa trước khi gửi duyệt. Hãy chọn một tranh làm ảnh bìa rồi gửi lại. | Truyện cần có ảnh bìa trước khi gửi duyệt. Hãy chọn một tranh làm ảnh bìa rồi gửi lại. | PublicStorySubmissionService |
| Truyện cần ở trạng thái sẵn sàng trước khi nộp. | Truyện cần ở trạng thái sẵn sàng trước khi nộp. | EventParticipationService.Activities, EventParticipationService.ParentSubmission |
| Truyện chưa có bản công khai để so sánh. | Truyện chưa có bản công khai để so sánh. | PublicStoryReviewService.Resubmission |
| Truyện chưa có phiên bản hiện tại nên chưa tạo được hình ảnh và giọng đọc. | Truyện chưa có phiên bản hiện tại nên chưa tạo được hình ảnh và giọng đọc. | StoryReviewService |
| Truyện chưa có phiên bản nội dung. | Truyện chưa có phiên bản nội dung. | EventParticipationService.Activities, EventParticipationService, EventParticipationService.ParentSubmission |
| Truyện chưa sẵn sàng (chưa tạo xong media) nên chưa thể gửi duyệt. | Truyện chưa sẵn sàng (chưa tạo xong media) nên chưa thể gửi duyệt. | PublicStorySubmissionService |
| Truyện chưa sẵn sàng để tạo hình ảnh và giọng đọc: {string.Join( | Truyện chưa sẵn sàng để tạo hình ảnh và giọng đọc: {string.Join( | StoryReviewService |
| Truyện đã bị Archive, không thể gửi duyệt. | Truyện đã bị Archive, không thể gửi duyệt. | PublicStorySubmissionService |
| Truyện không phải thư viện công khai đang công khai: {string.Join( | Truyện không phải thư viện công khai đang công khai: {string.Join( | RoadmapTemplateService.Items |
| Truyện không thuộc bộ truyện mẫu này. | Truyện không thuộc bộ truyện mẫu này. | ContentReportService |
| Truyện không thuộc danh sách dự thi của sự kiện. | Truyện không thuộc danh sách dự thi của sự kiện. | EventParticipationService.Activities, EventParticipationService |
| Truyện không thuộc danh sách truyện của sự kiện. | Truyện không thuộc danh sách truyện của sự kiện. | EventParticipationService |
| Truyện không thuộc phạm vi của nhiệm vụ này. | Truyện không thuộc phạm vi của nhiệm vụ này. | EventParticipationService |
| Truyện phải có ít nhất một nhãn nội dung. | Truyện phải có ít nhất một nhãn nội dung. | PublicStoryLabels |
| Truyện riêng của bé khác không dùng được cho điều ước này. | Truyện riêng của bé khác không dùng được cho điều ước này. | ChildRoadmapService.Wish |
| Truyện vừa thay đổi nên đoạn được chọn trong đề xuất không còn khớp. Bạn hãy tạo đề xuất mới. | Truyện vừa thay đổi nên đoạn được chọn trong đề xuất không còn khớp. Bạn hãy tạo đề xuất mới. | ProposalService |
| Tuổi của bé không khớp nhóm tuổi đã chọn. | Tuổi của bé không khớp nhóm tuổi đã chọn. | ChildProfileService |
| Tuổi của bé phải từ … đến …. | Tuổi của bé phải từ … đến …. | ChildProfileService |
| Tuổi phải từ 6 đến 10. | Tuổi phải từ 6 đến 10. | RoadmapLibraryService, RoadmapTemplateService, RoadmapTemplateService.Items |
| Tương tác trọng tâm không thuộc kỹ năng của bộ: {string.Join( | Tương tác trọng tâm không thuộc kỹ năng của bộ: {string.Join( | RoadmapTemplateService.Items |
| Tỷ lệ quỹ nhà sáng tạo phải từ 0 đến 100%. | Tỷ lệ quỹ nhà sáng tạo phải từ 0 đến 100%. | PlanSettingsService |
| Vai trò phải là kiểm duyệt viên hoặc quản trị viên. | Vai trò phải là kiểm duyệt viên hoặc quản trị viên. | StaffAccountService |
| VersionId phải lớn hơn 0. | ✏️ Phiên bản truyện không hợp lệ. | StoryReviewService |
| Vị trí cần sửa không hợp lệ cho loại phần "…". | Vị trí cần sửa không hợp lệ cho loại phần "…". | PublicStoryReviewService.Decision |
| Vị trí phải là NextUp (đọc tiếp theo) hoặc End (thêm vào cuối). | ✏️ Vị trí phải là đọc tiếp theo hoặc thêm vào cuối. | RoadmapLibraryService.Copy |
| Vị trí phải là NextUp (đọc tiếp theo), End (thêm vào cuối) hoặc Stage (chọn chặng). | ✏️ Vị trí phải là đọc tiếp theo, thêm vào cuối hoặc chọn chặng. | ChildRoadmapService |
| Vocabulary Level không hợp lệ. | Vocabulary Level không hợp lệ. | AIStoryInputService |
| VOCABULARY_EVIDENCE_MISMATCH | Từ vựng không khớp với nội dung truyện. | LearningArtifactDetails |
| Vòng bình chọn chỉ được mở sau khi danh sách bài dự thi đã được chốt và duyệt. | Vòng bình chọn chỉ được mở sau khi danh sách bài dự thi đã được chốt và duyệt. | EventManagementService.Validation |
| Vui lòng đợi một chút trước khi yêu cầu gửi lại mã. | Vui lòng đợi một chút trước khi yêu cầu gửi lại mã. | AuthService |
| Vùng hiển thị ảnh bìa cần đủ x, y, w, h. | Vùng hiển thị ảnh bìa cần đủ x, y, w, h. | StoryCoverService |
| Vùng hiển thị ảnh bìa không hợp lệ. | Vùng hiển thị ảnh bìa không hợp lệ. | StoryCoverService |
| WISH_CARD_CATALOG_TOO_LARGE | Danh sách thẻ điều ước quá lớn. | WishCardAiMatchService |
| WISH_CARD_REQUEST_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | WishCardAiMatchService |
| WISH_CHILD_MISMATCH | Điều ước không thuộc về bé đang chọn. | AIStoryInputService.Wishes |
| WISH_GENERATION_REQUEST_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | AIStoryInputService |
| WISH_REQUIRES_NEW_PARENT_STORY | Điều ước này cần một truyện mới do phụ huynh tạo. | ParentStoryWishService |
| WISH_STORY_NOT_SUGGESTED | Truyện này không nằm trong danh sách gợi ý cho điều ước. | ChildRoadmapService.Wish |
| WRITING_PURPOSE_INVALID | Mục đích viết truyện chưa hợp lệ. | ParentManualAuthoringPolicy |
| XML trong DOCX không hợp lệ: … | XML trong DOCX không hợp lệ: … | DocxTextExtractor |

## 401 — Chưa đăng nhập

| Câu Backend ném ra | Người dùng thấy | Nơi ném (service) |
|---|---|---|
| Refresh token không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại. | Refresh token không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại. | AuthService |
| Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên. | Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên. | AuthService |
| Tài khoản đang chờ thiết lập mật khẩu và không thể làm mới phiên đăng nhập. | Tài khoản đang chờ thiết lập mật khẩu và không thể làm mới phiên đăng nhập. | AuthService |
| Webhook không hợp lệ. | Webhook không hợp lệ. | PaymentService |

## 403 — Không có quyền

| Câu Backend ném ra | Người dùng thấy | Nơi ném (service) |
|---|---|---|
| AUTHORING_ACCESS_REQUIRED | Tài khoản của bạn chưa được dùng chức năng tự viết truyện. | GrayZoneContentCheckService |
| Bạn chỉ được đọc mục đang do chính mình nhận. | Bạn chỉ được đọc mục đang do chính mình nhận. | ContentReportReviewService, ModerationQueueService, PublicStoryReviewService |
| Bạn chỉ được gửi duyệt truyện do chính mình tạo. | Bạn chỉ được gửi duyệt truyện do chính mình tạo. | PublicStorySubmissionService |
| Bạn chỉ được nộp truyện do chính mình tạo. | Bạn chỉ được nộp truyện do chính mình tạo. | EventParticipationService.Activities |
| Bạn chỉ được nộp truyện do mình tạo. | Bạn chỉ được nộp truyện do mình tạo. | EventParticipationService.ParentSubmission |
| Bạn chỉ được rút yêu cầu do chính mình gửi. | Bạn chỉ được rút yêu cầu do chính mình gửi. | PublicStorySubmissionService |
| Bạn chỉ được thao tác trên mục đang do chính mình nhận. | Bạn chỉ được thao tác trên mục đang do chính mình nhận. | RoadmapReviewService |
| Bạn chỉ được xử lý mục đang do chính mình nhận. | Bạn chỉ được xử lý mục đang do chính mình nhận. | PublicStoryReviewService.Decision, StoryRatingModerationService |
| Bạn chỉ xem được thống kê truyện của chính mình. | Bạn chỉ xem được thống kê truyện của chính mình. | CreatorStatisticsService |
| Bạn chưa đăng ký hoạt động sáng tác của sự kiện này. | Bạn chưa đăng ký hoạt động sáng tác của sự kiện này. | EventParticipationService.Activities |
| Bạn chưa đăng ký hoạt động sáng tác của sự kiện. | Bạn chưa đăng ký hoạt động sáng tác của sự kiện. | TokenQuotaService.Events |
| Bạn chưa đăng ký hợp lệ cho hoạt động bình chọn. | Bạn chưa đăng ký hợp lệ cho hoạt động bình chọn. | EventParticipationService.Activities |
| Bạn chưa đăng ký nhánh sáng tác của sự kiện. | Bạn chưa đăng ký nhánh sáng tác của sự kiện. | TokenQuotaService.Events |
| Bạn chưa đăng ký tham gia sự kiện này. | Bạn chưa đăng ký tham gia sự kiện này. | EventParticipationService |
| Bạn chưa được phân công điều phối sự kiện này. | Bạn chưa được phân công điều phối sự kiện này. | EventModeratorAccess |
| Bản đầu hoạt động bình chọn chỉ mở cho Parent. | Bản đầu hoạt động bình chọn chỉ mở cho Parent. | EventParticipationService.Activities |
| Bạn không có đăng ký hợp lệ cho hoạt động. | Bạn không có đăng ký hợp lệ cho hoạt động. | EventParticipationService.ParentSubmission |
| Bạn không có quyền chỉnh sửa câu chuyện của người khác. | Bạn không có quyền chỉnh sửa câu chuyện của người khác. | StoryService |
| Bạn không có quyền duyệt hoặc lưu trữ Story này. | ✏️ Bạn không có quyền duyệt hoặc lưu trữ truyện này. | StoryReviewService |
| Bạn không có quyền khiếu nại hồ sơ này (BR-AP01). | ✏️ Bạn không có quyền khiếu nại hồ sơ này. | EventParticipationService |
| Bạn không có quyền phát hành câu chuyện này. | Bạn không có quyền phát hành câu chuyện này. | StoryService |
| Bạn không có quyền với hồ sơ trẻ này. | Bạn không có quyền với hồ sơ trẻ này. | ChildProfileAccessGuard |
| Bạn không có quyền xem quota của hồ sơ trẻ này. | Bạn không có quyền xem quota của hồ sơ trẻ này. | TokenQuotaService |
| Bạn không có quyền xóa câu chuyện này. | Bạn không có quyền xóa câu chuyện này. | StoryService |
| Bạn không phải người quản lý Child Profile này. | ✏️ Bạn không quản lý hồ sơ bé này. | AIStoryInputService, AIStoryInputService.Wishes |
| Bạn không phải người trúng suất giải thưởng này. | Bạn không phải người trúng suất giải thưởng này. | EventRewardService |
| Bạn không phải tác giả Creator của truyện này. | Bạn không phải tác giả Creator của truyện này. | EventParticipationService |
| Bạn không thể bình chọn cho bài này. | Bạn không thể bình chọn cho bài này. | EventParticipationService |
| Bạn không thuộc nhóm được phép tham gia hoạt động. | Bạn không thuộc nhóm được phép tham gia hoạt động. | EventParticipationService.ParentSubmission |
| Chỉ kiểm duyệt viên đang hoạt động mới tạo được mục rà soát. | Chỉ kiểm duyệt viên đang hoạt động mới tạo được mục rà soát. | ContentReportService |
| Chỉ Moderator phụ trách chính được thực hiện thao tác này. | Chỉ Moderator phụ trách chính được thực hiện thao tác này. | EventModeratorAccess |
| Chỉ người giám sát (phụ huynh) đang hoạt động mới báo cáo được truyện. | Chỉ người giám sát (phụ huynh) đang hoạt động mới báo cáo được truyện. | ContentReportService |
| Chỉ người tạo mới rút được yêu cầu duyệt của bộ này. | Chỉ người tạo mới rút được yêu cầu duyệt của bộ này. | RoadmapTemplateService.Submission |
| Chỉ người tạo mới sửa được bộ này. | Chỉ người tạo mới sửa được bộ này. | RoadmapTemplateService |
| Chỉ người tham gia sự kiện mới được xem bảng kết quả này. | Chỉ người tham gia sự kiện mới được xem bảng kết quả này. | EventParticipationService |
| Chỉ nhà sáng tạo nội dung đang hoạt động mới gửi duyệt truyện thư viện công khai. | Chỉ nhà sáng tạo nội dung đang hoạt động mới gửi duyệt truyện thư viện công khai. | PublicStorySubmissionService |
| Chỉ phụ huynh đang hoạt động mới dùng được Kho bộ truyện mẫu. | Chỉ phụ huynh đang hoạt động mới dùng được Kho bộ truyện mẫu. | RoadmapLibraryService |
| Chỉ phụ huynh hoặc nhà sáng tạo đang hoạt động mới báo cáo được đánh giá. | Chỉ phụ huynh hoặc nhà sáng tạo đang hoạt động mới báo cáo được đánh giá. | StoryRatingService.Reports |
| Chỉ tài khoản Content Creator mới được đăng ký nhánh sáng tác. | Chỉ tài khoản Content Creator mới được đăng ký nhánh sáng tác. | EventParticipationService |
| Chỉ tài khoản nhà sáng tạo nội dung mới có đơn đăng ký. | Chỉ tài khoản nhà sáng tạo nội dung mới có đơn đăng ký. | CreatorApplicationService |
| Chỉ tài khoản phụ huynh hoặc nhà sáng tạo nội dung mới được mua gói. | Chỉ tài khoản phụ huynh hoặc nhà sáng tạo nội dung mới được mua gói. | PaymentService |
| Chỉ tài khoản Phụ huynh mới được đăng ký nhánh gia đình. | Chỉ tài khoản Phụ huynh mới được đăng ký nhánh gia đình. | EventParticipationService |
| Chỉ tài khoản User mới tự xóa tài khoản được. | Chỉ tài khoản User mới tự xóa tài khoản được. | AccountDeletionService |
| CONSENT_OUTDATED | Điều khoản đã được cập nhật. Bạn vui lòng xem và đồng ý lại. | GrayZoneContentCheckService |
| CONSENT_REQUIRED | Bạn cần đồng ý với điều khoản trước khi tiếp tục. | ContentGenerationService.Repair, LearningBatchAccess, MediaGenerationService, GrayZoneContentCheckService, ParentPackageContext |
| Creator chỉ được nộp truyện thuộc không gian sáng tác Creator. | Creator chỉ được nộp truyện thuộc không gian sáng tác Creator. | EventParticipationService.Activities |
| GRANT_ISSUER_INACTIVE | Tài khoản cấp quyền đang tạm ngưng. | ParentAuthoringService |
| Hồ sơ bé của truyện không thuộc quyền quản lý hiện tại. | Hồ sơ bé của truyện không thuộc quyền quản lý hiện tại. | EventParticipationService.Activities, EventParticipationService.ParentSubmission |
| Hồ sơ này hiện không dùng được lộ trình. | Hồ sơ này hiện không dùng được lộ trình. | MyRoadmapService |
| Hồ sơ trẻ hiện không nằm trong suất đọc hoạt động. | Hồ sơ trẻ hiện không nằm trong suất đọc hoạt động. | EventParticipationService |
| Hồ sơ trẻ không thuộc quyền quản lý của bạn (BR-CP02). | ✏️ Hồ sơ trẻ không thuộc quyền quản lý của bạn. | EventParticipationService |
| Hồ sơ trẻ không thuộc quyền quản lý của bạn. | Hồ sơ trẻ không thuộc quyền quản lý của bạn. | EventParticipationService.Activities, EventParticipationService, TokenQuotaService.Events |
| Không hỗ trợ khiếu nại đối với bài dự thi bị từ chối ở kiểm duyệt an toàn F-10 (BR-AP07). | ✏️ Không hỗ trợ khiếu nại bài dự thi bị từ chối ở bước kiểm duyệt an toàn. | EventParticipationService |
| Không thể tự bình chọn cho truyện của chính mình. | Không thể tự bình chọn cho truyện của chính mình. | EventParticipationService.Activities |
| Lượt nhận mục đã quá 2 giờ; hãy nhận lại mục từ hàng đợi. | Lượt nhận mục đã quá 2 giờ; hãy nhận lại mục từ hàng đợi. | RoadmapReviewService |
| Nhà sáng tạo chỉ báo cáo được đánh giá của truyện mình. | Nhà sáng tạo chỉ báo cáo được đánh giá của truyện mình. | StoryRatingService.Reports |
| Nhà sáng tạo phải xác nhận nội dung ở bước xác nhận nội dung; duyệt công khai thuộc kiểm duyệt viên. | Nhà sáng tạo phải xác nhận nội dung ở bước xác nhận nội dung; duyệt công khai thuộc kiểm duyệt viên. | StoryReviewService |
| Parent chỉ được nộp truyện do mình tạo. | Parent chỉ được nộp truyện do mình tạo. | EventParticipationService.Activities |
| Tài khoản chưa ở trạng thái hoạt động. | Tài khoản chưa ở trạng thái hoạt động. | EventParticipationService |
| Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên. | Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên. | AuthService, ParentalGateService |
| Tài khoản không có quyền dùng chức năng đánh giá truyện. | Tài khoản không có quyền dùng chức năng đánh giá truyện. | StoryRatingService |
| Tài khoản không đủ điều kiện tạo truyện cho Child Profile. | ✏️ Tài khoản không đủ điều kiện tạo truyện cho hồ sơ bé này. | AIStoryInputService |
| Tài khoản không hoạt động hoặc đang bị khóa. | Tài khoản không hoạt động hoặc đang bị khóa. | ManualAuthoringService |
| Tài khoản tạm thời bị khoá do đăng nhập sai quá … lần. Vui lòng thử lại sau … phút. | Tài khoản tạm thời bị khoá do đăng nhập sai quá … lần. Vui lòng thử lại sau … phút. | AuthService |
| Tài khoản tạm thời bị khoá do nhập sai mật khẩu quá … lần. Vui lòng thử lại sau … phút. | Tài khoản tạm thời bị khoá do nhập sai mật khẩu quá … lần. Vui lòng thử lại sau … phút. | AuthService |
| Tài khoản tạm thời bị khoá do nhập sai quá … lần.  | Tài khoản tạm thời bị khoá do nhập sai quá … lần. | ParentalGateService |
| Tài khoản vận hành không tự đổi email — vui lòng liên hệ quản trị viên. | Tài khoản vận hành không tự đổi email — vui lòng liên hệ quản trị viên. | AuthService |
| Vai trò của bạn không thuộc đối tượng hoạt động sáng tác. | Vai trò của bạn không thuộc đối tượng hoạt động sáng tác. | TokenQuotaService.Events |
| Vai trò tài khoản của bạn không được phép đăng ký hoạt động này. | Vai trò tài khoản của bạn không được phép đăng ký hoạt động này. | EventParticipationService.Activities |
| Vai trò tài khoản của bạn không thuộc đối tượng nộp bài. | Vai trò tài khoản của bạn không thuộc đối tượng nộp bài. | EventParticipationService.Activities |
| VALID_MODERATION_CLAIM_REQUIRED | Bạn cần nhận mục này trước khi ra quyết định kiểm duyệt. | GrayZoneWorkflowService |
| Vui lòng thiết lập mật khẩu bằng mã đã được gửi qua email trước khi đăng nhập. | Vui lòng thiết lập mật khẩu bằng mã đã được gửi qua email trước khi đăng nhập. | AuthService |
| Vui lòng xác thực email trước khi đăng nhập. Kiểm tra hộp thư của bạn để lấy mã xác thực. | Vui lòng xác thực email trước khi đăng nhập. Kiểm tra hộp thư của bạn để lấy mã xác thực. | AuthService |

## 404 — Không tìm thấy

| Câu Backend ném ra | Người dùng thấy | Nơi ném (service) |
|---|---|---|
| AssistanceStep (+ mã) | Không tìm thấy bước trợ lý. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | StoryAssistanceService |
| AssistanceTask (+ mã) | Không tìm thấy phiên trợ lý. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | StoryAssistanceService |
| Audit log (+ mã) | Không tìm thấy nhật ký thao tác. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | AuditLogQueryService |
| Bản ghi đọc to (+ mã) | Không tìm thấy Bản ghi đọc to với mã định danh […]. | ParentReadAloudRecordingService |
| Bản tóm tắt (+ mã) | Không tìm thấy Bản tóm tắt với mã định danh […]. | ParentStorySummaryService |
| Bộ truyện mẫu (+ mã) | Không tìm thấy Bộ truyện mẫu với mã định danh […]. | RoadmapLibraryService.Copy, RoadmapLibraryService, ContentReportService, PublishedContentReviewService, ModerationReviewViewService, RoadmapReviewService, RoadmapTemplateService, RoadmapTemplateService.Lifecycle, RoadmapTemplateService.Submission |
| Business Report (+ mã) | Không tìm thấy báo cáo kinh doanh. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | BusinessReportService |
| Bước trong lộ trình (+ mã) | Không tìm thấy Bước trong lộ trình với mã định danh […]. | ChildRoadmapService.Manage |
| Câu chuyện (+ mã) | Không tìm thấy Câu chuyện với mã định danh […]. | StoryService |
| Câu hỏi (+ mã) | Không tìm thấy Câu hỏi với mã định danh […]. | ChildQuizService, ParentStorySummaryService |
| ChildProfile (+ mã) | Không tìm thấy hồ sơ của bé. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ExistingStoryService, ParentAuthoringService, ParentManualAuthoringPolicy, ParentStoryPackageService |
| Chưa có Business Report nào được publish. | ✏️ Chưa có báo cáo nào được công bố. | BusinessReportService |
| Content Category (+ mã) | Không tìm thấy danh mục nội dung. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ContentCategoryService |
| Current story version (+ mã) | Không tìm thấy phiên bản hiện tại của truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | MediaGenerationService, StoryCoverService |
| Đánh giá (+ mã) | Không tìm thấy Đánh giá với mã định danh […]. | StoryRatingService.Reports |
| Đánh giá của bạn cho truyện (+ mã) | Không tìm thấy Đánh giá của bạn cho truyện với mã định danh […]. | StoryRatingService |
| Đăng ký lộ trình (+ mã) | Không tìm thấy Đăng ký lộ trình với mã định danh […]. | ChildRoadmapEnrollmentService |
| Điều ước (+ mã) | Không tìm thấy Điều ước với mã định danh […]. | ParentStoryWishService, StoryWishSuggestionService |
| Đoạn luyện đọc (+ mã) | Không tìm thấy Đoạn luyện đọc với mã định danh […]. | ChildReadAloudService |
| Đoạn truyện (+ mã) | Không tìm thấy Đoạn truyện với mã định danh […]. | ChildReadAloudService |
| Đơn đăng ký nhà sáng tạo nội dung (+ mã) | Không tìm thấy Đơn đăng ký nhà sáng tạo nội dung với mã định danh […]. | CreatorApplicationService |
| Family confirmation (+ mã) | Không tìm thấy xác nhận của gia đình. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ParentAuthoringService, ParentStoryPackageReader |
| Giao dịch thanh toán (+ mã) | Không tìm thấy Giao dịch thanh toán với mã định danh […]. | PaymentReconciliationService, PaymentService |
| Gói Subscription (+ mã) | Không tìm thấy gói đăng ký. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | PaymentService |
| Guide (+ mã) | Không tìm thấy hướng dẫn viết. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | AuthoringGuideManagementService.Publish, AuthoringGuideService |
| GUIDE_DRAFT_NOT_FOUND | Không tìm thấy bản nháp hướng dẫn. | AuthoringGuideManagementService |
| GUIDE_ITEM_NOT_FOUND | Không tìm thấy mục hướng dẫn. | AuthoringGuideManagementService.Draft |
| Hồ sơ trẻ (+ mã) | Không tìm thấy Hồ sơ trẻ với mã định danh […]. | AIStoryInputService, ChildAccessCredentialService, LearningProfileService, ChildProfileService, ReadingScheduleService, SafetyPolicyService, ChildRoadmapService.Wish, ChildListeningService, ChildReadAloudService, ChildReadingService, TokenQuotaService |
| IllustrationBeat (+ mã) | Không tìm thấy khung tranh. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | MediaGenerationService.CreatorUploads |
| Import preview (+ mã) | Không tìm thấy bản xem trước khi nhập truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ManualAuthoringService.Imports |
| Interaction (+ mã) | Không tìm thấy tương tác. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ChildListeningService |
| Không tìm thấy đơn đăng ký nhà sáng tạo nội dung của tài khoản này. | Không tìm thấy đơn đăng ký nhà sáng tạo nội dung của tài khoản này. | CreatorApplicationService |
| Không tìm thấy tài khoản phụ huynh | Không tìm thấy tài khoản phụ huynh | ParentAccountService |
| Lần chi (+ mã) | Không tìm thấy Lần chi với mã định danh […]. | CreatorPayoutService |
| Learning Profile của hồ sơ trẻ (+ mã) | Không tìm thấy hồ sơ học tập của bé. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | LearningProfileService |
| ListeningInteraction (+ mã) | Không tìm thấy tương tác khi nghe. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | StoryReviewService.Listening |
| Lời con (+ mã) | Không tìm thấy Lời con với mã định danh […]. | ParentStoryReflectionService |
| Lượt đọc (+ mã) | Không tìm thấy Lượt đọc với mã định danh […]. | ChildReadAloudService |
| Media asset (+ mã) | Không tìm thấy hình ảnh hoặc âm thanh. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | MediaGenerationService.Replacements |
| Media generation job (+ mã) | Không tìm thấy lượt tạo hình ảnh và giọng đọc. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | MediaGenerationService |
| Media job (+ mã) | Không tìm thấy lượt tạo hình ảnh và giọng đọc. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | MediaGenerationService.Replacements |
| MediaAsset (+ mã) | Không tìm thấy hình ảnh hoặc âm thanh. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ChildPackageAssetsController, ParentPackageAssetsController |
| ModerationItem (+ mã) | Không tìm thấy mục kiểm duyệt. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | CreatorPublicationService, GrayZoneWorkflowService, PublicStorySubmissionService |
| ModerationRubricVersion (+ mã) | Không tìm thấy phiên bản bộ tiêu chí kiểm duyệt. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ModerationRubricService |
| Mục kiểm duyệt (+ mã) | Không tìm thấy Mục kiểm duyệt với mã định danh […]. | ContentReportReviewService, ModerationQueueService, PublicStoryReviewService, PublicStoryReviewService.Decision, PublicStoryReviewService.Resubmission, PublicStorySubmissionService, RoadmapReviewService, RoadmapTemplateService.Submission, StoryRatingModerationService |
| Ngoại lệ đối soát (+ mã) | Không tìm thấy Ngoại lệ đối soát với mã định danh […]. | PaymentReconciliationService |
| ParentStoryPackage (+ mã) | Không tìm thấy gói truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ParentStoryPackageService |
| Phiên bản hướng dẫn (+ mã) | Không tìm thấy Phiên bản hướng dẫn với mã định danh […]. | AuthoringGuideManagementService, AuthoringGuideManagementService.Draft |
| Phiên bản truyện (+ mã) | Không tìm thấy Phiên bản truyện với mã định danh […]. | PublicStoryReviewService, PublicStoryReviewService.Resubmission, PublicStorySubmissionService |
| Phiên đăng nhập (+ mã) | Không tìm thấy Phiên đăng nhập với mã định danh […]. | AuthService |
| Phiên đọc (+ mã) | Không tìm thấy Phiên đọc với mã định danh […]. | ChildFreeAnswerService, ChildListeningService, ChildNotebookService, ChildQuizService, ChildReadAloudService, ChildReadingService, ChildStoryReflectionService, ChildStorySummaryService, ParentReadAloudRecordingService, ParentReadingFeedbackService.Quiz, ParentStoryReflectionService, ReadingSessionInterruptService |
| Proposal | Không tìm thấy đề xuất. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ProposalService |
| Report (+ mã) | Không tìm thấy báo cáo nội dung. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ContentReportReviewService |
| Role (+ mã) | ✏️ Không tìm thấy vai trò này. | RolePermissionAdminService |
| Safety Policy của hồ sơ trẻ (+ mã) | Không tìm thấy chính sách an toàn của bé. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | SafetyPolicyService |
| Story | Không tìm thấy truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | CreatorPublicationService, StoryReviewService |
| Story (+ mã) | Không tìm thấy truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | CreatorPublicationGuard, GenerationStoryAccess, MediaStoryAccess, ParentStoryContext, AIStoryInputService, ContentGenerationService, ContentGenerationService.Handoff, StoryAssistanceService, CreatorManualMediaService, ExistingStoryEvaluationService, ExistingStoryService, StableVersionArtifactHandoffService, IManualAuthoringPolicy, ManualAuthoringService, MediaGenerationService.CreatorUploads, MediaGenerationService, CreatorPublicationService, GrayZoneContentCheckService, GrayZoneWorkflowService, OutlineService, ParentAuthoringService, ParentManualAuthoringPolicy, ParentStoryPackageService, StoryCoverService, LearningArtifactService, StoryReviewService, StoryReviewService.Listening, StoryReviewService.Package, WishCardAiMatchService |
| Story draft (+ mã) | Không tìm thấy bản nháp truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | AIStoryInputService |
| StoryGenerationRequest (+ mã) | Không tìm thấy yêu cầu tạo truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | StableVersionArtifactHandoffService |
| StorySegment (+ mã) | Không tìm thấy đoạn truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | MediaGenerationService.CreatorUploads |
| StoryVersion | Không tìm thấy phiên bản truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | CreatorPublicationService, ProposalService, StoryReviewService, StoryReviewService.Listening |
| StoryVersion (+ mã) | Không tìm thấy phiên bản truyện. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ExistingStoryEvaluationService, ExistingStoryService, StableVersionArtifactHandoffService, ManualAuthoringService, MediaGenerationService, GrayZoneWorkflowService, OutlineService, ParentAuthoringService |
| StoryVersion hiện tại không tồn tại. | ✏️ Không tìm thấy phiên bản hiện tại của truyện. | LearningArtifactService |
| StoryWish (+ mã) | Không tìm thấy điều ước. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | AIStoryInputService.Wishes, ChildRoadmapService.Wish |
| Tác giả (+ mã) | Không tìm thấy Tác giả với mã định danh […]. | StoryService |
| Tài khoản (+ mã) | Không tìm thấy Tài khoản với mã định danh […]. | AccountDeletionService, AuthService, ChildProfileService, ReadingSlotService, CreatorApplicationService, TokenQuotaService |
| Tài khoản kiểm duyệt viên / quản trị viên (+ mã) | Không tìm thấy Tài khoản kiểm duyệt viên / quản trị viên với mã định danh […]. | StaffAccountService |
| Tài khoản nhà sáng tạo nội dung (+ mã) | Không tìm thấy Tài khoản nhà sáng tạo nội dung với mã định danh […]. | CreatorAccountService, CreatorPayoutService, CreatorTierService |
| Thẻ của truyện (+ mã) | Không tìm thấy Thẻ của truyện với mã định danh […]. | WishCardMatchService |
| Thẻ ước (+ mã) | Không tìm thấy Thẻ ước với mã định danh […]. | WishCardManagementService, WishCardMatchService |
| Thông báo (+ mã) | Không tìm thấy Thông báo với mã định danh […]. | NotificationService |
| Thông tin nhận giải (+ mã) | Không tìm thấy Thông tin nhận giải với mã định danh […]. | EventRewardService |
| Truyện (+ mã) | Không tìm thấy Truyện với mã định danh […]. | ChildRoadmapService, ChildRoadmapService.Wish, ContentReportReviewService, ContentReportService, PublishedContentReviewService, ReportableStoryResolver, CreatorStatisticsService, ModerationReviewViewService, PublicStoryReviewService, PublicStorySubmissionService, StoryRatingModerationService, StoryRatingService, StoryRatingService.Reports, TokenQuotaService, WishCardMatchService |
| Từ trong Sổ tay (+ mã) | Không tìm thấy Từ trong Sổ tay với mã định danh […]. | ChildNotebookService |
| Từ vựng (+ mã) | Không tìm thấy Từ vựng với mã định danh […]. | ChildNotebookService |
| Tương tác (+ mã) | Không tìm thấy Tương tác với mã định danh […]. | ChildFreeAnswerService, ChildListeningService |
| Vocabulary (+ mã) | Không tìm thấy từ vựng. Có thể dữ liệu đã bị xoá hoặc bạn không có quyền truy cập. | ChildNotebookService |
| Yêu cầu sinh truyện (+ mã) | Không tìm thấy Yêu cầu sinh truyện với mã định danh […]. | AIStoryInputService |

## 409 — Xung đột dữ liệu

| Câu Backend ném ra | Người dùng thấy | Nơi ném (service) |
|---|---|---|
| …: đã dùng hết … lần sinh lại … miễn phí của truyện này. | …: đã dùng hết … lần sinh lại … miễn phí của truyện này. | StoryRegenerationLimits |
| Admin cần công bố kết quả trước khi đóng sự kiện. | Admin cần công bố kết quả trước khi đóng sự kiện. | EventManagementService |
| Administrator phải giữ quyền quản lý phân quyền. | Administrator phải giữ quyền quản lý phân quyền. | RolePermissionAdminService |
| AI_OUTPUT_TRUNCATED | AI trả về kết quả chưa đầy đủ. Bạn thử lại nhé. | ParentStoryPackageService |
| AI_STORY_DRAFT_REQUIRED | Truyện này không phải bản nháp AI. | AIStoryInputService |
| AI_STORY_USE_GENERATION_REVIEW_API | Thao tác này không dùng ở màn hình hiện tại. Bạn tải lại trang để dùng đúng chức năng nhé. | IManualAuthoringPolicy |
| Áp lại gói chưa thành công: … | Áp lại gói chưa thành công: … | PaymentReconciliationService |
| Approval key đã được sử dụng cho StoryVersion khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | OutlineService |
| APPROVED_OUTLINE_REQUIRED | Bạn cần duyệt dàn ý trước khi AI viết truyện. | ContentGenerationService.Repair |
| AUTHORING_JOB_ACTIVE | Hệ thống đang xử lý một yêu cầu trước đó. Bạn đợi một lát rồi thử lại nhé. | ParentStoryPackageService |
| AUTHORING_PIPELINE_CONFLICT | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ParentManualAuthoringPolicy |
| AUTHORING_SOURCE_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ParentAuthoringService, ParentStoryPackageService |
| Bài dự thi đã thay đổi, hãy tải lại trước khi duyệt. | Bài dự thi đã thay đổi, hãy tải lại trước khi duyệt. | EventParticipationService.ParentSubmission |
| Bài dự thi đang chờ duyệt hoặc đã chốt, không thể nộp lại lúc này. | Bài dự thi đang chờ duyệt hoặc đã chốt, không thể nộp lại lúc này. | EventParticipationService.Activities |
| Bài dự thi đang được duyệt hoặc đã được chốt. | Bài dự thi đang được duyệt hoặc đã được chốt. | EventParticipationService.ParentSubmission |
| Bài dự thi vừa được gửi thêm vào sự kiện khác; hãy tải lại và thử lại. | Bài dự thi vừa được gửi thêm vào sự kiện khác; hãy tải lại và thử lại. | EventSubmissionModerationAccess |
| Bài này không đủ điều kiện hiển thị cho bé đọc trên nền tảng để bình chọn. | Bài này không đủ điều kiện hiển thị cho bé đọc trên nền tảng để bình chọn. | EventParticipationService.Activities |
| Bản dự thi đã được chốt, không thể thay bằng phiên bản khác. | Bản dự thi đã được chốt, không thể thay bằng phiên bản khác. | EventParticipationService |
| Bạn đã báo cáo đánh giá này. | Bạn đã báo cáo đánh giá này. | StoryRatingService.Reports |
| Bạn đã báo cáo truyện này và báo cáo đang chờ xử lý. | Bạn đã báo cáo truyện này và báo cáo đang chờ xử lý. | ContentReportService |
| Bạn đã đạt giới hạn tối đa … truyện dự thi cho hoạt động này. | Bạn đã đạt giới hạn tối đa … truyện dự thi cho hoạt động này. | EventParticipationService.Activities |
| Bạn đã tạo mục rà soát cho truyện này và mục đang chờ xử lý. | Bạn đã tạo mục rà soát cho truyện này và mục đang chờ xử lý. | ContentReportService |
| Bản nháp đã thay đổi. | Bản nháp đã thay đổi. | ManualAuthoringService |
| Bản xem trước đã hết hạn. | Bản xem trước đã hết hạn. | ManualAuthoringService.Imports |
| Bé cần đọc xong đúng phiên bản truyện dự thi trong thời gian bình chọn trước khi đánh giá. | Bé cần đọc xong đúng phiên bản truyện dự thi trong thời gian bình chọn trước khi đánh giá. | EventParticipationService.Activities, EventParticipationService |
| Bộ này đang có yêu cầu duyệt chưa xong. | Bộ này đang có yêu cầu duyệt chưa xong. | RoadmapTemplateService.Submission |
| Bộ này không ở trạng thái chờ duyệt nên không có yêu cầu để rút. | Bộ này không ở trạng thái chờ duyệt nên không có yêu cầu để rút. | RoadmapTemplateService.Submission |
| Bộ truyện mẫu này không còn ở trạng thái chờ duyệt. | Bộ truyện mẫu này không còn ở trạng thái chờ duyệt. | RoadmapReviewService |
| Bộ truyện mẫu này không còn trong Kho nên không chép được. | Bộ truyện mẫu này không còn trong Kho nên không chép được. | RoadmapLibraryService.Copy |
| Business Report đã được publish trước đó. | ✏️ Báo cáo này đã được công bố trước đó. | BusinessReportService |
| CANNOT_BYPASS_APPROVAL_MEDIA: Không thể phát hành câu chuyện khi chưa hoàn tất phê duyệt và tạo Media (trạng thái hiện tại: …). | Không thể phát hành câu chuyện khi chưa hoàn tất phê duyệt và tạo Media (trạng thái hiện tại: …). | StoryService |
| Cần chốt và duyệt danh sách trao giải trước khi đóng sự kiện. | Cần chốt và duyệt danh sách trao giải trước khi đóng sự kiện. | EventManagementService |
| Cần chờ hết hạn khiếu nại trước khi đóng sự kiện. | Cần chờ hết hạn khiếu nại trước khi đóng sự kiện. | EventManagementService |
| Cần xác minh xong người tham gia trước khi chốt kết quả. | Cần xác minh xong người tham gia trước khi chốt kết quả. | EventRewardService |
| Cấu hình nguồn truyện hiện chỉ dùng bài dự thi đã duyệt. | Cấu hình nguồn truyện hiện chỉ dùng bài dự thi đã duyệt. | EventManagementService |
| Chỉ Archive được bộ đang công khai. | Chỉ Archive được bộ đang công khai. | RoadmapTemplateService.Lifecycle |
| Chỉ có thể cập nhật suất giải đang được trao hoặc cần trao lại sau khi người thắng xác nhận. | Chỉ có thể cập nhật suất giải đang được trao hoặc cần trao lại sau khi người thắng xác nhận. | EventRewardService |
| Chỉ có thể duyệt sự kiện đang chờ hoặc trả về sự kiện chưa phát hành. | Chỉ có thể duyệt sự kiện đang chờ hoặc trả về sự kiện chưa phát hành. | EventManagementService |
| Chỉ có thể gửi khiếu nại sau khi kết quả sự kiện được công bố. | Chỉ có thể gửi khiếu nại sau khi kết quả sự kiện được công bố. | EventParticipationService |
| Chỉ có thể khiếu nại kết quả xác minh khi hồ sơ không đạt. | Chỉ có thể khiếu nại kết quả xác minh khi hồ sơ không đạt. | EventParticipationService |
| Chỉ có thể khiếu nại khi hồ sơ đã có kết quả xác minh không đạt. | Chỉ có thể khiếu nại khi hồ sơ đã có kết quả xác minh không đạt. | EventParticipationService |
| Chỉ có thể sao chép sự kiện cũ đang ở trạng thái bản nháp. | Chỉ có thể sao chép sự kiện cũ đang ở trạng thái bản nháp. | EventManagementService.Activities |
| Chỉ có thể tiếp tục một AI Story đang ở trạng thái draft. | ✏️ Chỉ tiếp tục được truyện AI đang là bản nháp. | AIStoryInputService |
| Chỉ được bình chọn đúng phiên bản bài dự thi đã được duyệt. | Chỉ được bình chọn đúng phiên bản bài dự thi đã được duyệt. | EventParticipationService.Activities |
| Chỉ được chấm điểm bài dự thi đã vượt qua kiểm duyệt an toàn F-10. | Chỉ được chấm điểm bài dự thi đã vượt qua kiểm duyệt an toàn F-10. | EventRewardService |
| Chỉ được chấm điểm khi sự kiện đã phát hành và kết quả chưa chốt. | Chỉ được chấm điểm khi sự kiện đã phát hành và kết quả chưa chốt. | EventRewardService |
| Chỉ được chỉnh sửa sự kiện khi còn ở trạng thái Nháp hoặc Chờ duyệt. | Chỉ được chỉnh sửa sự kiện khi còn ở trạng thái Nháp hoặc Chờ duyệt. | EventManagementService, EventManagementService.Validation |
| Chỉ được đổi hồ sơ được đọc 1 lần mỗi tuần. Lần đổi tiếp theo: …. | Chỉ được đổi hồ sơ được đọc 1 lần mỗi tuần. Lần đổi tiếp theo: …. | ReadingSlotService |
| Chỉ được sửa thể lệ khi sự kiện còn nháp hoặc chờ duyệt. | Chỉ được sửa thể lệ khi sự kiện còn nháp hoặc chờ duyệt. | EventManagementService |
| Chỉ được xóa bản nháp sự kiện chưa có người tham gia. | Chỉ được xóa bản nháp sự kiện chưa có người tham gia. | EventManagementService |
| Chỉ gửi duyệt được sự kiện ở trạng thái Draft. | ✏️ Chỉ gửi duyệt được sự kiện đang là bản nháp. | EventManagementService |
| Chỉ hồ sơ đã xác minh đạt mới có thể khiếu nại thứ hạng hoặc người nhận giải. | Chỉ hồ sơ đã xác minh đạt mới có thể khiếu nại thứ hạng hoặc người nhận giải. | EventParticipationService |
| Chỉ khóa được tài khoản đang hoạt động. | Chỉ khóa được tài khoản đang hoạt động. | ParentAccountService |
| Chỉ kích hoạt lại được nhà sáng tạo đã bị vô hiệu hoá. | Chỉ kích hoạt lại được nhà sáng tạo đã bị vô hiệu hoá. | CreatorAccountService |
| Chỉ kích hoạt lại được tài khoản đã bị vô hiệu hóa. | Chỉ kích hoạt lại được tài khoản đã bị vô hiệu hóa. | StaffAccountService |
| Chỉ nhân bản được bộ đang công khai hoặc bản Nháp của kiểm duyệt viên đã bị vô hiệu hóa. | Chỉ nhân bản được bộ đang công khai hoặc bản Nháp của kiểm duyệt viên đã bị vô hiệu hóa. | RoadmapTemplateService.Lifecycle |
| Chỉ outline chưa có content mới được approve trong Phase 2. | ✏️ Chỉ duyệt được dàn ý khi truyện chưa có nội dung. | OutlineService |
| Chỉ Story AI đang ở trạng thái outline_review mới có thể retry sinh nội dung. | ✏️ Chỉ thử lại việc viết nội dung khi truyện AI đang chờ duyệt dàn ý. | ContentGenerationService |
| Chỉ Story draft chưa có outline mới có thể retry initial generation. | ✏️ Chỉ thử lại việc tạo dàn ý khi bản nháp chưa có dàn ý. | OutlineService |
| Chỉ sửa được bộ ở trạng thái Nháp. | Chỉ sửa được bộ ở trạng thái Nháp. | RoadmapTemplateService |
| Chỉ vô hiệu hoá được nhà sáng tạo đang hoạt động. Nhà sáng tạo chờ duyệt thì từ chối đơn đăng ký. | Chỉ vô hiệu hoá được nhà sáng tạo đang hoạt động. Nhà sáng tạo chờ duyệt thì từ chối đơn đăng ký. | CreatorAccountService |
| Chỉ vô hiệu hóa được tài khoản đang hoạt động. | Chỉ vô hiệu hóa được tài khoản đang hoạt động. | StaffAccountService |
| Child Profile phải đang Active để tạo truyện. | ✏️ Hồ sơ bé phải đang hoạt động mới tạo được truyện. | AIStoryInputService |
| CHILD_AGE_REQUIRED | Bé chưa có tuổi cụ thể. Vào Hồ sơ bé để chọn tuổi trước khi tạo truyện tương tác. | AIStoryInputService |
| CHILD_ALREADY_HAS_GRANT | Bé đã được cấp quyền này rồi. | ParentStoryPackageService.Delivery |
| CHILD_CONTEXT_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ParentAuthoringService, ParentPackageContext |
| CHILD_CONTEXT_REQUIRED | Bạn cần chọn bé trước khi tiếp tục. | GrayZoneContentCheckService |
| CHILD_NOT_ACTIVE | Hồ sơ của bé đang tạm ngưng. | MediaGenerationService, ParentManualAuthoringPolicy, ParentPackageContext |
| CHILD_POLICY_INVALID | Thiết lập của bé chưa hợp lệ. | ParentPackageContext |
| CHILD_REQUIRED | Bạn cần chọn bé. | ParentAuthoringService |
| Còn bài dự thi chưa được chấm điểm; cần chấm xong trước khi chốt giải. | Còn bài dự thi chưa được chấm điểm; cần chấm xong trước khi chốt giải. | EventRewardService |
| Còn đơn khiếu nại đang mở; cần xử lý hết trước khi đóng sự kiện. | Còn đơn khiếu nại đang mở; cần xử lý hết trước khi đóng sự kiện. | EventManagementService |
| Còn hồ sơ đang trong hạn khiếu nại đến … (giờ Việt Nam); chưa thể chốt kết quả. | Còn hồ sơ đang trong hạn khiếu nại đến … (giờ Việt Nam); chưa thể chốt kết quả. | EventAppealWindow |
| Còn hồ sơ tham gia chưa được xác minh hoặc xử lý. | Còn hồ sơ tham gia chưa được xác minh hoặc xử lý. | EventManagementService |
| Còn suất giải thưởng chưa hoàn tất đối soát hoặc trao thưởng. | Còn suất giải thưởng chưa hoàn tất đối soát hoặc trao thưởng. | EventManagementService |
| CONFIRMED_CONTENT_PACKAGE_IMMUTABLE | Gói truyện đã xác nhận nên không sửa được nữa. | CreatorPublicationGuard |
| CONTENT_CHECK_NOT_PASSED | Nội dung chưa qua bước kiểm tra. Bạn chỉnh lại rồi kiểm tra lại nhé. | ParentAuthoringService |
| CONTENT_MODERATION_CHECK_REQUIRED | Bạn cần chạy kiểm tra nội dung trước khi tiếp tục. | CreatorManualMediaService, PublicStorySubmissionService, ParentAuthoringService |
| CONTENT_READABILITY_REPAIR_REQUIRED | Truyện cần được chỉnh cho dễ đọc hơn trước khi tiếp tục. | StoryReviewService |
| CONTENT_REQUIRED | Truyện chưa có nội dung. | ParentAuthoringService |
| CONTENT_SAFETY_BLOCKED | Nội dung chưa an toàn cho trẻ nên đã bị chặn. Bạn hãy chỉnh lại nội dung nhé. | ContentGenerationService |
| Context Snapshot không hợp lệ. | Context Snapshot không hợp lệ. | OutlineService |
| CONTEXT_SNAPSHOT_MISSING | Thiếu thông tin thiết lập của truyện. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService.Repair |
| CREATOR_CONTEXT_INVALID | Thiết lập tạo truyện chưa hợp lệ. | StableVersionArtifactHandoffService |
| CREATOR_CONTEXT_MISSING | Thiếu thiết lập tạo truyện. Bạn tải lại trang rồi thử lại nhé. | StableVersionArtifactHandoffService, StoryReviewService |
| CREATOR_GENERATION_POLICY_INVALID | Chính sách tạo truyện chưa hợp lệ. Bạn liên hệ quản trị viên nhé. | AIStoryInputService |
| CREATOR_PUBLICATION_LOCKED | Truyện đang trong quá trình xuất bản nên tạm thời không sửa được. | CreatorPublicationGuard |
| CREATOR_REVIEW_SERVICE_REQUIRED | Thao tác này không dùng ở màn hình hiện tại. Bạn tải lại trang để dùng đúng chức năng nhé. | ProposalService |
| CURRENT_SAVED_VERSION_REQUIRED | Bạn cần lưu bản mới nhất của truyện trước khi tiếp tục. | GrayZoneContentCheckService |
| CURRENT_STORY_VERSION_REQUIRED | Truyện chưa có phiên bản hiện tại để thực hiện thao tác này. | MediaGenerationService.CreatorUploads, MediaGenerationService, WishCardAiMatchService |
| CURRENT_UNPUBLISHED_VERSION_REQUIRED | Bạn cần tạo bản chỉnh sửa mới (chưa xuất bản) trước khi sửa truyện. | PublicStorySubmissionService |
| Danh sách người nhận giải đã được xác nhận, không thể tính lại. | Danh sách người nhận giải đã được xác nhận, không thể tính lại. | EventRewardService |
| Danh sách truyện sự kiện đã chốt. | Danh sách truyện sự kiện đã chốt. | EventManagementService |
| Dịch vụ gửi duyệt chưa khả dụng. | Dịch vụ gửi duyệt chưa khả dụng. | EventParticipationService.Activities, EventParticipationService |
| Dữ liệu vừa được người khác thay đổi. Vui lòng tải lại và thử lại. | Dữ liệu vừa được người khác thay đổi. Vui lòng tải lại và thử lại. | UnitOfWork |
| Đã có một đơn khiếu nại đang mở cho hồ sơ này (BR-AP03). | ✏️ Đã có một đơn khiếu nại đang mở cho hồ sơ này. | EventParticipationService |
| Đã có thẻ cùng tên trong nhóm này. | Đã có thẻ cùng tên trong nhóm này. | WishCardManagementService |
| Đã hết thời gian duyệt bài dự thi của Parent. | Đã hết thời gian duyệt bài dự thi của Parent. | EventParticipationService.ParentSubmission |
| Đã quá hạn … giờ để gửi khiếu nại. | Đã quá hạn … giờ để gửi khiếu nại. | EventParticipationService |
| Đã quá thời hạn xác nhận nhận giải. | Đã quá thời hạn xác nhận nhận giải. | EventRewardService |
| Đang có một thao tác outline khác hoạt động cho Story này. | ✏️ Truyện này đang có một thao tác dàn ý khác. Bạn đợi một lát rồi thử lại nhé. | OutlineService |
| Đánh giá đã bị người viết xóa. | Đánh giá đã bị người viết xóa. | StoryRatingModerationService |
| Đăng ký của bạn đã bị loại. | Đăng ký của bạn đã bị loại. | EventParticipationService.Activities |
| Đơn đăng ký của bạn đã được duyệt. | Đơn đăng ký của bạn đã được duyệt. | CreatorApplicationService |
| Đơn đăng ký của bạn đang chờ duyệt. | Đơn đăng ký của bạn đang chờ duyệt. | CreatorApplicationService |
| Đơn này đã được xử lý. | Đơn này đã được xử lý. | CreatorApplicationService |
| GENERATION_JOB_ACTIVE | AI đang xử lý truyện này. Bạn đợi xong rồi thử lại nhé. | ContentGenerationService.Repair, PublicStorySubmissionService |
| GENERATION_REQUEST_NOT_ACCEPTED:… | Yêu cầu tạo truyện chưa được chấp nhận. | StableVersionArtifactHandoffService |
| Giải sẽ mở nhận sau khi hết hạn khiếu nại. | Giải sẽ mở nhận sau khi hết hạn khiếu nại. | EventRewardService |
| Giải sẽ mở nhận từ … sau khi hết hạn khiếu nại. | Giải sẽ mở nhận từ … sau khi hết hạn khiếu nại. | EventRewardService |
| Giải thưởng không ở trạng thái chờ xác nhận nhận giải. | Giải thưởng không ở trạng thái chờ xác nhận nhận giải. | EventRewardService |
| Giao dịch đã ở trạng thái Paid. | Giao dịch đã ở trạng thái Paid. | PaymentService |
| Gói Creator chỉ dành cho người tham gia nhánh Creator. | Gói Creator chỉ dành cho người tham gia nhánh Creator. | EventRewardService |
| Gói Creator chỉ dành cho tài khoản Creator. | Gói Creator chỉ dành cho tài khoản Creator. | EventRewardService |
| Gói hiện tại cho phép tối đa … hồ sơ trẻ. Nâng cấp gói để thêm hồ sơ. | Gói hiện tại cho phép tối đa … hồ sơ trẻ. Nâng cấp gói để thêm hồ sơ. | ChildProfileService |
| GRAY_ZONE_BLOCKED | Nội dung đang chờ kiểm duyệt viên xem xét nên chưa tiếp tục được. | GrayZoneWorkflowService |
| GUIDE_CATALOG_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | AuthoringGuideService |
| GUIDE_CATALOG_UNAVAILABLE | Chưa tải được danh sách hướng dẫn viết. Bạn thử lại sau ít phút nhé. | AuthoringGuideManagementService, AuthoringGuideManagementService.Draft, AuthoringGuideService |
| GUIDE_DRAFT_EXISTS | Đã có một bản nháp hướng dẫn đang soạn. | AuthoringGuideManagementService.Draft |
| GUIDE_REVISION_CONFLICT | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | AuthoringGuideManagementService |
| HANDOFF_RETRY_KEY_CONFLICT | Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService.Handoff |
| HARD_SAFETY_BLOCKED: nội dung gốc chưa vượt qua Full-content Guardrail. | nội dung gốc chưa vượt qua Full-content Guardrail. | ExistingStoryService |
| HARD_SAFETY_BLOCKED: StoryVersion có trạng thái đánh giá Blocked, không thể Keep Original. | ✏️ Phiên bản này bị chặn khi đánh giá nên không thể giữ bản gốc. | ExistingStoryService |
| Hãy chấp nhận đơn khiếu nại xếp hạng bằng cách thu hồi suất giải và gắn đơn vào thao tác đó. | Hãy chấp nhận đơn khiếu nại xếp hạng bằng cách thu hồi suất giải và gắn đơn vào thao tác đó. | EventParticipationService |
| Hoạt động đã đạt giới hạn số lượng đăng ký. | Hoạt động đã đạt giới hạn số lượng đăng ký. | EventParticipationService.Activities |
| Hoạt động này chỉ nhận bài dự thi từ Parent. | Hoạt động này chỉ nhận bài dự thi từ Parent. | EventParticipationService |
| Hoạt động này chưa bật bình chọn. | Hoạt động này chưa bật bình chọn. | EventParticipationService |
| Hoạt động này không thuộc nguồn xét giải của sự kiện. | Hoạt động này không thuộc nguồn xét giải của sự kiện. | EventParticipationService |
| Hồ sơ của bé đang không hoạt động nên chưa thêm được truyện. | Hồ sơ của bé đang không hoạt động nên chưa thêm được truyện. | ChildRoadmapService.Wish |
| Hồ sơ được chỉ định thủ công hiện không còn đủ điều kiện nhận giải. | Hồ sơ được chỉ định thủ công hiện không còn đủ điều kiện nhận giải. | EventRewardService |
| Idempotency key đã được sử dụng cho Child Profile, ngôn ngữ hoặc outputMode khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ExistingStoryService |
| Idempotency key đã được sử dụng cho một nội dung khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | AIStoryInputService |
| Idempotency key đã được sử dụng cho nội dung hoặc outputMode khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ExistingStoryService |
| Idempotency key thuộc luồng tạo truyện khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | AIStoryInputService |
| INPUT_CHANGED: hãy tạo request mới trên cùng Story draft. | ✏️ Nội dung vừa thay đổi. Bạn gửi lại yêu cầu tạo truyện nhé. | AIStoryInputService |
| INPUT_CONTEXT_CHANGED: hãy tạo request mới trên cùng Story draft. | ✏️ Nội dung vừa thay đổi. Bạn gửi lại yêu cầu tạo truyện nhé. | AIStoryInputService |
| INVALID_MEDIA_HANDOFF | Dữ liệu hình ảnh và giọng đọc chưa hợp lệ. Bạn thử tạo lại nhé. | MediaGenerationService, MediaGenerationService.Replacements |
| INVALID_PERSISTED_SCENE_COVERAGE | Dữ liệu cảnh của truyện chưa hợp lệ. Bạn thử tạo lại nhé. | ParentStoryPackageLayout |
| INVALID_STORY_STATUS | Trạng thái hiện tại của truyện không cho phép thao tác này. | CreatorManualMediaService, ProposalService, StoryReviewService |
| Kết quả của attempt cũ đã bị loại bỏ. | Kết quả của attempt cũ đã bị loại bỏ. | AIStoryInputService |
| Kết quả sự kiện chưa được công bố. | Kết quả sự kiện chưa được công bố. | EventResultsQueryService |
| Kết quả sự kiện đã chốt. | Kết quả sự kiện đã chốt. | EventParticipationService |
| Khiếu nại này đã có kết luận. | Khiếu nại này đã có kết luận. | EventParticipationService |
| Không thể cập nhật trao giải sau khi sự kiện đã đóng. | Không thể cập nhật trao giải sau khi sự kiện đã đóng. | EventRewardService |
| Không thể giải mã thông tin nhận giải. | Không thể giải mã thông tin nhận giải. | EventRewardService |
| Không thể phát hành khi Event và giải thưởng chưa được Admin phê duyệt (EV-03). | ✏️ Không thể phát hành khi sự kiện và giải thưởng chưa được Admin phê duyệt. | EventManagementService |
| Không thể tắt hoạt động đã có người đăng ký. | Không thể tắt hoạt động đã có người đăng ký. | EventManagementService.Activities |
| Không thể thay giải thưởng đã có người nhận. | Không thể thay giải thưởng đã có người nhận. | EventManagementService.Activities, EventManagementService.Validation |
| Không thể tự vô hiệu hóa tài khoản của mình. | Không thể tự vô hiệu hóa tài khoản của mình. | StaffAccountService |
| Không thể vô hiệu hóa quản trị viên cuối cùng đang hoạt động. | Không thể vô hiệu hóa quản trị viên cuối cùng đang hoạt động. | StaffAccountService |
| Không thể xoá Content Category đang được dùng trong: {string.Join( | Không thể xoá Content Category đang được dùng trong: {string.Join( | ContentCategoryService |
| Không thể xóa nhánh đã có người nhận giải. | Không thể xóa nhánh đã có người nhận giải. | EventManagementService.Validation |
| Không tìm thấy phiên bản thể lệ đã đăng ký. | Không tìm thấy phiên bản thể lệ đã đăng ký. | EventRewardService |
| Không tìm thấy yêu cầu duyệt đang mở của bộ này. | Không tìm thấy yêu cầu duyệt đang mở của bộ này. | RoadmapTemplateService.Submission |
| Kỳ báo cáo này trùng hoặc chồng lên một Business Report đã có. | ✏️ Kỳ báo cáo này trùng hoặc chồng lên một báo cáo đã có. | BusinessReportService |
| Lần chi này đã được huỷ. | Lần chi này đã được huỷ. | CreatorPayoutService |
| LEARNING_ARTIFACT_NOT_ENABLED | Học liệu chưa được bật cho truyện này. | LearningArtifactService, StoryReviewService |
| LEARNING_BATCH_ACTIVE | AI đang tạo học liệu. Bạn đợi xong rồi thử lại nhé. | LearningBatchProcessor |
| LEARNING_BATCH_INCOMPLETE | Học liệu chưa tạo xong. | ContentGenerationService, LearningBatchService |
| LEARNING_BATCH_NOT_FOUND | Không tìm thấy lượt tạo học liệu. | LearningBatchProcessor |
| LEARNING_BATCH_RETRY_EXHAUSTED | Đã hết số lần thử lại tạo học liệu cho truyện này. | LearningBatchProcessor |
| LEARNING_JOB_ACTIVE | AI đang tạo học liệu. Bạn đợi xong rồi thử lại nhé. | ContentGenerationService.LearningRetry |
| LEARNING_JOB_NOT_FAILED | Học liệu không bị lỗi nên không cần thử lại. | ContentGenerationService.LearningRetry |
| LEARNING_PROMPT_CATALOG_REQUIRED | Chưa có cấu hình tạo học liệu. Bạn liên hệ quản trị viên nhé. | LearningBatchService |
| LEARNING_RETRY_KEY_CONFLICT | Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService.LearningRetry |
| LEARNING_STORY_CONCURRENCY_LIMIT | Đang có quá nhiều truyện tạo học liệu cùng lúc. Bạn đợi một lát rồi thử lại nhé. | LearningBatchProcessor |
| LEGACY_FAMILY_PACKAGE | Gói truyện này được tạo bằng phiên bản cũ nên không hỗ trợ thao tác này. | ParentStoryPackageReader |
| LISTENING_CONTEXT_MISSING | Thiếu thiết lập luyện nghe cho truyện. | ListeningInteractionGenerator |
| LISTENING_FREE_ANSWER_MISSING | Còn thiếu thông tin cần thiết. Bạn kiểm tra lại các mục bắt buộc nhé. | ChildListeningService |
| LISTENING_NOT_SUPPORTED | Truyện này chưa hỗ trợ luyện nghe. | StoryReviewService.Listening |
| LISTENING_PACKAGE_INVALID | Gói luyện nghe chưa hợp lệ. | ParentStoryPackageProcessor, StoryReviewService.Listening |
| LISTENING_PLAN_INFEASIBLE | Truyện chưa đủ nội dung để tạo bài luyện nghe. Truyện tự viết cần ít nhất 6 đoạn; thiếu loại mà truyện không làm được thì không báo lỗi này. | ListeningInteractionGenerator, ParentStoryPackageProcessor, CreatorManualLearningService, CreatorManualListeningService |
| LISTENING_PROPOSAL_INVALID | Đề xuất luyện nghe chưa hợp lệ. | StoryReviewService.Listening |
| LISTENING_SENTENCE_NOT_BUILT | Yêu cầu chưa thực hiện được. Bạn vui lòng thử lại; nếu vẫn lỗi, hãy tải lại trang hoặc liên hệ quản trị viên. | ChildReadAloudService |
| LISTENING_STEPS_BEFORE_ANSWER | Yêu cầu chưa thực hiện được. Bạn vui lòng thử lại; nếu vẫn lỗi, hãy tải lại trang hoặc liên hệ quản trị viên. | ChildListeningService |
| LISTENING_TARGET_AGE_INVALID | Thông tin gửi lên chưa hợp lệ. Bạn kiểm tra lại rồi thử lại nhé. | LearningArtifactService |
| LISTENING_TYPE_NOT_IN_PLAN | Dạng bài luyện nghe này không có trong kế hoạch của truyện. | ListeningInteractionGenerator, StoryReviewService.Listening |
| Lộ trình này đã hoàn thành hoặc đã hủy nên không hủy được nữa. | Lộ trình này đã hoàn thành hoặc đã hủy nên không hủy được nữa. | ChildRoadmapEnrollmentService |
| Mã danh mục '…' đã tồn tại. | Mã danh mục '…' đã tồn tại. | ContentCategoryService |
| MEDIA_ALREADY_EXISTS_USE_REGENERATE | Truyện đã có hình ảnh và giọng đọc. Bạn dùng chức năng Tạo lại nhé. | MediaGenerationService.CreatorUploads |
| MEDIA_CONFIGURATION_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | MediaGenerationService.ParentPackages |
| MEDIA_CONTEXT_REQUIRED | Thiếu thiết lập tạo hình ảnh và giọng đọc. | MediaGenerationService, ParentAuthoringService |
| MEDIA_JOB_ACTIVE | Hình ảnh và giọng đọc đang được tạo. Bạn đợi xong rồi thử lại nhé. | CreatorManualMediaService, IManualAuthoringPolicy, MediaGenerationService.CreatorUploads, MediaGenerationService, ParentManualAuthoringPolicy, StoryReviewService |
| MEDIA_JOB_ALREADY_EXISTS | Hình ảnh và giọng đọc đang được tạo. | ParentAuthoringService, StoryReviewService |
| MEDIA_JOB_NOT_FAILED | Việc tạo hình ảnh và giọng đọc không bị lỗi nên không cần thử lại. | MediaGenerationService |
| MEDIA_JOB_RETRY_NOT_ALLOWED | Hiện chưa thể thử lại việc tạo hình ảnh và giọng đọc. | MediaGenerationService |
| MEDIA_MODE_ALREADY_SELECTED | Bạn đã chọn cách tạo hình ảnh cho truyện này rồi. | CreatorManualMediaService |
| MEDIA_NOT_IN_CURRENT_VERSION | Hình ảnh hoặc âm thanh này không thuộc phiên bản hiện tại của truyện. | MediaGenerationService.Replacements |
| MEDIA_OPERATION_ID_CONFLICT | Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | MediaGenerationService.CreatorUploads, MediaGenerationService.Replacements |
| MEDIA_PACKAGE_CONFIRMATION_REQUIRED | Bạn cần xác nhận hình ảnh và giọng đọc trước khi tiếp tục. | PublicStorySubmissionService, ParentAuthoringService |
| MEDIA_PACKAGE_INCOMPLETE | Hình ảnh hoặc giọng đọc của truyện chưa sẵn sàng. Bạn đợi xử lý xong rồi thử lại nhé. | MediaGenerationService, MediaGenerationService.ParentPackages, MediaGenerationService.Replacements, ParentAuthoringService, ParentStoryPackageService.Delivery |
| MEDIA_PACKAGE_NOT_AWAITING_CONFIRMATION | Hình ảnh và giọng đọc hiện không ở bước chờ xác nhận. | MediaGenerationService |
| MEDIA_PREPARATION_REQUIRED | Bạn cần chuẩn bị truyện trước khi tạo hình ảnh và giọng đọc. | MediaGenerationService.CreatorUploads |
| MEDIA_PREVIOUS_ASSET_UNAVAILABLE | Không tìm thấy hình ảnh hoặc âm thanh trước đó. | MediaGenerationService.Replacements |
| MEDIA_REGENERATION_NOT_ALLOWED | Hiện chưa thể tạo lại hình ảnh và giọng đọc. | MediaGenerationService.Replacements |
| MEDIA_REPLACEMENT_NOT_FAILED | Mục này không bị lỗi nên không cần thay. | MediaGenerationService.Replacements |
| MEDIA_REPLACEMENT_UNRESOLVED | Còn hình ảnh hoặc âm thanh bị lỗi chưa được thay. | MediaGenerationService.Replacements |
| MEDIA_SERVICE_NOT_CONFIGURED | Dịch vụ tạo hình ảnh và giọng đọc chưa được cấu hình. Bạn liên hệ quản trị viên nhé. | ParentAuthoringService |
| MEDIA_STORAGE_PATH_REQUIRED | Không lưu được tệp. Bạn thử lại nhé. | MediaGenerationService |
| MEDIA_TARGET_ALREADY_SELECTED | Mục này đã được chọn rồi. | MediaGenerationService.CreatorUploads |
| MODERATION_CHECKPOINT_MISSING | Thiếu kết quả kiểm duyệt. Bạn chạy kiểm tra lại nhé. | GrayZoneWorkflowService |
| MODERATION_CONTEXT_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | GrayZoneWorkflowService |
| MODERATION_NOT_CONFIGURED | Dịch vụ kiểm duyệt chưa được cấu hình. Bạn liên hệ quản trị viên nhé. | CreatorManualMediaService, GrayZoneContentCheckService, ParentAuthoringService |
| MODERATION_PROVIDER_NOT_REGISTERED | Dịch vụ kiểm duyệt chưa được cấu hình. Bạn liên hệ quản trị viên nhé. | ModerationRubricService |
| MODERATION_REVIEW_IN_PROGRESS | Nội dung đang được kiểm duyệt. Bạn đợi kết quả nhé. | GrayZoneWorkflowService |
| MODERATION_SOURCE_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | GrayZoneWorkflowService, ParentPackageModeration |
| MODERATION_SOURCE_LOCKED | Nội dung đang được kiểm duyệt nên tạm thời không sửa được. | GrayZoneContentCheckService, GrayZoneWorkflowService |
| Moderator chưa xác nhận danh sách người nhận giải. | Moderator chưa xác nhận danh sách người nhận giải. | EventRewardService |
| MODERATOR_REMOVAL_REQUIRED | Thao tác gỡ truyện cần kiểm duyệt viên thực hiện. | CreatorPublicationService |
| Mỗi Creator chỉ được nộp tối đa 1 truyện dự thi cho mỗi sự kiện. | Mỗi Creator chỉ được nộp tối đa 1 truyện dự thi cho mỗi sự kiện. | EventParticipationService |
| Mỗi tài khoản chỉ được nộp một truyện. | Mỗi tài khoản chỉ được nộp một truyện. | EventParticipationService.ParentSubmission |
| Mục đã có người nhận hoặc đã xử lý xong nên không thể rút. | Mục đã có người nhận hoặc đã xử lý xong nên không thể rút. | PublicStorySubmissionService, RoadmapTemplateService.Submission |
| Mục đã quá 2 giờ kể từ lúc nhận và sẽ được trả về hàng đợi. Vui lòng nhận lại. | Mục đã quá 2 giờ kể từ lúc nhận và sẽ được trả về hàng đợi. Vui lòng nhận lại. | ContentReportReviewService, ModerationQueueService, PublicStoryReviewService, PublicStoryReviewService.Decision, StoryRatingModerationService |
| Mục kiểm duyệt vừa thay đổi; hãy tải lại trước khi quyết định. | Mục kiểm duyệt vừa thay đổi; hãy tải lại trước khi quyết định. | PublicStoryReviewService.Decision |
| Mục này đã có người nhận hoặc đã xử lý xong. | Mục này đã có người nhận hoặc đã xử lý xong. | ModerationQueueService |
| Ngoại lệ này đã được xử lý. | Ngoại lệ này đã được xử lý. | PaymentReconciliationService |
| Ngoài thời gian bình chọn của hoạt động. | Ngoài thời gian bình chọn của hoạt động. | EventParticipationService.Activities, EventParticipationService |
| Ngoài thời gian đăng ký của hoạt động. | Ngoài thời gian đăng ký của hoạt động. | EventParticipationService.Activities |
| Ngoài thời gian đăng ký của nhánh tham gia (EV-08). | ✏️ Ngoài thời gian đăng ký của nhánh tham gia. | EventParticipationService |
| Ngoài thời gian nộp bài của hoạt động. | Ngoài thời gian nộp bài của hoạt động. | EventParticipationService.Activities |
| Ngoài thời gian nộp bài dự thi của Creator. | Ngoài thời gian nộp bài dự thi của Creator. | EventParticipationService |
| Ngoài thời gian Parent nộp bài dự thi. | Ngoài thời gian Parent nộp bài dự thi. | EventParticipationService.ParentSubmission |
| Ngoài thời gian thực hiện nhiệm vụ của sự kiện. | Ngoài thời gian thực hiện nhiệm vụ của sự kiện. | EventParticipationService |
| Nguồn preview đã thay đổi. | Nguồn preview đã thay đổi. | ManualAuthoringService.Imports |
| Người đang giữ suất giải không thể gửi khiếu nại. | Người đang giữ suất giải không thể gửi khiếu nại. | EventParticipationService |
| Nhà sáng tạo chưa nhập thông tin nhận tiền. | Nhà sáng tạo chưa nhập thông tin nhận tiền. | CreatorPayoutService |
| Nhà sáng tạo chưa xác thực email, chưa thể xử lý đơn. | Nhà sáng tạo chưa xác thực email, chưa thể xử lý đơn. | CreatorApplicationService |
| Nhà sáng tạo đang bị vô hiệu hoá; số dư được giữ đến khi tài khoản được kích hoạt lại. | Nhà sáng tạo đang bị vô hiệu hoá; số dư được giữ đến khi tài khoản được kích hoạt lại. | CreatorPayoutService |
| Nhà sáng tạo này không phải nhà sáng tạo đối tác. | Nhà sáng tạo này không phải nhà sáng tạo đối tác. | CreatorTierService |
| Nhiệm vụ … (…) cần … truyện phù hợp, hiện có …. Hãy bổ sung truyện đúng bộ lọc hoặc điều chỉnh chỉ tiêu trước khi mở hoạt động đọc (BR-TK03/04). | ✏️ Nhiệm vụ … (…) cần … truyện phù hợp, hiện có …. Hãy bổ sung truyện đúng bộ lọc hoặc điều chỉnh chỉ tiêu trước khi mở hoạt động đọc. | EventParentReadiness |
| OPEN_MODERATION_REQUEST | Truyện đang có một yêu cầu kiểm duyệt chưa xử lý xong. | CreatorPublicationService |
| Operation key đã được sử dụng cho Story hoặc base version khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | OutlineService |
| Operation key đã được sử dụng cho Story khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | OutlineService |
| OPERATION_ID_REUSED | Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ManualAuthoringService, ParentAuthoringService, ParentStoryPackageService |
| OperationId đã được dùng cho yêu cầu khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ManualAuthoringService |
| Outline đã duyệt và bàn giao; không thể chỉnh sửa trong Phase 2. | ✏️ Dàn ý đã duyệt và bàn giao nên không sửa được nữa. | OutlineService |
| OUTPUT_MODE_CONFLICT | Chế độ đầu ra đã chọn không khớp với truyện. | CreatorManualMediaService |
| OUTPUT_MODE_CONFLICT: learning job đã tồn tại cho version này. | ✏️ Phiên bản này đang được tạo phần học tập. Bạn đợi một lát nhé. | StableVersionArtifactHandoffService |
| OUTPUT_MODE_LOCKED: Story draft đã có generation job. | ✏️ Bản nháp này đang được tạo truyện. Bạn đợi một lát nhé. | AIStoryInputService |
| PACKAGE_ASSESSMENT_ACKNOWLEDGEMENT_REQUIRED | Bạn cần xác nhận đã đọc kết quả đánh giá trước khi tiếp tục. | ParentStoryPackageService.Delivery |
| PACKAGE_CHECK_NOT_PASSED | Gói truyện chưa qua bước kiểm tra. | ParentPackageModeration, ParentStoryPackageService |
| PACKAGE_CONFIRMATION_RECEIPT_INVALID | Xác nhận gói truyện không hợp lệ. Bạn tải lại trang rồi thử lại nhé. | StoryReviewService.Package |
| PACKAGE_CONFIRMATION_RECEIPT_MISSING | Gói truyện chưa được xác nhận. | StoryReviewService.Package |
| PACKAGE_CONTEXT_INVALID | Thiết lập gói truyện chưa hợp lệ. | ParentPackageContext |
| PACKAGE_IMMUTABLE | Gói truyện đã xác nhận nên không sửa được nữa. | MediaGenerationService.ParentPackages, ParentStoryPackageService |
| PACKAGE_JOB_ACTIVE | Hệ thống đang xử lý một yêu cầu trước đó. Bạn đợi một lát rồi thử lại nhé. | ParentStoryPackageService |
| PACKAGE_JOB_ALREADY_EXISTS | Gói truyện này đang được tạo. | ParentStoryPackageService |
| PACKAGE_LEARNING_INCOMPLETE | Học liệu của gói truyện chưa hoàn tất. | ParentStoryPackageService.Delivery |
| PACKAGE_LISTENING_MEDIA_INCOMPLETE | Âm thanh luyện nghe của gói truyện chưa hoàn tất. | ParentStoryPackageReader |
| PACKAGE_MANIFEST_INVALID | Dữ liệu gói truyện chưa hợp lệ. Bạn tạo lại gói nhé. | ParentStoryPackageReader |
| PACKAGE_MEDIA_UNAVAILABLE | Hình ảnh hoặc giọng đọc của truyện chưa sẵn sàng. Bạn đợi xử lý xong rồi thử lại nhé. | ParentStoryPackageReader |
| PACKAGE_NOT_READY | Gói truyện chưa sẵn sàng. | ParentStoryPackageService.Delivery |
| PACKAGE_OPERATION_KEY_CONFLICT | Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | StoryReviewService.Package |
| PACKAGE_RETRY_NOT_AVAILABLE | Gói truyện hiện không thể làm lại. | ParentStoryPackageService |
| PACKAGE_REVISION_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ParentStoryPackageService |
| PARENT_BATCH_NOT_READY:  | Một số truyện trong gói chưa sẵn sàng để gửi. | ParentStoryPackageService.Delivery |
| PARENT_CONTENT_FINALIZATION_REQUIRED | Bạn cần hoàn tất nội dung truyện trước khi tiếp tục. | ParentStoryPackageService |
| PARENT_CONTENT_REOPEN_REQUIRED | Bạn cần mở lại nội dung để chỉnh sửa trước. | ParentManualAuthoringPolicy |
| PARENT_MANUAL_USE_AUTHORING_API | Thao tác này không dùng ở màn hình hiện tại. Bạn tải lại trang để dùng đúng chức năng nhé. | GenerationStoryAccess, ParentStoryContext, OutlineService, StoryReviewService |
| PARENT_PACKAGE_NOT_FOUND | Không tìm thấy gói truyện. | LearningBatchAccess, MediaGenerationService.ParentPackages, ParentStoryPackageProcessor |
| PARENT_PACKAGE_SOURCE_CHANGED | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ParentPackageContext, ParentStoryPackageService, ParentStoryPackageService.Delivery |
| PARENT_STORY_CHILD_REQUIRED | Bạn cần chọn bé cho truyện này. | ParentStoryContext |
| PARENT_STORY_FINALIZED | Truyện đã hoàn tất nên không sửa được nữa. | LearningBatchAccess, MediaGenerationService, GrayZoneContentCheckService, GrayZoneWorkflowService, ParentManualAuthoringPolicy, ParentStoryPackageService |
| PARENT_USE_PACKAGE_API | Thao tác này không dùng ở màn hình hiện tại. Bạn tải lại trang để dùng đúng chức năng nhé. | ParentAuthoringService |
| Phải còn ít nhất một role duyệt bước này: …. | Phải còn ít nhất một role duyệt bước này: …. | RolePermissionAdminService |
| Phải giải quyết hết toàn bộ đơn khiếu nại trước khi chốt danh sách trao giải (BR-AP06). | ✏️ Phải giải quyết hết toàn bộ đơn khiếu nại trước khi chốt danh sách trao giải. | EventRewardService |
| Phiên bản này đang chờ duyệt. | Phiên bản này đang chờ duyệt. | PublicStorySubmissionService |
| Phiên bản nguồn đã thay đổi. | Phiên bản nguồn đã thay đổi. | ManualAuthoringService |
| Phiên đọc này đã kết thúc. | Phiên đọc này đã kết thúc. | ChildReadingService |
| Phiếu bình chọn này đã bị loại do vi phạm và không thể chỉnh sửa. | Phiếu bình chọn này đã bị loại do vi phạm và không thể chỉnh sửa. | EventParticipationService.Activities, EventParticipationService |
| PREPARATION_NOT_READY | Truyện chưa chuẩn bị xong. Bạn đợi một lát nhé. | ParentAuthoringService |
| Preview đã được xác nhận. | Preview đã được xác nhận. | ManualAuthoringService.Imports |
| PUBLISHED_VERSION_REQUIRED | Truyện cần có bản đã xuất bản cho thao tác này. | CreatorPublicationService |
| READABILITY_POLICY_CHANGED | Tiêu chí độ dễ đọc vừa thay đổi. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService.Repair, StoryReviewService |
| REMOVAL_REQUEST_PENDING | Truyện đang có yêu cầu gỡ chờ xử lý. | PublicStorySubmissionService |
| Report này đã được xử lý. | Report này đã được xử lý. | ContentReportReviewService |
| Retry key đã được sử dụng cho Story hoặc outline version khác. | ✏️ Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService |
| RETRY_KEY_CONFLICT | Yêu cầu này đã được gửi trước đó với nội dung khác. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService.Repair |
| REVISION_NOT_REQUIRED | Truyện không cần chỉnh sửa thêm. | CreatorPublicationService |
| RUBRIC_ACTIVE_REQUIRED | Cần có một bộ tiêu chí kiểm duyệt đang dùng. | ModerationRubricService |
| RUBRIC_CONTENT_INVALID | Nội dung bộ tiêu chí chưa hợp lệ. | ModerationRubricService |
| RUBRIC_IMMUTABLE | Bộ tiêu chí đã dùng không thể sửa. Bạn hãy tạo phiên bản mới. | ModerationRubricService |
| RUBRIC_REVISION_STALE | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ModerationRubricService |
| RUBRIC_VERSION_CONFLICT | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | UnitOfWork |
| RUBRIC_VERSION_EXISTS | Phiên bản bộ tiêu chí này đã tồn tại. | ModerationRubricService |
| SAFETY_MODERATION_REQUIRED | Nội dung cần được kiểm duyệt an toàn trước khi tiếp tục. | GrayZoneGate, PublicStorySubmissionService, ParentStoryPackageService |
| SAFETY_POLICY_REQUIRED | Chưa có chính sách an toàn cho thao tác này. Bạn liên hệ quản trị viên nhé. | GrayZoneContentCheckService, ParentPackageContext |
| SAVED_VERSION_REQUIRED | Bạn cần lưu truyện trước khi thực hiện thao tác này. | ParentAuthoringService, ParentStoryPackageService, StoryReviewService |
| Số dư … đ chưa đạt mức chi tối thiểu … đ. | Số dư … đ chưa đạt mức chi tối thiểu … đ. | CreatorPayoutService |
| Số dư đã về 0; không ghi thêm lần chi. | Số dư đã về 0; không ghi thêm lần chi. | CreatorPayoutService |
| Số tiền chi phải bằng đúng số dư hiện tại (… đ). | Số tiền chi phải bằng đúng số dư hiện tại (… đ). | CreatorPayoutService |
| STALE_BASE_VERSION | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService.Handoff, ExistingStoryService |
| STALE_JOB_RESULT | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | MediaGenerationService.CreatorUploadTasks, MediaGenerationService.ParentPackages, GrayZoneContentCheckService, ParentStoryPackageProcessor |
| STALE_LEARNING_BATCH | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | LearningBatchProcessor |
| STALE_LEARNING_CONTEXT | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | LearningBatchProcessor |
| STALE_LEARNING_JOB | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | LearningBatchProcessor, LearningBatchService |
| STALE_LEARNING_SOURCE | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | LearningBatchAccess, LearningBatchProcessor, LearningBatchService |
| STALE_MEDIA_PACKAGE | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | MediaGenerationService.CreatorUploads, MediaGenerationService, MediaGenerationService.Replacements |
| STALE_MEDIA_RESULT | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | MediaGenerationService.ParentPackages |
| STALE_MODERATION_ITEM | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | GrayZoneWorkflowService |
| STALE_PROPOSAL_VERSION | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ProposalService, StoryReviewService.Listening |
| STALE_PUBLISHED_VERSION | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | CreatorPublicationService |
| STALE_REMOVAL_DECISION | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | CreatorPublicationService |
| STALE_REPAIR_SOURCE | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | ContentGenerationService |
| STALE_STORY_VERSION | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | CreatorPublicationGuard, CreatorManualMediaService, CreatorPublicationService, StoryReviewService, StoryReviewService.Listening |
| Story draft đang có một yêu cầu input hoạt động hoặc đang chờ Generate Outline. | ✏️ Bản nháp đang có yêu cầu khác hoặc đang chờ tạo dàn ý. Bạn đợi một lát nhé. | AIStoryInputService |
| Story đang có content generation job hoạt động. | ✏️ Truyện đang được viết nội dung. Bạn đợi một lát nhé. | ContentGenerationService |
| Story không có Accepted Input Snapshot hợp lệ. | ✏️ Truyện chưa có thông tin đầu vào hợp lệ để tạo dàn ý. | OutlineService |
| Story không có content generation thất bại hợp lệ để retry. | ✏️ Truyện không có lần viết nội dung lỗi nào để thử lại. | ContentGenerationService |
| Story không có initial outline generation thất bại để retry. | ✏️ Truyện không có lần tạo dàn ý lỗi nào để thử lại. | OutlineService |
| Story không có outline hiện hành đã được duyệt để retry sinh nội dung. | ✏️ Truyện chưa có dàn ý đã duyệt để thử lại việc viết nội dung. | ContentGenerationService |
| Story không ở trạng thái outline_review. | ✏️ Truyện không ở bước duyệt dàn ý. | OutlineService |
| STORY_CONTENT_REQUIRED | Truyện chưa có nội dung. | WishCardAiMatchService |
| STORY_NOT_PUBLISHED | Truyện chưa được xuất bản. | CreatorPublicationService |
| STORY_NOT_READY | Truyện chưa sẵn sàng cho thao tác này. | WishCardAiMatchService |
| STORY_NOT_READY_FOR_REVIEW | Truyện chưa sẵn sàng để duyệt. | StoryReviewService |
| STORY_STATUS_INVALID:… | Trạng thái hiện tại của truyện không cho phép thao tác này. | StableVersionArtifactHandoffService |
| StoryVersion không còn là current version. | ✏️ Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | OutlineService |
| StoryVersion này đã được approve bằng một approval key khác. | ✏️ Phiên bản truyện này đã được duyệt trước đó. Bạn tải lại trang nhé. | OutlineService |
| SUBMITTED_VERSION_IMMUTABLE_CREATE_REVISION | Bản đã gửi duyệt không thể sửa. Bạn hãy tạo bản chỉnh sửa mới. | CreatorPublicationGuard |
| Sự kiện chưa bật hoạt động bình chọn. | Sự kiện chưa bật hoạt động bình chọn. | EventParticipationService.Activities |
| Sự kiện chưa có phiên bản thể lệ hoạt động. | Sự kiện chưa có phiên bản thể lệ hoạt động. | EventParticipationService.Activities, EventParticipationService |
| Sự kiện chưa có thể lệ đang hoạt động. | Sự kiện chưa có thể lệ đang hoạt động. | EventParentReadiness |
| Sự kiện chưa mở đăng ký. | Sự kiện chưa mở đăng ký. | EventParticipationService |
| Sự kiện chưa mở hoặc đã hết thời gian sáng tác. | Sự kiện chưa mở hoặc đã hết thời gian sáng tác. | TokenQuotaService.Events |
| Sự kiện chưa ở trạng thái cho phép thực hiện thao tác này. | Sự kiện chưa ở trạng thái cho phép thực hiện thao tác này. | EventExecution |
| Sự kiện đã đạt giới hạn đăng ký gia đình. | Sự kiện đã đạt giới hạn đăng ký gia đình. | EventParticipationService |
| Sự kiện đã đóng, không thể xử lý khiếu nại. | Sự kiện đã đóng, không thể xử lý khiếu nại. | EventParticipationService |
| Sự kiện đã kết thúc nên không thể đổi Moderator phụ trách. | Sự kiện đã kết thúc nên không thể đổi Moderator phụ trách. | EventManagementService.Moderators |
| Sự kiện hiện không mở bình chọn. | Sự kiện hiện không mở bình chọn. | EventParticipationService.Activities, EventParticipationService |
| Sự kiện hiện không mở hoạt động này. | Sự kiện hiện không mở hoạt động này. | EventParticipationService.ParentSubmission |
| Sự kiện hiện không mở nộp bài. | Sự kiện hiện không mở nộp bài. | EventParticipationService.Activities |
| Sự kiện hoặc đăng ký không còn hoạt động. | Sự kiện hoặc đăng ký không còn hoạt động. | EventParticipationService |
| Sự kiện không nhận bài dự thi từ Parent. | Sự kiện không nhận bài dự thi từ Parent. | EventParticipationService.ParentSubmission |
| Sự kiện này không bật hoạt động bình chọn. | Sự kiện này không bật hoạt động bình chọn. | EventParticipationService.Activities |
| Sự kiện này không chấm điểm theo tiêu chí. | Sự kiện này không chấm điểm theo tiêu chí. | EventRewardService |
| Sự kiện xét thưởng theo nhiệm vụ và không có bảng xếp hạng. | Sự kiện xét thưởng theo nhiệm vụ và không có bảng xếp hạng. | EventParticipationService |
| Tài khoản không ở trạng thái chờ duyệt. | Tài khoản không ở trạng thái chờ duyệt. | CreatorApplicationService |
| Tài khoản này đã bị vô hiệu hóa. | Tài khoản này đã bị vô hiệu hóa. | StaffAccountService |
| Tài khoản này đã được kích hoạt hoặc không còn ở trạng thái chờ kích hoạt. | Tài khoản này đã được kích hoạt hoặc không còn ở trạng thái chờ kích hoạt. | StaffAccountService |
| Tài khoản này đã được kích hoạt; hãy dùng vô hiệu hóa thay vì hủy lời mời. | Tài khoản này đã được kích hoạt; hãy dùng vô hiệu hóa thay vì hủy lời mời. | StaffAccountService |
| Tài khoản nhà sáng tạo này đã bị vô hiệu hoá. | Tài khoản nhà sáng tạo này đã bị vô hiệu hoá. | CreatorAccountService |
| Tài khoản nộp đơn không còn tồn tại. | Tài khoản nộp đơn không còn tồn tại. | CreatorApplicationService |
| Tài khoản phụ huynh này đã bị khóa. | Tài khoản phụ huynh này đã bị khóa. | ParentAccountService |
| Tài khoản phụ huynh này không bị khóa. | Tài khoản phụ huynh này không bị khóa. | ParentAccountService |
| Thông tin nhận giải không đúng định dạng. | Thông tin nhận giải không đúng định dạng. | EventRewardService |
| Thu nhập đã được chốt đến hết hôm nay. Lần chốt sau bắt đầu từ ngày mai. | Thu nhập đã được chốt đến hết hôm nay. Lần chốt sau bắt đầu từ ngày mai. | CreatorPayoutService |
| Truyện chưa xuất bản trên nền tảng cho bé đọc. | Truyện chưa xuất bản trên nền tảng cho bé đọc. | EventParticipationService.Activities |
| Truyện đang có yêu cầu duyệt chưa xong. | Truyện đang có yêu cầu duyệt chưa xong. | PublicStorySubmissionService |
| Truyện đang phục vụ sự kiện chưa kết thúc; không thể gửi yêu cầu gỡ lúc này. | Truyện đang phục vụ sự kiện chưa kết thúc; không thể gửi yêu cầu gỡ lúc này. | EventIntegrationHooks |
| Truyện này đã đọc xong, đã bỏ qua hoặc đã gỡ nên không gỡ được nữa. | Truyện này đã đọc xong, đã bỏ qua hoặc đã gỡ nên không gỡ được nữa. | ChildRoadmapService.Manage |
| Truyện này đã được nộp trong sự kiện. | Truyện này đã được nộp trong sự kiện. | EventParticipationService.Activities |
| WISH_ALREADY_HANDLED | Điều ước này đã được xử lý rồi. | AIStoryInputService, ChildRoadmapService.Wish |
| WISH_CARD_MAPPING_STALE | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | WishCardAiMatchService |
| WISH_CARD_SOURCE_STALE | Dữ liệu vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé. | WishCardAiMatchService |
| WISH_GENERATION_LINK_CONFLICT | Điều ước này đã gắn với một truyện khác. | AIStoryInputService.Wishes, ParentStoryWishService |
| WISH_GENERATION_NOT_STARTED | Truyện cho điều ước này chưa được bắt đầu tạo. | ParentStoryWishService |
| Yêu cầu đã sử dụng hết số lần kiểm tra input. | Yêu cầu đã sử dụng hết số lần kiểm tra input. | AIStoryInputService |
| Yêu cầu hiện tại không thể retry input guardrail. | Yêu cầu hiện tại không thể retry input guardrail. | AIStoryInputService |

## Thông báo thao tác (không phải lỗi)

Cập nhật: 15/12/2026. Các câu này do controller trả thẳng, không qua `UserFacingMessages.Translate`; mới thêm ở Web.

| Câu Backend trả về | Người dùng thấy |
|---|---|
| Input đã được chấp nhận và đang chờ bàn giao Generate Outline. | Ý tưởng đã được chấp nhận. AI đang chuẩn bị viết dàn ý. |
| Input bị chặn bởi Safety Policy. | Ý tưởng chưa phù hợp với quy tắc an toàn. |
| Không thể hoàn tất kiểm tra input. | Không thể hoàn tất kiểm tra ý tưởng. |
| Input đang được kiểm tra. | Ý tưởng đang được kiểm tra. |
| Đã tạo phiên bản outline chỉnh sửa mới. | Đã lưu bản dàn ý mới. |
| Đã ghi nhận yêu cầu regenerate outline. | Đã nhận yêu cầu viết lại dàn ý. |
| Đã ghi nhận yêu cầu retry initial outline. | Đã nhận yêu cầu thử viết lại dàn ý. |
| Outline đã được duyệt và đang chờ Phase 3. | Đã duyệt dàn ý. AI đang chuẩn bị viết truyện. |
| Outline đã bị từ chối. | Đã từ chối dàn ý. |
| Tạo learning artifacts thành công. | Đã tạo học liệu. |
| Story đã được cập nhật. | Đã cập nhật truyện. |
| Story review đã hoàn tất. | Đã duyệt xong nội dung truyện. |
| Vocabulary review đã hoàn tất. | Đã duyệt xong từ vựng. |
| Quiz review đã hoàn tất. | Đã duyệt xong câu đố. |
| Story đã đủ điều kiện auto-publish và được chuyển sang trạng thái Approved. | Truyện đủ điều kiện duyệt tự động và đã được duyệt. |
| Story giữ nguyên trạng thái ContentReview để review thủ công. | Truyện cần được duyệt thủ công. |
| Story đã được phê duyệt. | Truyện đã được duyệt. |
| Đã xác nhận nội dung và xếp hàng tạo media. Truyện chưa được duyệt công khai. | Đã xác nhận nội dung và đang chờ tạo tranh, giọng đọc. Truyện chưa được duyệt công khai. |
| Đã xác nhận gói nội dung và xếp hàng media; chưa phát hành hoặc giao cho trẻ. | Đã xác nhận nội dung và đang chờ tạo tranh, giọng đọc. Truyện chưa được phát hành hoặc giao cho bé. |
| Đã đưa tác vụ media vào hàng đợi xử lý lại. | Đã nhận yêu cầu tạo lại tranh và giọng đọc. |
| Tổng hợp Business Report thành công. | Đã tổng hợp báo cáo kinh doanh. |
| Publish Business Report thành công. | Đã công bố báo cáo kinh doanh. |
| Tạo Content Category thành công. | Đã tạo thể loại. |
| Cập nhật Content Category thành công. | Đã cập nhật thể loại. |
| Xoá Content Category thành công. | Đã xoá thể loại. |
| Tạo Learning Profile thành công. | Đã tạo hồ sơ học tập. |
| Lưu Learning Profile thành công. | Đã lưu hồ sơ học tập. |
| Xoá Learning Profile thành công. | Đã xoá hồ sơ học tập. |
| Tạo Safety Policy thành công. | Đã tạo cài đặt an toàn. |
| Lưu Safety Policy thành công. | Đã lưu cài đặt an toàn. |
| Xoá Safety Policy thành công. | Đã xoá cài đặt an toàn. |
