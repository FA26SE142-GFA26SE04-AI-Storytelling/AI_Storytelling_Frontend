# Chi trả Creator: mở lịch sử chi từ tab Tài khoản và gửi tài khoản đã thấy khi Đã chi — Thiết kế

Ngày: 2026-12-03 · Phạm vi: Frontend (trang Nhà sáng tạo nội dung của Admin, Luồng 5, 5h) · Spec backend đi kèm: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-03-creator-payout-account-check-design.md`

Spec này gồm hai thay đổi độc lập (Phần A, Phần B), có thể giao thành hai task riêng: chúng không sửa chung file component.

---

## Phần A — Admin không mở được lịch sử để huỷ lần chi

### A1. Lý do

`CreatorPayoutHistoryDialog` (xem số dư, lịch sử, nút "Huỷ lần chi") chỉ mở được từ nút "Lịch sử" trong bảng Danh sách chi (`AdminCreatorPayouts.tsx:94`). Danh sách chi chỉ gồm Creator có số dư đạt mức chi tối thiểu. Bấm Đã chi xong thì số dư về 0, Creator biến khỏi danh sách, nên Admin không còn đường nào trên giao diện để huỷ lần chi vừa ghi (chuyển nhầm, ngân hàng trả lại). API huỷ ở backend vẫn chạy đúng.

### A2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu:** Admin có quyền chi trả mở được lịch sử chi của **bất kỳ** Creator nào đã là Creator thật (Đang hoạt động hoặc Đã vô hiệu hoá), kể cả khi số dư bằng 0.

**Không làm:** không thêm API backend; không đổi `CreatorPayoutHistoryDialog`; không đổi bảng Danh sách chi.

**Phản mục tiêu:** không hiện nút với người không có quyền `creator.payout.manage`, vì backend sẽ trả 403.

### A3. Phương án đã chọn

Thêm nút **"Chi trả"** (icon `History` của lucide-react, class `btn btn-g`) vào cột thao tác của mỗi dòng trong `CreatorAccountsTab`. Bấm thì mở `CreatorPayoutHistoryDialog` với `creatorUserId = c.id`, `name = c.fullName`, `onChanged` không cần làm gì (tab Tài khoản không hiện số dư).

Tab Tài khoản đã có tìm kiếm theo tên và lọc trạng thái, nên Admin tìm được Creator cần huỷ chi.

Phương án đã loại: thêm mục "Đã chi gần đây" trong tab Chi trả. Cách này cần API backend mới (liệt kê các lần chi của mọi Creator), lớn hơn mức cần để sửa lỗi.

### A4. Quy tắc

1. Nút chỉ hiện khi `useAccess("creator.payout.manage").state !== "Hidden"`, cùng cách `AdminCreators.tsx` lọc tab.
2. Nút chỉ hiện với dòng có `status` là `"Active"` hoặc `"Suspended"`. Tài khoản `Registered` / `AwaitingApproval` chưa phải Creator đã duyệt nên không có số dư hay lần chi.
3. Thứ tự nút trong ô: "Cấp đối tác", **"Chi trả"**, rồi nút Vô hiệu hoá / Kích hoạt lại như hiện tại.
4. Mở hộp thoại của Creator đã vô hiệu hoá vẫn được: backend cho xem và huỷ lần chi bất kể trạng thái.

### A5. File cần sửa

| File | Thay đổi |
|---|---|
| `app/features/staff/CreatorAccountsTab.tsx` | State `payoutsOf: CreatorAccount \| null`, nút "Chi trả" theo quy tắc A4, render `CreatorPayoutHistoryDialog` |
| `tests/unit/staff/creatorAccountsPayoutHistory.test.tsx` (mới) | Test mục A6 |

Tạo file test mới vì chưa có test nào cho `CreatorAccountsTab`. Mẫu cấp quyền staff (`StaffAccessProvider` hoặc mock `useAccess`) và mock service xem `tests/unit/staff/adminOverview.test.tsx`.

### A6. Test cần viết

Mock `adminCreatorService.creators` trả 4 dòng: Active, Suspended, AwaitingApproval, Registered. Mock `creatorAdminService.payoutOverview`.
1. Có quyền `creator.payout.manage` → nút "Chi trả" có ở dòng Active và Suspended, không có ở hai dòng còn lại.
2. Bấm "Chi trả" ở dòng Active → gọi `payoutOverview(id của dòng đó)` và hộp thoại có tiêu đề `Chi trả · <fullName>`.
3. Quyền `creator.payout.manage` ở trạng thái Hidden → không có nút "Chi trả" nào.

---

## Phần B — Gửi tài khoản Admin đã thấy khi Đã chi

### B1. Lý do

Backend sắp yêu cầu request Đã chi mang theo tài khoản nhận tiền Admin đã thấy, và trả 409 nếu Creator vừa đổi tài khoản (xem spec backend). Frontend phải gửi ba trường này. Khi bị 409, Admin phải thấy được tài khoản mới để kiểm tra lại.

### B2. Mục tiêu / Không làm

**Mục tiêu:** gửi ba trường `expectedBankName`, `expectedAccountNumber`, `expectedAccountHolderName`. Khi ghi nhận thất bại thì tải lại danh sách chi và cập nhật hộp thoại theo dữ liệu mới, đồng thời báo rõ nếu tài khoản đã đổi.

**Không làm:** không đổi cách nhập mã giao dịch và ngày chuyển; không đổi luồng Chốt kỳ ngay.

### B3. Quy tắc

1. `MarkPaidInput` (`app/types/creatorAdmin.ts`) thêm ba trường bắt buộc `expectedBankName: string`, `expectedAccountNumber: string`, `expectedAccountHolderName: string`.
2. Khi bấm "Xác nhận Đã chi", lấy ba giá trị **nguyên văn** từ dòng `paying` đang hiện trong hộp thoại (`bankName`, `accountNumber`, `accountHolderName`).
3. Thành công: giữ nguyên hành vi hiện tại (đóng hộp thoại, báo, tải lại).
4. Thất bại (mọi lỗi):
   - Hiện message lỗi như hiện tại.
   - Tải lại danh sách chi (`useAction` đã gọi `load`).
   - Nếu Creator còn trong danh sách mới: cập nhật `paying` bằng dòng mới và **giữ** mã giao dịch và ngày đã nhập. Nếu `bankName`, `accountNumber` hoặc `accountHolderName` khác dòng cũ, hiện trong hộp thoại một `.notice` có `data-inline-notice` với nội dung: "Thông tin nhận tiền vừa thay đổi. Kiểm tra tài khoản dưới đây trước khi xác nhận; nếu đã chuyển vào tài khoản cũ, hãy liên hệ nhà sáng tạo."
   - Nếu Creator không còn trong danh sách (số dư về 0, bị vô hiệu hoá, xoá tài khoản nhận tiền): đóng hộp thoại.
5. Cách làm gợi ý: cho `load` trả về mảng dòng mới để chỗ bấm nút dùng được ngay, không đọc `rows` cũ từ closure. Không `fetch` trực tiếp trong component.
6. Notice báo đổi tài khoản mất đi khi mở hộp thoại cho một Creator khác.

### B4. File cần sửa

| File | Thay đổi |
|---|---|
| `app/types/creatorAdmin.ts` | `MarkPaidInput` thêm ba trường |
| `app/features/staff/AdminCreatorPayouts.tsx` | Gửi ba trường; xử lý thất bại theo B3.4 |
| `tests/unit/staff/adminCreatorPayouts.test.tsx` (mới) | Test mục B5 |

### B5. Test cần viết

Mock `creatorAdminService.payoutsDue` và `markPaid`.
1. Bấm "Đã chi" → nhập mã → "Xác nhận Đã chi": `markPaid` được gọi với `amountVnd`, `bankTransactionCode`, `transferredOn` và ba trường `expected*` bằng đúng giá trị của dòng.
2. `markPaid` trả lỗi; lần `payoutsDue` thứ hai trả cùng Creator với số tài khoản khác → hộp thoại vẫn mở, hiện số tài khoản mới, có notice "Thông tin nhận tiền vừa thay đổi…", ô mã giao dịch vẫn giữ giá trị đã nhập.
3. `markPaid` trả lỗi; lần `payoutsDue` thứ hai không còn Creator đó → hộp thoại đóng.
4. `markPaid` trả lỗi; dòng mới có cùng tài khoản (ví dụ lỗi số dư) → hộp thoại mở, không có notice đổi tài khoản, số dư hiện theo dòng mới.

---

## Lệnh kiểm

```
npx vitest run tests/unit/staff/creatorAccountsPayoutHistory.test.tsx tests/unit/staff/adminCreatorPayouts.test.tsx
npm test
npm run lint
npm run build
```

## Ràng buộc

- Theo `AGENTS.md`: chỉ sửa frontend, import qua `@/app/...`, màu chỉ dùng biến token, chữ hiển thị tiếng Việt, form dùng `Dialog`, không mock trong `app/`.
- `AdminCreatorPayouts.tsx` đang khoảng 100 dòng; sau khi sửa vẫn phải dưới ~250 dòng.
- **Thứ tự triển khai:** Phần B lên trước hoặc cùng lúc với backend. Backend cũ bỏ qua trường thừa nên frontend mới chạy được với backend cũ.
- Thư mục `wt-community-library/` là worktree khác, không sửa.
