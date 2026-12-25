# Thiết kế: trang "Nâng cấp gói" bản 2 (bố cục I)

- **Ngày:** 2026-12-25
- **Trạng thái:** Bố cục I đã duyệt; bản thiết kế này chờ duyệt.
- **Phạm vi:** Chỉ Frontend, trang `/app/account-payment` của phụ huynh. Tạo nhánh mới từ `origin/main` (đã có PR #256).
- **Thay thế:** phần bố cục của `2026-12-25-parent-plan-page-design.md`. Quy tắc mua và các câu xác nhận ở bản đó vẫn đúng.

## 1. Lý do

Người dùng xem bản đang chạy và nhận xét: khó nhìn, không biết gói bổ sung ở đâu, tưởng thiếu gói bổ sung lượt đọc, và không thấy mô tả tính năng của gói. Nguyên nhân: mọi khối đều là khung trắng viền mảnh; gói bổ sung chỉ là một dòng chữ không tiêu đề; gói lượt đọc bị ẩn mà không nói lý do; trợ lý viết và lộ trình mẫu chỉ có trong hộp xác nhận.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu:** phụ huynh thấy còn bao nhiêu lượt, mua thêm loại lượt đó ngay tại chỗ, và đọc đủ tính năng của từng gói trước khi bấm mua.

**Không làm:** không đổi Backend, giá, quy tắc mua, hộp thanh toán QR, bảng lịch sử giao dịch và trang Creator.

**Phản mục tiêu:** bán gói bổ sung mà mua xong không được cộng gì; ẩn gói mà không giải thích; ghi quyền lợi mà gói không có.

## 3. Phương án

| Cách | Đánh giá |
|---|---|
| F. Ba khối có tiêu đề | Rõ, nhưng gói bổ sung vẫn tách khỏi số lượt nó cộng vào |
| G. Hai tab | Gọn, nhưng phải bấm mới thấy gói bổ sung |
| H. Hai cột | Nhiều thứ cùng lúc, phải xếp lại trên điện thoại |
| **I. Gói bổ sung nằm cạnh số lượt (chọn)** | Thấy hết lượt là thấy nút mua ngay |
| J. Bảng so sánh | Chật trên điện thoại |
| K. Chọn rồi thanh toán | Thêm một bước, gói bổ sung ở xa |

## 4. Bố cục

Đang có gói: 4.1, 4.2, 4.3, 4.4. **Chưa có gói:** 4.1, 4.3, 4.2, 4.4 (gói tháng lên trước). Đổi thứ tự trong HTML, không dùng CSS `order`, để bàn phím và trình đọc màn hình đi đúng thứ tự.

### 4.1. Gói của bạn

Một hàng: tên gói hoặc "Miễn phí", "Dùng đến {ngày}", và "Tiếp theo: {gói} từ {ngày}" nếu đã trả trước. Không được xem lượt (`showQuota` sai): ẩn phần này.

### 4.2. Hai ô lượt, mỗi ô kèm gói bổ sung

Hai ô cạnh nhau, xếp dọc khi hẹp. Mỗi ô: tên, trạng thái cỡ chữ `--fs-2xl`, dòng phụ, rồi khối nền vàng nhạt có tiêu đề chữ thật "Gói bổ sung".

| | Ô "Truyện AI" | Ô "Đọc truyện" |
|---|---|---|
| Trạng thái | "Còn {n} lượt" hoặc "Hết lượt" | "Còn {hạn mức − đã dùng, tối thiểu 0} lượt", "Hết lượt" hoặc "Không giới hạn" |
| Dòng phụ | Đang có gói và có lượt không hết hạn: "Trong đó {n} lượt không hết hạn" | Có hạn mức: "Đã đọc {đã dùng}/{hạn mức} lần · làm mới ngày {ngày}". Không giới hạn và có gói: "Đến {ngày hết gói}" |

- Cách tính cũ (`NewStories` hoặc thiếu `libraryLimitRule`): trạng thái "Còn {n} truyện mới", dòng phụ "Truyện mới: {đã dùng}/{hạn mức} · làm mới ngày {ngày}".
- Thiếu `benefits` hoặc số đã dùng: ô "Đọc truyện" không ghi trạng thái, vẫn hiện gói bổ sung.
- `showQuota` sai: hai ô chỉ có tên và gói bổ sung. Đang tải: trạng thái "…".
- Hết lượt đọc: giữ câu giải thích cách tính lượt và câu gợi ý nâng cấp hiện có, đặt trong ô "Đọc truyện". Bỏ câu "Bạn có thể mua … bên dưới" vì nút đã ở ngay đó.

**Xếp gói bổ sung vào ô:** có lượt đọc và không có lượt AI thì vào ô "Đọc truyện"; có lượt AI thì vào ô "Truyện AI"; còn lại (chỉ thêm hồ sơ hoặc trợ lý viết) thì hiện ở một hàng nền vàng riêng dưới hai ô, dùng tên gói. Một ô có nhiều gói thì mỗi gói một hàng. Không có gói nào đang bán cho ô đó thì ẩn khối vàng.

**Mỗi hàng gói bổ sung:** phần cộng thêm (`addOnParts`), giá, và nút "Mua thêm". Không mua được thì **thay nút bằng lý do**, theo thứ tự kiểm tra:

| Điều kiện | Hiện |
|---|---|
| Biết chắc chưa có gói | "Đăng ký gói tháng trước để mua thêm" |
| Gói chỉ cộng lượt đọc và `benefits.weeklyNewLibraryStories === null` | "Bạn đang đọc không giới hạn, chưa cần mua" |
| `isPurchasable` sai | `lockedReason`, hoặc "Chưa mua được lúc này" nếu trống |

Dưới các gói, ghi một lần: "Lượt mua thêm hết hạn cùng gói tháng." Không hiện câu này khi chưa có gói.

### 4.3. Gói tháng

Tiêu đề "Gói tháng". Lưới 3 cột, xếp dọc khi hẹp, thứ tự từ Backend. Mỗi thẻ: tên, giá kèm "/ tháng", câu "Hợp với", danh sách tính năng hiện sẵn, một nút thẳng hàng đáy.

**Câu "Hợp với"** suy từ quyền lợi, không theo tên hay mã gói, để Admin thêm gói vẫn đúng. Lấy dòng khớp đầu tiên:

| Điều kiện | Câu |
|---|---|
| Có lượt AI | "Hợp với nhà muốn có truyện riêng cho con" |
| Trên 4 hồ sơ bé | "Hợp với nhà đông bé, đọc nhiều" |
| Còn lại | "Hợp với nhà đọc đều, dùng truyện có sẵn" |

**Danh sách tính năng** (mỗi dòng một biểu tượng, số lấy từ Backend):

| Tính năng | Chữ |
|---|---|
| Đọc truyện | "{n} lần đọc mỗi tháng cho cả nhà", dòng phụ "Khoảng {n/30 làm tròn xuống} truyện mỗi ngày" khi n ≥ 30. `null`: "Đọc không giới hạn" |
| Hồ sơ | "Tối đa {n} bé" |
| Truyện AI | "{n} truyện AI mỗi tháng"; bằng 0: "Không kèm truyện AI", chữ mờ |
| Trợ lý viết | "{n} lượt trợ lý viết mỗi ngày"; bằng 0 thì bỏ dòng |
| Lộ trình | "Lộ trình đọc mẫu cho bé"; gói không có thì bỏ dòng |

- Thiếu `benefits`: chỉ hiện "Đọc không giới hạn", "Tối đa 4 bé" và dòng truyện AI như hiện nay; không ghi trợ lý viết hay lộ trình.
- Không ghi hạn mức đọc to: theo tài liệu gói, hệ thống mới lưu số này, chưa áp dụng.
- Gói đang dùng (`Renew` khi đang có gói): nền xanh nhạt, viền xanh 2px, nhãn "Đang dùng", nút xanh đặc. Gói khác dùng nút viền. Chưa có gói: mọi nút "Đăng ký" cùng kiểu xanh đặc.
- **Quyền lợi hiện tại khác quyền lợi khi gia hạn:** trên thẻ đang dùng, nếu chu kỳ hiện tại không giới hạn lượt đọc còn gói đang bán có hạn mức, thêm ngay trên danh sách câu "Quyền lợi khi gia hạn:". Ô "Đọc truyện" đã ghi "Không giới hạn · Đến {ngày}" nên hai chỗ không mâu thuẫn.
- Nhãn nút, gói bị khóa và `lockedReason` giữ như hiện tại.

### 4.4. Dòng cuối

Giữ nguyên hai câu hiện có (không tự gia hạn; chia sẻ truyện dùng 1 lượt AI). Lịch sử giao dịch ở dưới, giữ nguyên.

## 5. Hộp xác nhận

Giữ nguyên toàn bộ, kể cả câu chi tiết của gói tháng.

## 6. Hình thức

- Khung ngoài nền `--panel`. Màu có nghĩa: **vàng = gói bổ sung**, **xanh = gói đang dùng và nút của gói tháng**. Không dùng vàng cho việc khác trên trang này.
- Nền vàng nhạt: `color-mix(in srgb, var(--gold) 22%, var(--panel))`, chữ `--text`. Nền xanh nhạt: `--surface`. Không viết cứng mã màu, không nền chuyển màu, không `opacity` để làm mờ.
- Nút "Mua thêm" dùng lớp `btn-gold` sẵn có (chữ `--on-gold`, đọc được ở cả hai chế độ).
- Tiêu đề khối `--fs-lg`, nội dung `--fs-md`, chữ phụ không nhỏ hơn `--fs-sm`. Chữ đạt tương phản 4,5:1 ở cả sáng và tối.
- "Gói bổ sung", "Gói tháng" là thẻ tiêu đề thật. Nút "Mua thêm" có `aria-label` gồm phần cộng thêm và giá, vì trang có nhiều nút cùng chữ.
- Rộng tối đa 900px, không tràn ngang ở 375px, giá không bị ngắt dòng.

## 7. File cần sửa

| File | Việc |
|---|---|
| `src/app/features/account/ParentPlans.tsx` | Bố cục mới, mô tả gói, xếp gói bổ sung vào ô |
| `src/app/features/account/PaymentSection.tsx` | Bỏ câu gợi ý "mua … bên dưới" và biến chỉ phục vụ câu đó |
| `src/app/styles/features/children/children.css` | Sửa nhóm lớp `.pp-*` |
| `src/tests/unit/account/paymentSectionLibraryLimit.test.tsx` | Cập nhật và thêm test |

## 8. Test

**Thêm test:**
- Đủ hai gói bổ sung trong ba tình trạng: có gói và có hạn mức (hai nút); đọc không giới hạn (gói lượt đọc hiện lý do, gói AI có nút); chưa có gói (cả hai hiện lý do, không có nút).
- Gói bổ sung nằm đúng ô; gói hỗn hợp vào ô "Truyện AI"; gói chỉ thêm hồ sơ vào hàng riêng; khóa vì chu kỳ sắp hết thì hiện `lockedReason`.
- Thứ tự khối đổi khi chưa có gói.
- Trạng thái ô đọc: còn lượt, hết lượt, đã dùng vượt hạn mức vẫn là "Hết lượt", không giới hạn, cách tính cũ, thiếu `benefits`.
- Thẻ gói: đủ năm tính năng; bỏ dòng gói không có; 29, 30, 60 lượt; thiếu `benefits`; ba câu "Hợp với".
- Câu "Quyền lợi khi gia hạn:" chỉ có trên thẻ đang dùng khi quyền lợi giảm từ không giới hạn.

**Được sửa kỳ vọng cũ:** các test khóa chữ trên thẻ gói, dòng số lượt, tiêu đề "Cần thêm …?", hai test ẩn gói bổ sung, và câu gợi ý "Bạn có thể mua". Test về hộp xác nhận, nhãn "Đang dùng" và trang Creator không được đổi.

**Kiểm:** `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` (chạy trong `src`). Xem thật ở 1280px và 375px, sáng và tối, với ba trạng thái: chưa có gói, Gói Đọc đã hết lượt, Gói Sáng tạo đọc không giới hạn.

## 9. Claude tự quyết, cần người dùng xem

- Số chính xác ("60 lần đọc mỗi tháng cho cả nhà") là chữ chính, "Khoảng 2 truyện mỗi ngày" là chữ phụ.
- Backend vẫn cho mua lượt đọc khi đang không giới hạn; chặn ở Backend là việc riêng, chưa làm.
