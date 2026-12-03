# Chức năng theo vai trò — đã làm / chưa làm

Cập nhật: 14/11/2026 — đối chiếu Backend `4fb6afa`, Frontend `2065533`. Bản tổng hợp BE/FE: [TASK.md](../TASK.md). Các trạng thái cũ bên dưới là lịch sử triển khai, không phải kết quả kiểm thử lại ngày 14/11. Kiểm tra lại chiều 14/11: code BE/FE không đổi (FE `99c4c1a` chỉ sửa tài liệu), audit cho cùng kết quả.

### Đối chiếu code ngày 14/11

- [x] QR EasyLogin: BE trả lại secret đang hoạt động nếu giải mã được bản bảo vệ; FE `AccessTab.tsx` đọc `cred.secret`, hiện lại mã và tải PNG (`qrImage.ts`). Đã có luồng bé quét QR trên web; chưa thử camera thiết bị thật trong lần rà soát này.
- [x] BE có đánh giá truyện Creator (1–5 sao, nhận xét, báo cáo; Moderator duyệt/ẩn).
- [x] FE đã nối 8 endpoint đánh giá (21/11): phụ huynh xem/viết/sửa/xoá/báo cáo ở Thư viện; Creator xem ở Truyện của tôi; Moderator duyệt Giữ/Ẩn ở trang "Đánh giá truyện". Chưa chụp màn hình kiểm tra (môi trường local tắt).
- [x] F-05 giữ/hoàn lượt AI: BE `ca9204d` (17/11) giữ lượt khi gửi yêu cầu, trừ khi AI sinh xong, trả khi lỗi/bị chặn/từ chối dàn ý; thử lại job lỗi giữ lại 1 lượt (409 khi hết). FE không cần đổi API.
- Audit mới: **373 endpoint, 347 CONNECTED_SOURCE, 2 webhook/alias, 24 MISSING hoặc SERVICE_ONLY; frontendOnly = 0**. Chạy `node scripts/audit-core-api.mjs`; chi tiết tại `src/out/core-api-audit.json`. 24 mục gồm 8 API đánh giá mới và 16 mục cần phân loại tiếp (hàm bọc, service dư, route cũ hoặc luồng duyệt chưa nối). Số liệu 364 endpoint bên dưới là lịch sử, đã được thay thế bởi kết quả này.
- Chỉ xác minh bằng đọc code và audit tĩnh; chưa build/test/E2E hoặc xác nhận lại các lỗi runtime trước đây.

Căn cứ:

- **Tài liệu 6 (ưu tiên)**: `SEP420_R2_BM04_Commitment` — bản cam kết sau Review 2, gồm 22 chức năng bắt buộc F-01 → F-22. Đây là phạm vi chấm ở Defense 1.1 và Viva; sau Review 2 phạm vi không đổi.
- Tài liệu Luồng 1–5 (link trong `CLAUDE.md` ở thư mục gốc dự án).
- Code ngày 12/11: Backend `main` = `origin/main` (commit cac1271, gồm PR #134 fix media bé, #135 quyền lợi / cài đặt gói, #138 thống kê Moderator và Creator). Frontend `src/docs/core-api-coverage.json` (364 endpoint): 342 đã nối, 12 có hàm nhưng không màn nào gọi (SERVICE_ONLY), 8 MISSING, 1 webhook SePay (server-to-server), 1 alias. Đối chiếu từng dòng (mục 7): 3 nhóm endpoint FE còn thiếu (`reading-slots` F-03, `POST admin/plans` và `GET/PUT admin/settings` F-17) **đã gắn xong 12/11**; audit chạy lại: 346/364 đã nối.

Ký hiệu:

- `[x]` đã làm, chạy được cả Backend và Frontend.
- `[ ]` **Một phần** — có một phần, ghi rõ còn thiếu gì và thiếu ở đâu (BE / FE).
- `[ ]` chưa làm.

---

## Tổng quan 22 chức năng bắt buộc (tài liệu 6)

| ID | Chức năng | Vai trò | Phụ trách | Trạng thái |
| :-: | :-- | :-- | :-- | :-- |
| F-01 | Hồ sơ bé, Learning Profile, Safety Policy | Phụ huynh | Duy | Đã làm |
| F-02 | Bé vào app (QR, giao máy) và cổng phụ huynh | Phụ huynh, Bé | Duy | Đã làm |
| F-03 | Gói dịch vụ và thanh toán QR SePay | Phụ huynh, Creator | Tuấn | **Đã làm** — phụ huynh và Gói Creator (BE + FE) xong; BE chặn quyền lợi theo gói; FE có banner + popup chọn bé được đọc khi vượt số chỗ (`reading-slots`, 12/11) |
| F-04 | Xác nhận thanh toán, hết hạn | SePay, Hệ thống, Admin | Tuấn | Đã làm |
| F-05 | Lượt tạo truyện AI: kiểm tra, trừ, lịch sử | Phụ huynh, Creator | Tuấn | **Một phần** — xem lượt, lịch sử và lượt Creator (BE + FE) xong; còn giữ/hoàn lượt AI, miễn phí tạo lại (BE). **Chờ Backend** (ghi chú 12/11): FE chưa cần làm thêm cho tới khi BE có API giữ/hoàn lượt |
| F-06 | Tạo truyện bằng AI và duyệt nội dung | Phụ huynh, Creator | Minh | Đã làm |
| F-07 | Tự viết và nhập truyện có sẵn | Phụ huynh, Creator | Minh | Đã làm |
| F-08 | Điều ước của bé và phụ huynh đáp lại | Bé, Phụ huynh | Minh | Đã làm |
| F-09 | Tranh, giọng đọc và xác nhận gói media | Phụ huynh, Creator | Minh | Đã làm |
| F-10 | Gửi truyện công khai và kiểm duyệt | Phụ huynh, Creator, Moderator | Minh | Đã làm |
| F-11 | Cấu hình kiểm duyệt: tiêu chí, thẻ ước, hướng dẫn sáng tác | Moderator | Duy | Đã làm |
| F-12 | Lộ trình đọc và thư viện lộ trình mẫu | Phụ huynh, Moderator, Bé | Duy | Đã làm |
| F-13 | Phiên đọc: TTS, tương tác khi nghe, luyện đọc to | Bé | Duy | Đã làm |
| F-14 | Quiz, EXP, huy hiệu, cây tri thức, sổ tay | Bé | Duy | Đã làm |
| F-15 | Thống kê doanh thu | Admin | Tuấn | Đã làm |
| F-16 | Báo cáo tài khoản người dùng | Admin | Tuấn | Đã làm |
| F-17 | Quản lý gói dịch vụ | Admin | Tuấn | **Đã làm** — sửa / bật tắt gói; tạo gói mới và cài đặt gói (quỹ Creator, hạn mức Creator/đối tác, gói Miễn phí, thời gian đọc tối thiểu, lượt dùng thử) xong BE + FE (12/11) |
| F-18 | Đối soát thanh toán – lượt | Admin | Khánh | Đã làm |
| F-19 | Thống kê hàng đợi kiểm duyệt và SLA | Moderator | Khánh | Đã làm |
| F-20 | Doanh thu của Creator | Creator | Tuấn | Đã làm |
| F-21 | Thống kê lượt đọc của Creator | Creator | Tuấn | Đã làm |
| F-22 | Thống kê nội dung của Creator | Creator | Khánh | Đã làm |

**Đã làm 21/22 · Một phần 1/22 · Chưa làm 0/22** (cập nhật 12/11). F-19 (trang "Thống kê" của Moderator) và F-22 (tab "Nội dung" trong Thống kê Creator) xong BE + FE. F-03 (chọn bé được đọc) và F-17 (tạo gói, cài đặt gói) xong FE ngày 12/11. Một phần: F-05 (còn giữ/hoàn lượt AI, miễn phí tạo lại — **chờ Backend**). Thống kê F-15, F-16, F-19 → F-22 đã nối đủ BE và FE; gói Creator đã có màn mua và xem lượt. Phần còn thiếu dồn ở **lượt AI** (BE).

---

## 1. Phụ huynh

### Tài khoản (F-01, Luồng 1a)

- [x] Đăng ký, xác thực email, đăng nhập, quên / đổi mật khẩu, đổi email, quản lý phiên đăng nhập, xoá tài khoản (xem trước dữ liệu sẽ mất). Auth 20/20 endpoint đã nối.
- [x] Lịch sử hoạt động của tài khoản, hiện tiếng Việt cho mọi mã hành động ([auditLabels.ts](src/app/lib/auditLabels.ts)).
- [x] Phiên đăng nhập chia trang (17/11): 5 phiên mỗi trang, số phiên ở tiêu đề, đăng xuất từng phiên / tất cả; dùng chung cho mọi vai trò.

### Hồ sơ bé (F-01)

- [x] Tạo hồ sơ Draft (tên, ảnh đại diện, nhóm tuổi 6–8 / 9–10, tiếng Việt), sửa hồ sơ.
- [x] Learning Profile: mức đọc 1–5, chế độ đọc, mục tiêu đọc hiểu, chủ đề yêu thích / cần chú ý.
- [x] Safety Policy: chủ đề Cho phép / Chặn, chế độ duyệt, độ dài truyện, cổng phụ huynh, điều ước, tương tác khi nghe, trả lời bằng giọng nói (kèm đồng ý mục e), ngưỡng an toàn / độ dễ đọc khi tự duyệt, mức đọc hiểu mục tiêu; đồng ý điều khoản đúng phiên bản.
- [x] Kích hoạt, tạm dừng, tiếp tục, lưu trữ, khôi phục; lịch sử hoạt động của từng bé.
- [x] Đồng ý của phụ huynh khi tạo bé hiện bằng popup (27/11, [CreateChildWizard.tsx](src/app/features/children/CreateChildWizard.tsx)): bỏ khối đồng ý khỏi bước "An toàn" (đổi tên từ "An toàn và đồng ý"); bước Xác nhận bấm "Tạo hồ sơ" mở popup `ConsentBlock` với "Lưu bản nháp" / "Tạo và kích hoạt" (khoá tới khi tick), đóng popup thì chưa tạo gì. Mobile làm giống ("Lưu nháp" / "Kích hoạt"). Smoke `CreateChildConsentPopup`.
- [x] Nút xoá hồ sơ học tập và cài đặt an toàn của bé (`DELETE /LearningProfile/{id}`, `DELETE /SafetyPolicy/{id}`), có popup xác nhận; nút xoá cài đặt an toàn bị khoá khi hồ sơ bé đang Active.

### Cho bé vào app (F-02)

- [x] Tạo / tạo lại / thu hồi mã EasyLogin (QR).
- [x] Giao máy cho bé ("Vào trang bé") và giao máy kèm truyện ("Cho bé đọc ngay").
- [x] Cổng phụ huynh khi bé muốn thoát (nhập lại email + mật khẩu); tải lại trang vẫn ở chế độ của bé.

### Gói dịch vụ và lượt AI (F-03, F-04, F-05)

Backend đợt 1 của Tuấn (10/11, PR #127, hướng dẫn `docs/PARENT_PLANS_PAYMENT_API_GUIDE.md` trong repo Backend) + Frontend 10/11.

- [x] **Mua gói** ([PaymentSection.tsx](src/app/features/account/PaymentSection.tsx), trang "Nâng cấp gói"): Gói Đọc 49.000 đ, Gói Sáng tạo 99.000 đ (4 lượt AI mỗi chu kỳ), Add-on 29.000 đ (+2 lượt, khoá kèm lý do khi chưa có gói). Nút đổi theo gói đang dùng: Đăng ký / Gia hạn / Nâng cấp / Chuyển gói / Mua thêm lượt, hỏi xác nhận kèm hệ quả (ngày bắt đầu, lượt giữ hay mất).
- [x] **Thanh toán QR**: popup hiện mã QR, số tiền, nội dung chuyển khoản (nút chép), đếm ngược 15 phút; báo "Thanh toán thành công" ngay khi nhận `PaymentConfirmed` qua SignalR `/hubs/notifications` (29/11), dự phòng hỏi lại mỗi 30 giây. QR không tải được thì báo rõ thay vì hiện hình mặc định.
- [x] **Gói của bạn và lượt còn lại** (`GET /TokenQuota/me`): tên gói, ngày hết hạn, gói đã gia hạn sẵn, tổng lượt AI tách theo gói tháng / Add-on / dùng thử / lượt khác.
- [x] **Lịch sử giao dịch** (`GET /Payment/transactions/me`, phân trang): trạng thái, ngày trả; giao dịch chờ còn hạn có nút "Tiếp tục thanh toán"; sai số tiền ghi "Đang chờ quản trị viên xử lý".
- [x] **Chu kỳ 1 tháng, gia hạn sớm nối tiếp, nâng Gói Đọc → Sáng tạo có hiệu lực ngay, nhắc gia hạn 3 ngày trước khi hết, hết hạn về Miễn phí** (BE `SubscriptionCycleWorker`). Thông báo "Thanh toán thành công" và "Gói sắp hết hạn" mở thẳng trang Nâng cấp gói.
- [x] Studio hết lượt: báo "Bạn đã hết lượt tạo truyện AI" kèm nút "Nâng cấp gói"; nhãn "Còn N lượt AI".
- [x] **Quyền lợi theo gói** (F-03): Free chỉ 1 hồ sơ bé, 3 truyện mới của thư viện công khai mỗi tuần, không sao chép lộ trình mẫu; Gói Đọc / Sáng tạo tối đa 4 hồ sơ bé. BE đã chặn (`PlanBenefitService`, `main` cac1271). FE (12/11): khi số hồ sơ Active vượt số chỗ, trang Hồ sơ bé hiện banner vàng + nút "Chọn bé được đọc" mở popup ([ReadingSlotsDialog.tsx](src/app/features/children/ReadingSlotsDialog.tsx)): tích chọn tối đa N bé, khoá khi chưa tới lần đổi tiếp (1 lần/tuần, hiện giờ đổi lại), Lưu chỉ hiện khi đổi, xác nhận trước khi lưu; bé chỉ xem có nhãn "Chỉ xem" kèm khoá (`GET/PUT /ChildProfile/reading-slots`).
- [ ] Cảnh báo khi xoá tài khoản còn gói đang chạy — BE chưa có.

### Tạo truyện (F-06, F-07, F-08, F-09)

- [x] Tạo truyện bằng AI (Studio): ý tưởng → dàn ý (sửa, viết lại, duyệt, từ chối) → nội dung, từ vựng, quiz, tương tác khi nghe (duyệt từng phần, sửa tay, nhờ AI sửa đoạn) → tranh và giọng đọc (tạo lại từng tranh / đoạn, thử lại) → xác nhận gói media → Ready.
- [x] Nhập truyện tự viết từ tệp / dán văn bản có bước xác nhận (popup xem trước → `POST /parent/stories/{id}/imports/confirm`); tranh / âm thanh của gói học liệu tải qua `GET /parent/stories/{id}/packages/{pid}/assets/{aid}`.
- [x] Truyện có sẵn của phụ huynh: nhớ truyện đang đánh giá trong tab, mở lại thì lấy đánh giá đã lưu (`GET /stories/{id}/existing/evaluation`), nút "Đánh giá lại", nút "Lưu trữ" có popup lý do (`POST /stories/{id}/existing/archive`) ([ImportStoryPanel.tsx](src/app/features/studio/ImportStoryPanel.tsx)).
- [x] Tự viết truyện: soạn, nhập từ tệp, dán văn bản, lưu nhiều phiên bản, trợ lý AI gợi ý, kiểm tra nội dung, xác nhận nội dung, chuẩn bị media, xác nhận cho gia đình.
- [x] Ảnh bìa truyện; Truyện của tôi theo kệ (Đã xong / Chờ bạn duyệt / Đang soạn).
- [x] **Tuổi của truyện theo `targetAge`** (01/12, `storyAgeLabel` trong [storyView.ts](src/app/lib/storyView.ts)): thẻ truyện, "Truyện nổi bật", hộp/khung chi tiết ở Thư viện (phụ huynh, Creator), Truyện đã tạo và Truyện của tôi (Creator) hiện tuổi cụ thể ("7 tuổi"); truyện không có tuổi cụ thể thì không hiện tuổi (bỏ nhãn nhóm "6–8 tuổi"). Chip lọc theo nhóm tuổi giữ nguyên. Cần BE có migration `AddStoryTargetAge`.
- [x] **Xem trước truyện thành trang** (01/12, [StoryPreviewDialog.tsx](src/app/features/library/StoryPreviewDialog.tsx)): bỏ popup, trang thay cho nội dung màn, nút "Quay lại" giữ truyện đang chọn; hai cột (tranh lấp đầy chiều cao bên trái, chữ + thẻ tương tác cuộn riêng bên phải), ≤ 900px xếp dọc. Áp dụng cả 4 màn: Thư viện, Truyện đã tạo (phụ huynh), Thư viện Creator, Truyện của tôi (Creator). Đã chụp Playwright 1440/1024/768/390 và theme tối.
- [x] Điều ước của bé: xem điều ước và gợi ý truyện có sẵn, dùng truyện có sẵn, tạo truyện mới bằng AI (xem tiến độ, mở trong Studio), từ chối.
- [x] **Nhập truyện có sẵn** (Luồng 3b, [ImportStoryPanel.tsx](src/app/features/studio/ImportStoryPanel.tsx)): trong Viết bằng AI chọn "Nhập truyện có sẵn" → dán văn bản hoặc tải .txt/.docx → AI đánh giá (Phù hợp / Nên chỉnh lại / Chưa phù hợp, điểm an toàn, số chữ, độ dễ đọc, các vấn đề) → Tiếp tục, Nhờ AI chỉnh, Tự sửa hoặc Giữ nguyên (ghi lý do) → Studio mở truyện, tạo học liệu và đi tiếp các bước duyệt, tranh, giọng đọc. Chưa dùng: xem lại đánh giá đã lưu (`GET .../existing/evaluation`), lưu trữ (đã chốt bỏ).
- [x] **Giao cho nhiều bé (gói riêng từng bé)** ([FamilyPackages.tsx](src/app/features/authoring/FamilyPackages.tsx), bước 2 của Tự viết, nút "Giao cho nhiều bé"): chọn bé và thành phần gói (từ vựng, câu đố, tương tác khi nghe, tranh, giọng đọc) → chốt nội dung → Backend kiểm tra theo hồ sơ từng bé → Tạo học liệu → Xem trước (nội dung, tranh / giọng đọc tải kèm token, từ vựng, câu đố có đáp án) → Chốt gói → Giao nhiều bé một lần; thu hồi riêng từng bé; Thử lại phần lỗi; Đổi thành phần (bản gói mới); Mở lại để sửa nội dung. Đã thử thật với 2 bé (truyện #920). Truyện đã có gói thì không trộn với cách giao một bé.
- [x] **Cảnh báo AI khi chốt gói** (17/11, BE `efef12e`): gói có cảnh báo (vùng xám hoặc AI chấm tạm lỗi, `check.requiresParentAcknowledgement`) hiện cảnh báo vàng kèm câu trích; nút Chốt gói hỏi xác nhận rồi gửi `acknowledgeAssessmentWarnings: true` (thiếu thì BE trả 409 `PACKAGE_ASSESSMENT_ACKNOWLEDGEMENT_REQUIRED`). Chưa thử với gói có cảnh báo thật.
- [x] **Màn đọc của bé: mờ dần khi lật trang** (02/12, `fadePage` trong [motion.ts](src/app/lib/motion.ts), [ChildReader.tsx](src/app/features/kid/ChildReader.tsx)): nút ‹ ›, "Đọc lại từ đầu" và tự lật khi nghe — tranh + chữ mờ 200ms rồi trang mới hiện dần 300ms (CSS khi dựng, animejs khi đổi tranh cùng cảnh); thanh nút đứng yên; bấm chồng khi đang lật bị bỏ; "giảm chuyển động" thì đổi ngay. Không dùng View Transitions (màn đọc dựng lại khung sau khi đổi state nên transition bị huỷ). Đã đo opacity từng khung trên Edge; chưa thử khi giọng kể bật và đổi tranh trong cùng cảnh.
- [x] Form "Truyện mẫu mới" của Creator (02/12, [CreatorBrief.tsx](src/app/features/staff/CreatorBrief.tsx)): bỏ chip khoá "6–8 tuổi" và "Mức đọc … · Lớp …" ở đầu form (tuổi và mức đọc chọn ở cột Tuỳ chọn truyện). Form của phụ huynh giữ chip vì lấy từ hồ sơ bé. Đã chụp Playwright 1440/390, theme tối.
- [x] Bỏ "Để AI chọn" ở ô Thể loại (27/11, [BriefForm.tsx](src/app/features/studio/BriefForm.tsx), [CreatorBrief.tsx](src/app/features/staff/CreatorBrief.tsx)): thể loại bắt buộc (`BRIEF_REQUIRED.genre`), chuyển lên nhóm "Câu chuyện về điều gì?"; bỏ chip "Để AI chọn" và nút X, ô trống ghi "Chọn thể loại". Form AI của Creator đồng bộ (bỏ lựa chọn rỗng). Smoke `StudioGenreRequired`.
- [ ] Lượt tạo truyện theo tài liệu 6 — xem mục Hệ thống bên dưới.

### Cộng đồng (F-10)

- [x] Xem thư viện cộng đồng (`GET /Story/community`): kệ "Đọc nhiều nhất" và "Được yêu thích" (`orderBy=views|favorites`, 13/11), bìa truyện Creator có lượt xem / yêu thích ([StoryStatsBadge.tsx](src/app/components/StoryStatsBadge.tsx)). Phụ huynh không còn gửi truyện lên cộng đồng (BE gỡ `CommunitySubmission` 11/11; FE gỡ hàm gọi 13/11).
- [x] Báo cáo nội dung không phù hợp.

### Lộ trình và theo dõi bé (F-12, Luồng 4a, 4c)

- [x] Thêm truyện vào lộ trình (Đọc tiếp theo / Cuối lộ trình), đổi thứ tự, gỡ một bước, làm trống; chặn khi hồ sơ không Active.
- [x] Thư viện lộ trình mẫu: xem, xem trước, sao chép cho bé.
- [x] Sửa theo tài liệu lộ trình (03/12): tiến độ "n/tổng" lấy `completedCount/totalCount` từ `GET /ChildRoadmap/{id}` thay vì đếm `history` (bị cắt 20 mục); kỹ năng chế độ C hiện số lần đọc và từ đọc rõ (`voice`), chế độ D hiện số lượt tham gia, không hiện điểm; báo cáo lộ trình ghi "Ít lượt, chỉ để tham khảo" khi `smallSample`; gợi ý lộ trình có câu riêng cho từng `mode` (NoAge, NoData, NoWeakSkill, NoMatch), "Kỹ năng nên ưu tiên" chỉ hiện khi `Targeted`; giai đoạn thống nhất "Làm quen / Rèn luyện / Vận dụng" (`PHASE_LABELS` trong [roadmapData.ts](src/app/features/roadmap/roadmapData.ts)).
- [x] Kiểm tra trước khi mở form cần chọn bé (25/11, `ensureChild` trong [chooseChild.ts](src/app/lib/chooseChild.ts)): chưa có hồ sơ bé hoặc không bé nào đang hoạt động thì chỉ báo toast, không mở popup. Áp dụng cho "Thêm vào lộ trình" (truyện và lộ trình mẫu ở Thư viện), "Cho bé đọc ngay", hộp chọn bé dùng chung (`chooseChild`, ví dụ Studio "Tạo truyện cho bé nào?"). Mobile: "Lộ trình" và "Đọc ngay" ở màn xem trước truyện. Smoke `ParentNoKidGate`.
- [x] Trang "Học tập của bé": Tổng quan, Lộ trình, Kết quả đọc (phản hồi đọc, câu bé trả lời, bản ghi âm kể lại, chỗ bé còn thắc mắc, xoá bản kể lại), Điều ước.
- [x] Kết quả đọc mở rộng (16/11, BE PR #151): lọc Đã/Chưa đọc xong và 7 ngày/30 ngày/Tất cả; ô tổng quan (`GET /ParentReadingFeedback/{id}/overview`); mỗi lần đọc có thời gian, số trang, lần đọc lại, EXP, chế độ đọc, đọc to, từ mới, bản kể lại; popup chi tiết câu đố (`GET .../sessions/{sessionId}/quiz`) ([ResultsTab.tsx](src/app/features/learning/ResultsTab.tsx)).
- [x] Kết quả đọc gộp theo truyện (17/11): các lần đọc cùng một truyện (trong trang đang xem) gộp thành một thẻ lần mới nhất, nút "Xem N lần đọc trước" mở các lần cũ; số ở tiêu đề là số lần đọc.
- [x] Kết quả đọc dạng lưới + popup lần đọc (19/11, [StoryTile.tsx](src/app/features/learning/StoryTile.tsx), [SessionDetail.tsx](src/app/features/learning/SessionDetail.tsx)): mỗi truyện một ô có bìa (tra bằng `useStoryCovers` như Tổng quan/Lộ trình: truyện cộng đồng rồi `GET /Story/{id}`), các ô cùng hàng cao bằng nhau, mức thích, % câu đố; nút "N lần đọc" mở ô ra 2 cột: thẻ truyện bên trái, cột dọc các lần đọc bên phải (cao bằng thẻ, dài thì cuộn), đẩy các truyện sau sang; mỗi lúc chỉ mở một ô (mở ô khác thì ô cũ tự đóng, đổi trang/bộ lọc thì đóng); mở ra có animation nảy (ô nở ra, từng dòng lần đọc trượt vào lần lượt, mũi tên xoay); lúc bấm nút thì nút lún xuống, thả ra rung kiểu thạch (`jelly` mới trong lib/motion.ts) và bìa nảy (`bounce`); bấm một lần mở popup gồm tóm tắt, cảm nhận (cảnh thích nhất, lời bé gửi), đọc to + bản ghi, câu đố (% tốt nhất / gần nhất, xem câu đố), từ mới, bé trả lời, kể lại (ghi âm, câu bé hỏi, đánh dấu đã trả lời, xoá). Bỏ khung "Bé kể lại" riêng. Shortcut: phần kể lại dò qua `GET /ParentStorySummary` theo summaryId vì chưa có API lấy theo id.
- [x] Chi tiết một lần đọc thành trang riêng (28/11, [SessionDetail.tsx](src/app/features/learning/SessionDetail.tsx)): bấm một lần đọc ở tab Kết quả đọc thì thay danh sách bằng trang chi tiết (nút quay lại "Kết quả đọc"), quay lại giữ vị trí cuộn và ô truyện đang mở; thay cho popup cũ.
- [x] % hoàn thành của truyện (03/12, `storyCompletion` trong [SessionRings.tsx](src/app/features/learning/SessionRings.tsx)): trung bình các phần có số liệu, mỗi phần lấy lần cao nhất — Đọc (`pagesCompleted/totalPages`), Tương tác (đã làm, đúng hay chưa đều tính, trên `listeningInteractions` + `skippedListeningInteractions` có chấm), Câu đố (đã làm ít nhất một lần = đủ, chưa làm = 0, truyện không có câu đố thì bỏ). Chỉ đo tiến độ, không đo độ đúng (Plan lộ trình mục 5.3); BE `StoryCompletionCalculator` dùng cùng công thức. Đủ cả là 100%. Hiện nhãn "Hoàn thành X%" (100% thì nhãn vàng ⭐) trên ô truyện và vòng "Hoàn thành" ở trang chi tiết truyện. Shortcut: ô truyện chỉ tính các lần đọc trong trang đang xem; trang chi tiết tải đủ 50 lần. Chỉ có ở phía phụ huynh (API phản hồi đọc không mở cho tài khoản bé).
- [x] Popup truyện ở thư viện của bé (03/12, [KidStoryPopup.tsx](src/app/features/kid/KidStoryPopup.tsx), BE nhánh `feat/child-story-progress` `edf6e137`): bấm bìa truyện mở popup — đường trang có ếch ở trang đang đọc ("Trang x/y"), thanh "Hoàn thành X%", nút Đọc từ đầu / Đọc tiếp (đọc dở) hoặc Đọc truyện. `GET /child/reading/stories` thêm `inProgress`, `lastPage`, `totalPages`, `completionPercent` (cùng công thức `storyCompletion`, tính trên mọi lần đọc) và sửa lỗi `source=reading` bị bỏ qua (kệ Đọc dở từng hiện tất cả truyện). Xem popup không tính lượt mở truyện; chỉ bấm Đọc mới mở phiên.
- [x] Ô truyện ở Kết quả đọc tải đủ các lần đọc của truyện (28/11, BE thêm `storyId` cho `GET /ParentReadingFeedback/{childId}`): mở ô thì gọi lọc theo truyện (50 lần mới nhất), nút "N lần đọc" theo `readCount`/`totalCount`; trước chỉ hiện các lần nằm trong trang đang xem.
- [x] Câu bé hỏi bố mẹ theo tranh (17/11, BE `a9650f0`): mỗi câu có tranh, cảnh, chữ, ghi âm; nút đánh dấu / bỏ đánh dấu đã trả lời (`PUT /ParentStorySummary/{childId}/{summaryId}/questions/{questionId}/answered`); pill "N chưa trả lời" ở danh sách và chi tiết.
- [x] Nghe bé đọc và cảm nhận của bé (17/11, BE `d8463c8`, `803b1e1`): mỗi lần đọc có pill cảm xúc, pill "Bé gửi lời", kết quả luyện đọc to; popup "Nghe bé đọc" (bản ghi từng trang và đoạn luyện, điểm, xoá) và popup "Cảm nhận" (cảm xúc, cảnh thích nhất, lời bé, xoá lời) ([ReadAloudDialog.tsx](src/app/features/learning/ReadAloudDialog.tsx), [ReflectionDialog.tsx](src/app/features/learning/ReflectionDialog.tsx)); khối "Cảm xúc của bé" ở tổng quan Kết quả đọc. Văn bản đồng ý giọng nói nói rõ giọng bé được lưu và xoá được. Chưa thử link hết hạn 15 phút với BE thật.
- [x] Thông báo (đọc, đánh dấu đã đọc, xoá).
- [x] Chi tiết lần đọc có mục "Tương tác khi nghe" (29/11, tuổi 10 hiện ô con xếp bằng chữ dễ hiểu theo `slotKey` + ưu/hạn chế từng bước, `listeningInteractions` của `ParentReadingFeedbackItemDto`; Web [SessionListening.tsx](src/app/features/learning/SessionListening.tsx), Mobile `learning_listening_part.dart`): mỗi tương tác một thẻ: loại, câu hỏi, con chọn gì, số lần thử, Đúng ngay / Đúng ở lần N / Đã xem đáp án / Không chấm; phần riêng: bước đọc âm/vẽ chữ, chữ đọc rõ/chưa rõ, vai đọc luân phiên, đánh giá + lý do + câu tự viết (phiên tòa), đường nối (bản đồ quan hệ), câu giữ lại (biên tập viên nhí). Thiếu ở BE: tên nhân vật hai đầu đường nối, chữ thẻ nguyên nhân con đã nối.

---

## 2. Bé (Child Session)

- [x] Vào app bằng QR EasyLogin (khoá thiết bị 5 phút khi quét sai nhiều lần) hoặc do phụ huynh giao máy (F-02).
- [x] Trang chính của bé: truyện hôm nay, hành trình (lộ trình), Truyện, Sổ tay, Điều ước, Phần thưởng.
- [x] Sảnh của bé kiểu "sân khấu linh vật" (17/11): ếch to ở chính giữa màn ngồi trên lá sen (hoạt cảnh chờ 7 giây: thở, nghiêng đầu, nhảy nhỏ, đáp làm lá lún và tỏa sóng nước; chớp mắt, mắt nhìn theo chuột/chỗ chạm, thỉnh thoảng há miệng thè lưỡi bắt ruồi; đứng yên 8 giây thì cười mỉm; bấm vào ếch thì lần lượt 5 động tác kèm biểu cảm: nhảy + vẫy tay + cười tít, xoay vòng + ngạc nhiên, lè lưỡi, nhảy múa + cười tít, nháy mắt, luôn kèm má hồng. Frog vẽ lại tay thẳng ngắn, đùi liền bàn chân, mí mắt khớp tròng mắt; cử động mới là prop tùy chọn, mặc định tắt), bảng tên bé, hàng dưới Kho truyện | ĐỌC NGAY | Cây (số giọt nước). Sân khấu tự co giãn vừa khung (đo khung, scale tối đa 1.5, tự chọn bản dọc 360px/bản rộng 680px). Màn ≥1024: hai mép có khung "Truyện em đọc được" (bớt hàng theo chiều cao màn) và "Từ vựng của em", thẻ "Hôm nay" (bìa 3:4, chặng) và thẻ cây (giai đoạn, EXP), góc dưới là nút Hành trình, Sổ tay | Điều ước, Huy hiệu; chữ mép to hơn từ 1440px. Màn <1024: hai thẻ dưới ếch, cột nút sát hai mép; điện thoại chỉ còn sân khấu. Ở sảnh ẩn dock, các khu khác vẫn có dock. Phần thưởng gọi API một lần (useKidRewards). Nút hồng chữ sẫm. Bỏ KidLobbyMissions, KidLobbyMe, KidLobbyMain, KidGreeting.
- [x] Sảnh của bé (17/11): chạm ếch có tiếng kêu "ộp ộp" (tổng hợp bằng Web Audio, không cần file); nút đổi giao diện sáng/tối cạnh nút khoá dành cho bố mẹ.
- [x] Khu của bé kiểu sảnh game (16/11): HUD người chơi (cấp cây, thanh EXP, giọt nước, huy hiệu, chuỗi ngày đọc), sảnh có ếch trên sân khấu, nút ĐỌC NGAY, bảng Nhiệm vụ hôm nay theo lộ trình, 5 nút 3D (Sảnh, Kho truyện, Hành trình, Sổ tay, Điều ước). Trước đó: trang chủ "Ếch dẫn đường": ếch chào và đọc to lời chào, thanh điều hướng dưới 4 mục (Truyện, Sổ tay, Điều ước, Cây), kệ truyện cuộn ngang theo nguồn, tìm truyện bằng nút kính lúp, nút khóa cho bố mẹ thay thanh trên; thanh điều hướng lên đầu trang ở màn ≥1024px; lá cây rơi đung đưa, cành lá ở góc khối Hôm nay; hiệu ứng và tương tác ẩn (chạm ếch, chuồn chuồn, bắt lá, hoa đích, giữ lá sen) ([ConnectedKidHome.tsx](src/app/features/kid/ConnectedKidHome.tsx)).
- [x] Chip đồng hồ trên thanh trên của bé (26/11, [KidHud.tsx](src/app/features/kid/KidHud.tsx), `timeChip` trong [readingTime.ts](src/app/lib/readingTime.ts)): mốc kết thúc gần nhất từ `/me` — "Còn N phút" (giới hạn màn hình) hoặc "Đọc đến HH:mm" (khung giờ / giờ ngủ), "Đọc nốt m:ss" khi gia hạn; còn ≤ 5 phút thì nền vàng đậm nhấp nháy nhẹ; không đặt giới hạn thì ẩn. Chỉ hiện ở sảnh (HUD ẩn khi đang đọc truyện). Mobile làm giống (chip dưới tên bé). Chưa chụp màn hình thật (Docker tắt).
- [x] Chức năng bố mẹ tắt ở khu của bé (26/11, như mobile): nút Sổ tay / Điều ước / Huy hiệu / Kho truyện / Cây, ô dock và nút "Kho truyện" ở khung Truyện em đọc được vẫn hiện nhưng mờ (`is-disabled`), bấm thì toast thông tin "Bố mẹ chưa bật chức năng này. Em hỏi bố mẹ nhé." ([kidFeatures.tsx](src/app/features/kid/kidFeatures.tsx) `notifyFeatureOff`). Sửa lỗi: tắt Sổ từ vựng thì vừa vào sảnh đã toast lỗi do khung "Từ vựng của em" vẫn gọi API sổ tay; nay chờ biết danh sách tắt rồi mới tải, tắt thì khung mờ kèm câu báo ([KidLobbySide.tsx](src/app/features/kid/KidLobbySide.tsx)). Chip giọt nước / huy hiệu / chuỗi ngày trên thanh trên vẫn ẩn khi tắt phần thưởng (không có số liệu để hiện).
- [x] Phiên đọc ListenFirst / ReadFirst, chỉ nghe, đoạn chữ, đọc theo trang (mỗi tranh là một trang, có nút lật trước / sau; giọng kể dừng cuối trang), giọng đọc TTS, từ vựng, lưu tiến độ, dấu trang, yêu thích (F-13) (`src/app/features/kid/ChildReader.tsx`).
- [x] 5 loại tương tác khi nghe: Checkpoint, RolePlay, FillBlank, EventOrdering, PicturePrediction (F-13).
- [x] **Tương tác khi nghe theo tuổi 6–9** (29/11, BE PR #227/#228, tài liệu "Tương tác truyện cho trẻ 6–10 tuổi"; Web [KidInteraction.tsx](src/app/features/kid/KidInteraction.tsx) + [interaction/](src/app/features/kid/interaction/), Mobile `lib/features/kid/interaction/`): bố cục "Sân khấu tranh" (ếch + câu hỏi sáng chữ theo giọng, tranh lớn, đáp án/kéo thả, dải phản hồi không có chữ "sai"/điểm). Tuổi 6: Điểm dừng nghĩa đen, Nói theo nhân vật (mic chấm mềm), Tên nhân vật và chữ cái (chọn chữ → đọc âm → tô chữ theo nét mờ, `PATCH .../listening/{id}/steps`), Đoán tiếp bằng tranh (không chấm), Chạm nhân vật nói câu đó. Tuổi 7: Tìm chi tiết trong tranh (x,y 0–1), Phân biệt đúng sai, Làm theo hành động (kéo thả), Sắp xếp 3 thẻ tranh, Ghép từ thành câu + đọc to. Tuổi 8: Đọc luân phiên (gửi `speaker` trước rồi mic theo `lineId`), Suy luận từ chi tiết (tô manh mối), Nối nguyên nhân–kết quả, Đặt tên cho cảnh, Bong bóng suy nghĩ. Tuổi 9: Phiên tòa nhân vật (lý do / gõ / nói qua `free-answer`), Tìm chi tiết vô lý, Bản đồ quan hệ, Biên tập viên nhí, Nếu… thì…. Kéo thả chạy chuột + cảm ứng, có cách chạm-chọn-chạm-ô; mic/vẽ đều có Bỏ qua (Bỏ qua mic RolePlay vẫn gửi attempt rỗng). Chụp bằng dữ liệu giả (DB local chưa nạp seed tuổi 6–9). Tuổi 10 (BE PR #229, [Age10*.tsx](src/app/features/kid/interaction/), Mobile `kid_interaction_{puzzle,compare,plan,chain,tracks}_body.dart`): Câu đố logic (tô dữ kiện đã dùng + giải thích), Bảng so sánh giống/khác (3 cột column:1|2|3), Lập kế hoạch (3–4 bước, tô thẻ không khả thi + bước lệch thứ tự, ưu/hạn chế từng bước), Khám phá chuỗi hệ quả (3 ô, vì… nên… + lý do thẻ nhiễu), Ghép các tuyến truyện (2 hàng + Điểm gặp nhau); lần thử 2 giữ và khoá ô đã đúng như BE yêu cầu. Shortcut: EventOrdering xếp sai thì cả 3 thẻ quay về (BE không báo thẻ sai); Tìm chi tiết vô lý chưa tô đoạn gốc (`sourceSpan` tính theo cả truyện); chấm tô chữ chỉ so với khung chữ (chưa có dữ liệu thứ tự nét).
- [x] FillBlank có nút "Nghe câu" phát `audioUrls.text` (22/11, theo backend: bài thiếu audio câu bị ẩn).
- [x] **Luyện đọc to bằng nhận dạng giọng nói** (F-13) — bé bấm icon micro ở đoạn đang đọc để ghi âm, bấm lại để gửi; chấm từng chữ: xanh (đúng), vàng (sai dấu, chưa rõ hoặc đọc thành chữ khác, có gợi ý), xám (bỏ qua); có nút đọc lại, thông báo bằng toast. BE: `POST /child/reading/sessions/{id}/segments/{id}/read-aloud` (`ChildReadingController.cs`, trên `main`); FE: `childReadingService.ts`, `ChildReader.tsx`, `ChildReaderCaption.tsx`.
- [ ] Karaoke: tô đậm từng chữ theo giọng đọc — chưa làm, không thuộc 22 chức năng bắt buộc. BE dùng Gemini TTS, `EnableWordTimings=false` nên không có mốc thời gian từng chữ; FE có `parseWordTimings` và `useNarrator.ts` xử lý mốc nhưng chưa gắn vào màn đọc.
- [x] Hoàn thành truyện, chọn cảm xúc, làm quiz (trắc nghiệm, đúng/sai, trả lời ngắn ≤ 200 ký tự) (F-14).
- [x] EXP, 7 huy hiệu, cây tri thức 5 giai đoạn (tưới cây), sổ tay từ vựng, nghĩa của từ; đọc xong mở bước lộ trình tiếp theo (F-14).
- [x] Từ mới ngay trong chữ truyện (25/11, [KidVocabWord.tsx](src/app/features/kid/KidVocabWord.tsx), `vocabRanges` trong [ChildReaderCaption.tsx](src/app/features/kid/ChildReaderCaption.tsx)): bỏ nút "Từ mới" và khung danh sách từ; từ mới gạch chân chấm vàng + sao nhỏ, rê chuột / chạm / Tab hiện ô nghĩa kèm nút Lưu vào sổ tay (ô nổi đi theo từ khi khung chữ cuộn). Dò từ không phân biệt hoa thường, chỉ khớp nguyên từ, ưu tiên từ dài (giống Mobile). Smoke `KidVocabInline`. Lưu ý: smoke `KidScenePictures`, `KidPicturesFollowNarration`, `KidHome` đã hỏng từ trước (trang đọc giờ lật theo từng tranh, sảnh đổi lời chào), cần cập nhật kịch bản.
- [x] Sửa trang đọc của bé (27/11, [ChildReader.tsx](src/app/features/kid/ChildReader.tsx)): (1) rê chuột vào từ mới không còn làm giọng kể dừng — giọng kể không còn bị khoá theo `busy` (tra nghĩa, lưu tiến độ, Yêu thích), smoke `KidVocabKeepsNarrating`; (2) màn "Nghỉ một chút nhé" lúc đang đọc có nút "Về với bố mẹ" (qua cổng phụ huynh), smoke `KidBreakInReader`; (3) nút "Đọc to" (bé tự đọc để chấm) đổi chữ thành "Đọc cả đoạn". Mobile: thêm nút về bố mẹ ở màn nghỉ trong truyện (`exitKidMode` dùng chung với sảnh), đổi tooltip mic; Mobile không bị dừng giọng khi chạm từ.
- [x] Kệ "Đọc dở" ở Kho truyện (01/12, [KidShelves.tsx](src/app/features/kid/KidShelves.tsx)): kệ vàng nằm trên "Truyện của em", huy hiệu bìa "Đọc tiếp", ẩn khi không có truyện, có xem thêm. Backend thêm `GET /child/reading/stories?source=reading` (phiên đọc gần nhất chưa hoàn thành, kể cả truyện 1 trang; đọc gần đây xếp trước; [ChildStoryBrowseService.cs](../AI_Storytelling_Backend/src/Core/StoryPlatform.Application/Features/ReadingSessions/Services/ChildStoryBrowseService.cs)).
- [x] Kéo kệ truyện bằng chuột (27/11, [useMouseDragScroll.ts](src/app/features/kid/useMouseDragScroll.ts)): kệ ở Kho truyện và hàng "Truyện gia đình" ở sảnh ẩn thanh cuộn nên chuột không cuộn ngang được; nay nhấn-kéo để cuộn (con trỏ bàn tay, tắt hít khi kéo, thả sau khi kéo không mở nhầm truyện). Cảm ứng vẫn vuốt như cũ. Smoke `KidShelfDrag`.
- [x] Trang Luyện đọc to bố cục một cột (25/11, [KidReadAloudPractice.tsx](src/app/features/kid/KidReadAloudPractice.tsx)): câu cần đọc to nằm giữa trang, ếch + tiêu đề phía trên, nút Nghe mẫu / Đọc to ngay dưới câu, thanh trang ở đáy (thay cho hai cột thẻ ếch | chữ).
- [x] Popup sau khi đọc ẩn trang của chức năng bố mẹ tắt (26/11, [KidAfterReading.tsx](src/app/features/kid/KidAfterReading.tsx)): tắt Cảm nhận bỏ 4 trang cảm nhận, tắt Giọng nói bỏ trang kể lại, tắt Câu đố bỏ trang câu đố; không còn câu "Bố mẹ chưa bật chức năng này.", chấm tiến độ đếm theo trang còn lại.
- [x] Chế độ phụ đề cho màn đọc của bé (26/11, [ChildReader.tsx](src/app/features/kid/ChildReader.tsx), [KidCaptionStage.tsx](src/app/features/kid/KidCaptionStage.tsx), [captions.ts](src/app/features/kid/captions.ts)): nút "Phụ đề" / "Cả trang" trên thanh trên khi khung ngang rộng ≥ 720px (khung ngang trên cảm ứng mặc định bật, nhớ lựa chọn của bé trong localStorage, Esc thoát); tranh phủ kín, chữ phụ đề tối đa 2 dòng ở đáy chạy theo giọng đọc, tô chữ đang đọc; thanh điều hướng và thanh trên tự ẩn sau 3 giây khi đang phát; trang không có giọng đọc bấm phụ đề để sang khúc kế. Truyện không có mốc thời gian từng chữ (`wordTimingsJson` ở mọi đoạn đều rỗng — hiện là mọi truyện trên prod vì Backend dùng GeminiTTS) thì nút "Phụ đề" mờ, bấm báo "Truyện này chưa có chữ chạy theo giọng đọc…", không tự bật. Chưa chụp màn hình thật.
- [x] Popup sau khi đọc bỏ trang "Câu đố về truyện" khi truyện không có câu đố (25/11, [KidAfterReading.tsx](src/app/features/kid/KidAfterReading.tsx)): tải trước `GET /child/quiz/sessions/{id}`, danh sách câu rỗng thì còn 6 trang (trang cuối là "Chỗ nào em còn thắc mắc?"); tải lỗi thì giữ trang câu đố. Mobile đồng bộ ([kid_after_reading_screen.dart](../AI_Storytelling_Mobile/lib/features/kid/quiz/kid_after_reading_screen.dart)). Smoke `KidAfterNoQuiz`.
- [x] Popup sau khi đọc, trang "Điều gì em thích ở tranh này?" (25/11, [KidReflection.tsx](src/app/features/kid/KidReflection.tsx)): đã gửi lời cho bố mẹ thì quay lại vẫn thấy lời đã gửi + "Đã gửi cho bố mẹ"; nút gửi chỉ hiện khi bé sửa chữ / ghi âm mới và thành "Gửi lại" (BE ghi đè lời cũ). Trang Luyện đọc to: lời khen soạn sẵn (`praiseFeedback`, chỉ khen cố gắng + mời đọc lại) chỉ hiện / phát khi còn chữ chưa đúng.
- [x] Cuối truyện ghi âm kể lại (đổi sang WAV trước khi gửi) và hỏi bố mẹ về tranh còn thắc mắc (17/11, thay API `summary/flags` đã bị BE xoá): lưới tranh của truyện, chọn tranh → ghi âm và/hoặc gõ câu hỏi (≤ 200 ký tự) → `POST /child/reading/sessions/{id}/summary/questions` (multipart), tối đa 5 câu ([KidSummary.tsx](src/app/features/kid/KidSummary.tsx)). Mobile chưa đổi (vẫn gọi `summary/flags`).
- [x] Luyện đọc to sau truyện (17/11, [KidReadAloudPractice.tsx](src/app/features/kid/KidReadAloudPractice.tsx)): trang cuối của màn đọc (sau cảnh cuối, trước "Em đã đọc xong"), Nghe mẫu, Đọc to → `POST .../read-aloud-practice/{interactionId}`, tô màu từng chữ và lời khen.
- [x] Cảm nhận sau khi đọc (17/11, [KidReflection.tsx](src/app/features/kid/KidReflection.tsx)): một thẻ từng bước (gộp cả mức thích, không còn hàng mức thích riêng): mức thích 4 mặt (chọn là sang bước sau) → 1–2 cảm xúc (7 loại) → cảnh thích nhất (lưới tranh dùng chung `KidSceneGrid`) → viết (≤ 200 ký tự) hoặc kể (ẩn micro khi `canRecord = false`); bước nào cũng bỏ qua được; 409 đổi cảnh thì quay lại chọn cảnh.
- [x] Màn "Câu chuyện đã khép lại" là popup (19/11, [KidAfterReading.tsx](src/app/features/kid/KidAfterReading.tsx)): bấm "Em đã đọc xong" ở trang cuối → xác nhận → popup đè lên trang đọc (không tính là một trang, Esc không đóng); popup rộng 960px, không có ếch/tiêu đề/bài học (chỉ còn dòng phần thưởng nếu có), không cao quá màn hình; 7 trang mỗi trang một việc (mức thích → cảm xúc → tranh thích nhất → lời gửi bố mẹ → kể lại → chỗ còn thắc mắc → câu đố), một thanh dưới: ‹ 7 chấm tiến độ › và "Về thư viện" (màn hẹp chỉ còn icon); không có nút "Tiếp": chọn mặt / chạm tranh / đủ 2 cảm xúc là lưu và tự sang trang sau, › để bỏ qua hoặc đi tiếp khi chỉ chọn 1 cảm xúc; mở lại thì nhảy tới bước chưa làm; phần ẩn chứ không gỡ nên lật qua lại không mất bản ghi/bước đang làm.
- [x] Tranh thay cho cảnh sau khi đọc (19/11): ô chọn "Chỗ nào em còn thắc mắc" và "Tranh em thích nhất" ghi "Tranh N" đánh số liên tục như lúc lật trang ([KidSceneGrid.tsx](src/app/features/kid/KidSceneGrid.tsx)). Câu hỏi gửi đúng tranh (`sceneId` + `beatOrder`); tranh thích nhất chỉ lưu được cảnh của tranh vì BE `PUT .../reflection/favorite-scene` chỉ nhận `SceneId`. Phía phụ huynh vẫn ghi "Cảnh N".
- [x] Bỏ công tắc "Tự đọc / Nghe đọc" ở trang đọc (19/11, [ChildReader.tsx](src/app/features/kid/ChildReader.tsx)): công tắc chỉ lưu `readingMode`, không đổi cách đọc nên dễ hiểu nhầm. Giờ cách đọc tự ghi theo việc bé bấm loa (`onListen` → `ListenFirst`); thanh trên chỉ còn "Về danh sách đọc" và "Chỉ nghe" (không dừng hỏi tương tác).
- [x] Tranh ở trang đọc to hơn (19/11, [child-reading.css](src/app/features/kid/child-reading.css)): cột tranh : chữ từ 1.1 : 1 lên 1.6 : 1, khung tranh 16:10 (trước 4:3) cho sát tỉ lệ tranh, bớt dải mờ trên dưới; màn ≤ 900px dồn tranh và chữ lên trên, hết khoảng trắng giữa tranh và chữ.
- [x] Chữ tô sáng bớt lệch giọng đọc (19/11, [scenePictures.ts](src/app/features/kid/scenePictures.ts)): truyện thật không có mốc thời gian từng chữ (DB chỉ 9/300 `media_assets.WordTimings`, đều là dữ liệu test; TTS chưa trả `wordTimingsJson`) nên FE phải ước. Đổi cách ước từ tỉ lệ số ký tự sang số tiếng + ngừng ở dấu câu (phẩy 0.6, cuối câu 1.2 tiếng), dùng chung cho tô sáng và nhảy tới chữ. Muốn khớp hẳn thì BE/AI cần lưu mốc thời gian từng chữ.
- [x] Tô sáng chỉ theo dữ liệu DB (21/11, [KidNarrator.tsx](src/app/features/kid/KidNarrator.tsx), [ChildReader.tsx](src/app/features/kid/ChildReader.tsx)): đoạn có `wordTimingsJson` thì tô sáng; không có thì không tô sáng và hiện toast "Truyện này chưa có tô sáng chữ khi nghe đọc." một lần mỗi phiên đọc. Phần ước lượng chỉ còn dùng để tự lật trang và nhảy tới chữ.
- [x] Gửi điều ước bằng thẻ (F-08).
- [x] Kệ "Khám phá truyện cộng đồng" ở trang chủ bé **đã gỡ** (13/11): BE xoá `/CommunityLibrary`, API mới `/Story/community` không cho phiên bé. Bé đọc truyện Creator qua lộ trình phụ huynh thêm.
- [ ] **Một phần — Tranh / âm thanh của truyện gia đình tự soạn** (`GET /child/manual-stories/{confirmationId}/assets/{assetId}`): FE tải file kèm token phiên của bé rồi hiện bằng blob URL (`src/app/lib/useAuthedMediaUrl.ts`, dùng ở tranh cảnh, giọng đọc và xem trước truyện gia đình). BE fix signer bỏ qua URL /api/ (commit 7ecf5fe, `ChildMediaUrlSigner.cs`) đã có trong `main` (cac1271); còn kiểm tra thực tế rồi chuyển thành `[x]`.

---

## 3. Content Creator

- [x] **Tự đăng ký có duyệt** (17/11, BE PR #158): form "Đăng ký làm Content Creator" (`/?auth=creator`, link từ form phụ huynh) gửi `POST /Auth/register-creator` (giới thiệu 20–1000 ký tự, portfolio) → xác thực email → màn chờ duyệt ([CreatorApplicantScreen.tsx](src/app/components/shell/CreatorApplicantScreen.tsx)): đang chờ / bị từ chối kèm lý do, nộp lại đơn (popup, `POST /creator-applications/me/resubmit`), kiểm tra lại, đã duyệt thì làm mới phiên vào khu Creator. Người chờ duyệt không vào khu Creator (tránh 403). Chưa thử luồng email thật.
- [x] Tạo truyện bằng AI (F-06) và tự viết (F-07): soạn, nhập, lưu phiên bản, trợ lý AI, tự kiểm tra nội dung (An toàn / Vùng xám / Bị chặn), xác nhận nội dung, tranh và giọng đọc, xác nhận gói (F-09).
- [x] Gửi duyệt công khai: chọn ảnh bìa và nhãn nội dung, rút yêu cầu, gửi lại khi chỉ bị trả về vì nhãn, tạo bản chỉnh sửa, yêu cầu gỡ truyện đã công khai (F-10).
- [x] Thư viện truyện mẫu, Truyện của tôi (thẻ truyện đã công khai có lượt xem / yêu thích từ `GET /creator/stories/published`, 13/11).
- [x] Thư viện Creator đổi bố cục giống Thư viện phụ huynh (25/11): thanh lọc trái (độ tuổi, chủ đề, nguồn, trạng thái), tìm kiếm + sắp xếp, mục "Mới nhất" / "Tất cả truyện" dạng lưới, chi tiết mở popup (Đọc thử, Mở để soạn tiếp). Từ 25/11 lấy truyện cộng đồng `GET /Story/community` (dùng chung `useLibraryCatalog` chế độ `communityOnly`), có lượt đọc/yêu thích, lọc Thời lượng/Tác giả; "Mở để soạn tiếp" chỉ hiện với truyện có `authorUserId` = tài khoản đang đăng nhập. Đã chụp với BE thật. Lỗi BE thấy khi chạy: `GET /Story/community/911/media` trả 500. Thẻ ngang (kệ Yêu thích/Mới thêm, dùng chung phụ huynh + Creator) giữ bìa đúng 3:4 (102×136), "Bộ lọc" không xuống dòng ở 1100px. Thanh lọc trái kiểu menu YouTube: không chiếm cột; nút mở (kèm số bộ lọc đang bật) nằm đầu hàng tìm kiếm (Moderator: đầu hàng chip), mở ra thì khung Bộ lọc nổi đè lên trang kèm lớp phủ (Esc / bấm ngoài / nút thu để đóng), dùng chung `FilterSidebarShell` cho Thư viện phụ huynh, Creator và trang Rà soát thư viện của Moderator. Gọn thư viện (phụ huynh + Creator): bỏ tab Đọc nhiều/Yêu thích ở kệ nổi bật và ô "Sắp xếp" (đã có nút Mới nhất/Phổ biến ở dải chủ đề), ô tìm kiếm giãn hết hàng; "Tác giả nổi bật" tối đa 3 người, nằm cạnh Truyện nổi bật thay cho 3 lối tắt cũ (Nổi bật cộng đồng, Truyện đã lưu, Chủ đề phù hợp cho bé — đã gỡ theo yêu cầu 25/11). Từ 961px ô tìm kiếm và dải lọc nhanh chung một hàng; bỏ hình ếch đầu thanh lọc (cả Moderator); Thẻ truyện hiện tên tác giả (`authorName`, dài thì "...") thay "Của creator"; độ dài ghi "chữ" thay "tiếng" ở thẻ, popup chi tiết, trang chi tiết. Icon "có câu đố" trên thẻ khi `hasQuiz` = true (BE thêm `hasQuiz` vào `CommunityStoryDto`, 25/11: bản hiện hành có QuizItem chung chưa xoá; không xét cài đặt quiz của từng bé); API cũ không có trường thì không hiện. Icon "tô sáng chữ" khi `hasWordHighlight` = true (BE nhánh `feat/community-word-highlight`: bản hiện hành có audio TtsAudio Ready kèm mốc thời gian từng chữ).
- [x] Banner Thư viện rộng hết bề ngang (25/11, phụ huynh + Creator, `LibraryHero` trong [LibraryDiscoveryHighlights.tsx](src/app/features/library/LibraryDiscoveryHighlights.tsx)): thay khối "Truyện nổi bật" một truyện bằng banner 5 truyện (có ảnh bìa; theo xếp hạng yêu thích từ API, thiếu thì bù theo lượt yêu thích rồi lượt đọc), hiện trọn ảnh bìa (không áp vùng cắt 3:4, ảnh canh phải, nền là chính ảnh làm mờ), tự đổi mỗi 5 giây (bấm chọn thì đếm lại; chỉ dừng khi bấm nút tạm dừng), 5 ảnh nhỏ để chọn. Hàng tab, ô tìm kiếm và chip chủ đề nằm trên ảnh với nền kính mờ trong suốt; đang tìm / lọc thì banner ẩn, ô tìm kiếm giữ tiêu điểm. "Tác giả nổi bật" chuyển thành hàng ngang dưới banner (tối đa 6). Token mới `--scrim`, `--on-scrim`. Mobile banner đổi cùng quy tắc chọn 5 truyện (`bannerStories` trong library_logic.dart). Smoke `ParentLibraryHero`, `CreatorLibraryHero`. Lưu ý: smoke `ParentLibrary` cũ đã lỗi thời từ trước (còn tìm khung "Khám phá nhanh" và tác giả trong thanh lọc).
- [x] **Media từng đoạn của Creator**: bước "Kiểm tra và chốt" chọn "AI tạo hết" hoặc "Tự chọn từng phần"; ở bước Tranh và giọng đọc, mỗi tranh / đoạn đang chờ có nút Tải lên (khai báo nguồn và quyền, ảnh JPEG/PNG/WebP ≤ 10 MB, âm thanh MP3/WAV ≤ 25 MB) và AI tạo. Đã thử thật (truyện #919).
- [x] **Mua gói Creator, xem lượt tạo truyện và lượt gửi duyệt** (F-03, F-04, F-05): BE có gói Creator 99.000 đ (+6 lượt AI, +20 lượt gửi), hạn mức tháng (2 lượt AI + 5 lượt gửi), trừ / hoàn lượt gửi duyệt (`TokenQuotaService.Creator.cs`); FE có màn mua và xem lượt ([PaymentSection.tsx](src/app/features/account/PaymentSection.tsx) audience creator, [CreatorQuotaPanel.tsx](src/app/features/account/CreatorQuotaPanel.tsx), `GET /TokenQuota/creator/me`), chip lượt ở Viết bằng AI và nút gửi duyệt. Hạn mức đối tác (6 + 10) BE ghi là hoãn, cần xác nhận.
- [x] **Doanh thu ước tính** (F-20): quỹ Creator theo tháng (30% Gói Đọc + 10% Gói Sáng tạo), chia theo lượt đọc hợp lệ. BE `GET /CreatorStatistics/revenue`; FE [CreatorIncomeTab.tsx](src/app/features/staff/CreatorIncomeTab.tsx) trong [CreatorStatistics.tsx](src/app/features/staff/CreatorStatistics.tsx) (nút "Thống kê").
- [x] **Thống kê lượt đọc** (F-21): lượt xem, yêu thích, đọc xong, lượt đọc hợp lệ, tỉ lệ hoàn thành theo truyện và theo kỳ. BE `GET /CreatorStatistics/reading`; FE [CreatorReadingTab.tsx](src/app/features/staff/CreatorReadingTab.tsx).
- [x] **Thống kê nội dung** (F-22): số truyện theo trạng thái, kết quả gửi duyệt trong kỳ, lượt còn lại, hạng Creator / đối tác và tiến độ 90 ngày. BE `GET /CreatorStatistics/content` (chỉ hiện tiến độ đối tác, chưa nâng hạng); FE [CreatorContentTab.tsx](src/app/features/staff/CreatorContentTab.tsx).
- [x] **Duyệt tương tác khi nghe theo tuổi** (29/11, [ListeningPanel.tsx](src/app/features/review/ListeningPanel.tsx), [ListeningItemDetails.tsx](src/app/features/review/ListeningItemDetails.tsx)): tab "Khi nghe" chia Tuổi 6/7/8/9 (`ageSets`), hiện nội dung soạn sẵn của 27 loại (gồm tuổi 10, [ListeningAge10Details.tsx](src/app/features/review/ListeningAge10Details.tsx)), thông báo `shortfallReason` khi bộ chưa đủ 5 (khung vật cần tìm, câu đúng/sai, manh mối, cặp nhân quả, hai mặt của lý do, bản đồ quan hệ, ý chính/phụ…), "Sinh lại" theo loại + tuổi (`?targetAge=`); nhãn loại dùng chung `LISTENING_TYPE_LABELS` (cả staff). Đếm "thiếu học liệu" theo từng (tuổi, loại) như BE.
- [ ] Creator tự đăng ký — chưa chốt cách tạo tài khoản Creator (hiện chỉ có tài khoản seed).

---

## 4. Moderator

- [x] Hàng đợi kiểm duyệt: lọc trạng thái / loại mục, nhận xử lý, hạn xử lý (quá hạn), phân trang (F-10).
- [x] Duyệt truyện công khai của Creator: hồ sơ duyệt, checklist, so sánh phiên bản, gắn nhãn, duyệt / yêu cầu sửa / từ chối, trả về chỉ vì nhãn (F-10).
- [x] Duyệt vùng xám, báo cáo nội dung, yêu cầu gỡ của Creator (F-10). Report chỉ Moderator xử lý (bỏ escalate lên Admin, 13/11); chi tiết report hiện người yêu cầu rà soát / tác giả Creator khi BE trả; hàng đợi hiện tên Creator ở mục xin gỡ.
- [x] Rà soát truyện và lộ trình đã công khai.
- [x] Tiêu chí vùng xám: Draft → kiểm tra → chấm thử → Active → Retired, có nhật ký (F-11).
- [x] Ví dụ của tiêu chí vùng xám: form thêm / sửa / xoá ví dụ (nội dung, mức 0–4, lý do), không còn gõ JSON ([RubricExamplesEditor.tsx](src/app/features/staff/RubricExamplesEditor.tsx)).
- [x] Thẻ ước: tạo, sửa, bật / tắt, gắn với truyện bằng tay hoặc AI gợi ý (F-11). Banner vàng khi truyện thiếu thẻ Nhân vật / Nơi chốn (`GET .../wish-cards/coverage`, tải lại sau mỗi lần gắn / gỡ / AI gợi ý, 13/11).
- [x] Hướng dẫn sáng tác: soạn nháp, xem trước, phát hành phiên bản mới (F-11).
- [x] Lộ trình mẫu: tạo, sửa, chọn truyện, gửi duyệt, rút, nhân bản, lưu trữ; duyệt lộ trình mẫu (F-12).
- [x] **Thống kê hàng đợi và SLA** (F-19): số mục Pending / Claimed / quá hạn theo kỳ, quyết định theo kết quả và loại mục, số lần gửi lại, số vùng xám; không trả nội dung hay dữ liệu bé; gọi thống kê của Admin thì 403. BE `GET /ModerationQueue/statistics` (chỉ Moderator); FE mục "Thống kê" trên menu Moderator, [ModeratorStatistics.tsx](src/app/features/staff/ModeratorStatistics.tsx).

---

## 5. Administrator

- [x] Tài khoản vận hành (mời, kích hoạt, khoá Moderator / Creator).
- [x] **Content Creator** (17/11, BE PR #158, #159; Người dùng › Content Creator, [AdminCreators.tsx](src/app/features/staff/AdminCreators.tsx)): tab Đơn đăng ký (lọc Chờ duyệt / Đã duyệt / Từ chối, số đơn chờ, popup xem đơn, Duyệt có xác nhận, Từ chối kèm lý do; đơn của người chưa xác thực email bị khoá) và tab Tài khoản (tìm kiếm, lọc trạng thái, Vô hiệu hoá kèm lý do, Kích hoạt lại). Thông báo 35/36 có nhãn.
- [x] Danh mục nội dung.
- [x] Rà soát thư viện; tiêu chí, hướng dẫn, thẻ ước, lộ trình mẫu (xem). Admin không xử lý report nội dung (BE 403, 13/11): đã gỡ menu "ca chuyển lên" và nút nhận mục ContentReport.
- [x] **Thanh toán → Giao dịch** (F-04): mọi giao dịch, lọc trạng thái, tìm theo mã / email / tên, phân trang; "Xác nhận đã trả" cho mọi giao dịch chưa Paid (kể cả Hết hạn, Sai số tiền), gói được áp như webhook.
- [x] **Báo cáo nghiệp vụ** (F-15, [AdminBusinessReport.tsx](src/app/features/staff/AdminBusinessReport.tsx), [AdminRevenueTab.tsx](src/app/features/staff/AdminRevenueTab.tsx)): tạo báo cáo theo kỳ (BE chặn kỳ trùng / chồng lên báo cáo đã có), Compiling → Published, xem báo cáo mới nhất; hiện doanh thu, quỹ Creator, số giao dịch theo trạng thái, doanh thu theo gói và theo loại gói. BE `GET /BusinessReport/admin/revenue`.
- [x] **Báo cáo tài khoản người dùng** (F-16, [AdminAccountsTab.tsx](src/app/features/staff/AdminAccountsTab.tsx)): tổng phụ huynh cuối kỳ, đăng ký mới, đang hoạt động, bị khoá, số hồ sơ bé. BE `GET /BusinessReport/admin/accounts`.
- [x] **Quản lý gói dịch vụ** (F-17, xong FE 12/11: nút icon "Tạo gói" → [CreatePlanDialog.tsx](src/app/features/staff/CreatePlanDialog.tsx), nút icon "Cài đặt gói" → [PlanSettingsDialog.tsx](src/app/features/staff/PlanSettingsDialog.tsx) chia 5 khối, khối con ở `features/staff/plan-settings/`; trang "Gói dịch vụ"): xem mọi gói, sửa tên / giá / lượt AI, bật tắt bán (gói cũ không bật lại được), nút Lưu chỉ hiện khi có thay đổi; đổi giá chỉ áp cho giao dịch mới; BE ghi nhật ký. BE đã có (`main` cac1271): tạo gói (`POST /Payment/admin/plans`), quyền lợi theo gói, cài đặt (`GET/PUT /Payment/admin/settings`: tỉ lệ quỹ Creator, hạn mức Creator và đối tác, thời gian đọc tối thiểu). FE đã gắn `createPlan`, `settings`, `updateSettings` trong `adminPaymentService`.
- [x] **Đối soát thanh toán – lượt** (F-18, trang "Thanh toán → Chờ áp gói"): job tìm giao dịch Paid chưa có chu kỳ / lô lượt, Admin bấm "Áp lại gói" (idempotent, không cộng hai lần, ngoại lệ đã xử lý không xử lý lại), có tab Đã xử lý.
- [x] **Lượt tạo truyện** (UC-L2-08, thay trang "Token Quota" cũ): xem gói và lượt của một tài khoản phụ huynh theo mã, cấp / trừ lượt kèm lý do bắt buộc (trừ có popup xác nhận), lịch sử điều chỉnh.
- [x] **Audit log toàn hệ thống** (18/11, BE PR #164, [AdminAuditLog.tsx](src/app/features/staff/AdminAuditLog.tsx)): lọc theo action, đối tượng, người làm, khoảng ngày; action và đối tượng hiện chữ tiếng Việt ([auditLabels.ts](src/app/lib/auditLabels.ts), thêm nhãn Creator đối tác / chi trả / cài đặt gói / trả lượt AI); popup chi tiết hiện bảng "Trường | Trước | Sau" (tô hàng có thay đổi) thay cho JSON thô (`auditStateRows` trong [readableJson.ts](src/app/features/staff/readableJson.ts)).
- [x] Giới hạn sinh lại (18/11, BE PR #163): toast khi hết lượt sinh lại dàn ý / tranh / giọng đọc bỏ mã `REGENERATION_LIMIT_REACHED` (`regenerationMessage` trong [storyRules.ts](src/app/lib/storyRules.ts)).

---

## 6. Hệ thống, SePay và AI

- [x] Tạo giao dịch mã `SEPAY…` kèm QR, Pending 15 phút, chốt giá và số lượt lúc tạo; giao dịch gói và giao dịch Add-on tính riêng, không tạo giao dịch Pending thứ hai cùng loại; chỉ role User mua được (F-03).
- [x] Webhook SePay có xác thực; khớp số tiền thì Paid, sai thì MismatchAmount; job hết hạn giao dịch Pending sau 15 phút; ghi nhật ký `PaymentCreditFailed` khi áp gói lỗi (F-04).
- [x] **Áp gói theo loại khi Paid** (F-04): Gói Đọc / Sáng tạo mở chu kỳ 1 tháng hoặc nối tiếp chu kỳ đang chạy, Gói Sáng tạo cấp 4 lượt mỗi chu kỳ, Add-on +2 lượt cho chu kỳ hiện tại; mỗi giao dịch chỉ áp một lần (webhook gửi lại hoặc mark-paid sau đó không cộng thêm).
- [x] Lượt AI là sổ lô lượt (`credit_lots`): lô gần hết hạn dùng trước; lượt dùng thử 1 lần cho phụ huynh có hồ sơ bé Active; hết lượt trả 409 (F-05).
- [ ] **Một phần — Lượt tạo truyện AI theo tài liệu 6** (F-05, BE ngoài phạm vi đợt 1). **Chờ Backend** (ghi chú 12/11): `TokenQuotaService` chưa có Hold/Release. Khi BE xong, FE cần hiện trạng thái lượt trong Studio (đang giữ / đã trừ / đã hoàn) và số lần làm lại miễn phí còn lại. Thiếu:
  - Giữ lượt khi gửi, chỉ trừ khi AI viết xong nội dung / chuyển thể xong, hoàn lượt khi lỗi, bị chặn hoặc huỷ (hiện trừ ngay khi gửi yêu cầu).
  - Miễn phí trong một truyện: viết lại dàn ý 3 lần, viết lại nội dung 2 lần, tạo lại 3 tranh.
  - Tạo media cho truyện tự viết cũng tốn 1 lượt.
- [x] **Gói Creator** (F-03, F-04, F-05): BE cấp lượt khi Paid (`SubscriptionService.cs`), hạn mức tháng của Creator, trừ / hoàn lượt gửi duyệt; FE có màn mua và màn lượt (mục 3). Hạn mức đối tác (6 + 10) BE ghi là hoãn, cần xác nhận.
- [x] Sinh dàn ý, nội dung, học liệu, tranh, giọng đọc bằng worker; thử lại khi lỗi tạm thời; vùng xám chuyển Moderator (F-06, F-09).

---

## 7. Việc kỹ thuật còn lại

Cập nhật sau đối chiếu API ngày **14/11/2026**, BE `4fb6afa`, FE `2065533`. Đã đọc controller, DTO, service BE và service/caller FE cho các mục dưới đây; đã chạy lại audit toàn bộ route Core. Đây là kiểm tra mã nguồn, chưa gọi API đang chạy, chưa build/test hoặc tái hiện lỗi với database thật.

### 7.1. Backend (BE)

- [ ] **BE-01 — Giữ/hoàn lượt AI (F-05, còn thiếu):** `ITokenQuotaService` có IncrementUsage/IncrementCreatorUsage, chưa có hợp đồng giữ và hoàn lượt AI; `AIStoryInputService` trừ khi nhận yêu cầu. Cần giữ khi gửi, chốt trừ sau thành công và hoàn khi lỗi/bị chặn/huỷ. RefundSubmission chỉ hoàn lượt gửi duyệt Creator. Chi tiết miễn phí tạo lại và media tự viết tiếp tục theo mục 6; chưa đánh dấu hoàn tất.
- [ ] **BE-02 — Chốt hợp đồng khoá thư viện bé:** `GET /child/reading/stories` trả `ChildStoryPageDto` không có IsLocked/UnlockStoryId, còn FE khai báo và đọc hai trường. Nếu nghiệp vụ cần khoá, BE bổ sung DTO và dữ liệu; nếu đã bỏ nghiệp vụ, FE bỏ nhánh tương ứng (FE-04). Không kết luận BE thiếu kiểm soát quyền chỉ vì DTO thiếu trường hiển thị.
- [ ] **BE-03 — Đồng bộ MIME khi lưu ghi âm kể lại (có lệch trong code):** `ChildStorySummaryService.SendRecordingAsync` kiểm MIME theo ReadAloudPolicy rồi upload với MIME đó. Policy nhận webm/ogg/wav/x-wav/wave/mpeg/mp3/mp4/x-m4a/flac; SupabaseMediaStorage.UploadAsync chỉ nhận mpeg/wav/ogg cho audio và ném lỗi với MIME khác. Cần chuẩn hoá/chuyển mã hoặc thu hẹp hợp đồng cho đúng provider. Không mô tả “chỉ WAV/MP3”; không nhầm luồng kể lại lưu media với luyện đọc to gửi nhận dạng. FE đang chuyển WAV; cần thử tích hợp để xác nhận ảnh hưởng thực tế.
- [ ] **BE-04 — Hướng dẫn sáng tác 500 (cần tái hiện):** AuthoringGuideItemStore.LoadAsync vẫn có `ids.Contains(x.ItemId)`. Đây là vị trí cần điều tra từ ghi nhận cũ, chưa đủ chứng minh lỗi đang tồn tại hoặc nguyên nhân do .NET 10. Gọi API với database/provider hiện tại, lấy exception và SQL trước khi sửa; gộp hai mục lỗi 500 trước đây thành mục này.
- [ ] **BE-05 — Lỗi AI ghi nhận 09/11 (cần tái hiện):** AI_OUTPUT_INVALID, SEMANTIC_SAFETY_REVIEW_REQUIRED, Vertex 429/timeout cần đầu vào, cấu hình và log cụ thể. Không khẳng định “luôn lỗi”; phân biệt guardrail đúng nghiệp vụ với lỗi provider/parser.
- [ ] **BE-06 — Bằng chứng nghiệm thu phi chức năng:** đã có `.github/workflows/dotnet-ci.yml` chạy restore/build/test solution trên PR; đã có test phân quyền, quota, thanh toán, đối soát và subscription idempotency. Còn lập ma trận và cung cấp kết quả 20 request lặp/đồng thời theo yêu cầu, chéo tài khoản, chịu lỗi AI, khớp báo cáo và tỷ lệ test ≥50% theo tài liệu 6. Chưa đo tỷ lệ hoặc chạy lại CI trong lần rà này.
- [ ] **BE-07 — API công khai cho landing (đề xuất):** `GET /Story/community` yêu cầu User/ContentCreator/Moderator/Administrator. Chỉ thêm API anonymous nếu chốt yêu cầu landing hiển thị truyện thật; không coi đây là lỗi hiện tại.
- [ ] **BE-08 — Options lộ trình và bé tự sáng tác (cần chốt phạm vi):** chưa có `GET /RoadmapTemplate/options`; API options là đề xuất giảm hardcode. ChildCreationEnabled/ChildCreationMode hiện được lưu/đọc tại SafetyPolicy, chưa tìm thấy luồng sáng tác bé sử dụng. Không tự coi hai đề xuất này là chức năng bắt buộc chưa làm.

- [ ] **BE-09 — Cần sửa Backend cho tương tác khi nghe theo tuổi (29/11):**
  1. **Mở lại tương tác giữa chừng bị 400.** Ảnh hưởng: Bản đồ quan hệ (9), Bảng so sánh, Chuỗi hệ quả, Ghép tuyến truyện (10) — bé rời hộp rồi quay lại, đổi ô đã đúng ở lần 1 thì `POST .../attempts` trả 400, bé kẹt. Cần: content trả kèm kết quả lần thử trước (`previousAttempt`: placements + kết quả từng ô) để FE khoá lại ô đúng; hoặc bỏ luật bắt giữ ô ở lần 2.
  2. **Phân biệt đúng sai mở lại bị 400.** Ảnh hưởng: câu 1 đã xong, mở lại gửi câu 1 → 400 (FE đang tự nuốt lỗi và sang câu 2). Cần: content cho biết câu đang mở.
  3. **Sắp xếp thẻ tranh không báo thẻ nào sai.** Ảnh hưởng: xếp sai thì cả 3 thẻ quay về, trái đặc tả (chỉ thẻ sai quay về). Cần: kết quả theo từng ô (`slotResults: [{ position, optionId, matched }]`).
  4. **Tìm chi tiết vô lý: `sourceSpan` tính theo cả truyện.** Ảnh hưởng: không tô được đoạn gốc sau khi bé trả lời (đặc tả yêu cầu). Cần: span theo cảnh (+ `sceneIndex`), hoặc trả câu gốc trong kết quả, hoặc thêm `textRangeStart` cho từng cảnh.
  5. **Không có dữ liệu nét chữ.** Ảnh hưởng: Tên nhân vật và chữ cái (6) — mũi tên/chấm tô chữ không theo đúng nét (chỉ ghi "đã thử" nên không sai kết quả). Cần: dữ liệu nét chuẩn chữ cái tiếng Việt (gồm th, ng, nh…) dùng chung Web/Mobile.
  6. **Phụ huynh thiếu dữ liệu hiển thị.** Ảnh hưởng: Bản đồ quan hệ chỉ hiện "Đường nối n"; Nối nguyên nhân không có chữ thẻ "vì sao" con đã nối. Cần: `fromName/toName` cho từng đường nối, `targetText` cho lựa chọn nối.
  7. **Thiếu câu khen/nhắc soạn sẵn.** Ảnh hưởng: FE tự soạn "Em đọc hay quá!" (Đọc luân phiên), "Đoạn còn dài…" (Biên tập viên nhí `tooLong`), không có audio. Cần: `feedback` + audio cho các trường hợp này.
  8. **Ký URL media lỗi làm sập cả trang (500).** Ảnh hưởng: Kết quả đọc, popup Nghe bé đọc, Cảm nhận, rà soát truyện đã công khai — một ảnh/ghi âm ký lỗi là cả API 500 (gặp ở local với Supabase 402; product S3 gần như không bị). Cần: bắt lỗi khi ký (`url = null` + log) ở `ParentStorySummaryService`, `ParentReadAloudRecordingService`, `ParentStoryReflectionService`, `PublishedContentReviewService`; middleware trả 502/503 cho lỗi dịch vụ ngoài.
  9. **Media của tương tác 6–10 trong seed.** Ảnh hưởng: seed có đủ tương tác tuổi 6–10 nhưng không có audio/ảnh nên bé không thấy tương tác nào khi chạy local. Cần: seed kèm media (hoặc hướng dẫn tạo media cho truyện 900/902/903).

- [ ] **BE-10 — 4 câu lỗi chỉ hiện câu chung (30/11):** `UserFacingMessages.Translate` đổi câu tiếng Anh/mã chưa có trong bảng thành câu chung “Yêu cầu chưa thực hiện được…”, nên Web/Mobile không biết lỗi gì: `StoryReviewService.cs:281` “A valid text selection and edit instruction are required.”; `LISTENING_SENTENCE_NOT_BUILT` (ChildReadAloudService); `LISTENING_STEPS_BEFORE_ANSWER` (ChildListeningService); câu ghép `$"{code}: {detail}"` ở OutlineService. Nên viết lại câu tiếng Việt hoặc thêm mã vào bảng `Codes`. Nên sửa luôn các câu lẫn tiếng Anh ở nguồn (danh sách ✏️ trong `src/docs/backend-error-messages.md`) rồi bỏ dần bảng đổi câu ở Web/Mobile.

**Các mục không còn là việc thiếu ở BE:**

- [x] **Bìa cộng đồng:** CommunityStoryDto kế thừa StoryDto.CoverImageUrl; StoryService.Fill gán bìa. FE storyView.toCard đã dùng. Bỏ mục “chờ DTO trả ảnh bìa”; URL/dữ liệu thực tế cần kiểm tra riêng nếu ảnh lỗi.
- [x] **Restore có hỗ trợ đồng ý điều khoản:** ChildProfileController nhận ResumeChildProfileRequestDto; ChildProfileService.ReactivateAsync gọi EnsureConsentCurrentAsync với AcceptCurrentConsent. Việc còn thiếu ở FE-02.
- [x] **Phân quyền lộ trình:** clone/archive chỉ Moderator theo controller; FE đã kiểm tra role ở RoadmapPublishedView và RoadmapAuthoringWorkspace. Admin gọi trực tiếp nhận 403 phù hợp hợp đồng hiện tại.
- [x] **Xác nhận gói nội dung:** StoryPackageConfirmationController cho User/ContentCreator/Administrator; ConfirmPackageAsync kiểm quyền và gọi QueueReviewedMediaAsync để kiểm tra chất lượng/xếp hàng media. Không gọi API validation riêng ở FE không đồng nghĩa BE bỏ kiểm tra.

### 7.2. Frontend (FE)

- [x] **FE-01 — Nối 8 endpoint đánh giá truyện (xong 21/11, chưa chụp UI):** service `storyRatingService.ts`; popup dùng chung `components/ratings/StoryRatingDialog.tsx` (mode parent/creator); sao `components/StarRating.tsx`; Thư viện (dòng ★ + nút Đánh giá, chỉ truyện Creator); CreatorMyStories (Xem đánh giá khi đang công khai); Moderator trang `story-ratings` + `StoryRatingReviewPanel` (Admin không thấy); nhãn thông báo StoryRatingPublished/Moderated. Creator báo cáo đánh giá: cố ý chưa hiện. Yêu cầu gốc: cần màn phụ huynh xem/viết/sửa/xoá/báo cáo; Creator xem/báo cáo; Moderator xem/duyệt/ẩn trong hàng đợi. Bám DTO: rating 1–5, comment tối đa 1.000 ký tự, danh sách phân trang, summary/myRating/canRate; báo cáo gửi reason/note, ẩn gửi lý do. CanRate phụ thuộc bé Active đã mở đọc, không tự cho phép chỉ vì đăng nhập.

| Method | Route (tiền tố /api/v1) | Vai trò BE |
| --- | --- | --- |
| GET | /StoryRating/story/{storyId} | User |
| PUT | /StoryRating/story/{storyId}/me | User |
| DELETE | /StoryRating/story/{storyId}/me | User |
| POST | /StoryRating/{ratingId}/reports | User, ContentCreator |
| GET | /creator/stories/{storyId}/ratings | ContentCreator |
| GET | /StoryRatingModeration/{itemId} | Moderator |
| POST | /StoryRatingModeration/{itemId}/approve | Moderator |
| POST | /StoryRatingModeration/{itemId}/hide | Moderator |

- [ ] **FE-02 — Khôi phục khi điều khoản đổi:** `childProfileService.restoreChildProfile` và `profileLifecycleService.restore` gửi PATCH không body. ChildrenWorkspace gọi restoreChildProfile. Cần hỏi đồng ý khi cần rồi gửi `{ acceptCurrentConsent: true }` tới `PATCH /ChildProfile/{id}/restore`; không gửi true tự động. Resume đã có tham số này, không gộp cả hai thành thiếu BE.
- [ ] **FE-03 — Sửa tay tương tác nghe:** BE có `PUT /stories/{storyId}/review/listening/{interactionId}`; FE chỉ khai báo updateListeningInteraction, chưa có caller. Hook hiện xác nhận và AI tạo lại. Cần nối form nếu yêu cầu sửa tay bao gồm tương tác nghe; nhận định “sửa tay mọi phần học liệu đã xong” chưa chính xác.
- [ ] **FE-04 — Đồng bộ kiểu khoá thư viện:** ChildStoryPage trong types/childReading.ts bắt buộc isLocked/unlockStoryId; ChildReadingLibrary đọc chúng nhưng BE không trả. Thực hiện theo quyết định BE-02, tránh giữ kiểu không đúng response.
- [ ] **FE-05 — Dọn service/state chưa dùng:** getChildProfileById; completeStoryReview/completeReview; validateReview; confirmCreatorContent; approveStory chỉ được khai báo. useStoryReview chỉ reset validation về null và đang gọi confirmPackage cho Parent/Creator. Cần bỏ state/hàm dư hoặc nối nếu có nhu cầu hiển thị riêng; không tự gắn lại đủ mọi endpoint. BE đã có kiểm tra khi confirm-package nên không coi việc thiếu GET validation là thiếu kiểm tra chất lượng.
- [ ] **FE-06 — Dọn service truyện cũ:** storyManagementService create/update/remove/publish chưa có caller; audit ghi POST /Story và PATCH /Story/{id}/publish là SERVICE_ONLY. Tuy nhiên storyService.updateStoryInfo vẫn gọi PUT /Story/{id} để sửa metadata: chỉ dọn service trùng/dư, không xoá route cập nhật BE.
- [ ] **FE-07 — Sửa công cụ audit:** nhận diện caller xuống dòng và hàm tải blob. CreatorContentTab gọi creatorStatisticsService.content, ModeratorStatistics gọi moderationStatisticsService.get, PlanSettingsDialog gọi adminPaymentService.settings; hai route asset đã qua useAuthedMediaUrl và parentPackageService.asset. Không gắn API trùng để làm sạch cảnh báo.
- [x] **FE-08a — Câu lỗi Backend lẫn tiếng Anh (30/11):** `app/lib/backendMessages.ts` (`viBackendMessage`) đổi 86 câu + 5 mẫu câu còn lẫn từ kỹ thuật (StoryVersion, Child Profile, Safety Policy, Business Report, Role…) và bỏ mã quy tắc `(BR-xx)`, `(EV-xx)`; gắn ở apiClient, aiStoryCreationService, creatorService, existingStoryService, authService.resetPassword. Mobile dùng bảng giống hệt (`lib/core/network/backend_messages.dart`). Bảng đầy đủ 1.020 câu Backend → câu người dùng thấy: `src/docs/backend-error-messages.md`. Còn 4 câu Backend viết tiếng Anh/mã chưa có trong `UserFacingMessages` nên chỉ hiện câu chung (xem BE-10).
- [x] **FE-11 — Xem trước truyện có tương tác + câu đố, ngày xuất bản (30/11, đã chụp UI 390/768/1280; thẻ tương tác chụp bằng dữ liệu giả lập vì DB local chưa có truyện Creator có tương tác):** nút "Đọc thử/Xem trước như bé thấy" đổi thành "Xem trước" ở Thư viện phụ huynh, Thư viện Creator, Truyện của tôi, Truyện đã tạo; gộp hộp xem trước cũ `StoryPreview.tsx` vào `StoryPreviewDialog`. Popup chi tiết hiện "Ngày xuất bản" (`publishedAt`, ẩn khi null). Xem trước hiện thẻ tương tác (dùng lại `ListeningItemDetails`) ở đúng trang theo `sceneIndex`, chip chọn tuổi khi có nhiều bộ, trang "Câu đố cuối truyện" (dùng lại `ArtifactItems`). Nguồn: truyện Creator người khác → `GET /Story/community/{id}/learning` (BE mới, mọi vai trò xem thư viện); truyện của chính mình → API review. BE: `StoryDto.publishedAt`, `PublishStoryAsync` gán PublishedAt, `ListeningInteractionReviewDto.sceneIndex`.
- [ ] **FE-08 — Mã lỗi:** issueText.ts ở features/authoring chỉ dịch nhóm mã kiểm tra bản thảo, mã lạ trả nguyên. Bỏ số cũ “319/325” vì chưa có phép đo hiện tại và không đại diện mọi lớp xử lý lỗi. Rà các mã thực sự hiển thị ra UI cùng apiClient/error handling trước khi lập danh sách cần dịch.
- [ ] **FE-09 — Bảo trì:** LibraryWorkspace.tsx hiện 554 dòng; tách theo vùng giao diện theo quy ước khoảng 250 dòng. Không tính là thiếu chức năng.
- [ ] **FE-10 — Kiểm thử tích hợp:** QR/camera trên thiết bị thật, asset truyện gia đình với token phiên bé, restore khi đổi điều khoản, luồng đánh giá theo role; tham gia nghiệm thu BE-06. F-05 chỉ nối trạng thái giữ/hoàn và số lần tạo lại sau khi BE có hợp đồng.

**Kết quả kiểm tra API toàn bộ route Core:**

Chạy `node scripts/audit-core-api.mjs` từ src ngày 14/11: **373 endpoint = 347 CONNECTED_SOURCE + 2 webhook/alias + 11 MISSING + 13 SERVICE_ONLY**; frontendOnly = 0. Trong 24 cảnh báo:

| Phân loại sau đọc code | Số | Căn cứ |
| --- | ---: | --- |
| Đã nối nhưng audit bỏ sót | 5 | Hai GET asset; GET CreatorStatistics/content, ModerationQueue/statistics, Payment/admin/settings |
| Có luồng thay thế, không bắt buộc nối riêng | 1 | GET Payment/mismatched: Admin lọc giao dịch, xử lý mark-paid |
| Thiếu FE thật | 8 | Nhóm đánh giá ở FE-01 |
| Chỉ khai báo service, cần quyết định dọn/nối | 10 | GET ChildProfile/{id}; 7 endpoint duyệt; POST Story, PATCH Story/{id}/publish |

7 endpoint duyệt gồm POST review/story/complete, vocabulary/complete, quiz/complete; PUT review/listening/{interactionId}; GET review/validation; POST creator/stories/{storyId}/generation/confirm-content; POST review/approve. Các route review nằm dưới /stories/{storyId}/. Không cộng các hàm trùng cùng endpoint thành nhiều endpoint.

Reading slots, tạo/cài đặt gói đã có service và giao diện. Các sửa xoá tài khoản/placeholder/gỡ CommunityReview và discussionQuestions ghi nhận trước đây không đưa lại vào việc còn thiếu. Kết quả chi tiết nằm ở `src/out/core-api-audit.json` và `src/out/core-api-frontend-only.json`. Không có route FE dư trong audit không chứng minh mọi payload, quyền, dữ liệu hay hành vi runtime đều đúng.

---

## 8. Đã chốt (không làm)

- Ngoài phạm vi (tài liệu 6 mục 5): đa ngôn ngữ, nhân bản giọng nói, đọc offline, chi trả / thuế / hoàn tiền cho Creator.
- Đã bỏ: truyện rẽ nhánh, Hỏi nhân vật, câu thảo luận, Additional Supervisor và bộ 7 quyền, Assignment/Teacher, Hold Mode, dashboard và báo cáo tuần của phụ huynh, gợi ý học thích ứng, can thiệp O2O.
- Cài đặt an toàn tự lưu; bỏ thao tác "Lưu trữ truyện" của phụ huynh; trang giới thiệu không dùng dữ liệu mẫu.

Lịch sử các việc đã làm trước 10/11 xem trong git log và bản TASKS.md cũ (`git show 10ec335:TASKS.md`).
