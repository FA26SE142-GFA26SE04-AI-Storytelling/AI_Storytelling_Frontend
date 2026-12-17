# Việt hoá thông báo thao tác còn lẫn tiếng Anh

Ngày: 2026-12-15. Trạng thái: đã duyệt.

## 1. Lý do
Sau khi gửi ý tưởng truyện, toast hiện "Input đã được chấp nhận và đang chờ bàn giao Generate Outline.". Câu này backend viết sẵn trong controller. Backend chỉ dịch câu lỗi ném ra qua `ExceptionHandlingMiddleware`, không dịch `message` do controller tự trả. Frontend có bảng `EXACT` trong `lib/backendMessages.ts` nhưng chưa có các câu này.

## 2. Mục tiêu / Không làm
**Mục tiêu:** các thông báo thao tác ở mục 3 hiện hoàn toàn bằng tiếng Việt dễ hiểu.

**Không làm**
- Không sửa backend: bảng dịch ở frontend dùng được ngay với backend đang chạy và cùng đợt deploy với bản sửa form ý tưởng.
- Không dịch các câu tải dữ liệu "Lấy … thành công.": frontend không hiện chúng.
- Không đổi luồng xử lý, trạng thái hay mã lỗi.

## 3. Bảng dịch (thêm vào `EXACT`)

| Câu backend | Câu hiển thị |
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

Câu "Truyện chưa được duyệt công khai" và "chưa được phát hành hoặc giao cho bé" phải giữ, để người dùng không hiểu nhầm là truyện đã tới tay trẻ.

## 4. File cần sửa
- `src/app/lib/backendMessages.ts`: thêm các câu trên vào `EXACT`.
- `src/tests/unit/lib/backendMessages.test.ts`
- `src/docs/backend-error-messages.md`: bổ sung các câu trên.

## 5. Test cần viết
1. Từng câu ở cột trái ra đúng câu ở cột phải.
2. Service gửi ý tưởng của creator nhận 202 với câu `input_accepted` → `message` là câu tiếng Việt, `data` giữ nguyên.

## 6. Ràng buộc
- Chạy từ `src/`: `npx vitest run tests/unit/lib tests/unit/services`, `npx tsc --noEmit`, `npm run build`.
- Test `coreCompletion.test.ts` đang fail từ trước (danh sách API lỗi thời), không thuộc phạm vi.
- Không sửa kỳ vọng của test cũ. Không commit.
