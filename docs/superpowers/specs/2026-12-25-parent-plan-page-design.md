# Thiết kế: trang "Nâng cấp gói" dễ nhìn cho phụ huynh

- **Ngày:** 2026-12-25
- **Trạng thái:** Bố cục (bản E) đã duyệt; bản thiết kế này chờ duyệt.
- **Phạm vi:** Chỉ Frontend, trang `/app/account-payment` của phụ huynh. Tạo nhánh mới từ `origin/main`.

## 1. Lý do

Ba thẻ gói lặp gần như cùng một danh sách chữ nhỏ nên khó thấy khác nhau ở đâu. Gói mua thêm to ngang gói chính. Không có dấu hiệu gói đang dùng. Tài khoản đang đọc không giới hạn vẫn thấy nút mua lượt đọc dù mua xong không được cộng gì.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu:** phụ huynh nhìn một màn hình là biết đang dùng gói nào, mỗi gói đủ cho mấy bé, đọc được bao nhiêu và có truyện AI không.

**Không làm:** không đổi Backend, giá, quy tắc mua, hộp thanh toán QR, bảng lịch sử giao dịch và trang Creator. Không gắn nhãn "Phổ biến nhất".

**Phản mục tiêu:** phụ huynh trả tiền mà chưa được báo ngày bắt đầu gói, số ngày bị mất khi nâng cấp, hoặc phần lượt đọc và hồ sơ bị giảm; chữ hoặc nút khó đọc ở chế độ tối.

## 3. Phương án

| Cách | Đánh giá |
|---|---|
| A. Thẻ có 4 dòng số | Dễ so sánh nhưng còn nhiều chữ |
| B. Bảng so sánh | Chật trên điện thoại |
| C, D. Danh sách chọn, một nút | Gọn, nhưng nhiều chữ nhỏ, người dùng thấy khó nhìn |
| **E. Ba thẻ trắng, mỗi thẻ 3 ý (chọn)** | Ít chữ, giá lớn, thẳng hàng |

## 4. Bố cục từ trên xuống

### 4.1. Gói đang dùng (một dải, không viền)

- Trái: tên gói hoặc "Miễn phí", dưới là "Dùng đến {ngày}". Có gói trả trước thì thêm "Tiếp theo: {gói} từ {ngày}".
- Phải: dòng lượt AI và dòng lượt đọc.
  - AI: "Còn {n} lượt tạo truyện AI" hoặc "Đã hết lượt tạo truyện AI". Đang có gói và có lượt không hết hạn (`trialCredits + otherCredits > 0`) thì thêm "{n} lượt không hết hạn".
  - Đọc: "Đọc không giới hạn", hoặc "Đã đọc {đã dùng}/{hạn mức} lần · làm mới ngày {ngày}". Chu kỳ còn theo cách tính cũ (`NewStories`) thì ghi "Truyện mới: {đã dùng}/{hạn mức} · làm mới ngày {ngày}".
- Hết lượt đọc: giữ các câu giải thích và gợi ý mua thêm hoặc nâng cấp hiện có, đặt thành một dòng dưới dải này.
- Không được xem lượt (`canQuota` sai): ẩn dải.

### 4.2. Các gói tháng

- Lưới 3 cột, tự xếp dọc khi hẹp. Thứ tự lấy từ Backend. Mỗi thẻ có tên, giá cỡ lớn, 3 ý có biểu tượng và một nút; các nút thẳng hàng đáy.

| Ý | Nội dung |
|---|---|
| Đọc | Hạn mức `null`: "Đọc không giới hạn". Từ 30 lượt: "Khoảng {n} truyện mỗi ngày", n = hạn mức chia 30, làm tròn **xuống**. Dưới 30: "{n} lần đọc mỗi tháng" |
| Hồ sơ | "Tối đa {n} bé" |
| Truyện AI | "{n} truyện AI mỗi tháng"; bằng 0 thì "Không có truyện AI", chữ mờ và dấu trừ |

- Backend không trả `benefits`: dùng giá trị thay thế như hiện tại (đọc không giới hạn, 4 bé).
- **Gói đang dùng** là gói có loại thay đổi `Renew` khi đang có gói: viền xanh 2px, nhãn "Đang dùng", nút xanh đặc. Các gói khác dùng nút viền.
- Chưa có gói: mọi nút "Đăng ký" cùng kiểu xanh đặc, không đẩy riêng gói nào.
- Nhãn nút giữ như hiện tại: Đăng ký, Gia hạn, Nâng cấp, Chuyển gói, Mua gói. Gói không mua được: nút tắt và hiện `lockedReason`.

### 4.3. Mua thêm (mỗi gói một dòng)

- Trái: tiêu đề và "{phần cộng thêm} · {giá}". Phải: nút "Mua thêm".
- Tiêu đề: chỉ bán lượt AI thì "Cần thêm truyện AI?"; chỉ bán lượt đọc thì "Cần thêm lượt đọc?"; còn lại dùng tên gói.
- Ẩn cả phần này khi biết chắc tài khoản chưa có gói.
- Ẩn gói **chỉ bán lượt đọc** khi chu kỳ đang dùng không giới hạn lượt đọc (`benefits.weeklyNewLibraryStories === null`). Gói có kèm quyền lợi khác vẫn hiện.
- Gói đang bị khóa vì chu kỳ sắp hết: nút tắt và hiện `lockedReason`.

### 4.4. Dòng cuối

"Giá mỗi tháng. Không tự gia hạn, không tự trừ tiền." Tiếp theo là câu hiện có về việc chia sẻ truyện lên cộng đồng dùng 1 lượt AI. Chỉ hiện khi có gói đang bán. Lịch sử giao dịch ở dưới, giữ nguyên.

## 5. Hộp xác nhận

Giữ nguyên mọi câu hiện có về ngày bắt đầu, ngày không quy đổi, giảm lượt đọc và giảm hồ sơ. Với gói tháng, thêm một câu chi tiết ở cuối, chỉ gồm phần gói có:

> Mỗi tháng có 60 lần đọc cho cả nhà (mỗi lần bắt đầu đọc một truyện tính 1 lần), 5 lượt trợ lý viết mỗi ngày, có lộ trình mẫu cho bé.

Hạn mức `null` thì ghi "đọc không giới hạn". Gói không trả `benefits` thì bỏ câu này. Gói có lượt AI thì thêm "Lượt AI chưa dùng không chuyển sang tháng sau."

## 6. Hình thức

- Các mục 4.1 đến 4.4 nằm trong một khung nền `var(--panel)` (trắng ở chế độ sáng, tối ở chế độ tối), viền `--line`; thẻ gói cũng nền `--panel`. Không dùng nền chuyển màu, không viết cứng mã màu.
- Màu xanh chỉ dành cho gói đang dùng, nút và biểu tượng.
- Chữ nội dung `--fs-md` (15px), giá `--fs-2xl`, chữ phụ không nhỏ hơn `--fs-sm`. Không làm mờ bằng `opacity`; dùng `--muted`.
- Nhãn "Đang dùng" là chữ thật để trình đọc màn hình đọc được; biểu tượng có `aria-hidden`.
- Trang rộng tối đa 900px như hiện tại. Không tràn ngang ở 375px.

## 7. File cần sửa

| File | Việc |
|---|---|
| `src/app/features/account/ParentPlans.tsx` (mới) | Dải gói đang dùng, thẻ gói, dòng mua thêm. Tách ra vì `PaymentSection.tsx` đã hơn 350 dòng |
| `src/app/features/account/PaymentSection.tsx` | Dùng component mới, thêm câu chi tiết vào hộp xác nhận, bỏ phần không còn dùng |
| `src/app/features/account/addOnText.ts` | Cho dùng chung phần mô tả quyền lợi cộng thêm |
| `src/app/styles/features/children/children.css` | Style mới, bỏ lớp không còn dùng. **Giữ `.plan-group`** vì trang Creator dùng |
| `src/tests/unit/account/paymentSectionLibraryLimit.test.tsx` | Cập nhật và thêm test |

## 8. Test

**Thêm test:** 60, 100, 120 lượt ra 2, 3, 4 truyện mỗi ngày; 29 lượt và không giới hạn; gói không có truyện AI; nhãn "Đang dùng" chỉ ở đúng một gói khi có hai gói cùng loại; chưa có gói thì ẩn phần mua thêm; đọc không giới hạn thì ẩn gói chỉ bán lượt đọc nhưng vẫn hiện gói bán lượt AI; gói bị khóa; câu chi tiết trong hộp xác nhận; `benefits` thiếu.

**Được sửa kỳ vọng cũ:** chỉ các test khóa chữ trên thẻ gói, dòng lượt đọc, nhãn nguồn lượt AI, tiêu đề nhóm "Gói tháng / Mua thêm", và câu xác nhận có thêm câu chi tiết. Test về ngày bắt đầu, giảm lượt, giảm hồ sơ phải giữ nguyên phần đang kiểm. Test trang Creator không được đổi.

**Kiểm:** `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` (chạy trong `src`). Xem thật ở 1280px và 375px, chế độ sáng và tối, với ba trạng thái: chưa có gói, đang dùng Gói Đọc, đang dùng Gói Sáng tạo không giới hạn lượt đọc.

## 9. Claude tự quyết, cần người dùng xem

- Ghi "Khoảng 2 truyện mỗi ngày" thay vì "2 truyện mỗi ngày", vì đây là số trung bình.
- Các nhãn chi tiết theo nguồn lượt AI ("Kèm Gói Sáng tạo: 4"…) gộp thành một số, chỉ tách riêng lượt không hết hạn.
- Chặn mua lượt đọc ở Backend khi chu kỳ không giới hạn là việc riêng, chưa làm ở đây.
