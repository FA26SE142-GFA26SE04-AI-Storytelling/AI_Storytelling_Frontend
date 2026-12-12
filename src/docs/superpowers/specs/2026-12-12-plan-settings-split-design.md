# Tách hộp "Cài đặt gói dịch vụ" theo đúng ngữ cảnh — Thiết kế

Ngày: 12/12/2026 · Phạm vi: chỉ Frontend (`AI_Storytelling_Frontend/src`), không đổi Backend/API.

## 1. Lý do

Nút bánh răng ở màn **Tài chính → Gói dịch vụ** mở hộp "Cài đặt gói dịch vụ" (`PlanSettingsDialog.tsx`), nhưng hộp đang gom
4 nhóm việc khác nhau:

| Tab hiện tại | Section (component) | Thuộc về |
|---|---|---|
| Phụ huynh | Gói Miễn phí, Dùng thử (`PlanFreeSections`) | Gói — quyền lợi mặc định của phụ huynh |
| Nhà sáng tạo & đối tác | Hạn mức nhà sáng tạo / đối tác (`PlanQuotaSections`) | Gói — "gói miễn phí" hằng tháng của Creator |
| Nhà sáng tạo & đối tác | Quỹ nhà sáng tạo (`PlanCreatorFundSection`) | Thu nhập và chi trả Creator |
| Nhà sáng tạo & đối tác | Lượt đọc hợp lệ (`PlanValidReadSection`) | Quy tắc tính lượt đọc để trả tiền Creator |
| Nhà sáng tạo & đối tác | Tiêu chí lên đối tác (`PlanPartnerCriteriaSection`) | Xét hạng Creator |
| Chung | Số lần sinh lại (`PlanRegenerationSection`) | Bộ máy tạo truyện AI |

Admin muốn chỉnh ngày chốt kỳ thu nhập hay tiêu chí đối tác phải vào "Gói dịch vụ", nơi không ai nghĩ tới. Người dùng
(chủ dự án) yêu cầu kiểm tra và đưa các cấu hình không liên quan đến gói sang chỗ khác.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- Hộp ở "Gói dịch vụ" chỉ còn cấu hình quyền lợi mặc định (Miễn phí, Dùng thử, hạn mức tháng của Creator/đối tác).
- Cấu hình thu nhập, lượt đọc hợp lệ và tiêu chí đối tác nằm ở màn **Nhà sáng tạo nội dung**.
- Cấu hình số lần sinh lại nằm ở nhóm **Nội dung & kiểm duyệt**.
- Không mất cấu hình nào; giá trị và quy tắc kiểm tra giữ nguyên.

**Không làm**
- Không đổi API `GET/PUT /Payment/admin/settings`, không tách endpoint, không đổi DTO.
- Không đổi ý nghĩa, giới hạn hay câu chữ của từng ô nhập.
- Không thêm mục menu mới.

**Phản mục tiêu (coi là thất bại dù chạy được)**
- Lưu ở một hộp mà làm mất hoặc ghi đè giá trị vừa lưu ở hộp khác.
- Admin không có quyền `payment.manage` thấy nút cài đặt rồi bấm vào bị lỗi 403.

## 3. Phương án

Đã cân nhắc (người dùng chọn **A**, 12/12/2026):

| | Cách | Được | Mất |
|---|---|---|---|
| **A (chọn)** | Đưa từng nhóm vào màn đang có, đúng ngữ cảnh | Admin thấy cấu hình ngay nơi đang làm việc | Cấu hình rải ở 3 nơi |
| B | Thêm màn "Cấu hình hệ thống" riêng, chia thẻ | Mọi cấu hình một chỗ | Thêm mục menu, xa ngữ cảnh |

## 4. Thiết kế

### 4.1 Ba hộp cài đặt

| Hộp | Mở từ | Nội dung (giữ nguyên component) |
|---|---|---|
| **Cài đặt gói dịch vụ** (sửa `PlanSettingsDialog`) | Nút bánh răng ở Gói dịch vụ (như cũ) | Tab "Phụ huynh": `PlanFreeSections`. Tab "Nhà sáng tạo": `PlanQuotaSections`. Bỏ tab "Chung". |
| **Cài đặt nhà sáng tạo** (mới) | Nút "Cài đặt" ở đầu màn Nhà sáng tạo nội dung (`AdminCreators`, prop `actions` của `Page`) | Tab "Thu nhập": `PlanCreatorFundSection`. Tab "Lượt đọc hợp lệ": `PlanValidReadSection`. Tab "Đối tác": `PlanPartnerCriteriaSection`. |
| **Cài đặt tạo truyện AI** (mới) | Nút "Cài đặt" ở đầu màn Hướng dẫn sáng tác (`AuthoringGuideManagement`) | `PlanRegenerationSection` |

Phác thảo đầu màn Nhà sáng tạo nội dung:

```
Nhà sáng tạo nội dung                                   [⚙ Cài đặt]
[Đơn đăng ký] [Tài khoản] [Chi trả]
```

### 4.2 Quyền

- API cài đặt yêu cầu `payment.manage` cho cả đọc và ghi.
- Nút "Cài đặt" ở hai màn mới chỉ hiện khi `useAccess("payment.manage").state !== "Hidden"`. Màn Gói dịch vụ giữ như hiện tại.
- Màn Hướng dẫn sáng tác cũng mở cho Moderator; Moderator không có `payment.manage` nên không thấy nút.

### 4.3 Lưu dùng chung, không ghi đè nhau

Tách phần tải / nháp / kiểm tra / lưu đang nằm trong `PlanSettingsDialog.tsx` ra một hook dùng chung
`usePlanSettingsDraft(fields: (keyof DraftState)[])` (file mới `app/features/staff/plan-settings/usePlanSettingsDraft.ts`):

1. Mở hộp → `GET /Payment/admin/settings`, dựng nháp cho mọi trường (như `toDraft` hiện nay).
2. Hộp chỉ hiện và chỉ kiểm tra các trường trong `fields`. Nút Lưu chỉ hiện khi một trong các trường đó đổi.
3. Bấm Lưu → **tải lại** `GET /Payment/admin/settings` ngay trước khi gửi, ghép giá trị mới của `fields` lên bản vừa tải,
   rồi `PUT` đủ mọi trường. Nhờ đó lưu ở hộp này không trả về giá trị cũ cho các trường của hộp khác.
4. Giữ các mặc định hiện có cho API cũ thiếu trường (tiêu chí đối tác, số truyện vi phạm tối đa).
5. Lỗi khi tải lại hoặc khi lưu: toast lỗi, giữ nháp, không đóng hộp.

`PLAN_TABS` (`PlanSettingsTabs.tsx`) đổi thành cấu hình theo từng hộp. Mỗi hộp truyền danh sách tab, và mỗi tab có `keys`
như hiện nay để đánh dấu tab có thay đổi / có lỗi. Component tab giữ nguyên.

### 4.4 Câu chữ

- Hộp Gói: tiêu đề "Cài đặt gói dịch vụ"; tab "Phụ huynh", "Nhà sáng tạo".
- Hộp mới: "Cài đặt nhà sáng tạo"; tab "Thu nhập", "Lượt đọc hợp lệ", "Đối tác".
- Hộp mới: "Cài đặt tạo truyện AI".
- Mỗi hộp giữ dòng "Cập nhật lần cuối: …" như hiện nay.

## 5. Trường hợp biên

| # | Tình huống | Mong đợi |
|---|---|---|
| E1 | Mở hộp Gói, đổi hồ sơ Miễn phí; mở hộp Nhà sáng tạo ở tab khác, đổi ngày chốt kỳ; lưu cả hai | Cả hai thay đổi đều còn sau khi tải lại (nhờ bước tải lại trước khi lưu) |
| E2 | Tài khoản không có `payment.manage` vào màn Nhà sáng tạo / Hướng dẫn sáng tác | Không thấy nút Cài đặt |
| E3 | Ô sai ở tab Đối tác | Tab Đối tác đánh dấu lỗi, ẩn nút Lưu (như hiện nay) |
| E4 | API cũ thiếu tiêu chí đối tác | Dùng mặc định, vẫn lưu được các trường khác (như hiện nay) |
| E5 | Tải lại trước khi lưu thất bại | Toast lỗi, không gửi PUT, giữ nháp |
| E6 | Không đổi gì | Không hiện nút Lưu |

## 6. Test

- `tests/unit/staff/planSettingsTabs.test.tsx`: test của hộp Gói giữ nguyên kỳ vọng với tab Phụ huynh. Các test về tiêu chí
  đối tác, quỹ, lượt đọc hợp lệ chuyển **nguyên kỳ vọng** sang file mới `creatorSettingsDialog.test.tsx`; chỉ đổi cách mở
  hộp. Không nới kỳ vọng nào.
- Test mới:
  - Hộp Gói chỉ có 2 tab "Phụ huynh", "Nhà sáng tạo"; không còn quỹ, lượt đọc hợp lệ, tiêu chí đối tác, số lần sinh lại.
  - Hộp Nhà sáng tạo có 3 tab đúng section; hộp Tạo truyện AI có section sinh lại.
  - E1: lưu ở một hộp gửi PUT với giá trị mới nhất từ lần GET thứ hai cho các trường ngoài `fields`.
  - E2: nút Cài đặt ẩn khi thiếu `payment.manage`.
  - E5: GET trước khi lưu lỗi thì không gọi PUT.
- Chạy: `npm test`, `npm run build`.

## 7. File dự kiến

- Sửa: `app/features/staff/PlanSettingsDialog.tsx`, `app/features/staff/plan-settings/PlanSettingsTabs.tsx`,
  `app/features/staff/AdminCreators.tsx`, `app/features/staff/AuthoringGuideManagement.tsx`.
- Thêm: `app/features/staff/plan-settings/usePlanSettingsDraft.ts`, `app/features/staff/CreatorSettingsDialog.tsx`,
  `app/features/staff/StoryAiSettingsDialog.tsx`, `tests/unit/staff/creatorSettingsDialog.test.tsx`.
- Giữ nguyên: các section trong `plan-settings/` và `plan-dialogs.css` (dùng lại cho hộp mới).
- `PlanSettingsDialog.tsx` đang 419 dòng; sau khi tách hook phải dưới ~250 dòng (quy tắc kích thước file trong AGENTS.md).

## 8. Tài liệu

Không có tài liệu API cần đổi. Nếu tài liệu hướng dẫn admin trong `docs/` có nhắc vị trí các cài đặt này thì cập nhật đường dẫn.

## 9. Ràng buộc

- Chỉ sửa Frontend; dùng `Dialog`, `.btn`, biến màu trong `tokens.css` như AGENTS.md.
- Theo CLAUDE.md gốc: code do Codex làm (hoặc Claude nếu người dùng cho phép riêng task này).

## 10. Lựa chọn Claude tự quyết (người dùng kiểm khi đọc)

1. **Hạn mức Creator/đối tác vẫn ở hộp Gói.** Đây là "gói miễn phí" hằng tháng của Creator, cùng loại với Gói Miễn phí của phụ huynh.
2. **Số lần sinh lại đặt ở màn Hướng dẫn sáng tác.** Đây là màn gần với việc tạo truyện bằng AI nhất trong nhóm Nội dung & kiểm duyệt. Nếu muốn đặt nơi khác (ví dụ màn Tổng quan), chỉ cần đổi chỗ đặt nút.
3. **Tải lại trước khi lưu** thay vì đổi Backend sang cập nhật từng phần, để giữ nguyên ràng buộc "không đổi API".
