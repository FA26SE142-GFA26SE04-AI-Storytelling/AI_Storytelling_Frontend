# Thiết kế: phần "Nhận tiền" của nhà sáng tạo và phụ huynh

- **Ngày:** 2026-12-26
- **Trạng thái:** Đã duyệt ngày 2026-12-26. Plan: `docs/superpowers/plans/2026-12-26-author-payout-summary.md`.
- **Phạm vi:** Chỉ Frontend. Tab Thống kê → Nhận tiền của nhà sáng tạo, và tab Chia sẻ cộng đồng → Thu nhập của phụ huynh.
- **Không đụng:** Backend, API, database, Mobile và mọi màn của admin.

## 1. Lý do

Tác giả muốn biết ba điều: **đang có bao nhiêu, bao giờ được nhận, đã nhận bao nhiêu**. Màn hiện tại chưa trả lời gọn:

1. Số dư và mức chi tối thiểu là hai số rời nhau. Tác giả phải tự trừ để biết còn thiếu bao nhiêu.
2. Không có câu nào nói số dư đã đủ điều kiện chi chưa, hay đang vướng gì (thiếu tài khoản, đang tạm giữ).
3. Không có tổng đã nhận.
4. Thu nhập chưa chốt nằm ở tab khác, nên tác giả có lượt đọc mới mà thấy số dư 0 đ dễ tưởng bị mất tiền.
5. Phụ huynh dùng lại gần nguyên màn của nhà sáng tạo: số dư nằm cuối, dưới biểu đồ và bảng theo truyện.

Tham khảo: YouTube Studio hiện số sắp nhận, tiến độ tới ngưỡng chi và lịch sử thanh toán ([nguồn](https://support.google.com/youtube/answer/14752439?hl=en)); Amazon KDP và Spotify ghi rõ số nào là ước tính.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- M1. Thẻ tóm tắt ở đầu phần Nhận tiền: số dư, trạng thái, tiến độ tới mức chi tối thiểu.
- M2. Cùng thẻ đó tách ba khoản: chưa chốt (ước tính), số dư (đã chốt), đã nhận.
- M3. Phụ huynh thấy phần Nhận tiền trước, phần thống kê thu nhập sau; các bảng chi tiết thu gọn sẵn.

**Không làm**
- Không đổi công thức chia quỹ, cách chốt kỳ, mức chi tối thiểu, cách admin ghi nhận lần chi.
- Không thêm nút rút tiền: quản trị viên vẫn chuyển khoản thủ công.
- Không làm nút khiếu nại phần bị trừ do vi phạm. Hệ thống chưa có luồng khiếu nại cho truyện bị gỡ, nên cần spec riêng cho cả backend.
- Không đổi nội dung tab Thu nhập (`CreatorIncomeTab`), form thông tin nhận tiền và thông báo.

**Phản mục tiêu** (sai dù chạy được)
- Cộng khoản chưa chốt vào số dư hoặc vào thanh tiến độ.
- Hứa ngày nhận tiền cụ thể: hệ thống chỉ biết ngày chốt kỳ, không biết ngày quản trị viên chuyển khoản.
- Hiện "0 đ" khi chưa tải được khoản chưa chốt.
- Để lộ quỹ tác giả hoặc tổng lượt của mọi tác giả (theo spec backend `2026-12-09-hide-creator-fund-from-creators-design.md`).

## 3. Phương án

| Cách | Đánh giá |
|---|---|
| **A. Chỉ sửa Frontend (đề xuất)** | Hai API hiện có đã đủ mọi số liệu. Không phải deploy backend. Đổi lại, điều kiện "đủ để chi" được viết thêm một lần ở frontend, chỉ để hiển thị |
| B. Backend trả thêm `payoutStatus`, `totalPaidVnd`, `unclosedEstimateVnd` | Quy tắc nằm một chỗ, nhưng phải sửa DTO, test và deploy hai repo. Mỗi lần mở màn admin xem lịch sử cũng phải tính thêm phần ước tính |

Chọn A vì phần chi thật vẫn do `CreatorPayoutService.MarkPaidAsync` kiểm tra; giao diện sai cũng không làm chi sai tiền. Khi có thêm client cần trạng thái này (Mobile) thì chuyển sang B.

## 4. Giao diện

### 4.1 Thẻ tóm tắt (`PayoutSummary`, mới)

```
┌────────────────────────────────────────────────────────┐
│ Số dư hiện tại                      [Đang tích luỹ]    │
│ 65.000 đ                                               │
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░                  65%             │
│ Còn 35.000 đ nữa là đạt mức chi tối thiểu 100.000 đ.   │
│                                                        │
│ Chưa chốt (ước tính)  │ Đã nhận                        │
│ 12.400 đ              │ 250.000 đ · 2 lần              │
│                                                        │
│ Thu nhập mỗi tháng được chốt vào số dư từ ngày 8 của   │
│ tháng sau. Số tiền là số trước thuế.                   │
└────────────────────────────────────────────────────────┘
```

(Các số trong hình là ví dụ.)

- Thanh tiến độ dùng `components/Meter` có sẵn, `label` = "Tiến độ tới mức chi tối thiểu", `value` = số dư đã chặn trong khoảng 0 đến mức tối thiểu, chữ là phần trăm làm tròn **xuống** (99,9% không hiện thành 100%).
- Trạng thái luôn có chữ, không chỉ dựa vào màu. Dùng `.pill` có sẵn: `ok` cho "Đủ điều kiện chi", `draft` cho các trạng thái khác.
- Tiền dùng `formatVnd` như các bảng bên dưới.

### 4.2 Nhà sáng tạo: tab Nhận tiền

Thứ tự: lỗi tải và thông báo (như cũ) → **thẻ tóm tắt** → Thông tin nhận tiền (như cũ) → Lịch sử nhận tiền và Thu nhập các kỳ đã chốt (mở sẵn, như cũ).

### 4.3 Phụ huynh: tab Thu nhập

Thứ tự mới:

1. Tiêu đề "Nhận tiền", rồi thẻ tóm tắt và Thông tin nhận tiền.
2. `<details>` đóng sẵn, `summary` = "Lịch sử nhận tiền và các kỳ đã chốt", chứa hai bảng.
3. Tiêu đề "Thu nhập từ truyện chia sẻ", rồi bộ chọn kỳ và `CreatorIncomeTab audience="parent"`.

Bộ chọn kỳ nằm ở nhóm 3 vì nó không ảnh hưởng số dư. Phụ huynh không được thấy chữ "nhà sáng tạo" hay "Creator" ở màn này.

## 5. Quy tắc

### 5.1 Trạng thái

`balance` = `balanceVnd`; `minimum` = `minimumPayoutVnd ?? 0`. Xét từ trên xuống, dừng ở dòng đúng đầu tiên:

| # | Điều kiện | Trạng thái | Câu giải thích |
|---|---|---|---|
| 1 | `balance <= 0` | Chưa có số dư | "Số dư tăng khi thu nhập của kỳ được chốt." |
| 2 | `balance < minimum` | Đang tích luỹ | "Còn {minimum − balance} nữa là đạt mức chi tối thiểu {minimum}." |
| 3 | `payoutAccount == null` | Thiếu thông tin nhận tiền | "Nhập thông tin nhận tiền để được chi trả." |
| 4 | `payoutAccount.holdUntil != null` | Đang tạm giữ | "Thông tin nhận tiền vừa đổi. Lần chi được tạm giữ đến {holdUntil}." |
| 5 | Còn lại | Đủ điều kiện chi | "Chờ quản trị viên chuyển khoản." |

- Điều kiện này khớp với `MarkPaidAsync`: số dư dương, đạt mức tối thiểu, có tài khoản, không trong thời gian tạm giữ. Điều kiện "tài khoản đang hoạt động" không cần xét, vì người bị vô hiệu hoá không vào được màn.
- Backend chỉ trả `holdUntil` khi còn hạn, nên frontend không so với đồng hồ máy.
- **Thanh tiến độ chỉ hiện ở trạng thái 1 và 2, và khi `minimum > 0`.** Từ trạng thái 3 trở đi số dư đã đủ, thanh đầy không nói thêm gì.
- `minimum = 0` (không có mức tối thiểu): không hiện thanh, không nhắc tới mức tối thiểu.

### 5.2 Đã nhận

- Tổng `amountVnd` của các `payouts` có `status === "Paid"`. Lần chi đã huỷ không tính vào tổng và số lần. API trả toàn bộ lịch sử, không phân trang, nên tổng này đúng.
- Có ít nhất một lần: "{tổng} · {n} lần". Chưa có: "Chưa nhận lần nào".

### 5.3 Chưa chốt (ước tính)

- Lấy `unclosedEstimatedEarningsVnd` từ `creatorStatisticsService.revenue(start, end)`, với `end` = hôm nay theo giờ Việt Nam (`vnDate()`), `start` = ngày 1 của **tháng trước**.
- Phải tính từ tháng trước: trước ngày chốt, thu nhập tháng trước vẫn chưa vào số dư. Khoảng này trùng với khoảng mà việc chốt kỳ xét tới. Backend tự bỏ những ngày đã chốt nên không tính trùng với số dư.
- Đang tải: "…". Lỗi hoặc thiếu trường: "—" kèm "Chưa tải được", không hiện toast, không chặn phần còn lại của màn.
- Khi tổng quan tải lại (ví dụ có tin `creator_payouts` sau khi chốt kỳ), khoản này phải tải lại cùng, để tiền vừa vào số dư không còn nằm ở "Chưa chốt". Trong lúc tải lại hiện "…", không giữ số cũ.
- Huỷ yêu cầu cũ bằng `AbortSignal` khi tải lại hoặc rời màn; kết quả của yêu cầu đã huỷ không được ghi vào màn.

### 5.4 Câu cuối thẻ

- `periodCloseDay > 0`: "Thu nhập mỗi tháng được chốt vào số dư từ ngày {periodCloseDay} của tháng sau. Số tiền là số trước thuế."
- Thiếu hoặc bằng 0: chỉ "Số tiền là số trước thuế."

## 6. File cần sửa

Đường dẫn tính từ `AI_Storytelling_Frontend/src/`.

| File | Việc |
|---|---|
| `app/features/staff/payoutRules.ts` (mới) | Hàm thuần: `payoutState(data)`, `totalReceived(payouts)`, `unclosedRange(today)` |
| `app/features/staff/PayoutSummary.tsx` (mới) | Thẻ ở mục 4.1. Tự tải khoản chưa chốt, phụ thuộc vào đối tượng `data` để tải lại theo mục 5.3 |
| `app/features/staff/CreatorPayoutsTab.tsx` | Thêm prop `audience?: 'creator' \| 'parent'` (mặc định `creator`), đặt `PayoutSummary`, truyền `hideSummary` cho `CreatorPayoutTables`, bọc bảng trong `<details>` khi là phụ huynh |
| `app/features/community-share/ShareIncomeTab.tsx` | Đổi thứ tự theo mục 4.3 |
| `app/styles/features/staff/creator-statistics/CreatorStatistics.css` | Style của thẻ, chỉ dùng biến trong `tokens.css`. Màn ≤ 640px: hai ô nhỏ xếp dọc |

- `CreatorPayoutTables.tsx` giữ nguyên vì popup của admin đang dùng chung. Sau thay đổi này nhánh hiện tóm tắt cũ không còn màn nào dùng; dọn khi làm spec màn admin.
- **CSS của `Meter`:** các luật `.rm-progress*` nằm trong `roadmap.css`, file này chỉ có trong `parentStyles.ts`, không có trong `staffStyles.ts`. Nếu không xử lý, thanh tiến độ ở màn nhà sáng tạo sẽ không có hình. Thêm luật giới hạn trong thẻ (`.payout-summary .rm-progress`, `.rm-progress-bar`, `.rm-progress-bar i`) vào `CreatorStatistics.css`, vì file này được nạp ở cả hai khu. Không nạp cả `roadmap.css` vào khu nhân viên.

## 7. Trường hợp biên

- Admin huỷ một lần chi: số dư tăng lại, "Đã nhận" giảm, trạng thái tính lại.
- Admin nâng mức tối thiểu sau khi tác giả đã đủ: trở về "Đang tích luỹ". Đúng quy tắc hiện tại.
- Số dư đúng bằng mức tối thiểu: đủ, không phải "Còn 0 đ".
- Số dư dưới mức tối thiểu **và** chưa có tài khoản: trạng thái là "Đang tích luỹ"; lời nhắc nhập tài khoản đã có ở thông báo đầu màn.
- Tải ngầm tổng quan bị lỗi: giữ số liệu và form đang mở như hiện nay.
- API cũ thiếu `minimumPayoutVnd` hoặc `periodCloseDay`: xem như 0, không hiện `NaN` hay `undefined`.

## 8. Test

Viết test trước, trong `tests/unit/`.

**Mới: `staff/payoutSummary.test.tsx`**
- `payoutState`: mỗi dòng ở mục 5.1 một ca; thêm ca số dư bằng đúng mức tối thiểu, mức tối thiểu 0 hoặc thiếu, và ca vừa thiếu tiền vừa thiếu tài khoản.
- `totalReceived`: bỏ lần đã huỷ; danh sách rỗng trả 0 đồng, 0 lần.
- `unclosedRange`: `2026-12-26` → `2026-11-01` đến `2026-12-26`; `2027-01-05` → `2026-12-01` đến `2027-01-05`.
- Thẻ: số dư 65.000 / mức 100.000 hiện 65% và "Còn 35.000"; 99.999 / 100.000 hiện 99%; đủ điều kiện hoặc mức 0 thì không có `progressbar`.
- Khoản chưa chốt: đang tải hiện "…"; lỗi hiện "—" mà số dư vẫn còn; `data` mới thì gọi API lại; kết quả của yêu cầu đã huỷ bị bỏ qua.

**Bổ sung: `features/community-share/shareIncomeTab.test.tsx`**
- "Nhận tiền" đứng trước "Thu nhập từ truyện chia sẻ"; hai bảng nằm trong `<details>` đóng sẵn.

**Bổ sung: `staff/creatorPayoutHold.test.tsx`**
- Mặc định (nhà sáng tạo) bảng không nằm trong `<details>`.

Test cũ phải pass mà không sửa kỳ vọng. Nếu có test cũ hỏng thì dừng và báo.

**Lệnh** (chạy trong `AI_Storytelling_Frontend/src`)

```
npx vitest run tests/unit/staff tests/unit/features/community-share
npm run typecheck:strict
npm run lint
npm run build
```

**Kiểm bằng mắt:** nhà sáng tạo và phụ huynh, theme sáng và tối, bề rộng 375px và desktop.

## 9. Tài liệu và triển khai

- Không đổi API nên không sửa hướng dẫn API.
- Chỉ deploy Frontend, không migration, không phụ thuộc phiên bản backend mới.
- Tạo nhánh mới từ `origin/main`; không làm trên nhánh `feat/three-more-system-settings` đang mở.
