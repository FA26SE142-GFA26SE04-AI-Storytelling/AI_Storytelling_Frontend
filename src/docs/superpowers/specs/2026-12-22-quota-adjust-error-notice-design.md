# Hộp "Điều chỉnh lượt" của Admin phải hiện lỗi từ API

Ngày: 22/12/2026 · Phạm vi: Frontend (khu Admin) · Không đổi API hay service.

## 1. Lý do

Khi chạy kiểm thử credit/token trên local (22/12/2026), mình làm như sau: Admin mở Khách hàng → parent_demo2 → Lượt tạo truyện → Điều chỉnh lượt, chọn "Trừ bớt" 2 lượt khi tài khoản còn 0 lượt, rồi xác nhận.

Kết quả: `POST /api/v1/TokenQuota/admin/adjustments` trả 400 đúng như mong đợi, nhưng hộp thoại vẫn mở và không hiện gì. Admin không biết thao tác đã thất bại hay vì sao.

Nguyên nhân: `app/features/staff/QuotaAdjustDialog.tsx` gọi `useAction(onDone)` nhưng chỉ lấy `busy` và `run`.
- `useAction` (trong `app/features/staff/ui.tsx`) đã lưu kết quả vào `note`, với `{ ok: false, text: message của API }` khi lỗi.
- Hộp thoại không render `note` nên lỗi bị nuốt.
- Các màn khác (`AdminParents.tsx`, `AdminCreatorPayouts.tsx`, `AdminCatalog.tsx`) đều render `<Notice note={note} />`.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- Khi cấp hoặc trừ lượt thất bại, hộp thoại vẫn mở và hiện message lỗi của API ngay trong hộp. Ví dụ message thật khi trừ quá số còn: "Không thể trừ nhiều hơn số lượt còn lại...", tức là đúng chuỗi API trả về.
- Khi Admin sửa số lượt, lý do hoặc đổi Cấp/Trừ, thông báo lỗi cũ biến mất. Tránh việc lỗi cũ vẫn hiện cạnh dữ liệu mới.

**Không làm**
- Không đổi `useAction`, `Notice`, `paymentService` hay API.
- Không đổi luồng thành công: lưu xong vẫn đóng hộp và tải lại số lượt như hiện tại.
- Không thêm toast.

**Phản mục tiêu**
- Hộp đóng khi lỗi, khiến Admin mất dữ liệu đã nhập.
- Hiện thông báo chung chung thay cho message của API, trừ khi API không trả message. Khi đó dùng sẵn fallback "Không thực hiện được." của `useAction`.
- Nút Lưu bị khoá vĩnh viễn sau một lần lỗi.

## 3. Phương án đã chọn

Lấy thêm `note` và `setNote` từ `useAction` trong `QuotaAdjustDialog`:
- Render `<Notice note={note} />` trong hộp, ngay trên hàng nút Huỷ / Lưu.
- Gọi `setNote(null)` trong các handler `onChange` / `onClick` của ô số lượt, ô lý do và hai nút "Cấp thêm" / "Trừ bớt".

Đúng quy ước trong `AGENTS.md`: `ToastHost` coi `.dlg` là vùng giữ thông báo tại chỗ (`INLINE_ZONES` trong `app/components/ToastHost.tsx`). Vì vậy `.notice` trong hộp thoại hiện ngay trong hộp, không bị chuyển thành toast.

Phương án không chọn: hiện lỗi bằng `showToast`. Toast tự tắt, nằm xa hộp thoại và khác cách các màn Admin khác đang làm.

## 4. Quy tắc

1. `run(...)` trả `false` → hộp thoại vẫn mở, `Notice` hiện `note.text` với class `notice err` (role="status", sẵn trong `Notice`).
2. `run(...)` trả `true` → gọi `onClose()` như cũ. Thông báo thành công không cần hiện vì hộp đóng.
3. Bấm Lưu lần nữa thì `run` tự xoá `note` trước khi gọi API (đã có trong `useAction`).
4. Đổi bất kỳ trường nào → `setNote(null)`.
5. Hộp xác nhận "Trừ N lượt của …?" giữ nguyên. Nếu Admin bấm Huỷ ở hộp này thì không gọi API và không đổi `note`.

## 5. File cần sửa

- Sửa: `app/features/staff/QuotaAdjustDialog.tsx`
- Thêm test: `tests/unit/staff/quotaAdjustDialog.test.tsx` (file mới). Theo cách mock React host của các test hiện có như `tests/unit/staff/adminParents.test.tsx` hoặc `tests/unit/account/paymentSectionCreator.test.tsx`. Mock `adminPaymentService.adjust`, `confirmDialog` và `Dialog`.

## 6. Trường hợp biên

| Tình huống | Kết quả |
|---|---|
| API trả `{ success: false, message: "X" }` | Hộp còn mở, hiện "X" |
| API trả `success: false`, message rỗng | Hiện "Không thực hiện được." (fallback có sẵn) |
| Lỗi rồi sửa số lượt | Thông báo biến mất |
| Lỗi rồi bấm Lưu lại và thành công | Hộp đóng, `onDone` được gọi |
| Trừ lượt, bấm Huỷ ở hộp xác nhận | Không gọi API, hộp còn mở, không có thông báo |

## 7. Test cần viết (viết trước, chạy thấy fail rồi mới sửa)

Trong `tests/unit/staff/quotaAdjustDialog.test.tsx`:
- `shows the API error and stays open when adjust fails`: `adjust` trả `{ success: false, message: "Không thể trừ quá số lượt còn lại." }`. Sau khi bấm Lưu (đã xác nhận):
  - cây render có phần tử `notice err` chứa đúng chuỗi trên;
  - `onClose` không được gọi.
- `clears the error when a field changes`: sau lỗi, đổi ô số lượt → không còn phần tử `notice`.
- `closes on success`: `adjust` trả `{ success: true }` → `onClose` được gọi một lần, `onDone` được gọi.
- `does not call adjust when the deduction confirm is cancelled`: `confirmDialog` trả `false` → `adjust` không được gọi.

Lệnh chạy (trong thư mục `AI_Storytelling_Frontend/src`):
```
npm test -- tests/unit/staff/quotaAdjustDialog.test.tsx
npm test
npm run lint
npm run build
```
Mọi lệnh phải pass. Không sửa kỳ vọng của test cũ. Nếu test cũ hỏng thì dừng và báo.

## 8. Tài liệu cần cập nhật (Claude làm sau khi review)

- `AI_Storytelling_Backend/docs/api/credit-token-impact-api-test-guide.html`, Task 9: đổi ca "Trừ 2 lượt khi tài khoản còn 0" sang "Hộp vẫn mở, hiện message lỗi của API".

## 9. Ràng buộc

- Codex chỉ sửa các file ở mục 5.
- Không đọc hoặc in `.env` hay file cấu hình chứa khoá.
- Không commit, push hay tạo branch.

## 10. Bổ sung sau khi test trên prod (22/12/2026)

Trên prod, `.st-form` là lưới 2 cột (`repeat(auto-fill, minmax(200px, 1fr))`), nên thông báo chiếm một ô cạnh ô Lý do và hàng nút Huỷ / Lưu bị đẩy lệch. Sửa trong `app/styles/features/staff/staff.css`:
- `.st-form > .notice { grid-column: 1 / -1; margin: 0; }`
- `.st-form > .notice + .row { grid-column: 1 / -1; }`

Chỉ hộp Điều chỉnh lượt đặt `Notice` bên trong `.st-form`; các form khác đặt `Notice` bên ngoài nên không bị ảnh hưởng. Test: `QuotaAdjustDialog layout` trong `tests/unit/staff/quotaAdjustDialog.test.tsx` kiểm hai quy tắc CSS trên.
