# Thiết kế: trang "Gói và lượt" của Creator theo giao diện trang gói Parent

- **Ngày:** 2026-12-27
- **Trạng thái:** Đã duyệt và triển khai ngày 2026-12-27; phần khác với bản này ghi trong plan `2026-12-27-creator-plan-page.md`.
- **Phạm vi:** Chỉ Frontend, phần `audience="creator"` của `PaymentSection`. Không đổi Backend, API, DTO, giá hay quy tắc mua.
- **Mẫu tham chiếu:** `2026-12-25-parent-plan-page-v3-design.md` và code hiện tại của `ParentPlans`, `CurrentPlanBand`, `PlanConfirm`.

## 1. Lý do

Người dùng muốn trang gói của Creator đẹp như trang của Parent. Hiện trang Creator chỉ có khung trắng, nhãn nhỏ và thẻ chữ; không có hình, không đánh dấu gói đang dùng, xác nhận mua bằng hộp chữ chung.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu:** hai trang nhìn ra cùng một bộ; Creator thấy ngay đang dùng gói nào, còn bao nhiêu lượt AI và lượt gửi duyệt; hết lượt thì một lần bấm là tới gói bổ sung.

**Không làm:** không đổi giao diện hay chữ của trang Parent, hộp thanh toán QR, bảng lịch sử giao dịch, chip lượt ở màn khác (`CreatorQuotaChip`). Không thêm ảnh hay thư viện.

**Phản mục tiêu:** chữ của phụ huynh ("bé", "đọc", "cả nhà") lọt sang trang Creator; mất thông tin nguồn lượt đang có; trang Parent bị đổi do dùng chung code.

## 3. Phương án

| Cách | Đánh giá |
|---|---|
| A. Chỉ viết lại CSS `.cqp-*` | Ít sửa nhất, nhưng thiếu hình, nhãn "Đang dùng" và hộp xác nhận, nên vẫn không giống |
| **B. Component `CreatorPlans` riêng, dùng lại lớp `.pp-*`, `PlanArt`, `AddOnCard`, `PlanConfirm` (đề xuất)** | Giống Parent; nội dung Creator tách riêng nên ít rủi ro cho Parent |
| C. Gộp hai vai trò vào `ParentPlans` | Hai vai trò khác kiểu quota và quyền lợi, component sẽ đầy điều kiện rẽ nhánh |

## 4. Bố cục từ trên xuống

Tiêu đề trang vẫn là "Gói và lượt", nhưng căn giữa và cùng cỡ như Parent. Bỏ khung trắng "Lượt của bạn". Bọc bằng `.pp-panel`.

```
                    Gói và lượt
┌ dải xanh đậm ───────────────────────────────────┐
│ [ếch]             ✨ Truyện AI     ✈ Gửi duyệt   │
│ Gói đang dùng     Còn 7 lượt       Hết lượt      │
│ Gói Creator       ▓▓▓▓░░           ░░░░░░        │
│ Dùng đến …        Miễn phí: 3/5    Miễn phí: 0/5 │
│                   Trong gói: 4     [Mua thêm ↓]  │
│ Lượt miễn phí làm mới ngày …                     │
└──────────────────────────────────────────────────┘
Gói tháng
┌ [ếch + đũa phép] ┐  ┌ [ếch + thư gửi] ┐
│ Gói Creator      │  │ Gói Gửi duyệt   │
│ 129.000 đ/tháng  │  │ 49.000 đ/tháng  │
│ ✓ …  [Gia hạn]   │  │ ✓ …  [Chuyển]   │
└──────────────────┘  └─────────────────┘
Gói bổ sung
[đũa phép] Thêm 1 truyện AI …   [sách] Thêm 5 lượt gửi duyệt …
Lịch sử giao dịch (giữ nguyên)
```

### 4.1. Dải "Gói đang dùng"

- Trái: hình, "Gói đang dùng", tên gói hoặc "Miễn phí", "Dùng đến {ngày}", và "Tiếp theo: {gói} từ {ngày}" nếu có.
- Hai ô: "Truyện AI" (`aiCredits`) và "Gửi duyệt" (`submitCredits`). Trạng thái lấy từ `totalRemaining`: "Còn {n} lượt" hoặc "Hết lượt".
- Thanh tiến độ là phần **còn lại** của hạn mức miễn phí tháng (`monthlyRemaining / monthlyAllowance`); ẩn khi `monthlyAllowance` bằng 0. Thanh để `aria-hidden` vì số đã ghi bằng chữ.
- Dòng nguồn lượt: "Miễn phí tháng này: {còn}/{hạn mức}" (ẩn khi hạn mức bằng 0), rồi "Trong gói: {n}", "Mua thêm: {n}", "Đã mua, không hết hạn: {n}", "Khác: {n}". Bỏ phần bằng 0 hoặc Backend cũ chưa trả.
- Nút vàng "Mua thêm" hiện khi ô đó hết lượt và có gói bổ sung **mua được ngay** cho đúng loại lượt. Bấm thì cuộn và đưa tiêu điểm tới tiêu đề "Gói bổ sung", không mua gì. `aria-label`: "Xem gói bổ sung cho {Truyện AI | Gửi duyệt}".
- Cuối dải: "Lượt miễn phí làm mới ngày {ngày}".
- Đang tải: "…". Lỗi tải: thay dải bằng câu hiện có "Chưa tải được lượt của bạn. Hãy tải lại trang."; các gói vẫn hiện.

### 4.2. Gói tháng

Dòng phụ: "Chọn gói hợp với cách bạn sáng tác. Không tự gia hạn, không tự trừ tiền."

Hình và câu ngắn suy từ quyền lợi, không theo tên gói:

| Điều kiện | Hình | Nền | Câu ngắn |
|---|---|---|---|
| Có lượt AI | `create` (ếch cầm đũa phép) | Hồng sen | "Viết truyện cùng AI" |
| Còn lại | `submit` (mới: ếch cầm phong thư) | Xanh trời | "Tự viết, gửi duyệt nhiều" |

- Tính năng: "{n} truyện AI mỗi tháng" hoặc "Không kèm truyện AI" (dấu trừ xám); "{n} lượt gửi duyệt mỗi tháng" khi lớn hơn 0; "Lượt chưa dùng hết hạn cùng gói". Con số in đậm.
- `changeType === 'Renew'` thì có nhãn "Đang dùng" và viền xanh. Backend cũ không trả `changeType` thì so `plan.planName` với tên gói; không suy từ `planType` vì mọi gói tháng Creator cùng một loại.
- Nút `btn-p` cho gói đang dùng, hoặc cho mọi gói khi chưa có gói; còn lại `btn-s`. Nhãn nút lấy từ `action()` như hiện tại.
- Gói bị khóa: nút tắt, lý do nằm dưới nút.
- `CreatorPack` (Backend cũ): vẫn là thẻ có hình, giá ghi "/ lần mua", tính năng "+{n} lượt tạo truyện AI", "+{n} lượt gửi duyệt"; tiêu đề phần là "Gói đang bán" và bỏ dòng phụ.

### 4.3. Gói bổ sung

- Dùng lại `AddOnCard`, thứ tự: AI, gửi duyệt, còn lại. Dòng phụ: "Mua lẻ khi thiếu lượt. Dùng đến hết gói tháng hiện tại."
- **Khác Parent:** chưa có gói tháng thì vẫn hiện phần này, mỗi thẻ ghi `lockedReason` thay cho nút. Trang Creator hiện đã cho thấy các gói này kèm lý do, nên không bỏ bớt.
- Câu "Mỗi lượt gửi một truyện… Tranh và giọng đọc tính riêng 1 lượt AI." là quy tắc của phụ huynh. Thêm prop tùy chọn cho `AddOnCard` để ẩn câu này ở trang Creator; mặc định giữ như cũ.

### 4.4. Trạng thái chung

Đang tải gói: "Đang tải…". Không có gói nào: "Hiện chưa có gói nào đang bán."

## 5. Hộp xác nhận

Creator dùng `PlanConfirm` thay cho `confirmDialog`, có hình, giá, ngày bắt đầu và quyền lợi.

- `PlanConfirm` hiện gọi `lookOf` và `perks` của phụ huynh. Thêm nhánh cho `CreatorMonthly` và `CreatorPack`, trả hình và quyền lợi như mục 4.2.
- `action()` đã trả `when` đúng cho gói tháng và gói bổ sung. Với `CreatorPack`, thêm `when`: "Dùng ngay khi thanh toán xong", ghi chú "Lượt không hết hạn".
- Không gọi `libraryDropNote`, `profileDropNote` và không gợi ý gói AI (`aiAddOn`) cho Creator.
- Mua nhiều đơn vị (`maxQuantity` > 1) đi qua cùng luồng `quantity` của Parent. Số tiền phải trả vẫn lấy từ giao dịch Backend trả về.
- Đóng hộp hoặc bấm "Để sau" thì không tạo giao dịch.

## 6. File cần sửa

| File (trong `src/`) | Việc |
|---|---|
| `app/features/account/CreatorPlans.tsx` (mới) | Bố cục mục 4 |
| `app/features/account/creatorPlanText.ts` (mới) | Hình, câu ngắn, tính năng, nguồn lượt; dùng chung với `PlanConfirm` |
| `app/features/account/CurrentPlanBand.tsx` | Export `Pond`, `Credit` để dùng lại; đầu ra của Parent không đổi |
| `app/features/account/PlanArt.tsx` | Thêm hình `submit` |
| `app/features/account/AddOnCard.tsx` | Prop ẩn câu của phụ huynh |
| `app/features/account/PlanConfirm.tsx`, `planAction.ts` | Mục 5 |
| `app/features/account/PaymentSection.tsx` | Nối `CreatorPlans` và `PlanConfirm`; bỏ `CREATOR_BENEFITS` và code thừa |
| `app/features/account/CreatorQuotaPanel.tsx` và `app/styles/features/account/CreatorQuotaPanel.css` | Xóa, cùng hai dòng import trong `parentStyles.ts`, `staffStyles.ts`, sau khi chắc không còn nơi dùng `.cqp-*` |
| `app/styles/features/children/children.css` | Thêm tông cho thẻ `submit`; bỏ `.plan-group` nếu không còn ai dùng |
| `tests/unit/account/*` | Mục 7 |

`children.css` đã được nạp ở cả khu phụ huynh và khu nhân viên nên không cần thêm file CSS. Màu dùng token; chỉ hình minh hoạ được viết màu trực tiếp.

## 7. Test

**Thêm:**
- Thứ tự: Gói đang dùng, Gói tháng, Gói bổ sung.
- Nhãn "Đang dùng" chỉ nằm trên một thẻ khi có hai gói `CreatorMonthly`, cả khi thiếu `changeType`.
- "Mua thêm": hiện khi hết đúng loại lượt và có gói mua được; ẩn khi còn lượt hoặc gói bị khóa; bấm không tạo giao dịch.
- Hình và câu ngắn đúng cho hai loại gói, kể cả khi đổi tên gói.
- Hộp xác nhận: đăng ký, gia hạn, nâng cấp, chuyển gói, gói bổ sung và `CreatorPack`; bấm trả tiền gọi `create` đúng gói và số lượng; đóng thì không gọi.
- Trang Creator không chứa "bé", "lần đọc", "cả nhà", "Tranh và giọng đọc".
- Lỗi tải lượt: hiện câu báo và vẫn hiện gói. Backend cũ: không có `NaN`, `undefined`.
- `PlanArt` có hình `submit` khác các hình còn lại.

**Được sửa kỳ vọng cũ** trong `paymentSectionCreator.test.tsx`: tên nhãn, chữ tính năng, cách tìm thẻ gói bổ sung, và chuyển từ `confirmDialog` sang `PlanConfirm`. Quy tắc nghiệp vụ mà test kiểm (lọc gói, nguồn lượt, ngày bắt đầu, gói bị khóa) phải còn. Test của Parent không được sửa kỳ vọng.

**Kiểm (trong `src`):** `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`. Xem thật ở 1280px và 375px, sáng và tối, với ba trạng thái: miễn phí, Gói Creator còn lượt, Gói Gửi duyệt hết lượt. So lại trang Parent.

## 8. Claude tự quyết, cần người dùng xem

- Đổi cả hộp xác nhận mua, không chỉ trang.
- Vẫn hiện gói bổ sung khi Creator chưa có gói tháng.
- Đổi tên nhãn "Lượt tạo truyện AI" thành "Truyện AI", "Mua thêm" thành "Gói bổ sung" cho khớp Parent.
