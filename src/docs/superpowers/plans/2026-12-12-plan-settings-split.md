# Tách hộp "Cài đặt gói dịch vụ" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chia hộp cài đặt chung ở Gói dịch vụ thành 3 hộp đặt đúng ngữ cảnh (Gói, Nhà sáng tạo, Tạo truyện AI), dùng chung một cách tải/lưu không ghi đè nhau.

**Architecture:** Gom phần thuần (nháp, kiểm tra, dựng body) vào `planSettingsDraft.ts`; gom tải/lưu vào hook `usePlanSettingsDraft`; một khung hộp dùng chung `useSettingsDialog` (hook trả về JSX) nhận danh sách tab. Ba hộp chỉ là cấu hình tab + section có sẵn. Không đổi API.

**Tech Stack:** Next.js (App Router), React, TypeScript, Vitest (harness mock React trong `tests/unit/staff/planSettingsTabs.test.tsx`).

**Spec:** `src/docs/superpowers/specs/2026-12-12-plan-settings-split-design.md`

## Global Constraints

- Chỉ sửa Frontend trong `AI_Storytelling_Frontend/src`; không đổi `GET/PUT /Payment/admin/settings`, `PlanSettings`, `UpdatePlanSettingsRequest`.
- Giữ nguyên các section trong `app/features/staff/plan-settings/` (Plan*Section, PlanFreeSections, PlanQuotaSections) và `plan-dialogs.css`.
- Giữ nguyên giới hạn, câu chữ ô nhập, câu xác nhận "Thay đổi sẽ áp dụng cho toàn hệ thống. Bạn có chắc muốn lưu?".
- Nút Cài đặt ở màn mới chỉ hiện khi `useAccess("payment.manage").state !== "Hidden"`.
- Component dùng hook được harness test hỗ trợ: `useState`, `useEffect`, `useRef`, `useCallback` (không dùng `useMemo`, `useReducer`, `useId`).
- Import theo AGENTS.md: `@/app/...` khi ra ngoài thư mục, `./` cùng thư mục, không `../`. File component ≤ ~250 dòng.
- Không sửa kỳ vọng test cũ; test chuyển file giữ nguyên kỳ vọng, chỉ đổi cách mở hộp và tên tab.

## Review Focus

1. Lưu ở hộp này sau khi hộp kia vừa lưu (E1): body PUT phải lấy giá trị của các trường ngoài phạm vi từ lần GET ngay trước khi lưu, không từ lúc mở hộp. Test ở Task 1 (`mergeForSave`) và Task 3.
2. GET trước khi lưu lỗi (E5): không gọi PUT, giữ nháp, toast lỗi. Test ở Task 2.
3. Moderator vào màn Hướng dẫn sáng tác (E2): không thấy nút Cài đặt. Test ở Task 4.
4. API cũ thiếu tiêu chí đối tác (E4): vẫn dùng mặc định `DEFAULT_PARTNER_CRITERIA` ở hộp Nhà sáng tạo. Test chuyển sang Task 3.
5. Hộp chỉ có 1 tab (Tạo truyện AI): không vẽ thanh tab, vẫn đánh dấu lỗi/ẩn Lưu đúng. Test ở Task 3.

---

### Task 1: Tách phần thuần của nháp cài đặt

**Việc này làm gì (nói dễ hiểu):**
Đưa các phép tính về nháp cài đặt (dựng nháp, kiểm tra từng ô, biết ô nào đã đổi, dựng nội dung gửi đi) ra một file riêng không có giao diện, để cả 3 hộp dùng chung. Thêm phép ghép "giá trị mới nhất từ máy chủ + phần mình sửa" để hộp này không ghi đè hộp kia.

**Cần thêm / còn thiếu:**
- Đã có: `DraftState`, `SETTINGS_KEYS`, `toDraft`, `INTEGER_RANGES`, `isFieldValid`, `isFieldDirty`, phần dựng body trong `PlanSettingsDialog.tsx`.
- Cần thêm: file `planSettingsDraft.ts` chứa các hàm trên + `toRequest`, `mergeForSave`.
- Còn thiếu / ngoài phạm vi: hook và giao diện (Task 2–4).

**Files:**
- Create: `app/features/staff/plan-settings/planSettingsDraft.ts`
- Modify: `app/features/staff/PlanSettingsDialog.tsx` (xoá phần đã chuyển, import lại; `export type { DraftState }` lại từ file này để các import cũ không gãy)
- Test: `tests/unit/staff/planSettingsDraft.test.ts`

**Interfaces:**
- Produces (trong `planSettingsDraft.ts`):
  - `export interface DraftState` (nguyên văn hiện tại), `export const DEFAULT_PARTNER_CRITERIA`, `export const SETTINGS_KEYS`
  - `export function toDraft(settings: PlanSettings): DraftState`
  - `export function isFieldValid(draft: DraftState, key: keyof DraftState): boolean`
  - `export function isFieldDirty(draft: DraftState, original: PlanSettings, key: keyof DraftState): boolean`
  - `export function toRequest(draft: DraftState): UpdatePlanSettingsRequest` (đúng phép làm tròn đang có trong `handleSubmit`)
  - `export function mergeForSave(latest: PlanSettings, draft: DraftState, fields: readonly (keyof DraftState)[]): UpdatePlanSettingsRequest` — `toRequest(toDraft(latest))` rồi ghi đè các khoá trong `fields` bằng `toRequest(draft)`.

- [ ] **Step 1: Viết test fail** `planSettingsDraft.test.ts`:
  - `toRequest(toDraft(s))` bằng `s` bỏ `updatedAt` (với `s` mẫu đủ trường).
  - `mergeForSave(latest, draft, ["minimumPayoutVnd"])`: `minimumPayoutVnd` lấy từ `draft`; `freeMaxChildProfiles` lấy từ `latest` dù `draft.freeMaxChildProfiles` khác.
  - `freeReadAloudPerMonth: ""` trong draft → `null` trong body; `freeWeeklyNewLibraryStories: null` giữ `null`.
  - `toDraft` với settings thiếu `partnerWindowDays` → `90` (mặc định).
- [ ] **Step 2: Chạy, xác nhận fail:** `npx vitest run tests/unit/staff/planSettingsDraft.test.ts` → FAIL (module chưa có).
- [ ] **Step 3: Tạo `planSettingsDraft.ts`**, chuyển nguyên văn code cũ, thêm `toRequest`, `mergeForSave`; `PlanSettingsDialog` dùng `toRequest(draft)` khi lưu.
- [ ] **Step 4: Chạy lại** test mới và `npx vitest run tests/unit/staff/planSettingsTabs.test.tsx tests/unit/staff/adminPlansLibraryLimit.test.tsx` → PASS, không sửa test cũ.

---

### Task 2: Hook tải/lưu và khung hộp dùng chung

**Việc này làm gì (nói dễ hiểu):**
Làm một khung hộp cài đặt dùng lại được: tự tải cấu hình, hiện các tab được giao, đánh dấu tab có thay đổi / có lỗi, và khi lưu thì tải lại bản mới nhất rồi chỉ ghép phần của mình. Hộp Gói hiện tại chuyển sang dùng khung này, giao diện chưa đổi.

**Cần thêm / còn thiếu:**
- Đã có: logic tải/lưu trong `PlanSettingsDialog`, `PlanSettingsTabs` (đọc thẳng `PLAN_TABS`).
- Cần thêm: hook `usePlanSettingsDraft`, `useSettingsDialog`, `PlanSettingsTabs` nhận `tabs` qua prop; bước GET trước khi PUT.
- Còn thiếu / ngoài phạm vi: bỏ tab khỏi hộp Gói và hộp mới (Task 3).

**Files:**
- Create: `app/features/staff/plan-settings/usePlanSettingsDraft.ts`, `app/features/staff/plan-settings/useSettingsDialog.tsx`
- Modify: `app/features/staff/plan-settings/PlanSettingsTabs.tsx`, `app/features/staff/PlanSettingsDialog.tsx`
- Test: `tests/unit/staff/planSettingsTabs.test.tsx` (chỉ thêm test, không sửa test cũ)

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `PlanSettingsTabs.tsx`: `export type SettingsTab = { id: string; label: string; hint: string; keys: (keyof DraftState)[]; render: (draft: DraftState, onChange: <K extends keyof DraftState>(k: K, v: DraftState[K]) => void) => ReactNode }`; `export type PlanTabStatus`; component `PlanSettingsTabs({ tabs, active, status, onSelect })` với `status: Record<string, PlanTabStatus>`; giữ `planTabId(id)`, `planPanelId(id)`, nhãn `aria-label="Đối tượng áp dụng"`, `MARK`.
  - `usePlanSettingsDraft({ open, fields, savedMessage }: { open: boolean; fields: readonly (keyof DraftState)[]; savedMessage: string })` → `{ draft, updatedAt, loading, saving, updateField, statusOf(keys), isValid, isDirty, save }`. `isValid`/`isDirty` chỉ xét `fields`. `save()`: confirm → `adminPaymentService.settings()` → lỗi thì `showToast("Không tải được cài đặt mới nhất, chưa lưu.", "err")` và dừng → `updateSettings(mergeForSave(latest, draft, fields))` → thành công: toast `savedMessage`, đặt lại nháp từ kết quả.
  - `useSettingsDialog({ open, onClose, title, tabs, savedMessage }): ReactNode` (hook trả JSX, để `<Dialog><form>` nằm ngay trong cây của hộp — test gọi hộp như hàm rồi tìm `form`): `fields` = hợp `keys` của mọi tab; vẽ `PlanSettingsTabs` chỉ khi `tabs.length > 1`; mỗi tab một `role="tabpanel"` (`hidden` khi không chọn) có `hint` và `render(...)`; chân hộp giữ "Cập nhật lần cuối", nút Đóng, nút Lưu chỉ hiện khi `isDirty`, ẩn khi `!isValid` như hiện nay.
  - `PlanSettingsDialog({ open, onClose })` = `return useSettingsDialog({...})` với 3 tab cũ (id/label/hint/keys như `PLAN_TABS` hiện tại), `title="Cài đặt gói dịch vụ"`, `savedMessage="Đã lưu cài đặt gói."`.

- [ ] **Step 1: Thêm test fail** vào `planSettingsTabs.test.tsx`:
  - `"tải lại cài đặt trước khi lưu"`: đổi `freeMaxChildProfiles`, lưu → `host.settings` được gọi đúng 2 lần, lần 2 trước `host.updateSettings`; body có `freeMaxChildProfiles` mới. (Ở Task 2 hộp vẫn đủ 3 tab nên mọi trường thuộc `fields`; việc giữ giá trị của trường ngoài phạm vi được test ở Task 3, E1.)
  - `"không lưu khi tải lại cài đặt thất bại"`: GET lần 2 `{ success: false }` → `updateSettings` không được gọi.
- [ ] **Step 2: Chạy, xác nhận fail:** `npx vitest run tests/unit/staff/planSettingsTabs.test.tsx`.
- [ ] **Step 3: Cài đặt** hook, `useSettingsDialog`, đổi `PlanSettingsTabs` sang prop `tabs`, viết lại `PlanSettingsDialog` trên `useSettingsDialog`.
- [ ] **Step 4: Chạy lại** `planSettingsTabs.test.tsx`, `planSettingsDraft.test.ts`, `adminPlansLibraryLimit.test.tsx` → PASS (test cũ không sửa).

---

### Task 3: Hộp Gói rút gọn, hộp Nhà sáng tạo và hộp Tạo truyện AI

**Việc này làm gì (nói dễ hiểu):**
Hộp ở Gói dịch vụ chỉ còn quyền lợi mặc định (Phụ huynh, Nhà sáng tạo). Quỹ, chi trả, lượt đọc hợp lệ và tiêu chí đối tác sang hộp "Cài đặt nhà sáng tạo". Số lần sinh lại sang hộp "Cài đặt tạo truyện AI".

**Cần thêm / còn thiếu:**
- Đã có: các section, khung hộp ở Task 2.
- Cần thêm: `CreatorSettingsDialog`, `StoryAiSettingsDialog`; hộp Gói còn 2 tab.
- Còn thiếu / ngoài phạm vi: nút mở hộp ở các màn (Task 4).

**Files:**
- Create: `app/features/staff/CreatorSettingsDialog.tsx`, `app/features/staff/StoryAiSettingsDialog.tsx`, `tests/unit/staff/creatorSettingsDialog.test.tsx`
- Modify: `app/features/staff/PlanSettingsDialog.tsx`, `tests/unit/staff/planSettingsTabs.test.tsx`

**Interfaces:**
- Consumes: `useSettingsDialog`, `SettingsTab` (Task 2).
- Produces:
  - `PlanSettingsDialog`: tab `parent` "Phụ huynh" (`PlanFreeSections`, keys free* + `trialAiCredits`), tab `creators` "Nhà sáng tạo" (`PlanQuotaSections`, keys creatorMonthly*, creatorWritingAssistPerDay, partnerMonthly*, partnerWritingAssistPerDay), hint "Hạn mức miễn phí hằng tháng của nhà sáng tạo và đối tác.".
  - `CreatorSettingsDialog({ open, onClose })`, `title="Cài đặt nhà sáng tạo"`, `savedMessage="Đã lưu cài đặt nhà sáng tạo."`; tab `income` "Thu nhập" (`PlanCreatorFundSection`: readingFundPercent, creativeFundPercent, minimumPayoutVnd, creatorPeriodCloseDay, payoutAccountChangeHoldDays), tab `valid-reads` "Lượt đọc hợp lệ" (`PlanValidReadSection`: minimumReadSeconds, validReads*), tab `partner` "Đối tác" (`PlanPartnerCriteriaSection`: partnerWindowDays … partnerMaxViolationRemovals).
  - `StoryAiSettingsDialog({ open, onClose })`, `title="Cài đặt tạo truyện AI"`, `savedMessage="Đã lưu cài đặt tạo truyện AI."`; một tab (`PlanRegenerationSection`, 4 khoá *RegenerationLimit), hint "Áp cho mọi người tạo truyện.".

- [ ] **Step 1: Viết/chuyển test fail:**
  - `creatorSettingsDialog.test.tsx` dùng cùng harness (chép phần `host`/`vi.mock`/`render` từ `planSettingsTabs.test.tsx`). Chuyển **nguyên kỳ vọng** các test: đánh dấu tiêu chí đối tác ngoài khoảng; gửi đủ ngưỡng tiêu chí đối tác; chặn lưu khi vi phạm tối đa > 50; gửi số truyện vi phạm tối đa; dùng mặc định khi API cũ thiếu tiêu chí đối tác; vẫn lưu khi API cũ thiếu số truyện vi phạm tối đa. Chỉ đổi: mở `CreatorSettingsDialog`, chọn tab "Đối tác".
  - Thêm: hộp Nhà sáng tạo có 3 tab "Thu nhập", "Lượt đọc hợp lệ", "Đối tác" với tiêu đề section đúng; E1: GET lần 2 trả `freeMaxChildProfiles: 9`, sửa `minimumPayoutVnd`, lưu → body có `freeMaxChildProfiles: 9`.
  - Thêm cho `StoryAiSettingsDialog`: không có `role="tablist"`, có 4 ô sinh lại, ô sai ẩn nút Lưu.
  - `planSettingsTabs.test.tsx`: xoá các test đã chuyển; đổi `CREATORS` thành `"Nhà sáng tạo"`, bỏ `GENERAL`; test "chuyển tab hiển thị đúng các mục" kỳ vọng tab Nhà sáng tạo chỉ có `["Hạn mức nhà sáng tạo", "Hạn mức đối tác"]`; thêm test hộp Gói chỉ có 2 tab.
- [ ] **Step 2: Chạy, xác nhận fail:** `npx vitest run tests/unit/staff/creatorSettingsDialog.test.tsx tests/unit/staff/planSettingsTabs.test.tsx`.
- [ ] **Step 3: Cài đặt** hai hộp mới, rút gọn `PlanSettingsDialog`.
- [ ] **Step 4: Chạy lại** → PASS. Kiểm `wc -l app/features/staff/PlanSettingsDialog.tsx` < 250.

**Ghi chú khi làm (12/12/2026):** `tests/unit/staff/adminPlansLibraryLimit.test.tsx` cũng có test lượt đọc hợp lệ và ngày tạm giữ chi trả. Các test này đổi sang mở `CreatorSettingsDialog`, kỳ vọng giữ nguyên. Riêng ý "ô thời gian đọc không nằm trong mục Dùng thử" vẫn kiểm tra trên `PlanSettingsDialog`.

---

### Task 4: Nút Cài đặt ở màn Nhà sáng tạo và Hướng dẫn sáng tác

**Việc này làm gì (nói dễ hiểu):**
Thêm nút "Cài đặt" ở đầu màn Nhà sáng tạo nội dung và màn Hướng dẫn sáng tác để mở hai hộp mới. Nút chỉ hiện với tài khoản có quyền quản lý thanh toán, vì chỉ quyền đó mới đọc/lưu được cấu hình.

**Cần thêm / còn thiếu:**
- Đã có: `Page` nhận prop `actions`, `IconButton`, `useAccess`.
- Cần thêm: nút + trạng thái mở hộp ở `AdminCreators.tsx`, `AuthoringGuideManagement.tsx`.
- Còn thiếu / ngoài phạm vi: không thêm mục menu.

**Files:**
- Modify: `app/features/staff/AdminCreators.tsx`, `app/features/staff/AuthoringGuideManagement.tsx`
- Test: `tests/unit/staff/settingsEntryPoints.test.tsx` (mới)

**Interfaces:**
- Consumes: `CreatorSettingsDialog`, `StoryAiSettingsDialog` (Task 3).
- Produces: `<IconButton icon={Settings} label="Cài đặt nhà sáng tạo" className="btn btn-s" />` trong `actions` của `Page` ở `AdminCreators`; `<IconButton icon={Settings} label="Cài đặt tạo truyện AI" className="btn btn-s" />` ở `AuthoringGuideManagement`. Cả hai chỉ vẽ khi `useAccess("payment.manage").state !== "Hidden"`.

- [ ] **Step 1: Viết test fail** `settingsEntryPoints.test.tsx` (mock `useAccess`/`useAccessLookup` từ `@/app/features/staff/staffAccess` và service con như các test màn staff khác):
  - Có `payment.manage` → `AdminCreators` có nút "Cài đặt nhà sáng tạo"; bấm → render `CreatorSettingsDialog` với `open`.
  - Không có `payment.manage` → không có nút ở cả hai màn.
  - Có quyền → `AuthoringGuideManagement` có nút "Cài đặt tạo truyện AI".
- [ ] **Step 2: Chạy, xác nhận fail:** `npx vitest run tests/unit/staff/settingsEntryPoints.test.tsx`.
- [ ] **Step 3: Cài đặt** nút và state `open` ở hai màn.
- [ ] **Step 4: Chạy lại** → PASS.

---

### Task 5: Kiểm tra toàn bộ

**Việc này làm gì (nói dễ hiểu):**
Chạy toàn bộ test, build và xem thử trên trình duyệt cả hai theme để chắc 3 hộp hiển thị và lưu đúng.

**Cần thêm / còn thiếu:**
- Đã có: Task 1–4.
- Cần thêm: không có code mới.
- Còn thiếu / ngoài phạm vi: thử với DB thật cần backend chạy local.

**Files:** không.

- [ ] **Step 1:** `npm test` → mọi test pass.
- [ ] **Step 2:** `npm run build` → build thành công.
- [ ] **Step 3:** `git status` chỉ có file trong plan này.
- [ ] **Step 4:** Mở `/staff/plans`, `/staff/creators`, `/staff/authoring-guides` bằng tài khoản Admin (backend local), mở từng hộp ở theme sáng và tối, sửa một ô ở hộp Nhà sáng tạo rồi mở hộp Gói xác nhận ô Gói không đổi.
