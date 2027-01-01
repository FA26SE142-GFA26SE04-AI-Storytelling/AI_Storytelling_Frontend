# Tab "Chi phí AI" và cấu hình ngân sách, đơn giá token — Thiết kế

Ngày: 14/12/2026. Phạm vi: chỉ Frontend (`AI_Storytelling_Frontend/src`); không đổi Backend, API hay database.

Backend đã có sẵn:
- Spec: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-14-ai-cost-statistics-design.md` (mục 5.4, 9).
- Spec ngân sách token mỗi lượt: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-13-story-ai-token-budget-design.md`.
- Mô tả API: `AI_Storytelling_Backend/docs/HUONG_DAN_SU_DUNG_API_LUONG_2.md`, mục 2.6.

## 1. Lý do

Mỗi lượt tạo truyện AI có một ngân sách token, kể từ 14/12/2026. Admin cần đủ số liệu để chọn ngân sách hợp lý: quá thấp thì truyện dở dang và người dùng phải mua thêm lượt, quá cao thì nền tảng gánh chi phí. Admin cũng cần biết tổng tiền AI so với doanh thu.

Backend đã có hai thứ:
- `GET /api/v1/AdminStatistics/ai-cost`: thống kê token và chi phí.
- Bốn trường cấu hình trong `GET/PUT /api/v1/Payment/admin/settings`: ngân sách token mỗi lượt, ngưỡng trả lượt, hai đơn giá token.

Frontend hiện chưa dùng cái nào. Ngay cả ngân sách và ngưỡng trả lượt của Feature A cũng chưa có ô nhập. Người dùng đã chọn làm cả 4 ô cấu hình trong spec này (14/12/2026, "Gộp cả 4 ô"), để Admin đọc số xong sửa được ngay.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- Trang Thống kê có tab mới "Chi phí AI". Tab dùng chung bộ lọc kỳ / nhóm ngày / so kỳ trước và thêm lọc "Phạm vi", giống tab "AI & an toàn".
- Tab cho thấy:
  - tổng chi phí và tổng token;
  - chi phí trên doanh thu;
  - chi phí và token mỗi truyện hoàn thành;
  - phân bố mức dùng ngân sách của các lượt, đặt cạnh cấu hình hiện tại;
  - token và chi phí theo loại việc.
- Hộp "Cài đặt tạo truyện AI" có thêm tab "Ngân sách & chi phí" với 4 ô:
  - ngân sách token mỗi lượt;
  - ngưỡng trả lượt (%);
  - giá token vào;
  - giá token ra.
- Từ tab "Chi phí AI" có nút mở thẳng hộp cài đặt đó. Lưu xong thì tab tải lại số.

**Không làm**
- Không đổi API, DTO hay quy tắc tính của backend. Mọi con số lấy nguyên từ API, frontend chỉ định dạng.
- Không làm giao diện ngân sách cho phụ huynh / Creator: `GET /stories/{id}/ai-budget`, nút "Dùng thêm 1 lượt", xử lý lỗi `AI_TOKEN_BUDGET_EXHAUSTED`. Phần này cần spec riêng.
- Không thêm mục menu mới.
- Không xuất file (CSV/Excel).

**Phản mục tiêu (coi là thất bại dù chạy được)**
- Tỷ lệ hiện sai đơn vị. Ví dụ `costToRevenueRate = 0.0009` hiện "0,0%" hoặc "0,9%"; đúng phải là "0,09%".
- Lưu ở hộp cài đặt khác (Gói dịch vụ, Nhà sáng tạo) làm mất hoặc ghi đè 4 giá trị mới.
- Giá bằng 0 hiện như chi phí thật bằng 0 đồng, khiến Admin tưởng AI miễn phí.
- Người không có quyền `payment.manage` thấy nút chỉnh ngân sách rồi bấm vào bị 403.

## 3. Phương án

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Gộp 4 ô vào tab mới của "Cài đặt tạo truyện AI", nút mở từ tab Chi phí AI (chọn)** | Admin đọc số và sửa ngay trên một màn; dùng lại hộp và cơ chế lưu đã có (`useSettingsDialog`, `mergeForSave`) | Phạm vi lớn hơn spec backend mục 9 một chút (thêm 2 ô của Feature A) |
| B. Chỉ 2 ô đơn giá | Đúng mục 9 của spec backend | Vẫn không sửa được ngân sách trên giao diện |
| C. Ô nhập đặt ngay trong tab thống kê | Không cần mở hộp | Trộn màn đọc số với form sửa, ngược quy ước "form dùng Dialog"; trang thống kê vốn chỉ để đọc |

Người dùng chọn A.

## 4. Thiết kế tab "Chi phí AI"

### 4.1 Vị trí và tải dữ liệu
- `AdminStatistics.tsx`, mảng `tabs`: thêm `{ id: 'aiCost', label: 'Chi phí AI' }` ngay sau `aiSafety`. URL là `?tab=aiCost`.
- Bộ lọc riêng chỉ có "Phạm vi" (`StatsMultiSelect` + `STORY_SCOPE_LABEL`), làm giống hệt `AiSafetyStatsFilters`. `DEFAULT_AI_COST_FILTERS = { scopes: [] }`. `activeFilterCount = scopes.length`.
- Service: thêm `getAiCost(q, signal)` vào `adminStatisticsService`. Gọi `/AdminStatistics/ai-cost${apiQuery({ ...q, compare: true })}`, thông báo lỗi "Không tải được thống kê chi phí AI.".
- Kiểu dữ liệu (`types/adminStatistics.ts`):
  ```ts
  export type AiCostStatsQuery = CommonStatsQuery & { scopes?: ('Parent' | 'Creator')[] };
  export type AiCostBudgetSettings = {
    tokenBudgetPerCredit: number; refundMaxUsedPercent: number;
    inputPricePerMillionVnd: number; outputPricePerMillionVnd: number;
  };
  export type AiCostStats = AdminStatsBase & {
    byOperationTokens: StatBreakdownRow[]; byOperationCost: StatBreakdownRow[];
    byOutcome: StatBreakdownRow[]; byScope: StatBreakdownRow[];
    budgetUsage: StatBreakdownRow[]; currentBudget: AiCostBudgetSettings;
  };
  ```
- Component `features/staff/admin-statistics/AiCostStatsTab.tsx`, dùng `StatsTabResults` như các tab khác. Nếu file vượt ~250 dòng thì tách khối bên (mục 4.4) ra `AiCostBudgetPanel.tsx`.

### 4.2 Ô tổng (KPI)
`keys = ['totalCostVnd', 'totalTokens', 'costPerCompletedStoryVnd', 'p90TokensPerStory']`. Thẻ đầu là thẻ nổi bật. Tab hiện "chưa có dữ liệu" (`StatsEmpty`) khi cả 4 giá trị bằng 0, theo `isAllZero`.

| Khoá | Nhãn | Định dạng | Dòng phụ (`subtitles`) |
|---|---|---|---|
| `totalCostVnd` | Chi phí AI | tiền | "x% doanh thu" (`costToRevenueRate`, định dạng tỷ lệ). Khi đang lọc phạm vi: "x% doanh thu toàn hệ thống" |
| `totalTokens` | Token đã dùng | số | "x% từ lần gọi lỗi" (`failedTokenShare`) |
| `costPerCompletedStoryVnd` | Chi phí / truyện hoàn thành | tiền | "trên N truyện hoàn thành" (`completedStories`) |
| `p90TokensPerStory` | Token / truyện (p90) | số | "trung vị N · ngân sách N / lượt" (`medianTokensPerStory`, `currentBudget.tokenBudgetPerCredit`) |

Thẻ `p90TokensPerStory` dùng `cardClassName` trả `kpi-card--negative` (class có sẵn trong `AdminStatistics.css`) khi p90 lớn hơn ngân sách hiện tại: 10% truyện tốn nhiều nhất đang vượt ngân sách một lượt.

**Định dạng.** Sửa `statLabels.ts`:
- `SUMMARY_LABEL`: thêm nhãn cho mọi khoá summary của API, gồm cả khoá không làm thẻ (`failedTokenShare`, `uncostedTokenShare`, `costToRevenueRate`, `completedStories`, `medianTokensPerStory`, `budgetExhausted`, `toppedUp`, `abandonedCharged`, `abandonedRefunded`).
- `MONEY_KEYS`: thêm `totalCostVnd`, `costPerCompletedStoryVnd`, `costVnd` (khoá của series).
- Thêm `RATIO_KEYS = new Set(['failedTokenShare', 'uncostedTokenShare', 'costToRevenueRate'])`. `formatMetric` xét nhóm này **trước** quy tắc đuôi `Rate`: hiện `value × 100` với 1–2 chữ số thập phân rồi thêm "%". Ví dụ 0.472 → "47,2%", 0.0009 → "0,09%", 0 → "0,0%". Lý do: API trả các khoá này dạng 0–1, còn các khoá `Rate` cũ dạng 0–100. Không đổi định dạng của các khoá cũ.
- `INVERT_KEYS`: thêm `totalCostVnd`, `costPerCompletedStoryVnd`, `p90TokensPerStory`, `failedTokenShare`, `costToRevenueRate` (tăng là xấu). Không thêm `totalTokens`, vì token tăng có thể chỉ do có nhiều truyện hơn.

### 4.3 Biểu đồ theo thời gian
`metrics = ['costVnd', 'tokens', 'failedTokens']`, kèm `metricLabels = { costVnd: 'Chi phí', tokens: 'Token', failedTokens: 'Token gọi lỗi' }`. Định dạng theo `formatMetric`: `costVnd` là tiền, còn lại là số.

### 4.4 Khối bên: mức dùng ngân sách đặt cạnh cấu hình
- Tiêu đề "Lượt AI dùng bao nhiêu ngân sách".
- `RankedBars` với `rows = budgetUsage`, `sort={false}`, `format={count}`. Nhãn lấy từ `BUDGET_USAGE_LABEL`: `lt10` "Dưới 10%", `10to30` "10–30%", `30to50` "30–50%", `50to100` "50–100%", `exhausted` "Hết ngân sách". Thứ tự giữ đúng như API trả.
- Dưới biểu đồ là danh sách ngắn, định dạng `count`: "Hết ngân sách N · Dùng thêm lượt N · Bỏ dở bị trừ N · Bỏ dở được trả N" (`budgetExhausted`, `toppedUp`, `abandonedCharged`, `abandonedRefunded`).
- Khối "Cấu hình hiện tại", lấy từ `currentBudget`:
  - Ngân sách: "N token / lượt".
  - Trả lượt: "khi dùng dưới N%".
  - Giá token vào / ra: "N đ / 1 triệu token". Giá bằng 0 thì hiện "Chưa nhập giá", không hiện "0 đ".
- Nút "Chỉnh ngân sách và đơn giá" (`.btn .btn-s`, icon `Settings`) chỉ hiện khi `useAccess('payment.manage').state !== 'Hidden'`. Bấm thì mở `StoryAiSettingsDialog`. Tab "Ngân sách & chi phí" là tab đầu nên tự mở sẵn (mục 5.3). Đóng hộp thì gọi `retry()` của `useAdminStats` để tải lại `currentBudget` và số liệu.

### 4.5 Ghi chú "token chưa có giá"
Khi `summary.uncostedTokenShare.value > 0`, hiện một `.notice warn` có `data-inline-notice`, đặt trên lưới KPI:
- Còn thiếu đơn giá: "x% token trong kỳ chưa có giá nên chi phí đang thấp hơn thực tế."
- Đã nhập đủ đơn giá (cập nhật 28/12/2026): "x% token trong kỳ thuộc các lần gọi AI cũ, trước khi nhập đơn giá, nên chi phí đang thấp hơn thực tế." Chi phí chốt lúc gọi AI nên nhập giá sau không tính lại các lần gọi cũ.
- Nếu cả hai giá trong `currentBudget` đều bằng 0, thêm: "Nhập đơn giá trong Cài đặt tạo truyện AI." Có quyền `payment.manage` thì câu này là nút mở hộp, giống mục 4.4.
- Giá trị bằng 0 thì không hiện ghi chú.

Cần một chỗ để đặt ghi chú. Thêm prop tùy chọn `notice?: ReactNode` vào `StatsTabResults`, hiện ngay sau khối lỗi và trước lưới. Không đổi gì với các tab khác.

### 4.6 Các khối chi tiết (`children`)
Ba khối `section.pane.admin-stats-section.admin-stats-detail`:
1. "Token theo việc": `RankedBars rows={byOperationTokens} format={count}`.
2. "Chi phí theo việc": `RankedBars rows={byOperationCost} format={money}`.
3. "Chi phí theo phạm vi": `RankedBars rows={byScope} format={money} labelOf={(k, l) => STORY_SCOPE_LABEL[k] ?? l}`.

Nhãn loại việc lấy từ `AI_OPERATION_LABEL`: `outline` Dàn ý, `content` Nội dung, `vocabulary` Từ vựng, `quiz` Câu hỏi, `listening` Tương tác nghe, `grayZone` Kiểm duyệt vùng xám, `other` Khác. Khoá lạ thì dùng `label` API trả. Mảng rỗng thì `RankedBars` tự hiện "Chưa có dữ liệu".

`byOutcome` không có khối riêng, vì đã thể hiện qua `failedTokenShare` ở mục 4.2.

## 5. Thiết kế 4 ô cấu hình

### 5.1 Kiểu dữ liệu
`types/planSettings.ts`, `PlanSettings` thêm các trường sau. `UpdatePlanSettingsRequest` tự có theo vì là `Omit<PlanSettings, 'updatedAt'>`.

```ts
/** Ngân sách token mỗi lượt tạo truyện AI (10.000–5.000.000) */
aiTokenBudgetPerCredit: number;
/** Bỏ truyện mà dùng dưới tỷ lệ này (%) thì được trả lượt (0–100) */
aiCreditRefundMaxUsedPercent: number;
/** Đơn giá VND cho 1 triệu token vào (0–10.000.000; 0 = chưa nhập giá) */
aiInputPricePerMillionTokensVnd: number;
/** Đơn giá VND cho 1 triệu token ra (0–10.000.000; 0 = chưa nhập giá) */
aiOutputPricePerMillionTokensVnd: number;
```

### 5.2 Nháp và kiểm tra (`plan-settings/planSettingsDraft.ts`)
- **Đăng ký trường:** thêm 4 khoá vào `DraftState` (kiểu `number | string`), `SETTINGS_KEYS`, `toDraft`, `toRequest`.
  - `toRequest`: hai ô số nguyên dùng `Math.floor(Number(...))`; hai ô giá dùng `Number(...)`, không làm tròn.
- **Kiểm tra số nguyên:** thêm vào `INTEGER_RANGES`:
  - `aiTokenBudgetPerCredit: [10000, 5000000]`
  - `aiCreditRefundMaxUsedPercent: [0, 100]`
  - Khai báo hằng `MIN_AI_TOKEN_BUDGET = 10_000`, `MAX_AI_TOKEN_BUDGET = 5_000_000`, `MAX_AI_TOKEN_PRICE_VND = 10_000_000`, có ghi chú "khớp backend PlanSettingsService".
- **Kiểm tra giá:** hai ô giá có nhánh riêng trong `isFieldValid`. Hợp lệ khi là số hữu hạn trong `[0, 10000000]` và có tối đa 2 chữ số thập phân. Database lưu 2 chữ số; chặn chữ số thứ 3 để giá đã lưu khớp giá Admin thấy.
- **API cũ thiếu trường:** backend cũ không trả 4 trường thì `toDraft` dùng mặc định `250000`, `30`, `0`, `0`, cùng cách với `DEFAULT_PARTNER_CRITERIA`. `isFieldDirty` cũng so với các mặc định này.
- **Không ghi đè từ hộp khác:** `mergeForSave` giữ nguyên cách làm. Vì 4 khoá đã có trong `toRequest(toDraft(latest))`, lưu ở hộp khác sẽ gửi lại đúng giá trị mới nhất từ máy chủ, không ghi đè.

### 5.3 Giao diện (`plan-settings/PlanAiBudgetSection.tsx`, file mới)
Làm theo mẫu `PlanRegenerationSection`: `.cp-section`, tiêu đề có icon `Coins` hoặc `Gauge` (lucide), lưới `.ps-grid`, các ô `PlanNumberField`:

| Ô | Nhãn | min / max / step | Hậu tố |
|---|---|---|---|
| `aiTokenBudgetPerCredit` | Ngân sách token mỗi lượt * | 10000 / 5000000 / 1000 | token |
| `aiCreditRefundMaxUsedPercent` | Trả lượt khi bỏ truyện mà dùng dưới * | 0 / 100 / 1 | % |
| `aiInputPricePerMillionTokensVnd` | Giá token vào * | 0 / 10000000 / 0.01 | đ / 1 triệu token |
| `aiOutputPricePerMillionTokensVnd` | Giá token ra * | 0 / 10000000 / 0.01 | đ / 1 triệu token |

Dòng giải thích dưới tiêu đề (`.sub` hoặc kiểu chữ phụ có sẵn), giữ đúng ý sau:
- "Ngân sách được chụp vào lượt lúc bắt đầu tạo truyện; đổi ở đây chỉ áp cho lượt mới."
- "Chi phí mỗi lần gọi AI tính theo giá lúc gọi; đổi giá không làm đổi chi phí đã ghi. Để giá bằng 0 nghĩa là chưa nhập giá."

`StoryAiSettingsDialog.tsx`: thêm tab vào `TABS`, đặt **trước** tab "Sinh lại":
```ts
{ id: "aiBudget", label: "Ngân sách & chi phí", hint: "Áp cho lượt tạo truyện AI mới.",
  keys: ["aiTokenBudgetPerCredit", "aiCreditRefundMaxUsedPercent", "aiInputPricePerMillionTokensVnd", "aiOutputPricePerMillionTokensVnd"],
  render: (draft, onChange) => <PlanAiBudgetSection draft={draft} onChange={onChange} /> }
```
`useSettingsDialog` luôn mở ở tab đầu, nên đặt tab mới đứng đầu là đủ; không thêm prop chọn tab. Màn Hướng dẫn sáng tác cũng mở vào tab này trước, chấp nhận được vì cả hai tab thuộc cùng hộp cài đặt tạo truyện AI.

Lỗi 400 từ backend hiện bằng toast theo cơ chế sẵn có của `usePlanSettingsDraft`, giữ nguyên câu chữ backend. Ví dụ: "Đơn giá token AI phải từ 0 đến 10.000.000 đồng cho mỗi 1 triệu token.".

## 6. Trường hợp biên

| Tình huống | Kỳ vọng |
|---|---|
| Kỳ không có lần gọi AI nào | 4 KPI bằng 0 → `StatsEmpty` (kèm nút xem toàn bộ thời gian như các tab khác) |
| Có token nhưng chưa nhập giá (cả 2 giá = 0) | Chi phí 0 đ, ghi chú mục 4.5 với "x% token chưa có giá" và lời nhắc nhập giá; "Cấu hình hiện tại" hiện "Chưa nhập giá" |
| Doanh thu kỳ bằng 0 | API trả `costToRevenueRate = 0`; dòng phụ hiện "0,0% doanh thu" (không tự tính lại) |
| Chưa có truyện hoàn thành | `costPerCompletedStoryVnd`, median, p90 bằng 0; dòng phụ "trên 0 truyện hoàn thành"; không có cảnh báo p90 |
| p90 > ngân sách hiện tại | Thẻ p90 có class cảnh báo |
| Lọc phạm vi Creator | Mọi số theo phạm vi; dòng phụ chi phí ghi "doanh thu toàn hệ thống" |
| Không có quyền `payment.manage` | Không có nút ở mục 4.4 và 4.5; phần còn lại vẫn xem được |
| API ai-cost lỗi / backend cũ chưa có endpoint | Hộp lỗi "Không tải được số liệu." + nút Thử lại như các tab khác |
| Nhập giá `7500.123` | Ô báo không hợp lệ, nút Lưu không gửi |
| Nhập ngân sách `9999` hoặc `5000001` | Ô báo không hợp lệ |
| Lưu ở hộp Gói dịch vụ sau khi vừa đổi ngân sách | Ngân sách giữ giá trị mới (qua `mergeForSave` lấy bản mới nhất) |
| `byOperation*` rỗng | `RankedBars` hiện "Chưa có dữ liệu" |
| Theme tối | Dùng biến màu nên tự đúng; kiểm tra bằng mắt cả hai theme |

## 7. File cần sửa / tạo

Tạo:
- `app/features/staff/admin-statistics/AiCostStatsTab.tsx` (và `AiCostBudgetPanel.tsx` nếu cần tách).
- `app/features/staff/plan-settings/PlanAiBudgetSection.tsx`.
- `tests/unit/staff/aiCostStatsTab.test.tsx`.

Sửa:
- `app/features/staff/admin-statistics/AdminStatistics.tsx`: tab, bộ lọc, render.
- `app/features/staff/admin-statistics/statLabels.ts`: nhãn, `MONEY_KEYS`, `RATIO_KEYS`, `INVERT_KEYS`, `BUDGET_USAGE_LABEL`, `AI_OPERATION_LABEL`, `formatMetric`.
- `app/features/staff/admin-statistics/StatsSeriesSection.tsx`: prop `notice`.
- `app/services/adminStatisticsService.ts`: `getAiCost`.
- `app/types/adminStatistics.ts`, `app/types/planSettings.ts`.
- `app/features/staff/plan-settings/planSettingsDraft.ts`.
- `app/features/staff/StoryAiSettingsDialog.tsx`.
- `app/styles/features/staff/admin-statistics/AdminStatistics.css`: chỉ khi cần bố cục cho khối cấu hình.
- Test: `tests/unit/services/adminStatisticsService.test.ts`, `tests/unit/staff/adminStatisticsTabs.test.tsx`, `tests/unit/staff/planSettingsDraft.test.ts`, `tests/unit/staff/settingsEntryPoints.test.tsx`, `tests/unit/staff/adminStatistics.test.tsx` (thêm `getAiCost` vào mock service nếu test dựng đủ tab).

## 8. Test cần viết (Vitest, viết trước, cho fail rồi mới code)

- `adminStatisticsService.test.ts`: thêm `['getAiCost', 'ai-cost']` vào `tabRoutes`. Kiểm `scopes` lặp lại trong query như `ai-safety`.
- `adminStatisticsTabs.test.tsx`:
  - `formatMetric('costToRevenueRate', 0.0009)` → `'0,09%'`
  - `formatMetric('failedTokenShare', 0.472)` → `'47,2%'`
  - `formatMetric('uncostedTokenShare', 0)` → `'0,0%'`
  - `formatMetric('totalCostVnd', 143)` → `'143 đ'`
  - `formatMetric('costVnd', 1200)` → `'1.200 đ'`
  - Ca cũ `approvalRate 95.5` → `'95,5%'` không đổi.
- `aiCostStatsTab.test.tsx` (mock `useAdminStats` như `aiSafetyStatsTab.test.tsx`):
  - 4 KPI đúng thứ tự và nhãn, thẻ đầu là thẻ nổi bật.
  - Các dòng phụ: "0,09% doanh thu", "47,2% từ lần gọi lỗi", "trên N truyện hoàn thành".
  - `uncostedTokenShare = 0.25` → có ghi chú "25,0% token trong kỳ chưa có giá"; bằng 0 → không có.
  - `budgetUsage` hiện đủ 5 nhãn đúng thứ tự API, không sắp lại.
  - Giá 0 → "Chưa nhập giá"; giá 7500 → "7.500 đ / 1 triệu token".
  - p90 = 300000, ngân sách 250000 → thẻ p90 có class `kpi-card--negative`; p90 = 200000 → không có.
  - Có / không có `payment.manage` → có / không có nút "Chỉnh ngân sách và đơn giá".
  - Lọc `scopes: ['Creator']` → dòng phụ ghi "doanh thu toàn hệ thống".
- `planSettingsDraft.test.ts`:
  - `toRequest(toDraft(s))` giữ đủ 4 trường, giá `7500.5` giữ nguyên.
  - Biên ngân sách: 9999 sai, 10000 đúng, 5000000 đúng, 5000001 sai.
  - Biên phần trăm: -1 sai, 0 đúng, 100 đúng, 101 sai.
  - Biên giá: -0.01 sai, 0 đúng, 10000000 đúng, 10000000.01 sai, 7500.12 đúng, 7500.123 sai, chuỗi rỗng sai.
  - API cũ thiếu 4 trường → mặc định 250000 / 30 / 0 / 0.
  - `mergeForSave` với `fields` của tab Sinh lại giữ 4 giá trị từ bản mới nhất.
- `settingsEntryPoints.test.tsx`: hộp "Cài đặt tạo truyện AI" có tab "Ngân sách & chi phí" đứng trước "Sinh lại" và được chọn khi mở hộp.

**Test cũ thay đổi theo thiết kế (Claude quyết định khi viết plan, 14/12/2026):**
- `tests/unit/staff/creatorSettingsDialog.test.tsx`, ca "không có thanh tab, có 4 ô sinh lại" của `StoryAiSettingsDialog`, hết đúng vì hộp nay có 2 tab. Thay bằng ca "có thanh tab 2 tab, tab đầu Ngân sách & chi phí đang mở; tab Sinh lại vẫn có 4 ô với giá trị 3 / 2". Hai ca còn lại của khối này (ẩn Lưu khi ô sai, lưu số lần sinh lại) giữ nguyên kỳ vọng.
- Fixture `PlanSettings` trong `planSettingsDraft.test.ts`, `creatorSettingsDialog.test.tsx`, `planSettingsTabs.test.tsx`, `adminPlansLibraryLimit.test.tsx` thêm 4 trường mới (250000, 30, 7500, 62500). Chỉ thêm dữ liệu, không đổi kỳ vọng.

- (Quyết định khi triển khai, 14/12/2026) `tests/unit/staff/adminStatistics.test.tsx`: danh sách tab mong đợi thêm "Chi phí AI" sau "AI & an toàn", vì đây chính là tab mới.
- (Quyết định khi triển khai, 14/12/2026) `docs/core-api-coverage.json` được làm mới từ `scripts/audit-core-api.mjs` như commit `c766505`: `GET /AdminStatistics/ai-cost` thành `CONNECTED_SOURCE`; `GET /stories/{storyId}/ai-budget` và `POST /stories/{storyId}/ai-budget/top-up` của Feature A ghi `MISSING` (giao diện ngân sách cho phụ huynh / Creator ngoài phạm vi spec này).

Lệnh chạy, trong thư mục `src`:
- `npm test`
- `npm run lint`
- `npm run build`

Tất cả phải pass.

## 9. Kiểm tra bằng mắt sau khi code
Đăng nhập `admin_demo` (DB vừa seed, giá demo 7500 / 62500), vào Thống kê → Chi phí AI, chọn 30 ngày gần nhất:
- Chi phí 143 đ.
- Token 6.250.
- Dòng phụ "47,2% từ lần gọi lỗi" và "0,09% doanh thu".
- Token theo việc chỉ có "Dàn ý".
- Mức dùng ngân sách 5 dòng đều 0.
- Cấu hình hiện tại 250.000 token / lượt, trả lượt dưới 30%, giá 7.500 / 62.500 đ.

Bấm "Chỉnh ngân sách và đơn giá", đổi ngân sách sang 300000, lưu, đóng hộp: khối cấu hình hiện 300.000. Đặt lại 250000. Kiểm cả theme sáng và tối, và màn hẹp (tab cuộn ngang).

## 10. Tài liệu cần cập nhật
Không có tài liệu người dùng riêng cho frontend. Sau khi xong, Claude ghi "Ghi chú triển khai" vào plan frontend (nếu có) và báo lại theo mẫu Created / Modified / Deleted / Tests / Notes.

## 11. Ràng buộc
- Theo `src/AGENTS.md`:
  - Không gọi `fetch` trong component; dùng `services/`.
  - Không thêm mock vào `app/`.
  - Màu chỉ dùng biến trong `tokens.css`; cỡ chữ theo thang `--fs-*`; chữ hiển thị bằng tiếng Việt.
  - Import dùng `@/app/...` hoặc `./`, không dùng `../`.
  - Component quá ~250 dòng thì tách.
- Đây là bản Next.js có thay đổi lớn: đọc hướng dẫn trong `node_modules/next/dist/docs/` trước khi dùng API Next mới. Spec này không cần API Next mới.
- Không đổi định dạng hay hành vi của các tab và hộp cài đặt hiện có, ngoài các điểm ghi ở đây.
- Theo `CLAUDE.md` của SEP490: Codex code theo spec / plan đã duyệt; Claude review và chạy test.
