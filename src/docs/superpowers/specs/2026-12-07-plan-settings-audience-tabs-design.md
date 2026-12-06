# Popup "Cài đặt gói dịch vụ": chia tab theo đối tượng

Ngày: 2026-12-07 · Phạm vi: chỉ frontend (không đổi API, DTO, backend)

## Lý do

Popup `PlanSettingsDialog` hiện xếp 8 khung liền một cột, cùng kiểu, cùng icon vàng, thứ tự trộn lẫn (creator → đối tác → phụ huynh → creator → chung). Admin không phân biệt được mục nào áp cho phụ huynh, mục nào cho nhà sáng tạo.

## Mục tiêu / Không làm / Phản mục tiêu

- **Mục tiêu:** nhìn vào là biết mục nào dành cho ai; chỉ thấy cài đặt của một đối tượng mỗi lần.
- **Không làm:** đổi trường, quy tắc kiểm tra, giá trị mặc định, payload gửi API, cách lưu.
- **Phản mục tiêu:** mất thay đổi khi chuyển tab; bấm Lưu mà không biết tab khác đang có lỗi; tách thành nhiều nút Lưu riêng.

## Phương án đã chọn: tab trong popup (người dùng chọn A)

Đã cân nhắc: (A) tab theo đối tượng, (B) một cột cuộn có tiêu đề nhóm và màu riêng. Chọn A vì tách hẳn từng đối tượng, popup ngắn lại; đánh đổi là không xem toàn bộ cùng lúc.

## Thiết kế

Đầu thân popup có thanh tab dùng mẫu sẵn `.seg` (`role="tablist"`, nút `role="tab"`, `aria-selected`, class `on`), giống `AdminCreators.tsx`.

| Tab | Nhãn | Mục (giữ component hiện có) |
|---|---|---|
| 1 (mặc định) | Phụ huynh | Gói Miễn phí, Dùng thử (phụ huynh mới) |
| 2 | Nhà sáng tạo & đối tác | Quỹ nhà sáng tạo, Lượt đọc hợp lệ cho nhà sáng tạo, Hạn mức nhà sáng tạo, Hạn mức đối tác |
| 3 | Chung | Giới hạn sinh lại trong một truyện |

- Dưới thanh tab, mỗi tab có một dòng mô tả ngắn (chữ `--muted`, `--fs-sm`):
  - Phụ huynh: "Áp cho tài khoản phụ huynh chưa mua gói và tài khoản mới dùng thử."
  - Nhà sáng tạo & đối tác: "Quỹ chia thu nhập, cách tính lượt đọc và hạn mức tạo truyện của nhà sáng tạo, đối tác."
  - Chung: "Áp cho mọi người tạo truyện."
- Tiêu đề các khung giữ nguyên, kể cả "Dùng thử": khi đã nằm trong tab Phụ huynh thì đối tượng đã rõ, không cần đổi tên (quyết định lúc làm, thay cho ý đổi thành "Dùng thử (phụ huynh mới)").
- **Giữ cả ba panel trong DOM**; panel không chọn dùng thuộc tính `hidden` (`role="tabpanel"`, `aria-labelledby`). Không unmount, để draft và input không mất, test cũ vẫn tìm được ô.
- Thứ tự khung trong tab 2: Quỹ → Lượt đọc hợp lệ → Hạn mức nhà sáng tạo → Hạn mức đối tác. Vì `PlanQuotaSections` đang gói Quỹ + 2 hạn mức trong một component, builder được tách Quỹ thành component riêng (ví dụ `PlanCreatorFundSection.tsx`) hoặc thêm prop chọn phần hiển thị; quyết định cách nào là của builder.
- **Dấu báo trên tab:** tab có trường khác giá trị gốc hiện chấm nhỏ màu `--primary` (aria-label "có thay đổi chưa lưu"); tab có trường không hợp lệ hiện chấm màu cảnh báo/đỏ theo token sẵn có (aria-label "có giá trị chưa hợp lệ"). Lỗi ưu tiên hơn thay đổi. Cần tách kiểm tra hợp lệ / dirty theo từng nhóm khóa — đưa danh sách khóa mỗi tab thành hằng số, dùng lại cho `isValid`/`isDirty` tổng.
- Footer (Cập nhật lần cuối, Đóng, Lưu thay đổi) giữ nguyên, nằm ngoài tab, một nút Lưu cho cả ba tab. Luật hiện Lưu không đổi.
- Mở lại popup thì về tab Phụ huynh.
- CSS mới đặt trong `styles/features/staff/plan-settings/plan-dialogs.css`, chỉ dùng token, cỡ chữ theo thang `--fs-*`. Kiểm tra cả theme tối. Thanh tab không cuộn đi cùng thân popup (dính trên đầu `cp-dialog-body` hoặc đặt ngoài vùng cuộn).
- Màn hẹp (≤ 640px): thanh tab không xuống dòng làm vỡ; cho phép cuộn ngang hoặc chữ nhỏ hơn.

## File cần sửa

- `app/features/staff/PlanSettingsDialog.tsx` (tab, nhóm khóa, dấu báo; file đang ~370 dòng — nếu vượt nhiều, tách thanh tab thành `plan-settings/PlanSettingsTabs.tsx`)
- `app/features/staff/plan-settings/PlanQuotaSections.tsx` (tách phần Quỹ nếu chọn cách đó) và file mới tương ứng
- `app/features/staff/plan-settings/PlanFreeSections.tsx` (đổi tiêu đề Dùng thử)
- `app/styles/features/staff/plan-settings/plan-dialogs.css`
- Test mới: `tests/unit/staff/planSettingsTabs.test.tsx`

## Trường hợp biên

- Sửa ô ở tab Phụ huynh, chuyển sang tab khác rồi quay lại: giá trị vẫn còn, nút Lưu vẫn hiện.
- Nhập sai ở tab Chung khi đang đứng ở tab Phụ huynh: nút Lưu ẩn (như hiện nay) và tab Chung có chấm lỗi.
- Lưu thành công: mọi chấm biến mất.
- Đang tải: không hiện thanh tab (giữ màn "Đang tải cài đặt...").

## Test cần viết

1. Mặc định tab "Phụ huynh" được chọn; thấy "Gói Miễn phí", "Dùng thử (phụ huynh mới)"; khung "Quỹ nhà sáng tạo" bị ẩn.
2. Bấm tab "Nhà sáng tạo & đối tác": thấy 4 khung đúng thứ tự; bấm "Chung": thấy giới hạn sinh lại.
3. Sửa một ô ở tab Phụ huynh, chuyển tab và quay lại: giá trị giữ nguyên; tab Phụ huynh có dấu "có thay đổi chưa lưu".
4. Nhập giá trị sai ở tab Chung rồi chuyển tab: tab Chung có dấu "có giá trị chưa hợp lệ", không có nút Lưu.
5. Payload gửi khi Lưu giống hệt trước khi đổi giao diện (đủ 25 khóa).
6. Test cũ `adminPlansLibraryLimit.test.tsx` vẫn pass, không sửa kỳ vọng. Chỉ sửa hàm dựng cây `renderSettings` của test để gọi các component mục nằm bên trong panel tab (trước đây mục là con trực tiếp của form).

## Đã làm (2026-12-07)

Người dùng cho Claude tự code task này. Quỹ nhà sáng tạo được tách khỏi `PlanQuotaSections` thành `PlanCreatorFundSection.tsx`. Danh sách tab, khóa từng tab và thanh tab nằm trong `PlanSettingsTabs.tsx`. Kiểm tra hợp lệ và thay đổi được viết lại theo từng ô (`isFieldValid`, `isFieldDirty`) trong `PlanSettingsDialog.tsx`, giữ nguyên quy tắc cũ.

## Lệnh kiểm chứng

`npx vitest run tests/unit/staff`, `npx tsc --noEmit`, `npm run lint` (nếu có), `npm run build`.

## Ràng buộc

Theo `AGENTS.md`: import `@/app/...`, không `../`; không mã màu cứng; tiếng Việt; không mock trong `app/`.
