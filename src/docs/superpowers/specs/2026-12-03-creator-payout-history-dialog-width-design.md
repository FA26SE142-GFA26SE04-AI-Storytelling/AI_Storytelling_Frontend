# Hộp thoại lịch sử chi: hiện nút "Huỷ lần chi" mà không phải cuộn ngang — Thiết kế

Ngày: 2026-12-03 · Phạm vi: Frontend (trang Nhà sáng tạo nội dung của Admin, Luồng 5, 5h)

## 1. Lý do

Khi thử trên trình duyệt (viewport 1024×768), hộp thoại `CreatorPayoutHistoryDialog` ("Chi trả · <tên>") bị lỗi hiển thị bảng "Lịch sử nhận tiền":
- Cột Trạng thái bị cắt ở mép phải.
- Cột thao tác chứa nút "Huỷ lần chi" nằm hẳn ngoài khung; Admin phải cuộn ngang mới thấy.

Nguyên nhân: hộp thoại dùng độ rộng mặc định của `.dlg` là `min(460px, 100%)`, trong `styles/features/review/review-tools.css`. Bảng có 6 cột (Ngày chuyển, Số tiền, Mã giao dịch, Tài khoản nhận, Trạng thái, thao tác) nên không vừa 460px.

Huỷ lần chi là việc Admin cần làm nhanh khi chuyển nhầm, nên nút phải thấy được ngay.

## 2. Mục tiêu / Không làm

**Mục tiêu:** ở màn từ 1024px trở lên, bảng lịch sử chi trong hộp thoại hiện đủ 6 cột và nút "Huỷ lần chi" mà không cần cuộn ngang. Trên điện thoại (dưới 720px), bảng vẫn chuyển thành dạng thẻ như hiện tại (`.stack-table` trong `styles/mobile.css`).

**Không làm:** không đổi cột, dữ liệu hay luồng huỷ; không đổi tab Nhận tiền của Creator (cùng dùng `CreatorPayoutTables` nhưng nằm trong trang, không trong hộp thoại); không đổi CSS chung của `.dlg` hay `.st-table`.

## 3. Phương án đã chọn

Truyền prop `wide` có sẵn của `components/Dialog` cho hộp thoại lịch sử chi. Hộp thoại khi đó rộng `min(760px, 100%)` theo class `.dlg.wide` đã có. Đây là cách các hộp thoại nhiều nội dung khác đang dùng (`StoryRatingDialog`, `FamilyPackages`, `CreatorGoalAndStoryCard`).

Phương án đã loại:
- *Thêm class CSS riêng với độ rộng khác:* thừa, vì `wide` đã có và đủ rộng.
- *Bỏ hoặc gộp cột:* làm mất thông tin Admin cần để đối chiếu với sao kê ngân hàng.

## 4. Quy tắc

1. `CreatorPayoutHistoryDialog` gọi `<Dialog title=… onClose=… wide>`.
2. Ô thao tác (`renderPayoutAction`) không xuống dòng giữa icon và chữ. Nút đã nằm trong `td`; nếu ở 760px nút vẫn bị ép xuống hai dòng, thêm `style={{ whiteSpace: "nowrap" }}` cho `td` thao tác trong `CreatorPayoutTables.tsx`, giống cột thao tác của `AdminCreatorPayouts.tsx`. Chỉ thêm khi `renderPayoutAction` được truyền, để không đổi tab của Creator.
3. Lý do huỷ dài (tới 500 ký tự) vẫn xuống dòng trong ô Trạng thái, không làm bảng rộng ra.

## 5. File cần sửa

| File | Thay đổi |
|---|---|
| `app/features/staff/CreatorPayoutHistoryDialog.tsx` | Thêm `wide` cho `Dialog` |
| `app/features/staff/CreatorPayoutTables.tsx` | Chỉ khi cần theo quy tắc 2: `whiteSpace: "nowrap"` cho ô thao tác |
| `tests/unit/staff/creatorAccountsPayoutHistory.test.tsx` | Thêm kiểm: hộp thoại mở ra có class `wide` trên phần tử `.dlg` |

## 6. Test cần viết

1. Trong `creatorAccountsPayoutHistory.test.tsx`, ở test bấm "Chi trả" rồi mở hộp thoại: phần tử `.dlg` của hộp thoại có class `wide`.
2. Các test hiện có của `CreatorPayoutTables` và tab Nhận tiền của Creator vẫn pass (tab Creator không đổi).

**Claude kiểm thêm trên trình duyệt sau khi Codex xong**, vì jsdom không đo được bố cục. Ở viewport 1024×768, mở Tài khoản → "Chi trả" của `creator_demo`, rồi kiểm ba điều:
- `scrollWidth <= clientWidth` của vùng chứa bảng;
- nút "Huỷ lần chi" nằm trong khung nhìn;
- ở viewport 375px, bảng hiện dạng thẻ.

## 7. Lệnh kiểm

```
npx vitest run tests/unit/staff/creatorAccountsPayoutHistory.test.tsx
npm test
npm run lint
npm run build
```

## 8. Ràng buộc

- Theo `AGENTS.md`: không mã màu hay px cứng mới, không sửa CSS chung.
- Không đụng các thay đổi chưa commit khác trong repo.
