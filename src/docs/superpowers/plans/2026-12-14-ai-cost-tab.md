# Tab "Chi phí AI" và cấu hình ngân sách, đơn giá token Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm tab "Chi phí AI" vào trang Thống kê của Admin và tab "Ngân sách & chi phí" (4 ô) vào hộp "Cài đặt tạo truyện AI".

**Architecture:**
- Tab mới dùng lại khung `StatsTabResults`, `RankedBars` và bộ lọc Phạm vi như tab "AI & an toàn"; định dạng số qua `formatMetric` trong `statLabels.ts`.
- 4 ô cấu hình đi qua đúng đường lưu sẵn có của các hộp cài đặt: `planSettingsDraft` → `usePlanSettingsDraft` → `mergeForSave`.
- Không đổi API.

**Tech Stack:** Next.js (App Router), React, TypeScript, Vitest.

**Spec:** `src/docs/superpowers/specs/2026-12-14-ai-cost-tab-design.md`

## Global Constraints

- Chỉ sửa Frontend trong `AI_Storytelling_Frontend/src`; không đổi backend, API, DTO.
- API: `GET /AdminStatistics/ai-cost` (luôn gửi `compare=true` như các tab khác); `GET/PUT /Payment/admin/settings` với 4 trường `aiTokenBudgetPerCredit`, `aiCreditRefundMaxUsedPercent`, `aiInputPricePerMillionTokensVnd`, `aiOutputPricePerMillionTokensVnd`.
- Khoảng giá trị khớp backend:
  - ngân sách 10000–5000000 (nguyên);
  - ngưỡng trả lượt 0–100 (nguyên);
  - mỗi giá 0–10000000, tối đa 2 chữ số thập phân.
- Tỷ lệ của tab (`failedTokenShare`, `uncostedTokenShare`, `costToRevenueRate`) API trả dạng 0–1; hiện `×100` với 1–2 chữ số thập phân. Không đổi định dạng của khoá cũ.
- Nút mở hộp cài đặt chỉ hiện khi `useAccess('payment.manage').state !== 'Hidden'`.
- Component dùng hook mà harness test React giả hỗ trợ: `useState`, `useEffect`, `useRef`, `useCallback` (không dùng `useMemo`, `useReducer`, `useId`).
- Import theo `src/AGENTS.md`: `@/app/...` khi ra ngoài thư mục, `./` cùng thư mục, không dùng `../`. Component ≤ ~250 dòng.
- Màu chỉ dùng biến trong `tokens.css`; cỡ chữ theo `--fs-*`; chữ hiển thị bằng tiếng Việt.
- Test cũ: chỉ được đổi đúng hai chỗ spec mục 8 cho phép (ca "không có thanh tab" của `StoryAiSettingsDialog` và thêm 4 trường vào fixture). Test cũ khác hỏng thì dừng và báo.

## Review Focus

1. **Lưu ở hộp khác sau khi đổi ngân sách:** 4 giá trị phải giữ theo bản mới nhất từ máy chủ. Test `mergeForSave` ở Task 2.
2. **Giá bằng 0:** không được hiện như chi phí thật bằng 0 đồng. Cần "Chưa nhập giá" và ghi chú token chưa có giá. Test ở Task 3.
3. **`costToRevenueRate` rất nhỏ (0.0009):** phải hiện "0,09%", không hiện "0,0%". Test ở Task 1.
4. **Backend cũ chưa trả 4 trường cấu hình:** nháp dùng mặc định 250000 / 30 / 0 / 0 và không báo ô bị đổi. Test ở Task 2.
5. **Người không có `payment.manage`:** không thấy nút mở hộp, ở cả khối cấu hình lẫn ghi chú. Test ở Task 3.

Thứ tự: Task 1 và Task 2 không đụng chung file, chạy song song được. Task 3 cần cả hai.

---

### Task 1: Kiểu dữ liệu, service và định dạng số cho tab Chi phí AI

**Việc này làm gì (nói dễ hiểu):**
Chuẩn bị phần nền để giao diện hiển thị được số liệu chi phí AI: khai báo dữ liệu API trả về, thêm hàm gọi API và dạy hàm định dạng cách hiện tiền và tỷ lệ của tab mới. Quan trọng nhất là tỷ lệ rất nhỏ như 0,09% phải hiện đúng, không thành 0%.

**Cần thêm / còn thiếu:**
- Đã có: `adminStatisticsService` với các tab khác, `formatMetric`, `SUMMARY_LABEL`, `MONEY_KEYS`, `INVERT_KEYS`, `STORY_SCOPE_LABEL`.
- Cần thêm: kiểu `AiCostStats`, `AiCostStatsQuery`, `AiCostBudgetSettings`; hàm `getAiCost`; nhãn và quy tắc định dạng cho các khoá của tab; hai bảng nhãn `BUDGET_USAGE_LABEL`, `AI_OPERATION_LABEL`.
- Còn thiếu / ngoài phạm vi: giao diện tab (Task 3).

**Files:**
- Modify: `app/types/adminStatistics.ts`, `app/services/adminStatisticsService.ts`, `app/features/staff/admin-statistics/statLabels.ts`
- Test: `tests/unit/services/adminStatisticsService.test.ts`, `tests/unit/staff/adminStatisticsTabs.test.tsx`

**Interfaces:**
- Produces:
  - `export type AiCostStatsQuery = CommonStatsQuery & { scopes?: ('Parent' | 'Creator')[] }`
  - `export type AiCostBudgetSettings = { tokenBudgetPerCredit: number; refundMaxUsedPercent: number; inputPricePerMillionVnd: number; outputPricePerMillionVnd: number }`
  - `export type AiCostStats = AdminStatsBase & { byOperationTokens: StatBreakdownRow[]; byOperationCost: StatBreakdownRow[]; byOutcome: StatBreakdownRow[]; byScope: StatBreakdownRow[]; budgetUsage: StatBreakdownRow[]; currentBudget: AiCostBudgetSettings }`
  - `adminStatisticsService.getAiCost(q: AiCostStatsQuery, signal?: AbortSignal)`: gọi `/AdminStatistics/ai-cost${apiQuery({ ...q, compare: true })}`, thông báo lỗi `'Không tải được thống kê chi phí AI.'`.
  - Trong `statLabels.ts`:
    - `export const RATIO_KEYS: ReadonlySet<string>`
    - `export const BUDGET_USAGE_LABEL: Record<string, string>`
    - `export const AI_OPERATION_LABEL: Record<string, string>`
    - thêm nhãn vào `SUMMARY_LABEL`, thêm khoá vào `MONEY_KEYS`, `INVERT_KEYS`.

- [ ] **Step 1: Viết test fail**
  - `adminStatisticsService.test.ts`:
    - thêm `['getAiCost', 'ai-cost']` vào `tabRoutes`;
    - thêm ca: `getAiCost({ ...period, scopes: ['Parent', 'Creator'] })` → `new URLSearchParams(query).getAll('scopes')` bằng `['Parent', 'Creator']`.
  - `adminStatisticsTabs.test.tsx`: thêm `it.each`:
    - `['costToRevenueRate', 0.0009, '0,09%']`
    - `['failedTokenShare', 0.472, '47,2%']`
    - `['uncostedTokenShare', 0, '0,0%']`
    - `['totalCostVnd', 143, '143 đ']`
    - `['costPerCompletedStoryVnd', 1200, '1.200 đ']`
    - `['costVnd', 1200, '1.200 đ']`
    - `['totalTokens', 6250, '6.250']`
  - Giữ nguyên các ca cũ (`repeatRate 1.9 → '1,9%'`, `approvalRate 95.5 → '95,5%'`, `quizAccuracy 0 → '0,0%'`).
  - Thêm ca kiểm nhãn:
    - `SUMMARY_LABEL` có đủ 13 khoá summary của API (danh sách ở spec mục 4.2);
    - `BUDGET_USAGE_LABEL` có đúng 5 khoá `lt10`, `10to30`, `30to50`, `50to100`, `exhausted`;
    - `AI_OPERATION_LABEL` có đúng 7 khoá ở spec mục 4.6.

- [ ] **Step 2: Chạy cho thấy fail**
  Run (trong `src`): `npx vitest run tests/unit/services/adminStatisticsService.test.ts tests/unit/staff/adminStatisticsTabs.test.tsx`
  Expected: FAIL (`getAiCost` is not a function; `'0,0%'` khác `'0,09%'`).

- [ ] **Step 3: Viết code**
  - Kiểu và service như Interfaces.
  - **Nhãn:** đúng spec mục 4.2–4.6.
    - Ví dụ `totalCostVnd` "Chi phí AI", `totalTokens` "Token đã dùng", `costPerCompletedStoryVnd` "Chi phí / truyện hoàn thành", `p90TokensPerStory` "Token / truyện (p90)".
    - Các khoá còn lại đặt nhãn tiếng Việt ngắn: `failedTokenShare` "Token từ lần gọi lỗi", `uncostedTokenShare` "Token chưa có giá", `costToRevenueRate` "Chi phí / doanh thu", `completedStories` "Truyện hoàn thành", `medianTokensPerStory` "Token / truyện (trung vị)", `budgetExhausted` "Lượt hết ngân sách", `toppedUp` "Lượt dùng thêm", `abandonedCharged` "Bỏ dở bị trừ lượt", `abandonedRefunded` "Bỏ dở được trả lượt".
  - **Tiền:** `MONEY_KEYS` thêm `totalCostVnd`, `costPerCompletedStoryVnd`, `costVnd`.
  - **Chiều tốt / xấu:** `INVERT_KEYS` thêm `totalCostVnd`, `costPerCompletedStoryVnd`, `p90TokensPerStory`, `failedTokenShare`, `costToRevenueRate`.
  - **Tỷ lệ:** `RATIO_KEYS = new Set(['failedTokenShare', 'uncostedTokenShare', 'costToRevenueRate'])`. `formatMetric` xét `RATIO_KEYS` trước nhánh `/(?:Rate|Accuracy)$/`:
    ```ts
    if (RATIO_KEYS.has(key)) {
      return `${(value * 100).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
    }
    ```

- [ ] **Step 4: Chạy lại cho thấy pass**
  Run: lệnh ở Step 2. Expected: PASS.

---

### Task 2: Bốn ô ngân sách và đơn giá trong "Cài đặt tạo truyện AI"

**Việc này làm gì (nói dễ hiểu):**
Admin có chỗ nhập ngân sách token mỗi lượt, ngưỡng trả lượt khi bỏ truyện, và hai đơn giá token. Các ô nằm trong tab mới "Ngân sách & chi phí", là tab đầu của hộp "Cài đặt tạo truyện AI". Lưu ở đây không làm mất cấu hình ở các hộp khác, và ngược lại.

**Cần thêm / còn thiếu:**
- Đã có: hộp `StoryAiSettingsDialog` (1 tab "Sinh lại"), khung `useSettingsDialog`, nháp và kiểm tra trong `planSettingsDraft.ts`, ô `PlanNumberField` (có `step`, `suffix`). Backend đã nhận cả 4 trường.
- Cần thêm:
  - 4 trường trong kiểu `PlanSettings`;
  - nháp, kiểm tra (giá là số thập phân tối đa 2 chữ số) và mặc định khi API cũ thiếu trường;
  - section `PlanAiBudgetSection`;
  - tab mới đứng đầu hộp.
- Còn thiếu / ngoài phạm vi: nút mở hộp từ tab Chi phí AI (Task 3); giao diện ngân sách cho phụ huynh / Creator (spec riêng).

**Files:**
- Create: `app/features/staff/plan-settings/PlanAiBudgetSection.tsx`
- Modify: `app/types/planSettings.ts`, `app/features/staff/plan-settings/planSettingsDraft.ts`, `app/features/staff/StoryAiSettingsDialog.tsx`
- Test: `tests/unit/staff/planSettingsDraft.test.ts`, `tests/unit/staff/creatorSettingsDialog.test.tsx`
- Fixture (chỉ thêm 4 trường, không đổi kỳ vọng): `tests/unit/staff/planSettingsTabs.test.tsx`, `tests/unit/staff/adminPlansLibraryLimit.test.tsx`, cùng fixture trong hai file test ở trên

**Interfaces:**
- Produces:
  - `PlanSettings` thêm `aiTokenBudgetPerCredit: number`, `aiCreditRefundMaxUsedPercent: number`, `aiInputPricePerMillionTokensVnd: number`, `aiOutputPricePerMillionTokensVnd: number` (kèm comment JSDoc như spec mục 5.1).
  - Trong `planSettingsDraft.ts`:
    - `export const MIN_AI_TOKEN_BUDGET = 10_000`, `export const MAX_AI_TOKEN_BUDGET = 5_000_000`, `export const MAX_AI_TOKEN_PRICE_VND = 10_000_000`
    - `export const DEFAULT_AI_BUDGET = { aiTokenBudgetPerCredit: 250000, aiCreditRefundMaxUsedPercent: 30, aiInputPricePerMillionTokensVnd: 0, aiOutputPricePerMillionTokensVnd: 0 }`
  - `export default function PlanAiBudgetSection({ draft, onChange }: { draft: DraftState; onChange: <K extends keyof DraftState>(key: K, value: DraftState[K]) => void })`
  - Tab trong `StoryAiSettingsDialog`: `id: "aiBudget"`, `label: "Ngân sách & chi phí"`, `hint: "Áp cho lượt tạo truyện AI mới."`, đứng trước tab `regeneration`.

- [ ] **Step 1: Thêm fixture và viết test fail**
  - Thêm 4 trường vào fixture `PlanSettings` của 4 file test (giá trị `250000`, `30`, `7500`, `62500`). Ca cũ "toRequest(toDraft(s)) trả lại đúng cài đặt" sẽ fail tới khi Step 4 xong, vì `toRequest` chưa có 4 trường; đây là fail đúng mong đợi, không sửa kỳ vọng của ca này.
  - `planSettingsDraft.test.ts`:
    - **Vòng toDraft / toRequest:** `toRequest(toDraft(s))` giữ đủ 4 trường; với `s.aiInputPricePerMillionTokensVnd = 7500.5` thì body giữ `7500.5`.
    - **Biên ngân sách** (`isFieldValid` với `aiTokenBudgetPerCredit`): `9999` false, `10000` true, `5000000` true, `5000001` false, `"10000.5"` false.
    - **Biên phần trăm** (`aiCreditRefundMaxUsedPercent`): `-1` false, `0` true, `100` true, `101` false.
    - **Biên giá** (`aiInputPricePerMillionTokensVnd`; lặp lại cho `aiOutputPricePerMillionTokensVnd`): `-0.01` false, `0` true, `"7500.12"` true, `"7500.123"` false, `10000000` true, `"10000000.01"` false, `""` false.
    - **API cũ thiếu trường:** API cũ trả `settings` không có 4 trường → `toDraft` cho 250000 / 30 / 0 / 0, và `isFieldDirty` của cả 4 khoá là false.
    - **Không ghi đè:** `mergeForSave(latest, draft, ["outlineRegenerationLimit"])` với `latest.aiTokenBudgetPerCredit = 300000`, `draft.aiTokenBudgetPerCredit = 100000` → body `aiTokenBudgetPerCredit = 300000`.
  - `creatorSettingsDialog.test.tsx`, khối `StoryAiSettingsDialog`:
    - Thay ca "không có thanh tab, có 4 ô sinh lại" bằng "có 2 tab, tab đầu Ngân sách & chi phí":
      - có `role="tablist"`;
      - nhãn tab theo thứ tự `["Ngân sách & chi phí", "Sinh lại"]`;
      - panel đầu không `hidden`;
      - `input(tree, "Ngân sách token mỗi lượt *")?.value` là `250000`;
      - `input(tree, "Dàn ý (lần) *")?.value` vẫn là `3`.
    - Ca mới "lưu ngân sách và giá": đổi ngân sách `"300000"`, giá vào `"7600.5"`, submit → `host.updateSettings` nhận `objectContaining({ aiTokenBudgetPerCredit: 300000, aiInputPricePerMillionTokensVnd: 7600.5 })`.
    - Ca mới "giá 3 chữ số thập phân thì ẩn Lưu": giá ra `"62500.123"` → `saveButton(tree)` undefined.
    - Hai ca cũ ("ô sai thì ẩn nút Lưu", "lưu số lần sinh lại") giữ nguyên kỳ vọng. Nếu chúng hỏng vì ô sinh lại nằm ở tab thứ hai, dừng và báo; không tự sửa.

- [ ] **Step 2: Chạy cho thấy fail**
  Run: `npx vitest run tests/unit/staff/planSettingsDraft.test.ts tests/unit/staff/creatorSettingsDialog.test.tsx`
  Expected: FAIL (thiếu trường, thiếu tab).

- [ ] **Step 3: Viết code**
  - **Kiểu và nháp:** thêm 4 trường vào `PlanSettings`, `DraftState` (`number | string`), `SETTINGS_KEYS`.
    - `toDraft` dùng `settings.x ?? DEFAULT_AI_BUDGET.x`.
    - `toRequest`: ngân sách và phần trăm dùng `Math.floor(Number(...))`; hai giá dùng `Number(...)`.
  - **Kiểm tra:**
    - `INTEGER_RANGES` thêm `aiTokenBudgetPerCredit: [MIN_AI_TOKEN_BUDGET, MAX_AI_TOKEN_BUDGET]` và `aiCreditRefundMaxUsedPercent: [0, 100]`.
    - `isFieldValid` có nhánh riêng cho hai khoá giá: chuỗi không rỗng hoặc số, `Number.isFinite`, trong `[0, MAX_AI_TOKEN_PRICE_VND]`, và khớp `/^\d+(\.\d{1,2})?$/` khi đổi sang chuỗi (`String(val).trim()`).
    - `isFieldDirty`: 4 khoá so với `original[key] ?? DEFAULT_AI_BUDGET[key]`.
  - **Section:** `PlanAiBudgetSection` theo mẫu `PlanRegenerationSection`, với bảng ô và hai câu giải thích ở spec mục 5.3. Icon `Gauge` từ `lucide-react`. Hai ô giá `step={0.01}`, `onChange` giữ nguyên chuỗi thô (`raw`), không làm tròn.
  - **Hộp:** thêm tab `aiBudget` đứng đầu `TABS` của `StoryAiSettingsDialog`.

- [ ] **Step 4: Chạy lại cho thấy pass**
  Run: `npx vitest run tests/unit/staff`. Expected: PASS toàn thư mục.

---

### Task 3: Tab "Chi phí AI"

**Việc này làm gì (nói dễ hiểu):**
Trang Thống kê có tab "Chi phí AI" để Admin thấy AI đã tốn bao nhiêu token và tiền, chiếm bao nhiêu phần doanh thu, mỗi truyện tốn bao nhiêu, và các lượt đang dùng bao nhiêu phần ngân sách. Cạnh đó là cấu hình hiện tại và nút mở hộp chỉnh ngân sách, đơn giá. Khi chưa nhập giá thì có cảnh báo, để Admin không tưởng AI miễn phí.

**Cần thêm / còn thiếu:**
- Đã có:
  - khung `StatsTabResults`, `RankedBars`, `StatsMultiSelect`, `useAdminStats`, `useAccess`;
  - class `kpi-card--negative` trong `AdminStatistics.css`;
  - kiểu, service, nhãn (Task 1); hộp cài đặt có tab ngân sách (Task 2).
- Cần thêm:
  - prop `notice` cho `StatsTabResults`;
  - component tab và bộ lọc;
  - khối ngân sách bên cạnh;
  - đăng ký tab trong `AdminStatistics.tsx`.
- Còn thiếu / ngoài phạm vi: xuất file; giao diện ngân sách cho phụ huynh / Creator.

**Files:**
- Create: `app/features/staff/admin-statistics/AiCostStatsTab.tsx`, `app/features/staff/admin-statistics/AiCostBudgetPanel.tsx`
- Modify: `app/features/staff/admin-statistics/StatsSeriesSection.tsx` (prop `notice`), `app/features/staff/admin-statistics/AdminStatistics.tsx`, `app/styles/features/staff/admin-statistics/AdminStatistics.css` (chỉ khi cần bố cục khối cấu hình)
- Test: `tests/unit/staff/aiCostStatsTab.test.tsx` (mới), `tests/unit/staff/adminStatistics.test.tsx` (thêm `getAiCost` vào mock service nếu test dựng đủ tab)

**Interfaces:**
- Consumes:
  - `AiCostStats`, `AiCostStatsQuery`, `adminStatisticsService.getAiCost`, `RATIO_KEYS`, `BUDGET_USAGE_LABEL`, `AI_OPERATION_LABEL` (Task 1);
  - `StoryAiSettingsDialog` với props `{ open: boolean; onClose: () => void }` (Task 2).
- Produces:
  - `export const DEFAULT_AI_COST_FILTERS: { scopes: ('Parent' | 'Creator')[] } = { scopes: [] }`
  - `export function AiCostStatsFilters({ filters, onFilters })`
  - `export function AiCostStatsTab({ filters, ...props }: StatsTabProps & { filters: AiCostFilters })`
  - `export default function AiCostBudgetPanel({ data, canEdit, onEdit }: { data: AiCostStats; canEdit: boolean; onEdit: () => void })`
  - `StatsTabResults` thêm prop `notice?: ReactNode`, hiện sau khối lỗi và trước lưới; không truyền thì không hiện gì.

- [ ] **Step 1: Viết test fail** `aiCostStatsTab.test.tsx`
  - **Cách dựng:**
    - Mock `useAdminStats` theo mẫu `aiSafetyStatsTab.test.tsx`.
    - Mock `@/app/features/staff/staffAccess` để điều khiển `useAccess('payment.manage').state`.
    - Mock `@/app/features/staff/StoryAiSettingsDialog` thành component rỗng.
    - Dữ liệu mẫu:
      - Summary đủ 13 khoá: `totalCostVnd` 143, `totalTokens` 6250, `costPerCompletedStoryVnd` 0, `p90TokensPerStory` 0, `failedTokenShare` 0.472, `costToRevenueRate` 0.0009, `uncostedTokenShare` 0, `completedStories` 0, còn lại 0.
      - `budgetUsage` 5 dòng đúng thứ tự API, value 0.
      - `currentBudget` = 250000 / 30 / 7500 / 62500.
  - **Các ca:**
    - **Thẻ số:** 4 KPI theo thứ tự nhãn "Chi phí AI", "Token đã dùng", "Chi phí / truyện hoàn thành", "Token / truyện (p90)"; thẻ đầu có `kpi-card--hero`.
    - **Dòng phụ:** html chứa "0,09% doanh thu", "47,2% từ lần gọi lỗi", "trên 0 truyện hoàn thành".
    - **Lọc phạm vi:** `filters.scopes = ['Creator']` → html chứa "doanh thu toàn hệ thống".
    - **Ghi chú chưa có giá:** `uncostedTokenShare` 0.25 → html chứa "25,0% token trong kỳ chưa có giá"; bằng 0 → không chứa "chưa có giá".
    - **Lời nhắc nhập giá:** giá 0 và 0, `uncostedTokenShare` > 0 → html chứa "Nhập đơn giá trong Cài đặt tạo truyện AI"; khối cấu hình hiện "Chưa nhập giá" (2 lần), không có "0 đ / 1 triệu token".
    - **Giá có sẵn:** giá 7500 → html chứa "7.500 đ / 1 triệu token" và "250.000 token / lượt".
    - **Mức dùng ngân sách:** 5 nhãn hiện đúng thứ tự "Dưới 10%", "10–30%", "30–50%", "50–100%", "Hết ngân sách" (so vị trí `indexOf`).
    - **Cảnh báo p90:** p90 = 300000 → thẻ p90 có `kpi-card--negative`; p90 = 200000 → không có.
    - **Quyền sửa:** `payment.manage` là `Hidden` → không có "Chỉnh ngân sách và đơn giá"; là trạng thái khác → có.
    - **Tab rỗng:** 4 KPI bằng 0 → hiện `StatsEmpty`, không có thẻ KPI.

- [ ] **Step 2: Chạy cho thấy fail**
  Run: `npx vitest run tests/unit/staff/aiCostStatsTab.test.tsx`
  Expected: FAIL (không tìm thấy module `AiCostStatsTab`).

- [ ] **Step 3: Viết code**
  - **`StatsTabResults`:** thêm prop `notice`.
  - **`AiCostStatsTab`:**
    - `keys = ['totalCostVnd', 'totalTokens', 'costPerCompletedStoryVnd', 'p90TokensPerStory']`
    - `metrics = ['costVnd', 'tokens', 'failedTokens'] as const`
    - `metricLabels` theo spec mục 4.3
    - `subtitles` và `cardClassName` theo spec mục 4.2; tỷ lệ dùng `formatMetric`
    - `notice` theo spec mục 4.5
    - `side = <AiCostBudgetPanel …/>`
    - `children` là 3 khối `RankedBars` theo spec mục 4.6
  - **Hộp cài đặt:** `useState` giữ trạng thái mở `StoryAiSettingsDialog`; `onClose` đóng hộp rồi gọi `result.retry()`.
  - **`AiCostBudgetPanel`:**
    - tiêu đề "Lượt AI dùng bao nhiêu ngân sách";
    - `RankedBars sort={false}` với `BUDGET_USAGE_LABEL`;
    - dòng 4 số đếm;
    - khối "Cấu hình hiện tại";
    - nút "Chỉnh ngân sách và đơn giá" khi `canEdit`.
  - **`AdminStatistics.tsx`:**
    - thêm tab `{ id: 'aiCost', label: 'Chi phí AI' }` sau `aiSafety`;
    - state bộ lọc `DEFAULT_AI_COST_FILTERS`;
    - nhánh `filterProps` giống `aiSafety`;
    - render `<AiCostStatsTab {...tabProps} filters={aiCost} />`.

- [ ] **Step 4: Chạy lại cho thấy pass**
  Run: `npx vitest run tests/unit/staff/aiCostStatsTab.test.tsx tests/unit/staff/adminStatistics.test.tsx`
  Expected: PASS.

---

### Task 4: Kiểm chứng toàn bộ (Claude)

**Việc này làm gì (nói dễ hiểu):**
Chạy toàn bộ test, lint và build, rồi mở ứng dụng thật để xem tab mới hiện đúng số liệu từ dữ liệu seed, cả theme sáng lẫn tối.

**Cần thêm / còn thiếu:**
- Đã có: Task 1–3.
- Cần thêm: không có code mới.
- Còn thiếu / ngoài phạm vi: không có.

**Files:** không sửa.

- [ ] **Step 1:** Trong `src`, chạy `npm test`, `npm run lint`, `npm run build`. Tất cả phải pass.
- [ ] **Step 2:** Kiểm `git status` / `git diff`: chỉ có file trong plan này.
- [ ] **Step 3:** Mở ứng dụng với backend local (DB vừa seed), đăng nhập `admin_demo`, vào Thống kê → Chi phí AI, kỳ 30 ngày, kiểm đúng các số ở spec mục 9:
  - chi phí 143 đ, token 6.250;
  - "47,2% từ lần gọi lỗi", "0,09% doanh thu";
  - token theo việc chỉ có "Dàn ý";
  - cấu hình hiện tại 250.000 / 30% / 7.500 / 62.500.
- [ ] **Step 4:** Bấm "Chỉnh ngân sách và đơn giá", đổi ngân sách 300000, lưu, đóng hộp: khối cấu hình hiện 300.000. Đặt lại 250000.
- [ ] **Step 5:** Kiểm theme tối và màn hẹp (thanh tab cuộn ngang, khối bên không tràn).
- [ ] **Step 6:** Ghi "Ghi chú triển khai" ở cuối plan này nếu có lệch so với plan.

## Ghi chú triển khai (2026-12-14)

Claude code thay Codex (Codex hết hạn mức tới 06/01/2027), người dùng cho phép trong tin nhắn "Claude code Task 1-3".

- **Task 2:**
  - Lời giải thích của section dùng class có sẵn `.hint` (không có class ghi chú riêng cho `.cp-section`).
  - Hai ca cũ của `StoryAiSettingsDialog` (ẩn Lưu khi ô sai, lưu số lần sinh lại) vẫn pass với kỳ vọng cũ.
- **Task 3:**
  - `RankedBars` hiện "Chưa có dữ liệu" khi mọi dòng bằng 0, nên khi chưa có lượt nào được chốt, khối mức dùng ngân sách không hiện 5 nhãn. Đây là hành vi sẵn có của component, giữ nguyên. Test thứ tự dùng giá trị khác 0 và lệch thứ tự (1, 5, 2, 4, 3).
  - CSS mới: `.admin-ai-budget*` trong `AdminStatistics.css`, chỉ dùng biến màu và `--fs-sm`.
- **Test cũ đổi theo thiết kế** (đã ghi vào spec mục 8):
  - danh sách tab trong `adminStatistics.test.tsx`;
  - `docs/core-api-coverage.json` làm mới từ `scripts/audit-core-api.mjs`: `ai-cost` đã nối; `ai-budget` và `top-up` của Feature A chưa nối.
- **Kiểm chứng:**
  - `npm test`: 203 file, 1644/1644 pass.
  - `npm run lint`: 0 lỗi; 3 cảnh báo `<img>` có sẵn ở file khác.
  - `npm run build`: thành công (lần đầu lỗi kiểu ở `subtitles`, đã sửa).
- **Sửa sau khi xem trên ứng dụng (người dùng cho phép: "Claude sửa luôn"):** nhãn "Trả lượt khi bỏ truyện mà dùng dưới *" xuống dòng làm ô nhập thấp hơn hai ô cạnh. Thêm `.ps-grid > .cp-field { justify-content: flex-end; }` trong `plan-dialogs.css` để ô nhập trong lưới luôn thẳng hàng; tab "Sinh lại" không đổi. Đã kiểm trên trình duyệt: 3 ô hàng đầu cùng toạ độ.
- **Xem trên ứng dụng (14/12/2026, backend và frontend local, `admin_demo`):**
  - Tab "Chi phí AI" nằm sau "AI & an toàn"; API trả 200. DB backend đang dùng không có dữ liệu seed, nên chỉ thấy trạng thái rỗng "Chưa có dữ liệu trong kỳ này". Người dùng chọn bỏ qua bước đối chiếu số liệu (Task 4 bước 3–4); trạng thái có dữ liệu chỉ được kiểm bằng `aiCostStatsTab.test.tsx`.
  - Hộp "Cài đặt tạo truyện AI": tab "Ngân sách & chi phí" đứng đầu, 4 ô đúng; theme tối ổn; màn 375px mỗi ô một dòng, không tràn.
  - Màn 375px: thanh tab Thống kê cuộn ngang, trang không tràn. Khi mở bằng link `?tab=aiCost`, tab đang chọn nằm ngoài khung nhìn; tab "Doanh thu" có sẵn cũng vậy, nên đây là hành vi cũ, không sửa trong spec này.
