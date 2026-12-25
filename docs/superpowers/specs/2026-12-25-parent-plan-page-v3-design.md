# Thiết kế: trang "Nâng cấp gói" bản 3 (mẫu C, có hình minh hoạ)

- **Ngày:** 2026-12-25
- **Trạng thái:** Mẫu C đã duyệt; bản thiết kế này chờ duyệt.
- **Phạm vi:** Chỉ Frontend, trang `/app/account-payment` của phụ huynh. Tạo nhánh mới từ `origin/main` (đã có PR #257).
- **Thay thế:** bố cục (mục 4) và hình thức (mục 6) của `2026-12-25-parent-plan-page-v2-design.md`. Các quy tắc nghiệp vụ ở đó vẫn đúng, trừ chỗ ghi khác bên dưới.

## 1. Lý do

Người dùng thấy bản 2 chưa đẹp: chỉ có khung và chữ, trong khi Taletale có sẵn linh vật ếch, hoa sen, lá sen. Bố cục cũng chưa hợp lý: trang tên "Nâng cấp gói" mà gói tháng nằm dưới hai ô lượt lớn.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu:** nhìn hình là phân biệt được ba gói; trang đi theo thứ tự "đang có gì, đổi gói nào, mua lẻ gì"; hết lượt thì một lần bấm là tới gói bổ sung.

**Không làm:** không đổi Backend, giá, quy tắc mua, hộp xác nhận, hộp thanh toán QR, bảng lịch sử giao dịch và trang Creator. Không thêm ảnh mới, không dùng `landing-storybooks.png` (2,4 MB).

**Phản mục tiêu:** hình lấn át giá và tính năng; phụ huynh lại không tìm thấy gói bổ sung; bán gói mà mua xong không được cộng gì.

## 3. Phương án

| Cách | Đánh giá |
|---|---|
| A. Đầm sen, hai ô lượt lớn ở đầu trang | Đẹp nhưng gói tháng bị đẩy xuống, tên gói lặp hai lần |
| B. Kệ sách, gói là bìa truyện | Nổi bật nhưng nhiều màu mạnh, tranh nặng |
| **C. Hình của A, xếp lại thứ tự (chọn)** | Gói tháng lên trước, gói bổ sung có phần riêng |

## 4. Bố cục từ trên xuống

Thứ tự giống nhau cho mọi tài khoản, kể cả chưa có gói. Tiêu đề trang "Nâng cấp gói" giữ nguyên. Bỏ khung trắng bao ngoài; các khối nằm thẳng trên nền trang.

### 4.1. Dải "Gói đang dùng" (nền xanh đậm, chữ trắng)

- Trái: "Gói đang dùng", tên gói hoặc "Miễn phí", "Đến {ngày}", và "Tiếp theo: {gói} từ {ngày}" nếu đã trả trước.
- Phải: hai cột nhỏ "Truyện AI" và "Đọc truyện", mỗi cột có trạng thái và dòng phụ. Chữ và cách tính giữ đúng mục 4.2 bản 2 (còn lượt, hết lượt, không giới hạn, cách tính cũ, lượt không hết hạn, thiếu `benefits`). Bỏ dòng phụ "Đến {ngày}" khi không giới hạn vì ngày đã có bên trái.
- **Nút "Mua thêm"** (vàng, có mũi tên xuống) hiện cạnh trạng thái "Hết lượt" khi có ít nhất một gói bổ sung **mua được ngay** cho loại lượt đó. Bấm thì cuộn tới phần Gói bổ sung và đưa tiêu điểm bàn phím vào tiêu đề phần đó; người dùng chọn giảm chuyển động thì nhảy thẳng, không cuộn mượt. Nút này không mua gì. `aria-label`: "Xem gói bổ sung cho {Truyện AI | Đọc truyện}".
- Hết lượt đọc: câu giải thích và gợi ý nâng cấp hiện có nằm thành một dòng ở cuối dải.
- `showQuota` sai: ẩn dải. Đang tải: "…".

### 4.2. Gói tháng

Tiêu đề "Gói tháng", dòng phụ "Chọn gói hợp với nhà mình. Không tự gia hạn, không tự trừ tiền."

Mỗi thẻ: hình minh hoạ, tên, câu ngắn, giá "/ tháng", tính năng, một nút. Lưới 3 cột, tự xếp dọc khi hẹp.

**Hình và câu ngắn** suy từ quyền lợi, không theo tên gói. Lấy dòng khớp đầu tiên:

| Điều kiện | Hình | Nền hình | Câu ngắn |
|---|---|---|---|
| Có lượt AI | Ếch cầm đũa phép, sao | Hồng sen | "Truyện riêng cho con" |
| Trên 4 hồ sơ bé | Ếch lớn và hai ếch con | Xanh trời | "Nhà đông bé, đọc nhiều" |
| Còn lại | Ếch đọc sách | Xanh lá | "Nhà đọc đều mỗi ngày" |

**Tính năng:** cùng quy tắc bản 2 (bỏ dòng gói không có, thiếu `benefits` thì không đoán), nhưng ghi gọn: "{n} lần đọc mỗi tháng", "Tối đa {n} bé", "{n} truyện AI mỗi tháng" hoặc "Không kèm truyện AI", "{n} lượt trợ lý viết mỗi ngày", "Lộ trình đọc mẫu cho bé". Con số in đậm. Bỏ dòng "Khoảng {n} truyện mỗi ngày". Dấu đầu dòng là dấu tích trong vòng tròn cùng tông nền hình; phần không có dùng dấu trừ xám.

Dưới ba thẻ ghi một lần: "Số lần đọc dùng chung cho cả nhà." Chỉ hiện khi có gói có hạn mức.

**Giữ nguyên bản 2:** nhãn "Đang dùng" và viền xanh, dòng "Quyền lợi khi gia hạn:", kiểu nút, gói bị khóa.

### 4.3. Gói bổ sung

Tiêu đề "Gói bổ sung", dòng phụ "Mua lẻ khi thiếu lượt. Dùng đến hết gói tháng hiện tại." Tài khoản chưa có gói thì dòng phụ là "Đăng ký gói tháng trước để mua thêm."

- Mọi gói bổ sung đang bán đều hiện, mỗi gói một thẻ ngang nền vàng nhạt, hai cột, xếp dọc khi hẹp. Thứ tự: có lượt AI, có lượt đọc, còn lại.
- Mỗi thẻ: hình nhỏ (đũa phép cho lượt AI, quyển sách cho lượt đọc, lá sen cho loại khác), "Thêm {phần cộng thêm}", giá, và nút "Mua thêm" **hoặc** lý do chưa mua được. Thứ tự kiểm tra lý do giữ nguyên bản 2.
- Chưa có gói: lý do đã nằm ở dòng phụ nên không lặp lại trong từng thẻ; thẻ không có nút.
- Không có gói bổ sung nào đang bán: ẩn cả phần.

### 4.4. Dòng cuối

Chỉ còn câu "Chia sẻ truyện lên cộng đồng: tạo tranh và giọng đọc cho bản chia sẻ dùng 1 lượt AI." Câu không tự gia hạn đã chuyển lên 4.2. Lịch sử giao dịch ở dưới, giữ nguyên.

## 5. Hình minh hoạ

- Component mới `PlanArt` ghép từ `Frog` (`animated={false}`) và `Lotus` có sẵn, thêm sách, đũa phép, lá sen, sao bằng SVG. Không vẽ lại linh vật, để ếch luôn giống các trang khác.
- Hình đứng yên, nằm trong vùng `aria-hidden`; tên gói đã nói đủ ý.
- Chiều cao vùng hình 124px, không cắt mất đầu ếch ở mọi cỡ màn hình.

## 6. Hình thức

- Màu lấy từ token: dải trên cùng trộn `--primary-strong` với `--scrim`; nền hình trộn `--primary`, `--sky`, `--lotus` với `--panel`; thẻ gói bổ sung trộn `--gold` với `--panel` như bản 2. Chỉ hình vẽ minh hoạ được viết màu trực tiếp, đúng quy ước của repo.
- Nút dùng lớp có sẵn: `btn-p`, `btn-s`, `btn-gold`.
- Cỡ chữ theo thang `--fs-*`, tên gói và tiêu đề dùng Baloo 2, nội dung `--fs-md`, chữ phụ không nhỏ hơn `--fs-sm`. Tương phản chữ đạt 4,5:1 ở cả sáng và tối, gồm chữ trắng trên dải xanh.
- Rộng tối đa 900px, không tràn ngang ở 375px, giá không bị ngắt dòng.

## 7. File cần sửa

| File | Việc |
|---|---|
| `src/app/features/account/PlanArt.tsx` (mới) | Hình của ba loại gói tháng và ba loại gói bổ sung |
| `src/app/features/account/ParentPlans.tsx` | Bố cục mới |
| `src/app/features/account/PaymentSection.tsx` | Chỉ sửa nếu cần truyền thêm dữ liệu; không đổi luồng mua |
| `src/app/styles/features/children/children.css` | Sửa nhóm lớp `.pp-*`. Giữ `.plan-page`, `.plan-group` vì trang Creator dùng |
| `src/tests/unit/account/paymentSectionLibraryLimit.test.tsx` | Cập nhật và thêm test |

`ParentPlans.tsx` quá khoảng 250 dòng thì tách phần gói bổ sung ra file riêng, theo quy ước repo.

## 8. Test

**Thêm test:**
- Thứ tự "Gói đang dùng, Gói tháng, Gói bổ sung" giống nhau khi có gói và chưa có gói.
- Nút "Mua thêm" trên dải: hiện khi hết lượt và có gói mua được; ẩn khi còn lượt, khi chưa có gói, khi gói bị khóa; bấm thì đưa tới phần Gói bổ sung và **không** gọi mua.
- Hình và câu ngắn đúng cho ba loại gói, kể cả gói bị đổi tên.
- Chưa có gói: dòng phụ ghi lý do, không có nút, lý do không lặp trong thẻ.
- Đang đọc không giới hạn: gói lượt đọc hiện lý do, gói AI có nút.
- Gói bổ sung chỉ thêm hồ sơ và gói hỗn hợp vẫn hiện đúng.
- "Số lần đọc dùng chung cho cả nhà." chỉ hiện khi có gói có hạn mức.

Test giả lập hook của React nên giả lập luôn `PlanArt` (nó dùng `Frog`, có hook riêng); thêm một test riêng cho `PlanArt` bằng `renderToStaticMarkup`.

**Được sửa kỳ vọng cũ:** thứ tự khối, vị trí gói bổ sung, chữ tính năng trên thẻ, câu "Hợp với", "Lượt mua thêm hết hạn…", và dòng cuối. Test về hộp xác nhận, trạng thái số lượt, nhãn "Đang dùng" và trang Creator phải giữ nguyên phần đang kiểm.

**Kiểm:** `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` (chạy trong `src`). Xem thật ở 1280px và 375px, sáng và tối, với ba trạng thái: chưa có gói, Gói Đọc hết lượt đọc, Gói Sáng tạo đọc không giới hạn. Bấm thử nút "Mua thêm" trên dải.

## 9. Claude tự quyết, cần người dùng xem

- Nút dùng kiểu có vân lá sẵn có của Taletale thay vì nút trơn như hình mẫu, để giống các trang khác.
- Hình đứng yên, không có ếch nhảy, để không làm phân tâm lúc chọn gói.
- Bỏ "Khoảng 2 truyện mỗi ngày" như hình mẫu đã duyệt; số chính xác vẫn còn trên thẻ và trong hộp xác nhận.
