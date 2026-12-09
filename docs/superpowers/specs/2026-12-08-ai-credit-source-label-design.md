# Đổi nhãn nguồn lượt AI "Gói tháng" thành "Kèm <tên gói>"

Ngày: 2026-12-08. Trạng thái: đã duyệt (người dùng chọn "Kèm Gói Sáng tạo").

## 1. Lý do
Ở màn Nâng cấp gói của phụ huynh, ô "Gói của bạn" hiện tổng lượt tạo truyện AI và dưới đó là các nhãn nguồn: `Gói tháng: 4`, `Gói bổ sung: 2`, `Dùng thử: 1`, `Lượt khác: n`. Người dùng đọc "Gói tháng" thành tên một gói, không hiểu đây là lượt AI tặng kèm gói đang dùng.

## 2. Mục tiêu / Không làm
**Mục tiêu**
- Nhãn nguồn `cycleCredits` hiện `Kèm <tên gói hiện tại>`, ví dụ `Kèm Gói Sáng tạo: 4`.
- Khi không có gói hiện tại (`quota.plan` null) mà vẫn còn `cycleCredits > 0`, hiện `Kèm gói tháng`.

**Không làm**
- Không đổi các nhãn `Gói bổ sung`, `Dùng thử`, `Lượt khác`.
- Không đổi màn admin (`AdminSystem.tsx` "Gói tháng · Gói bổ sung") và màn thống kê doanh thu.
- Không đổi API, DTO, backend.

## 3. Quy tắc
- Lấy tên gói từ `quota.plan?.planName` (đúng tên đang hiện ở dòng "Gói của bạn"), không ghi cứng "Gói Sáng tạo", vì tên gói do Admin cấu hình.
- Định dạng: `Kèm ${planName}: ${n}` (giữ cách hiển thị pill `{k}: {n}` hiện có).
- Nhãn vẫn bị ẩn khi `cycleCredits` bằng 0, như hiện nay.

## 4. File cần sửa
- `src/app/features/account/PaymentSection.tsx` (mảng `credits`, khoảng dòng 184–186)
- Test: `src/tests/unit/account/paymentSectionLibraryLimit.test.tsx` (hoặc file test PaymentSection phía phụ huynh phù hợp)

## 5. Test cần viết
- Quota có `plan.planName = 'Gói Sáng tạo'`, `cycleCredits = 4` → có chữ `Kèm Gói Sáng tạo: 4`, không còn chữ `Gói tháng: 4`.
- Quota có `plan = null`, `cycleCredits = 2` → có chữ `Kèm gói tháng: 2`.
- Quota có `addOnCredits = 2` → vẫn hiện `Gói bổ sung: 2`.

## 6. Ràng buộc
- Theo `src/AGENTS.md`: import bằng `@/app/...`, chữ tiếng Việt, không mock trong `app/`.
- Chạy từ `src/`: `npx vitest run tests/unit/account`, `npx tsc --noEmit`.
