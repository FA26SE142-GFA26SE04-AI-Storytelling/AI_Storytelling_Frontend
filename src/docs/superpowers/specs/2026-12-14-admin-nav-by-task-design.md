# Chia lại nhóm menu Admin theo công việc — thiết kế

Ngày: 2026-12-14 · Phạm vi: chỉ frontend (`AI_Storytelling_Frontend/src`) · Cỡ: thay đổi nhỏ
Tiếp nối: `2026-12-14-admin-nav-reports-group-design.md` (đã tách nhóm "Báo cáo & thống kê", commit `4ff02e8`).

## 1. Lý do

Sau khi tách "Báo cáo & thống kê", người dùng vẫn thấy cách chia mục trong menu Admin chưa hợp lý. Menu hiện tại:

```
Tổng quan
Người dùng            ▸ Tài khoản vận hành · Nhà sáng tạo nội dung · Tài khoản phụ huynh · Phân quyền · Nhật ký thao tác
Báo cáo & thống kê    ▸ Thống kê · Báo cáo đã lưu
Tài chính             ▸ Thanh toán · Gói dịch vụ
Nội dung & kiểm duyệt ▸ Hàng đợi dự phòng · Rà soát thư viện · Tiêu chí vùng xám · Hướng dẫn sáng tác
                        · Xem lộ trình mẫu · Sự kiện & Quà · Duyệt huy hiệu
```

- "Nội dung & kiểm duyệt" có 7 mục thuộc 4 loại việc: kiểm duyệt hằng ngày, quy tắc, nội dung mẫu, hoạt động cho bé.
- "Người dùng" trộn khách hàng (phụ huynh, nhà sáng tạo) với quản trị nội bộ (tài khoản vận hành, phân quyền, nhật ký).

Nguyên tắc tham khảo (trang quản trị như Shopify, Stripe; hướng dẫn kiến trúc thông tin của Nielsen Norman Group): nhóm theo việc người dùng cần làm, không theo loại dữ liệu; 4–6 nhóm, mỗi nhóm 2–5 mục; tên nhóm nói rõ việc.

## 2. Mục tiêu / không làm / phản mục tiêu

- **Mục tiêu:** menu Admin gồm 6 nhóm theo công việc (mục 4), mỗi nhóm 2–4 mục.
- **Không làm:**
  - không đổi trang, tab, tên trang, id trang, đường dẫn (`/staff/<id>`) hay quyền;
  - không tách trang Chi trả khỏi Nhà sáng tạo, không gom các hộp cài đặt về một trang (đó là hướng B, để sau nếu cần);
  - không đổi menu Moderator, Creator.
- **Phản mục tiêu:** link/bookmark cũ hỏng; Admin thiếu quyền thấy nhóm rỗng; badge việc cần xử lý biến mất; thanh menu dưới trên điện thoại bị cắt mất nút.

## 3. Các hướng đã cân nhắc

| Hướng | Nội dung | Đánh đổi |
|---|---|---|
| **A (đã chọn)** | Chỉ sắp lại menu thành 6 nhóm theo việc | Không đụng trang; thanh menu dưới tăng từ 5 lên 7 nút |
| B | A + trang "Chi trả nhà sáng tạo" riêng trong Tài chính + trang "Cài đặt" gom 3 hộp cài đặt | Đúng chỗ hơn nhưng phải tách trang, đổi chỗ mở hộp cài đặt, sửa nhiều test |
| C | Gọn 4 nhóm (Vận hành nội dung, Hoạt động cho bé, Kinh doanh, Hệ thống) | Vừa thanh dưới, nhưng "Kinh doanh" 6 mục, lại trộn khách hàng với tiền |

Người dùng chọn **A** (14/12/2026).

## 4. Thiết kế

`NAV.Administrator` trong `app/features/staff/StaffApp.tsx`, theo đúng thứ tự:

| Thứ tự | Nhóm | Icon | Mục (id) |
|---|---|---|---|
| 1 | (mục đơn) Tổng quan | — | `overview` |
| 2 | Kiểm duyệt | `ShieldAlert` | `queue`, `published`, `rubrics` |
| 3 | Nội dung cho bé | `BookOpenText` | `authoring-guides`, `templates`, `events`, `badges` |
| 4 | Khách hàng | `Users` | `parents`, `creators` |
| 5 | Tài chính | `WalletCards` | `payments`, `plans` |
| 6 | Báo cáo & thống kê | `ChartColumn` | `business`, `saved-reports` |
| 7 | Hệ thống | `Shield` | `staff`, `permissions`, `audit` |

- Tên trang giữ nguyên (ví dụ "Tài khoản phụ huynh", "Nhà sáng tạo nội dung", "Xem lộ trình mẫu").
- Các icon đều đã được import trong `StaffApp.tsx`. `Shield` cũng là icon của trang "Tài khoản vận hành"; chấp nhận trùng vì nhóm và mục hiển thị ở hai chỗ khác nhau.
- Lý do xếp:
  - Kiểm duyệt đứng đầu vì là việc phát sinh hằng ngày; Tiêu chí vùng xám đi cùng vì là quy tắc dùng khi duyệt.
  - Hướng dẫn sáng tác, lộ trình mẫu, sự kiện, huy hiệu đều là nội dung và hoạt động bé/phụ huynh nhìn thấy.
  - Khách hàng tách khỏi Hệ thống (tài khoản nội bộ, phân quyền, nhật ký).
  - Báo cáo & thống kê, Hệ thống ở cuối vì ít dùng hằng ngày.

## 5. Trường hợp biên

- **Thiếu quyền:** `visibleNav` bỏ mục không mở được và bỏ nhóm không còn mục nào. Ví dụ Admin không có `report.business.view` thì không thấy nhóm Báo cáo & thống kê.
- **Badge việc cần xử lý** gắn theo id trang (`creators`, `payments`, `staff`, `badges`), không theo nhóm, nên vẫn hiện ở mục và ở nút nhóm trên thanh dưới.
- **Thanh menu dưới trên điện thoại (375px):** từ 5 lên 7 nút (Tổng quan + 6 nhóm). `.topnav` đã có `overflow-x: auto`. Kiểm tra: 7 nút thấy được hoặc cuộn ngang được, không nút nào bị cắt mất, menu nhóm mở lên trên, trang không tràn ngang. Nếu 7 nút không dùng được ở 375px, dừng lại và báo; không tự đổi thiết kế.
- **Sidebar thu gọn và mở rộng:** nhóm mới hiện như các nhóm khác; mục đang chọn được tô đúng nhóm khi mở trang bằng link.

## 6. File cần sửa

- `app/features/staff/StaffApp.tsx`: chỉ mảng `NAV.Administrator`.
- `tests/unit/staff/adminSidebar.test.tsx`: ca "puts statistics and saved reports in their own group…" mong đợi danh sách nhóm cũ (`Người dùng`, `Báo cáo & thống kê`, `Tài chính`, `Nội dung & kiểm duyệt`). Đây là kỳ vọng cũ phải đổi theo thiết kế này (quyết định 14/12/2026). Ca phân quyền nhóm báo cáo giữ nguyên.

## 7. Test cần viết

Trong `tests/unit/staff/adminSidebar.test.tsx` (đọc `NAV.Administrator` từ mã nguồn như các ca hiện có):

1. Danh sách nhóm theo đúng thứ tự: `["Kiểm duyệt", "Nội dung cho bé", "Khách hàng", "Tài chính", "Báo cáo & thống kê", "Hệ thống"]`, và mỗi nhóm có đúng các id ở mục 4, đúng thứ tự.
2. Mỗi id trang Admin (trừ `overview`) xuất hiện đúng một lần trong menu: không mất trang, không trùng.
3. Mỗi nhóm có từ 2 đến 4 mục.
4. Admin chỉ có quyền `payment.manage` (mọi trang Admin trừ `overview` đều cần quyền riêng, xem `staffPageAccess.ts`): `visibleNav` trả đúng `["overview", { label: "Tài chính", items: ["payments", "plans"] }]`, không có nhóm rỗng.

Chạy trong `src`: `npx vitest run tests/unit/staff/adminSidebar.test.tsx`, rồi `npm test`, `npm run lint`, `npm run build`.

## 8. Kiểm tra trên ứng dụng

Đăng nhập `admin_demo`:
- Sidebar có 6 nhóm đúng thứ tự, badge vẫn hiện.
- Mở bằng link `/staff/queue`, `/staff/parents`, `/staff/business?tab=aiCost`, `/staff/staff`: mục được tô đúng nhóm.
- Màn 375px: kiểm tra thanh dưới theo mục 5; theme tối.

## 9. Tài liệu

Không có tài liệu người dùng nhắc tới vị trí menu Admin; không cần cập nhật thêm. Ghi chú triển khai thêm vào cuối spec này.

## 10. Ràng buộc

- Chỉ sửa frontend; không đổi backend, API, quyền.
- Theo `CLAUDE.md` gốc: Codex code theo spec này. Codex đang hết hạn mức tới 06/01/2027; Claude chỉ code khi người dùng cho phép trong chính tin nhắn đó.

## 11. Ghi chú triển khai (14/12/2026)

Claude code thay Codex (Codex hết hạn mức), người dùng cho phép trong tin nhắn "Duyệt, Claude code".

- `StaffApp.tsx`: `NAV.Administrator` đổi thành 6 nhóm đúng bảng mục 4.
- `adminSidebar.test.tsx`: thay ca danh sách nhóm cũ bằng 3 ca mới (thứ tự và mục của từng nhóm; mỗi trang đúng một lần, mỗi nhóm 2–4 mục; chỉ có `payment.manage` thì chỉ còn `overview` và Tài chính). Ca phân quyền nhóm báo cáo giữ nguyên. Chạy trước khi sửa: 2 ca fail đúng lý do; sau khi sửa: 8/8 pass.
- Kiểm chứng: `npm test` 1647/1647 pass; `npm run lint` 0 lỗi (3 cảnh báo `<img>` có sẵn); `npm run build` thành công.
- Trên ứng dụng (`admin_demo`):
  - Sidebar 6 nhóm đúng thứ tự, badge ở "Nhà sáng tạo nội dung" và "Thanh toán" vẫn hiện; mở `/staff/parents` bằng link thì mục được tô trong nhóm Khách hàng.
  - Màn 375px: thanh dưới đủ 7 nút trên một hàng (từ 17px đến 358px), trang không tràn ngang; nút Hệ thống được tô khi ở `/staff/staff`; menu "Nội dung cho bé" mở lên trên đủ 4 mục, hiển thị đúng ở theme tối.
  - Khi chạy `next dev`, nút công cụ "N" của Next.js đè lên nút Tổng quan ở góc trái dưới; nút này chỉ có ở chế độ dev, không có ở bản build.
