# Thiết kế: gom mọi cài đặt của Admin vào trang Cấu hình hệ thống

- **Ngày:** 2026-12-26
- **Trạng thái:** Đã duyệt ngày 2026-12-26. Plan: `docs/superpowers/plans/2026-12-26-unified-system-settings.md`.
- **Phạm vi:** Chỉ Frontend, khu Administrator.
- **Không đụng:** Backend, API, database, Mobile.
- **Phụ thuộc:** PR Frontend #262 (`feat/three-more-system-settings`), đã merge ngày 2026-12-26.

## 1. Lý do

Admin phải nhớ bốn nơi để chỉnh số của hệ thống:

| Nơi | Mở từ | Số lượng |
|---|---|---|
| Trang Cấu hình hệ thống | Menu Hệ thống | 21 |
| Hộp "Cài đặt nhà sáng tạo" | Nút bánh răng ở Nhà sáng tạo nội dung | 14 |
| Hộp "Cài đặt gói dịch vụ" | Nút bánh răng ở Gói dịch vụ | 13 |
| Hộp "Cài đặt tạo truyện AI" | Nút bánh răng ở Hướng dẫn sáng tác; nút sửa ở Thống kê → Chi phí AI | 11 |

Ba hộp sau (38 số) lưu chung ở `GET/PUT /Payment/admin/settings`, cùng quyền `payment.manage`. 21 số đầu lưu riêng ở `/admin/system-settings`, quyền `system.setting.manage`.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- M1. Mọi số trên xem và sửa được ở một trang: Cấu hình hệ thống.
- M2. Tìm một lần ra được cả 59 số.
- M3. Người đang quen nút bánh răng cũ vẫn tới đúng chỗ bằng một lần bấm.

**Không làm**
- Không chuyển 38 số sang bảng `system_settings`.
- Không thêm lý do, lịch sử và chặn ghi đè cho 38 số. Việc này cần sửa Backend, làm sau bằng spec riêng.
- Không đổi khoảng cho phép, giá trị mặc định, câu giải thích hay cách tính của số nào.
- Không dời phần sửa từng gói (tên, giá, quyền lợi, bậc giảm); đó là dữ liệu của gói, không phải cấu hình chung.
- Không cho Moderator vào trang Cấu hình hệ thống.

**Phản mục tiêu** (sai dù chạy được)
- Người chỉ có `system.setting.manage` thấy hoặc sửa được số liên quan tới tiền.
- Người chỉ có `payment.manage` mất chỗ sửa 38 số.
- Lưu một nhóm làm đổi số của nhóm khác.
- Mất số đang sửa dở mà không được hỏi.
- Trang ngầm hứa 38 số có lịch sử như 21 số kia.

## 3. Phương án

| Cách | Đánh giá |
|---|---|
| **A. Mỗi tab của hộp cũ thành một nhóm trong trang, vẫn là form lưu nhiều số cùng lúc (chọn)** | Dùng lại các form và phần kiểm tra hiện có. Bộ số liên quan nhau được lưu cùng lúc. Đổi lại, trang có hai kiểu nhóm: danh sách từng dòng và form |
| B. Hiện 38 số thành từng dòng, sửa bằng popup như 21 số kia | Nhìn đồng nhất, nhưng mỗi lần chỉ đổi một số nên bộ tiêu chí đối tác có lúc nửa cũ nửa mới. Popup hiện có nút Lịch sử và ô lý do mà API này không có |
| C. Chỉ đặt lối tắt mở hộp cũ | Ít sửa nhất, nhưng tìm kiếm không ra và vẫn là nhiều nơi |

## 4. Giao diện

### 4.1 Bố cục

```
Cấu hình hệ thống
┌──────────────────────────┬─────────────────────────────────────────┐
│ [Tìm cấu hình…]   [⟳]    │ Thu nhập tác giả                        │
│                          │ Quỹ trích từ gói, mức chi tối thiểu…    │
│ VẬN HÀNH                 │                                         │
│  Kiểm duyệt          6   │ Quỹ trên Gói Đọc      Quỹ trên Gói ST   │
│  …                       │ [ 30 ] %              [ 10 ] %          │
│  Truyện              2   │ Mức chi tối thiểu     Ngày chốt kỳ      │
│  Gói dịch vụ         1   │ [ 200000 ] đ          [ 8 ]             │
│                          │ Số ngày tạm giữ                         │
│ GÓI, TÁC GIẢ VÀ AI       │ [ 3 ]                                   │
│  Quyền lợi miễn phí  7   │                                         │
│  Hạn mức sáng tạo    6   │ Cập nhật lần cuối: …     [Lưu thay đổi] │
│  Thu nhập tác giả ●  5   │                                         │
│  Lượt đọc hợp lệ     4   │                                         │
│  Tiêu chí đối tác    5   │                                         │
│  Chi phí AI          6   │                                         │
│  Sinh lại truyện     5   │                                         │
└──────────────────────────┴─────────────────────────────────────────┘
```

- Cột trái có hai phần, mỗi phần một tiêu đề nhỏ: **Vận hành** (nhóm do Backend trả, giữ thứ tự) rồi **Gói, tác giả và AI** (7 nhóm mới). Phần không có nhóm nào thì không hiện tiêu đề.
- Từ 1100px trở xuống, danh sách nhóm là một hàng cuộn ngang như hiện nay; tiêu đề phần ẩn khỏi mắt nhưng trình đọc màn hình vẫn đọc. Hàng tự cuộn tới nhóm đang mở.
- Dấu ● ở nhóm đang có thay đổi chưa lưu hoặc có ô sai, dùng lại kiểu dáng và câu mô tả của `PlanSettingsTabs`.

### 4.2 Bảy nhóm mới

Mỗi nhóm là đúng một tab của hộp cũ: giữ nguyên form con và danh sách ô.

| `id` (trên URL) | Nhãn | Tab cũ | Form con | Số ô |
|---|---|---|---|---|
| `free-benefits` | Quyền lợi miễn phí | Gói → Phụ huynh | `PlanFreeSections` | 7 |
| `creator-quota` | Hạn mức sáng tạo | Gói → Nhà sáng tạo | `PlanQuotaSections` | 6 |
| `author-income` | Thu nhập tác giả | Nhà sáng tạo → Thu nhập | `PlanCreatorFundSection` | 5 |
| `valid-reads` | Lượt đọc hợp lệ | Nhà sáng tạo → Lượt đọc hợp lệ | `PlanValidReadSection` | 4 |
| `partner-criteria` | Tiêu chí đối tác | Nhà sáng tạo → Đối tác | `PlanPartnerCriteriaSection` | 5 |
| `ai-cost` | Chi phí AI | Tạo truyện AI → Ngân sách & chi phí | `PlanAiBudgetSection` | 6 |
| `regeneration` | Sinh lại truyện | Tạo truyện AI → Sinh lại | `PlanRegenerationSection` | 5 |

Câu gợi ý (`hint`) của từng tab cũ hiện dưới tên nhóm, giữ nguyên chữ.

### 4.3 Form của một nhóm (`PlanSettingsPanel`, mới)

- Nút **Lưu thay đổi** chỉ hiện khi có thay đổi và mọi ô hợp lệ, như hộp cũ. Bấm thì hỏi xác nhận rồi mới lưu, giữ nguyên câu hỏi.
- Góc dưới trái: "Cập nhật lần cuối: …". Thời điểm này chung cho cả 38 số, nên ghi: `Cập nhật lần cuối (gói, tác giả và AI): …`.
- Mỗi nhóm là một form riêng (`key` theo `id` nhóm), nên đổi nhóm không mang nháp của nhóm trước sang.
- Đang tải: "Đang tải cài đặt…". Tải lỗi: hiện câu lỗi và nút **Thử lại** ngay trong khung, không để khung trống.
- Lưu xong: ở lại nhóm, toast `Đã lưu <nhãn nhóm>.`
- Không có nút Lịch sử. Thay đổi vẫn được ghi ở Nhật ký thao tác như hiện nay.

### 4.4 Tìm kiếm

- Ô tìm lọc cả hai phần, không phân biệt dấu (`foldSearchText`).
- `fields[].label` là tên ô đã bỏ phần đơn vị và khoảng, ví dụ "Quỹ trên Gói Đọc" cho ô "Quỹ trên Gói Đọc (%) * (0–100)". Nhóm Hạn mức sáng tạo có hai khối cùng tên ô, nên tên để tìm thêm đuôi "của nhà sáng tạo" hoặc "của đối tác".
- 21 số cũ: kết quả như hiện nay.
- Nhóm mới: khớp theo nhãn nhóm, tên ô và vai trò chịu ảnh hưởng. Kết quả là các dòng `tên ô` dưới tên nhóm, mỗi nhóm có một nút **Mở nhóm**. Không hiện giá trị trong kết quả, để không phải tải thêm dữ liệu khi gõ.
- Khớp nhãn nhóm hoặc vai trò thì liệt kê mọi ô của nhóm; chỉ khớp tên ô thì liệt kê các ô khớp.
- Bấm **Mở nhóm**: xóa ô tìm và mở nhóm đó.
- Đang sửa dở mà gõ tìm: form chỉ bị ẩn, không bị gỡ; xóa ô tìm thì số đang sửa còn nguyên.

### 4.5 URL và nút ở trang cũ

Nhóm đang mở nằm ở `?group=<id>` (dùng `useUrlQuery`), áp dụng cho cả nhóm Vận hành. Id lạ, hoặc nhóm người dùng không có quyền: mở nhóm đầu tiên có quyền.

| Nút | Dẫn tới |
|---|---|
| Nhà sáng tạo nội dung → "Cài đặt nhà sáng tạo" | `system-settings?group=author-income` |
| Gói dịch vụ → "Cài đặt gói" | `system-settings?group=free-benefits` |
| Hướng dẫn sáng tác → "Cài đặt tạo truyện AI" | `system-settings?group=regeneration` |
| Thống kê → Chi phí AI (hai nút sửa giá / ngân sách) | `system-settings?group=ai-cost` |

- Điều hướng bằng `go("system-settings", null, { group })` có sẵn.
- Nút vẫn chỉ hiện với người có `payment.manage`.
- Ở Hướng dẫn sáng tác, bản nháp đang sửa dở phải được hỏi trước khi rời trang: gọi `discardEdits()` có sẵn, đồng ý mới `go`. Trước đây hộp mở đè lên trang nên không mất gì; nay là rời trang.
- Đánh đổi đã chấp nhận: rời Thống kê → Chi phí AI rồi quay lại thì bộ lọc về mặc định, vì các bộ lọc không nằm trên URL.

## 5. Quy tắc

### 5.1 Quyền

| Người dùng có | Vào được trang | Phần Vận hành | Phần Gói, tác giả và AI |
|---|---|---|---|
| Cả hai quyền | Có | Có | Có |
| Chỉ `system.setting.manage` | Có | Có | Không hiện, không gọi API |
| Chỉ `payment.manage` | Có | Không hiện, không gọi API | Có |
| Không quyền nào | Không | – | – |

- `PAGE_REQUIREMENTS.Administrator['system-settings']` đổi thành `[['system.setting.manage', 'payment.manage']]` (cần một trong hai).
- Vì vậy Admin chỉ có `payment.manage` nay thấy thêm mục Hệ thống → Cấu hình hệ thống trên menu; kỳ vọng cũ trong `adminSidebar.test.tsx` được sửa theo.
- Chờ `useAccessReady()` rồi mới gọi API theo quyền, để không gọi nhầm API bị từ chối.
- Chưa tải được danh sách quyền thì coi như được phép, API tự chặn (quy ước hiện có). Khi đó API của một phần bị từ chối thì chỉ phần đó báo lỗi, phần kia vẫn dùng được.
- **Moderator:** Backend cho phép Admin cấp `payment.manage` cho Moderator. Moderator như vậy hiện thấy nút "Cài đặt tạo truyện AI" ở Hướng dẫn sáng tác. Khu Moderator không có trang Cấu hình hệ thống, nên từ nay nút này **chỉ hiện với Administrator**. Đây là thay đổi hành vi có chủ ý.

### 5.2 Lưu

- Giữ cách lưu của `usePlanSettingsDraft`: tải bản mới nhất, chỉ ghi đè các ô của nhóm đang mở (`mergeForSave`), rồi `PUT`. Vì `PUT` nhận cả bộ, không được gửi thẳng nháp.
- Tải lại trước khi lưu bị lỗi: không lưu, báo "Không tải được cài đặt mới nhất, chưa lưu.", giữ số đang sửa.
- Lưu lỗi: giữ số đang sửa.
- Mỗi lần mở một nhóm thì tải lại, nên giá trị luôn mới khi chuyển nhóm.

### 5.3 Thay đổi chưa lưu

Câu hỏi: `Bỏ các thay đổi chưa lưu? Các số bạn vừa sửa trong nhóm này sẽ mất.`

| Thao tác khi đang sửa dở | Hành vi |
|---|---|
| Chọn nhóm khác, bấm Mở nhóm khác, bấm Tải lại | Hỏi; từ chối thì ở lại, số còn nguyên |
| Sang trang nhân viên khác, tải lại hoặc đóng tab | Hỏi, dùng `useUnsavedGuard` |
| Bấm lại mục Cấu hình hệ thống trên menu | Không hỏi; form và nhóm giữ nguyên, URL được ghi lại |
| Bấm lại nhóm đang mở | Không hỏi, không tải lại |
| Đang lưu | Khóa đổi nhóm, Tải lại và nút Lưu tới khi xong |

Mỗi lúc chỉ có một nhóm mở, nên chỉ có tối đa một form đang sửa dở. Nút Back của trình duyệt không được `useUnsavedGuard` chặn; đây là giới hạn có sẵn của toàn khu nhân viên, không xử lý ở đây.

### 5.4 Tải lại

Nút Tải lại làm mới phần đang mở: nhóm Vận hành thì tải lại 21 số, nhóm mới thì tải lại form. Danh sách 21 số lỗi thì phần Vận hành hiện lỗi, bảy nhóm mới vẫn mở được.

## 6. File

Đường dẫn tính từ `src/`.

**Tạo**

| File | Nội dung |
|---|---|
| `app/features/staff/plan-settings/planSettingGroups.tsx` | Khai báo 7 nhóm: `id`, `label`, `icon`, `hint`, `roles`, `fields: { key, label }[]`, `render`; hàm lọc theo từ khóa |
| `app/features/staff/plan-settings/PlanSettingsPanel.tsx` | Form của một nhóm (mục 4.3); báo trạng thái sửa dở và đang lưu lên trang |
| `app/features/staff/SystemSettingsNav.tsx` | Cột trái hai phần và hàm chọn nhóm theo URL |
| `tests/unit/staff/planSettingGroups.test.tsx`, `planSettingsPanel.test.tsx`, `systemSettingsPage.test.tsx` | Test nhóm, form, trang; nhận các ca của hai file test bị thay |
| `tests/unit/helpers/planSettings.ts` | Bộ 38 giá trị mẫu dùng chung cho test |

**Sửa**

| File | Thay đổi |
|---|---|
| `app/features/staff/AdminSystemSettings.tsx` | Hai phần nhóm, quyền từng phần, `?group=`, tìm kiếm chung, hỏi khi bỏ thay đổi |
| `app/features/staff/staffPageAccess.ts` | Quyền vào trang (mục 5.1) |
| `app/features/staff/plan-settings/usePlanSettingsDraft.ts` | Bỏ `open` / `onClose`; thêm `error` và `reload`; import `PlanTabStatus` từ nơi mới |
| `app/features/staff/plan-settings/PlanAiBudgetSection.tsx`, `PlanCreatorFundSection.tsx`, `PlanFreeSections.tsx`, `PlanQuotaSections.tsx`, `PlanRegenerationSection.tsx` | Chỉ đổi nơi import `DraftState` và các hằng: từ `PlanSettingsDialog` sang `planSettingsDraft` |
| `app/features/staff/AdminCreators.tsx`, `AdminSystem.tsx`, `AuthoringGuideManagement.tsx`, `admin-statistics/AiCostStatsTab.tsx` | Nút gọi `go(...)` thay cho mở hộp; ba màn đầu nhận thêm prop `go` |
| `app/features/staff/StaffApp.tsx`, `CreatorStories.tsx` | Truyền `role` cho trang, để Hướng dẫn sáng tác biết có phải Administrator |
| `app/features/staff/AdminCreatorPayouts.tsx` | Câu chỉ đường đổi sang "Cấu hình hệ thống → Thu nhập tác giả" |
| `app/styles/features/staff/AdminSystemSettings.css`, `plan-settings/plan-dialogs.css` | Tiêu đề phần, form trong trang; bỏ lớp không còn dùng. `CreatePlanDialog` vẫn dùng `.cp-dialog-body` |
| `tests/unit/staff/adminSystemSettings.test.tsx`, `settingsEntryPoints.test.tsx`, `staffPageAccess.test.ts`, `aiCostStatsTab.test.tsx`, `adminPlansLibraryLimit.test.tsx` | Theo hành vi mới |

**Xóa** (không còn nơi dùng sau khi gom)

- `app/features/staff/PlanSettingsDialog.tsx`, `CreatorSettingsDialog.tsx`, `StoryAiSettingsDialog.tsx`
- `app/features/staff/plan-settings/useSettingsDialog.tsx`, `PlanSettingsTabs.tsx`. Kiểu `DraftChange`, `PlanTabStatus` và câu mô tả dấu ● (`MARK`) chuyển sang `planSettingGroups.tsx`
- `tests/unit/staff/creatorSettingsDialog.test.tsx`, `planSettingsTabs.test.tsx`, sau khi các ca còn đúng đã chuyển sang `planSettingsPanel.test.tsx`

Trước khi xóa, tìm lại toàn repo để chắc không còn nơi import.

## 7. Test

Viết test trước.

**Nhóm và ô (`planSettingsPanel.test.tsx`)**
- Mỗi khóa trong `SETTINGS_KEYS` nằm ở đúng một nhóm; tổng 38, không trùng, không thiếu. Ca này giữ cho số thêm về sau không bị bỏ quên.
- Mỗi nhóm hiện đúng các ô như tab cũ; tên ô trong `fields` có mặt trong form đã dựng.
- Chuyển nguyên ý các ca cũ: ô sai thì ẩn Lưu, giá quá 2 chữ số thập phân, Backend cũ thiếu trường, tải lại trước khi lưu, tải lại lỗi thì không lưu.
- Lưu nhóm Thu nhập tác giả khi máy chủ vừa có giá trị mới ở nhóm khác: body gửi giữ giá trị mới đó.
- Tải lỗi hiện câu lỗi và Thử lại; bấm Thử lại thì tải được.

**Trang (`adminSystemSettings.test.tsx`)**
- Bốn dòng của bảng quyền 5.1, gồm cả việc không gọi API của phần không có quyền.
- `?group=` hợp lệ, id lạ, và nhóm không có quyền.
- Tìm "quy tren goi doc" ra ô "Quỹ trên Gói Đọc" trong nhóm Thu nhập tác giả; tìm từ khóa của 21 số cũ cho kết quả như trước.
- Đang sửa dở: đổi nhóm và từ chối thì còn nguyên số; đồng ý thì sang nhóm mới; gõ tìm rồi xóa thì còn nguyên số.
- API 21 số lỗi mà nhóm mới vẫn mở được, và ngược lại.

**Nút ở trang cũ (`settingsEntryPoints.test.tsx`)**
- Bốn nơi gọi `go` đúng nhóm; không có `payment.manage` thì không có nút.
- Moderator có `payment.manage` không thấy nút ở Hướng dẫn sáng tác.
- Hướng dẫn sáng tác đang sửa dở: từ chối bỏ thay đổi thì không rời trang.

Ngoài các file test nêu ở mục 6, test cũ phải pass mà không sửa kỳ vọng. Nếu hỏng thì dừng và báo.

**Lệnh** (chạy trong `src/`)

```
npx vitest run tests/unit/staff
npm test
npm run lint
npm run typecheck:strict
npm run build
```

`typecheck:strict` có sẵn 6 lỗi ở các file test khác; không được tăng thêm.

**Kiểm bằng mắt:** sáng và tối; 375px, 1100px và desktop; đủ bốn tổ hợp quyền ở mục 5.1.

## 8. Tài liệu và triển khai

- Không đổi API nên không sửa trang hướng dẫn test API.
- Chỉ deploy Frontend, không phụ thuộc phiên bản Backend mới.
- Tạo nhánh mới từ `origin/main`; không làm trên nhánh `feat/author-payout-summary` đang có việc khác.

## 9. Việc để sau

- Lý do, lịch sử và chặn ghi đè cho 38 số (Backend và Frontend).
- Ô "Nội dung (lần) * (chỉ lưu)" trong nhóm Sinh lại truyện chưa có tác dụng vì hệ thống chưa có chức năng sinh lại toàn bộ nội dung. Giữ nguyên nhãn, không xử lý ở đây.
