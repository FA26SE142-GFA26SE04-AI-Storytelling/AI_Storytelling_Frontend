# Nhóm menu "Báo cáo & thống kê" cho Admin — thiết kế

Ngày: 2026-12-14 · Phạm vi: chỉ frontend (`AI_Storytelling_Frontend/src`) · Cỡ: thay đổi nhỏ

## 1. Lý do

Menu Admin xếp **Thống kê** và **Báo cáo đã lưu** vào nhóm **Tài chính**, nhưng hai trang này không chỉ có số liệu tài chính:

- **Thống kê** (`business`) có 6 tab: Toàn cảnh, Bé học tập, AI & an toàn, Chi phí AI, Doanh thu, Nhà sáng tạo. Chỉ Doanh thu và Chi phí AI là tài chính.
- **Báo cáo đã lưu** (`saved-reports`) gộp số truyện tạo/duyệt/từ chối, phiên đọc hoàn thành, tài khoản phụ huynh và doanh thu (`AdminBusinessReportDto`).

Người dùng thấy nội dung không liên quan tới tài chính lại nằm trong nhóm Tài chính và yêu cầu sắp xếp lại.

## 2. Mục tiêu / không làm / phản mục tiêu

- **Mục tiêu:** Thống kê và Báo cáo đã lưu nằm trong nhóm riêng "Báo cáo & thống kê"; nhóm Tài chính chỉ còn Thanh toán và Gói dịch vụ.
- **Không làm:**
  - không tách trang Thống kê;
  - không đổi tab, bộ lọc, id trang (`business`, `saved-reports`), đường dẫn (`/staff/business?tab=…`) hay quyền (`report.business.view`);
  - không đổi menu của Moderator hay Creator.
- **Phản mục tiêu:** link cũ hoặc bookmark tới `/staff/business` hay `/staff/saved-reports` bị hỏng; Admin không có quyền xem báo cáo lại thấy một nhóm rỗng.

## 3. Các hướng đã cân nhắc

| Hướng | Nội dung | Đánh đổi |
|---|---|---|
| **A (đã chọn)** | Nhóm mới "Báo cáo & thống kê" gồm Thống kê và Báo cáo đã lưu | Chỉ sửa cấu hình menu; trang, link và quyền giữ nguyên |
| B | Chia các tab Thống kê về từng nhóm (tài chính, nội dung, kiểm duyệt) | Phải tách trang và bộ lọc kỳ; tab Toàn cảnh mất chỗ; link `?tab=` cũ hỏng |
| C | Đưa Thống kê lên mục riêng dưới Tổng quan | Báo cáo đã lưu vẫn sai nhóm |

Người dùng chọn **A** (14/12/2026).

## 4. Thiết kế

Thứ tự menu Admin mới (`NAV.Administrator` trong `app/features/staff/StaffApp.tsx`):

```
Tổng quan
Người dùng           ▸ Tài khoản vận hành · Nhà sáng tạo nội dung · Tài khoản phụ huynh · Phân quyền · Nhật ký thao tác
Báo cáo & thống kê   ▸ Thống kê · Báo cáo đã lưu
Tài chính            ▸ Thanh toán · Gói dịch vụ
Nội dung & kiểm duyệt ▸ (giữ nguyên)
```

- Nhóm mới: `{ label: "Báo cáo & thống kê", icon: ChartColumn, items: ["business", "saved-reports"] }`. `ChartColumn` đã được import và cũng là icon nhóm "Hoạt động & thống kê" của Moderator.
- Nhóm Tài chính: `items: ["payments", "plans"]`, giữ icon `WalletCards`.
- Tên trang giữ nguyên ("Thống kê", "Báo cáo đã lưu"). Tiêu đề trang không đổi.

## 5. Trường hợp biên

- **Admin không có quyền `report.business.view`:** `visibleNav` bỏ nhóm không còn mục nào, nên nhóm "Báo cáo & thống kê" ẩn hẳn, Tài chính vẫn hiện Thanh toán và Gói dịch vụ.
- **Badge số việc cần xử lý:** badge gắn theo id trang (`payments`…), không theo nhóm, nên vẫn đúng.
- **Thanh menu dưới trên màn hẹp:** Admin có thêm một nút nhóm (từ 4 lên 5 nút). Kiểm tra ở 375px rằng 5 nút vừa một hàng và menu nhóm mở lên trên không bị cắt.
- **Sidebar thu gọn:** nhóm mới hiện như các nhóm khác.

## 6. File cần sửa

- `app/features/staff/StaffApp.tsx`: mảng `NAV.Administrator` (thêm nhóm, bớt 2 id khỏi Tài chính).
- `tests/unit/staff/adminSidebar.test.tsx`: ca "gates both report menu entries" đang đọc nhóm Tài chính và mong đợi `["business", "saved-reports", "payments", "plans"]`. Đây là kỳ vọng cũ phải đổi theo thiết kế này (quyết định 14/12/2026):
  - đọc nhóm "Báo cáo & thống kê", mong đợi `["business", "saved-reports"]`;
  - với quyền báo cáo: HTML có "Báo cáo & thống kê", "Thống kê", "Báo cáo đã lưu";
  - không có quyền báo cáo: nhóm này biến mất khỏi kết quả `visibleNav`.

## 7. Test cần viết

Trong `tests/unit/staff/adminSidebar.test.tsx`:

1. Nhóm "Tài chính" của Admin chỉ có `["payments", "plans"]`.
2. Nhóm "Báo cáo & thống kê" có `["business", "saved-reports"]` và đứng giữa "Người dùng" và "Tài chính".
3. Không có quyền `report.business.view` thì `visibleNav` không trả nhóm "Báo cáo & thống kê"; Tài chính vẫn còn.

Chạy trong `src`: `npx vitest run tests/unit/staff`, sau đó `npm test`, `npm run lint`, `npm run build`.

## 8. Kiểm tra trên ứng dụng

Đăng nhập `admin_demo`: sidebar hiện nhóm mới đúng thứ tự; mở `/staff/business?tab=aiCost` và `/staff/saved-reports` bằng link vẫn vào đúng trang, mục đang chọn được tô trong nhóm mới. Xem màn 375px (thanh menu dưới) và theme tối.

## 9. Tài liệu

Không có tài liệu người dùng nào nhắc tới vị trí menu này; không cần cập nhật thêm.

## 10. Ràng buộc

- Chỉ sửa frontend; không đổi backend, API, quyền.
- Theo `CLAUDE.md` gốc: Codex code theo spec này. Codex đang hết hạn mức tới 06/01/2027; Claude chỉ code khi người dùng cho phép trong chính tin nhắn đó.

## 11. Ghi chú triển khai (14/12/2026)

Claude code thay Codex (Codex hết hạn mức), người dùng cho phép trong tin nhắn "Duyệt, Claude code".

- `StaffApp.tsx`: thêm nhóm "Báo cáo & thống kê" trước "Tài chính"; Tài chính còn `["payments", "plans"]`.
- `adminSidebar.test.tsx`: thay ca "gates both report menu entries" bằng 2 ca mới (thứ tự và mục của từng nhóm; nhóm báo cáo ẩn khi không có quyền). Chạy trước khi sửa: 2 ca fail; sau khi sửa: 6/6 pass.
- Kiểm chứng: `npm test` 1645/1645 pass; `npm run lint` 0 lỗi (3 cảnh báo `<img>` có sẵn); `npm run build` thành công.
- Trên ứng dụng (`admin_demo`): sidebar đúng thứ tự, mở `/staff/business?tab=aiCost` và `/staff/saved-reports` bằng link thì mục tương ứng được tô trong nhóm mới; màn 375px có 5 nút ở thanh dưới, menu nhóm mở lên trên, trang không tràn.
