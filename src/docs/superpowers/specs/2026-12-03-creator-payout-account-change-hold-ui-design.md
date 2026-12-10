# Tạm giữ chi trả sau khi Creator đổi thông tin nhận tiền — Giao diện

Ngày: 2026-12-03 · Phạm vi: Frontend · Spec backend (nguồn quy tắc nghiệp vụ, đọc trước): `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-03-creator-payout-account-change-hold-design.md`

## 1. Lý do

Backend sẽ tạm giữ chi trả N ngày sau khi Creator đổi thông tin nhận tiền đã có, để chống chiếm tài khoản rồi đổi số tài khoản. N do Admin đặt, mặc định 3, 0 là không giữ. Giao diện cần:
- cho Admin thấy Creator nào đang bị giữ và đến khi nào;
- báo trước cho Creator trước khi đổi, và báo khi đang bị giữ;
- cho Admin đặt số ngày giữ;
- hiện đúng thông báo bảo mật mới.

## 2. Mục tiêu / Không làm

**Mục tiêu:** hiện và chặn đúng theo `holdUntil` backend trả. Frontend **không** tự tính thời gian giữ.

**Không làm:** không thêm nút bỏ giữ; không đổi API; không đổi luồng Đã chi ngoài việc khoá nút khi đang giữ.

## 3. Hợp đồng API (backend trả thêm)

| Chỗ | Trường mới | Ý nghĩa |
|---|---|---|
| `GET /admin/creator-payouts/due` — mỗi dòng | `holdUntil: string \| null` | ISO UTC; khác null là đang giữ |
| `CreatorPayoutOverview.payoutAccount` | `holdUntil: string \| null` | như trên |
| `CreatorPayoutOverview` | `accountChangeHoldDays: number` | số ngày giữ hiện hành |
| `PlanSettings` (GET/PUT cài đặt gói) | `payoutAccountChangeHoldDays: number` | 0–30 |
| Thông báo `account_security_changed` | payload `{ change: "PayoutAccountChanged", bankName, accountNumber (đã che), holdUntil }` | |

Backend cũ không trả các trường này: coi `undefined` như `null` / 0, không hiện gì thêm và không lỗi.

## 4. Quy tắc giao diện

1. **Danh sách chi (`AdminCreatorPayouts.tsx`)**: dòng có `holdUntil`:
   - Cột Số dư hiện thêm `<span className="pill wait">Chờ xác minh đến {fmt(holdUntil)}</span>`; `fmt` có sẵn trong `./ui`, hiển thị theo giờ máy, là giờ Việt Nam.
   - Nút "Đã chi" bị khoá, `title` là "Creator vừa đổi thông tin nhận tiền; tạm giữ chi trả đến …".
   - Nút "Lịch sử" vẫn dùng được.
   - Dòng tổng "N nhà sáng tạo · tổng …" giữ nguyên cách tính.
2. **Hộp thoại Đã chi**: nếu sau khi tải lại (luồng thất bại đã có) dòng mới có `holdUntil` thì đóng hộp thoại; message lỗi 409 của backend đã hiện qua `useAction`.
3. **Tab Nhận tiền của Creator (`CreatorPayoutsTab.tsx`)**:
   - Nếu `payoutAccount.holdUntil`: hiện `.notice` có `data-inline-notice`: "Thông tin nhận tiền vừa được đổi. Để bảo vệ bạn, các lần chi được tạm giữ đến {fmt(holdUntil)}. Nếu không phải bạn đổi, hãy đổi mật khẩu và liên hệ quản trị viên ngay."
   - Trong hộp thoại sửa, khi **đã có** tài khoản và `accountChangeHoldDays > 0`: hiện `<p className="sub">` "Đổi thông tin nhận tiền sẽ tạm giữ các lần chi trong {N} ngày." Nhập lần đầu thì không hiện.
4. **Bảng dùng chung (`CreatorPayoutTables.tsx`)**: nếu `data.payoutAccount?.holdUntil` thì thêm một ô trong `.kv`: "Tạm giữ chi trả đến" / `fmt(holdUntil)`. Admin xem trong hộp thoại lịch sử cũng thấy.
5. **Cài đặt gói**: thêm ô số "Số ngày tạm giữ chi trả sau khi Creator đổi thông tin nhận tiền * (0 = không giữ)", min 0, max 30, đặt ngay sau ô "Ngày chốt kỳ thu nhập hằng tháng" trong `PlanQuotaSections.tsx`. Thêm hằng `MAX_PAYOUT_ACCOUNT_CHANGE_HOLD_DAYS = 30` cạnh `MAX_CREATOR_PERIOD_CLOSE_DAY` trong `PlanSettingsDialog.tsx`; kiểm hợp lệ, đưa vào draft, gửi lên và so thay đổi giống `creatorPeriodCloseDay`.
6. **Thông báo (`app/lib/notifications.ts`)**: trong `notificationText`, case `account_security_changed` với `p.change === "PayoutAccountChanged"`:
   - có `holdUntil`: "Thông tin nhận tiền vừa được đổi sang {bankName} · {accountNumber}. Các lần chi tạm giữ đến {ngày giờ}. Nếu không phải bạn, hãy liên hệ quản trị viên."
   - không có: bỏ câu tạm giữ.
   - Các `change` khác giữ hành vi hiện tại.

## 5. File cần sửa

| File | Thay đổi |
|---|---|
| `app/types/creatorAdmin.ts` | `holdUntil?: string \| null` cho `CreatorPayoutDue` và `CreatorPayoutAccount`; `accountChangeHoldDays?: number` cho `CreatorPayoutOverview` |
| `app/types/planSettings.ts` | Thêm `payoutAccountChangeHoldDays` vào kiểu đọc và kiểu cập nhật, theo cách `creatorPeriodCloseDay` đang khai báo |
| `app/features/staff/AdminCreatorPayouts.tsx` | Quy tắc 1, 2 |
| `app/features/staff/CreatorPayoutsTab.tsx` | Quy tắc 3 |
| `app/features/staff/CreatorPayoutTables.tsx` | Quy tắc 4 |
| `app/features/staff/PlanSettingsDialog.tsx`, `app/features/staff/plan-settings/PlanQuotaSections.tsx` | Quy tắc 5 |
| `app/lib/notifications.ts` | Quy tắc 6 |
| `tests/unit/staff/adminCreatorPayouts.test.tsx` | Thêm test 1–2 |
| `tests/unit/staff/creatorPayoutHold.test.tsx` (mới) | Test 3–4 |
| Test cài đặt gói đang có (`tests/unit/services/planSettingsContracts.test.ts` và/hoặc `tests/unit/staff/adminPlansLibraryLimit.test.tsx`) | Test 5 |
| `tests/unit/lib/notifications.test.ts` (mới; hiện chưa có test nào cho `notificationText`) | Test 6 |

## 6. Test cần viết

1. Danh sách chi có một dòng `holdUntil` khác null: có pill "Chờ xác minh đến …", nút "Đã chi" của dòng đó bị khoá, nút "Lịch sử" bật; dòng không giữ vẫn bấm Đã chi được.
2. Backend cũ (dòng không có trường `holdUntil`): không có pill, nút bật.
3. Tab Nhận tiền với `payoutAccount.holdUntil` → có notice tạm giữ; không có → không có notice.
4. Mở hộp thoại sửa khi đã có tài khoản và `accountChangeHoldDays = 3` → có câu "tạm giữ các lần chi trong 3 ngày"; chưa có tài khoản → không có.
5. Cài đặt gói: giá trị 31 làm form không hợp lệ (không gửi được); đổi từ 3 sang 0 thì request gửi `payoutAccountChangeHoldDays: 0`.
6. `notificationText` với `type = account_security_changed`, `change = "PayoutAccountChanged"`: có và không có `holdUntil` cho đúng câu; `change = "PasswordChanged"` giữ như cũ.

## 7. Lệnh kiểm

```
npx vitest run tests/unit/staff/adminCreatorPayouts.test.tsx tests/unit/staff/creatorPayoutHold.test.tsx
npm test
npm run lint
npm run build
```

## 8. Ràng buộc

- Theo `AGENTS.md`: import `@/app/...`, màu và cỡ chữ chỉ dùng token, chữ tiếng Việt, form dùng `Dialog`, không mock trong `app/`, component dưới ~250 dòng.
- Frontend có thể lên trước backend: các trường mới đều là tuỳ chọn khi đọc. Riêng ô cài đặt gói gửi `payoutAccountChangeHoldDays` lên backend cũ sẽ bị bỏ qua, không lỗi.
- Không sửa `wt-community-library/`.
