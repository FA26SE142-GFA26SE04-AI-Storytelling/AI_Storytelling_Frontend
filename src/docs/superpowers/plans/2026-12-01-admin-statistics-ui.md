# Thống kê Admin có bộ lọc — Kế hoạch triển khai Frontend

> **For agentic workers:** Người triển khai là Codex (`codex exec`), mỗi lần một Task, theo `D:\University\Term9\SEP490\CLAUDE.md`. Claude review diff và tự chạy test sau mỗi Task. Steps dùng checkbox (`- [ ]`). Không commit. **Chỉ bắt đầu khi plan Backend (`AI_Storytelling_Backend/docs/superpowers/plans/2026-12-01-admin-statistics.md`) đã xong**, vì kiểu dữ liệu phải theo DTO thật.

**Goal:**
- Thay trang "Báo cáo nghiệp vụ" bằng trang **Thống kê**. Trang có thanh lọc chung (kỳ, đơn vị gộp, so sánh kỳ trước) và 5 tab có bộ lọc riêng, mỗi tab gọi đúng một API.
- Tách "Báo cáo đã lưu" thành một mục menu riêng.
- Bỏ số liệu tính theo kỳ khỏi trang Tổng quan.

**Architecture:**
- Feature mới `app/features/staff/admin-statistics/`. Trang `AdminStatistics` giữ toàn bộ state bộ lọc. Mỗi tab dùng hook `useAdminStats` (gọi API, huỷ request cũ, giữ số cũ khi tải lại).
- Hai component dùng chung mới trong `components/stats/`: `StatsFilterBar` và `SeriesChart`. `StatCard` có thêm hiển thị % thay đổi.
- Hàm thuần về kỳ nằm ở `lib/statPeriods.ts`.

**Tech Stack:** Next.js (App Router, một route), React, TypeScript, lucide-react, animejs qua `lib/motion.ts`, Vitest.

**Spec:**
- `docs/superpowers/specs/2026-12-01-admin-statistics-ui-design.md`
- Hợp đồng API: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-01-admin-statistics-design.md`

## Global Constraints

- **Theo `AGENTS.md`:**
  - Import bằng alias `@/app/...` khi ra ngoài thư mục, `./` khi cùng thư mục; không dùng `../`.
  - Không mock, seed hay fallback trong `app/`.
  - Màu chỉ dùng biến trong `styles/tokens.css`; cỡ chữ chỉ dùng `--fs-*`.
  - CSS đặt trong `app/styles/...` tương ứng.
  - Chữ hiển thị bằng tiếng Việt.
  - Component quá khoảng 250 dòng thì tách.
  - Animation qua `lib/motion.ts`, tôn trọng `prefersReducedMotion()`.
- **Giới hạn:**
  - Kỳ dài tối đa **731 ngày**. Biểu đồ tối đa **120 điểm**.
  - Tự chọn đơn vị gộp: kỳ ≤ 31 ngày → ngày; ≤ 182 ngày → tuần; dài hơn → tháng.
  - Tuần bắt đầu thứ Hai.
  - Cách đếm phải giống hệt backend.
- **Chọn kỳ nhanh:** 7 ngày, 30 ngày, Tháng này, Tháng trước, Quý này, Năm nay, Tùy chọn. Mặc định là **Tháng này**.
- **Mặc định khác:** "Xem theo" là **Tự động** (không gửi `groupBy`); **tắt** so sánh.
- **Tham số mảng** gửi dạng lặp: `planIds=1&planIds=2`.
- **Hiển thị % thay đổi:**
  - `changePercent` khác null → ▲/▼ kèm `x,y%`.
  - `changePercent = null` và `previous = 0` → "mới".
  - `previous = null` → không hiện gì.
- **Bộ lọc** không lưu vào localStorage. Giữ nguyên khi đổi tab trong cùng lần mở trang.
- **Menu:** trang Thống kê giữ id `business`. Mục mới `saved-reports` có nhãn "Báo cáo đã lưu" và cần quyền `report.business.view`.
- Không sửa backend; không sửa `PeriodPicker`, `MonthBars`, `MonthAreaChart`.

## Quyết định khi triển khai

**2026-12-01, sau Task 1:** `tests/unit/services/coreCompletion.test.ts` so controller backend với `docs/core-api-coverage.json` và đang lệch 12 route.

- 5 route `AdminStatistics` lệch vì backend vừa thêm. Đây là lệch dự kiến, Task 6 sửa (thêm 5 dòng vào manifest). Task 1–5 được phép để test này lỗi, nhưng **chỉ** vì lý do này.
- 7 route ChildRoadmap/RoadmapTemplate lệch từ trước, do backend commit `993e1b76`. Phần này ngoài phạm vi, không sửa trong plan này.

**2026-12-01, review Task 3:**

- Kỳ tuỳ chọn đang lỗi không làm `common = null`. `StatsFilterBar` tự chặn kỳ lỗi, nên trang vẫn hiện số của kỳ hợp lệ gần nhất. Không đọc DOM để suy ra trạng thái lỗi.
- `RevenueByPlanDonut` có `transactionCount` tuỳ chọn. API thống kê không trả số giao dịch theo loại gói, nên tab Doanh thu không hiện số này.

**2026-12-01, trước Task 6:**

- Giữ các hàm service cũ `staffService.revenueStats`, `staffService.accountStats` và `creatorAdminService.creatorStats`. API backend vẫn còn, chỉ xoá UI cũ. Điều này thay cho mục "Cần xoá" về service trong Task 6.
- Manifest chỉ cập nhật 5 dòng `AdminStatistics` và các dòng `BusinessReport/admin/*` mà audit đổi do xoá UI cũ. Sau Task 6, `coreCompletion` vẫn lỗi vì 7 route ChildRoadmap/RoadmapTemplate lệch từ trước; đây là việc riêng.

**2026-12-01, sau khi kiểm tra trên trình duyệt (Task 7 — sửa giao diện):**

1. **Nút kỳ chọn nhanh đang chọn:** dùng `btn btn-p`, các nút còn lại dùng `btn btn-s`. Giữ `aria-checked`. Lý do: `.btn.on` không có style nên nút đang chọn trông như mọi nút khác.
2. **`SeriesChart` co theo chiều rộng khung, không cuộn ngang:**
   - Bỏ `min-width` cố định.
   - Đo chiều rộng thật bằng `ResizeObserver` và vẽ theo chiều rộng đó.
   - Chữ trục không nhỏ hơn `--fs-xs`.
   - Số nhãn trục tự giảm khi khung hẹp.
   - Tooltip luôn nằm trong khung, không bị cắt.
3. **Chỉ số phần trăm** (`conversionRate`, `approvalRate`, `usageRate`): giá trị backend đã là phần trăm (0–100). Hiện 1 chữ số thập phân theo vi-VN, ví dụ "1,9%" và "95,5%".
4. **`StatCard` khi `changePercent === 0`:** hiện "0,0 %" màu `--muted`, không có mũi tên, class `stat-change flat`, `aria-label` "Không đổi so với kỳ trước".
5. **Nút trong `.seg`** của thanh lọc và của khối biểu đồ không xuống dòng (`white-space: nowrap`).
6. **`SeriesChart` đo chiều rộng** bằng `useState` (hàm set dùng làm callback ref) và `useEffect` (gắn và dọn `ResizeObserver`), không dùng `useCallback`. Lý do: các test tab dùng mock React chỉ có `useState`, `useEffect`, `useEffectEvent`, `useId`, và không sửa mock của test cũ.

## Review Focus

1. **Đổi bộ lọc liên tục khi request cũ chưa về.** Số liệu cũ không được ghi đè số mới. Test nằm ở Task 3 (`useAdminStats`).
2. **Kỳ tùy chọn có `to < from` hoặc dài hơn 731 ngày.** Báo lỗi tại chỗ và **không** gọi API. Test nằm ở Task 2.
3. **Kỳ dài làm nút "Ngày" bị vô hiệu hoá trong khi đang chọn "Ngày".** Tự chuyển về "Tự động" thay vì gửi request sẽ bị 400. Test nằm ở Task 2.
4. **Đang ở trang 3 của bảng Creator rồi đổi bộ lọc hoặc ô tìm.** Phải về trang 1. Test nằm ở Task 5.
5. **Admin không có quyền `report.business.view`.** Tổng quan không gọi API thống kê nào và không hiện nút "Xem thống kê"; menu ẩn cả hai mục. Test nằm ở Task 6.

---

### Task 1: Lớp dữ liệu — kiểu, service, hàm tính kỳ

**Việc này làm gì (nói dễ hiểu):**
Chuẩn bị phần dữ liệu cho trang Thống kê:
- khai báo kiểu dữ liệu theo đúng phản hồi của 5 API mới;
- viết hàm gọi từng API;
- viết các hàm thuần để tính kỳ chọn nhanh, đếm số điểm biểu đồ và kiểm tra giới hạn, nhằm báo lỗi ngay trên giao diện trước khi gọi API.

**Cần thêm / còn thiếu:**
- Đã có:
  - `apiRequest` và `apiQuery` trong `services/apiClient.ts`. `apiQuery` chưa hỗ trợ mảng.
  - `lib/monthPeriods.ts` có `toIsoDay` và `isValidRange`.
- Cần thêm:
  - `apiQuery` hỗ trợ giá trị mảng, mỗi phần tử một tham số lặp; mảng rỗng thì bỏ qua;
  - `types/adminStatistics.ts`;
  - `services/adminStatisticsService.ts`;
  - `lib/statPeriods.ts`.
- Còn thiếu / ngoài phạm vi: giao diện (Task 2–6).

**Files:**
- Modify: `app/services/apiClient.ts` (hàm `apiQuery`, khoảng dòng 64–70)
- Create: `app/types/adminStatistics.ts`
- Create: `app/services/adminStatisticsService.ts`
- Create: `app/lib/statPeriods.ts`
- Test: `tests/unit/lib/statPeriods.test.ts`, `tests/unit/services/adminStatisticsService.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // types/adminStatistics.ts — theo DTO backend (camelCase)
  export type StatGroupBy = 'day' | 'week' | 'month';
  export type StatPeriod = { from: string; to: string };
  export type StatMetric = { value: number; previous: number | null; changePercent: number | null };
  export type StatSeriesPoint = { bucketStart: string; bucketEnd: string; values: Record<string, number> };
  export type StatBreakdownRow = { key: string; label: string; value: number; share: number | null };
  export type StatOption = { id: number; name: string; type: string | null; isActive: boolean };
  export type AdminStatsBase = { period: StatPeriod; previousPeriod: StatPeriod | null; groupBy: StatGroupBy;
    summary: Record<string, StatMetric>; series: StatSeriesPoint[] };
  export type RevenueStatsTab = AdminStatsBase & { revenueExcludedByStatusFilter: boolean; byPlan: StatBreakdownRow[];
    byPlanType: StatBreakdownRow[]; byStatus: StatBreakdownRow[]; byConfirmation: StatBreakdownRow[]; planOptions: StatOption[] };
  export type UsersStatsTab = AdminStatsBase & { byStatus: StatBreakdownRow[]; byPurchase: StatBreakdownRow[] };
  export type TopStory = { storyId: number; title: string; source: string; scope: string; completedReadings: number };
  export type ContentStatsTab = AdminStatsBase & { byCategory: StatBreakdownRow[]; bySource: StatBreakdownRow[];
    byScope: StatBreakdownRow[]; byStatusGroup: StatBreakdownRow[]; topStories: TopStory[]; categoryOptions: StatOption[] };
  export type CreatorsStatsTab = AdminStatsBase & { creators: PagedResult<AdminCreatorStatisticsRow>; byTier: StatBreakdownRow[] };
  export type CreditsStatsTab = AdminStatsBase & { grantedBySource: StatBreakdownRow[]; usedBySource: StatBreakdownRow[] };

  export type CommonStatsQuery = { from: string; to: string; groupBy?: StatGroupBy; compare: boolean };
  export type RevenueStatsQuery = CommonStatsQuery & { planIds: number[]; planTypes: string[]; statuses: string[]; confirmation: 'All' | 'Auto' | 'Manual' };
  export type UsersStatsQuery = CommonStatsQuery & { accountStatuses: string[]; purchase: 'All' | 'Buyer' | 'NonBuyer' };
  export type ContentStatsQuery = CommonStatsQuery & { storyStatuses: string[]; categoryIds: number[]; sources: string[]; scopes: string[] };
  export type CreatorsStatsQuery = CommonStatsQuery & { tiers: string[]; statuses: string[]; search: string;
    sortBy: 'ValidReads' | 'EstimatedEarnings' | 'Views' | 'StoriesCreated' | 'Favorites'; sortDir: 'Desc' | 'Asc'; pageIndex: number; pageSize: number };
  export type CreditsStatsQuery = CommonStatsQuery & { sources: string[] };
  ```
  - `PagedResult` lấy từ kiểu có sẵn trong `types/backendContracts.ts`.
  - `AdminCreatorStatisticsRow` lấy từ `types/creatorAdmin.ts`.
  - Tên kiểu nào đã có ở hai file đó thì import, không định nghĩa lại.

  ```ts
  // services/adminStatisticsService.ts
  export const adminStatisticsService = {
    revenue: (q: RevenueStatsQuery, signal?: AbortSignal) => apiRequest<RevenueStatsTab>(`/AdminStatistics/revenue${apiQuery(q)}`, 'Không tải được thống kê doanh thu.', { signal }),
    users:   (q: UsersStatsQuery, signal?: AbortSignal) => ...,   // 'Không tải được thống kê người dùng.'
    content: (q: ContentStatsQuery, signal?: AbortSignal) => ..., // 'Không tải được thống kê nội dung.'
    creators:(q: CreatorsStatsQuery, signal?: AbortSignal) => ..., // 'Không tải được thống kê nhà sáng tạo.'
    credits: (q: CreditsStatsQuery, signal?: AbortSignal) => ..., // 'Không tải được thống kê lượt AI.'
  };

  // lib/statPeriods.ts
  export type StatPreset = 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'thisYear' | 'custom';
  export type StatRange = { preset: StatPreset; from: string; to: string };   // yyyy-MM-dd
  export const STAT_PRESET_LABEL: Record<StatPreset, string>;                  // '7 ngày', '30 ngày', 'Tháng này', 'Tháng trước', 'Quý này', 'Năm nay', 'Tùy chọn'
  export const MAX_DAYS = 731; export const MAX_BUCKETS = 120;
  export function presetRange(preset: Exclude<StatPreset, 'custom'>, now?: Date): StatRange;
  export function rangeDays(from: string, to: string): number;                // tính cả hai đầu
  export function autoGroupBy(days: number): StatGroupBy;                     // <=31 day, <=182 week, else month
  export function bucketCount(from: string, to: string, groupBy: StatGroupBy): number;
  export function rangeError(from: string, to: string): string | null;
    // to < from → 'Ngày kết thúc phải sau ngày bắt đầu.'
    // > 731 ngày → 'Khoảng thời gian tối đa là 2 năm.'
  ```
  - "7 ngày" gồm hôm nay và 6 ngày trước. "30 ngày" tương tự.
  - Các kỳ "… này" kết thúc ở hôm nay.
  - Ngày tính theo lịch cục bộ, rồi đổi sang chuỗi bằng `toIsoDay`.

- [ ] **Step 1: Viết test thất bại.**

  `statPeriods.test.ts`:
  - `presetRange` với `now = 2026-12-01`:
    - `last7` → 2026-11-25..2026-12-01
    - `thisQuarter` → 2026-10-01..2026-12-01
    - `lastMonth` → 2026-11-01..2026-11-30
    - `thisYear` → 2026-01-01..2026-12-01
  - `autoGroupBy`: 31 → `day`, 32 → `week`, 182 → `week`, 183 → `month`.
  - `bucketCount('2026-11-26', '2026-12-03', 'week')` = 2; `bucketCount('2026-01-01', '2026-12-31', 'day')` = 365.
  - `rangeError` đúng hai message ở trên; 731 ngày → null.

  `adminStatisticsService.test.ts` (mock `apiRequest` bằng `vi.mock`, theo kiểu các test service hiện có):
  - `revenue({ from: '2026-11-01', to: '2026-11-30', compare: false, planIds: [1, 2], planTypes: [], statuses: [], confirmation: 'All' })` gọi URL chứa `planIds=1&planIds=2`, không chứa `planTypes`, không chứa `groupBy`.

- [ ] **Step 2: Chạy test, phải thất bại.**

  Run: `npx vitest run tests/unit/lib/statPeriods.test.ts tests/unit/services/adminStatisticsService.test.ts`

  Expected: FAIL vì module chưa có.

- [ ] **Step 3: Viết code.**
  - Trước khi sửa `apiQuery`, tìm mọi chỗ gọi nó với giá trị mảng. Nếu có chỗ nào đang dựa vào cách nối `"1,2"` hiện tại, **dừng và báo**.
- [ ] **Step 4: Chạy lại test ở Step 2.** Expected: PASS.

---

### Task 2: Thanh lọc chung, biểu đồ theo thời gian, % thay đổi trên thẻ số

**Việc này làm gì (nói dễ hiểu):**
Làm ba mảnh giao diện dùng chung:
- **Thanh lọc chung:** chọn kỳ nhanh hoặc tùy chọn, xem theo ngày/tuần/tháng, bật so sánh kỳ trước. Thanh tự chặn khoảng ngày sai hoặc quá dài.
- **Biểu đồ:** vẽ được theo ngày, tuần hoặc tháng.
- **Thẻ số:** hiện ▲/▼ kèm % hoặc chữ "mới" khi bật so sánh.

**Cần thêm / còn thiếu:**
- Đã có:
  - `StatCard`;
  - phần vẽ của `MonthAreaChart` và `MonthBars` (tham khảo, không sửa);
  - `useRiseIn`, `useGrowBars` trong `lib/motion.ts`.
- Cần thêm:
  - prop `change` cho `StatCard`;
  - `StatsFilterBar`;
  - `SeriesChart`;
  - CSS tương ứng.
- Còn thiếu / ngoài phạm vi: nối với API (Task 3).

**Files:**
- Modify: `app/components/stats/StatCard.tsx`, `app/styles/components/stats/StatCard.css`
- Create: `app/components/stats/StatsFilterBar.tsx`, `app/styles/components/stats/StatsFilterBar.css`
- Create: `app/components/stats/SeriesChart.tsx`, `app/styles/components/stats/SeriesChart.css`
- Test: `tests/unit/components/statsFilterBar.test.tsx`, `tests/unit/components/seriesChart.test.tsx`, `tests/unit/components/statCardChange.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`StatRange`, `StatPreset`, `presetRange`, `autoGroupBy`, `bucketCount`, `rangeError`, `MAX_BUCKETS`, `StatMetric`, `StatGroupBy`).
- Produces:
  ```ts
  // StatCard: thêm prop tuỳ chọn
  change?: { changePercent: number | null; previous: number | null };
  // ▲ (class stat-change up, màu var(--ok-ink)) / ▼ (class stat-change down, màu var(--danger)) + `${abs} %` định dạng vi-VN 1 chữ số;
  // changePercent null && previous === 0 → "mới"; previous null → không render gì. Có aria-label "Tăng 12,5% so với kỳ trước" / "Giảm …" / "Mới so với kỳ trước".

  export type StatsFilterValue = { range: StatRange; groupBy: StatGroupBy | 'auto'; compare: boolean };
  export default function StatsFilterBar(props: { value: StatsFilterValue; onChange: (next: StatsFilterValue) => void }): JSX.Element;
  // - nút chọn kỳ nhanh (role radiogroup); "Tùy chọn" hiện hai input date
  // - kỳ tùy chọn lỗi → hiện rangeError tại chỗ và KHÔNG gọi onChange với kỳ lỗi
  // - seg "Tự động | Ngày | Tuần | Tháng"; lựa chọn có bucketCount > MAX_BUCKETS bị disabled kèm title
  //   'Quá nhiều điểm cho khoảng thời gian này'
  // - khi đổi kỳ làm groupBy đang chọn vượt giới hạn → onChange với groupBy 'auto'
  // - checkbox "So với kỳ trước"

  export default function SeriesChart(props: {
    points: { bucketStart: string; bucketEnd: string; value: number }[];
    groupBy: StatGroupBy;
    format: (n: number) => string;
    kind?: 'area' | 'bar';
    label: string;            // aria-label của biểu đồ
  }): JSX.Element;
  // nhãn trục: day 'dd/MM', week 'dd/MM–dd/MM', month 'MM/yyyy'; tooltip ghi đủ 'dd/MM/yyyy – dd/MM/yyyy: <format(value)>'
  ```

- [ ] **Step 1: Viết test thất bại** (theo kiểu `monthAreaChart.test.tsx` và `adminRevenueTab.test.tsx`).
  - `statCardChange`:
    - `{changePercent: 12.5, previous: 80}` → có "▲" và "12,5"
    - `{changePercent: -3, previous: 10}` → "▼"
    - `{changePercent: null, previous: 0}` → "mới"
    - `{changePercent: null, previous: null}` → không có phần tử `.stat-change`
  - `statsFilterBar`:
    - chọn "Năm nay" → nút "Ngày" disabled;
    - đang `groupBy: 'day'`, chọn "Năm nay" → `onChange` nhận `groupBy: 'auto'`;
    - kỳ tùy chọn `to < from` → hiện "Ngày kết thúc phải sau ngày bắt đầu." và `onChange` không được gọi;
    - bấm "So với kỳ trước" → `compare: true`.
  - `seriesChart`:
    - 2 điểm tuần (26/11–29/11, 30/11–03/12) → nhãn "26/11–29/11" và "30/11–03/12";
    - `month` → "11/2026".

- [ ] **Step 2: Chạy test, phải thất bại.**

  Run: `npx vitest run tests/unit/components/statsFilterBar.test.tsx tests/unit/components/seriesChart.test.tsx tests/unit/components/statCardChange.test.tsx`

  Expected: FAIL.

- [ ] **Step 3: Viết code.** Các test `monthAreaChart`, `monthBars` cũ phải vẫn PASS.
- [ ] **Step 4: Chạy lại test ở Step 2, cùng với `tests/unit/components`.** Expected: PASS hết.

---

### Task 3: Trang Thống kê, hook tải dữ liệu, tab Doanh thu

**Việc này làm gì (nói dễ hiểu):**
Dựng trang Thống kê: thanh lọc chung ở trên và 5 nút tab. Trong task này chỉ tab Doanh thu chạy thật; 4 tab còn lại để chỗ trống sẵn cho Task 4–5.

Tab Doanh thu gồm:
- ô lọc gói, loại gói, trạng thái, cách xác nhận;
- hàng thẻ số có % so với kỳ trước;
- biểu đồ doanh thu hoặc số giao dịch;
- biểu đồ tròn theo loại gói;
- bảng theo gói.

Đổi bộ lọc thì số cũ vẫn hiện, mờ đi, cho tới khi số mới về.

**Cần thêm / còn thiếu:**
- Đã có:
  - `Page`, `StatTabs`, `RevenueByPlanDonut`;
  - `statFormat` (`count`, `money`, `shortMoney`, `pct`);
  - `showToast`;
  - `CREDIT_SOURCE_LABELS` trong `AdminRevenueTab.tsx`, sẽ chuyển sang `statLabels.ts`.
- Cần thêm: `useAdminStats`, `statLabels.ts`, `AdminStatistics.tsx`, `RevenueStatsTab.tsx`, `StatsMultiSelect` (ô chọn nhiều dùng chung cho các tab), CSS.
- Còn thiếu / ngoài phạm vi:
  - tab Người dùng, Nội dung, Lượt AI (Task 4), tab Nhà sáng tạo (Task 5);
  - gắn vào menu (Task 6).

**Files:**
- Create: `app/features/staff/admin-statistics/useAdminStats.ts`
- Create: `app/features/staff/admin-statistics/statLabels.ts`
- Create: `app/features/staff/admin-statistics/StatsMultiSelect.tsx`
- Create: `app/features/staff/admin-statistics/AdminStatistics.tsx`
- Create: `app/features/staff/admin-statistics/RevenueStatsTab.tsx`
- Create: `app/styles/features/staff/admin-statistics/AdminStatistics.css`
- Test: `tests/unit/staff/adminStatistics.test.tsx`, `tests/unit/staff/revenueStatsTab.test.tsx`

**Interfaces:**
- Consumes: Task 1 (service, kiểu, `presetRange`), Task 2 (`StatsFilterBar`, `StatsFilterValue`, `SeriesChart`, `StatCard.change`).
- Produces:
  ```ts
  // useAdminStats.ts
  export function useAdminStats<Q, T>(
    load: (q: Q, signal: AbortSignal) => Promise<ApiResponse<T>>,
    query: Q | null,                      // null = không gọi (ví dụ kỳ đang lỗi)
  ): { data: T | null; loading: boolean; error: boolean; retry: () => void };
  // so sánh query bằng JSON.stringify để chỉ gọi lại khi đổi thật; huỷ request cũ bằng AbortController;
  // giữ data cũ khi loading; lỗi → showToast(message, 'err') và error=true (data cũ vẫn giữ)

  export function toCommonQuery(f: StatsFilterValue): CommonStatsQuery;  // groupBy 'auto' → bỏ trường

  // statLabels.ts
  export const SUMMARY_LABEL: Record<string, string>;       // mọi khoá summary của 5 tab, tiếng Việt
  export const MONEY_KEYS: ReadonlySet<string>;             // revenue, averageOrderValue, manualPaidRevenue, creatorFund, estimatedEarnings
  export const PERCENT_KEYS: ReadonlySet<string>;           // conversionRate, approvalRate, usageRate
  export const PLAN_TYPE_LABEL, PAYMENT_STATUS_LABEL, ACCOUNT_STATUS_LABEL, STORY_STATUS_GROUP_LABEL,
               STORY_SOURCE_LABEL, STORY_SCOPE_LABEL, CREATOR_TIER_LABEL, CREDIT_SOURCE_LABEL: Record<string, string>;
  // CREATOR_TIER_LABEL = { Standard: 'Creator', Partner: 'Đối tác' } — khoá theo enum CreatorTier của backend
  export function formatMetric(key: string, value: number): string;  // money / pct / count theo bộ khoá

  // StatsMultiSelect.tsx
  export default function StatsMultiSelect(props: { label: string; options: { value: string; label: string }[];
    value: string[]; onChange: (v: string[]) => void }): JSX.Element;

  // AdminStatistics.tsx
  export function AdminStatistics(): JSX.Element;   // Page title "Thống kê"
  // state: filter: StatsFilterValue (mặc định presetRange('thisMonth'), 'auto', false);
  //        tab: 'revenue' | 'users' | 'content' | 'creators' | 'credits';
  //        mỗi tab một state bộ lọc riêng, giữ khi đổi tab
  // mỗi tab nhận: { common: CommonStatsQuery | null; filters: X; onFilters: (x: X) => void }

  // RevenueStatsTab.tsx
  export type RevenueFilters = Omit<RevenueStatsQuery, keyof CommonStatsQuery>;
  export const DEFAULT_REVENUE_FILTERS: RevenueFilters;   // [], [], [], 'All'
  export function RevenueStatsTab(props: { common: CommonStatsQuery | null; filters: RevenueFilters; onFilters: (f: RevenueFilters) => void }): JSX.Element;
  ```
  - Bố cục tab theo spec UI mục 3 và 4.3.
  - Chỉ số mặc định của biểu đồ là `revenue`.
  - Gói đã ngừng bán có hậu tố " (ngừng bán)".
  - Khi `revenueExcludedByStatusFilter` → hiện ghi chú "Doanh thu chỉ tính giao dịch đã thanh toán. Hãy chọn thêm trạng thái "Đã thanh toán" để xem doanh thu."
  - Nút "Xoá lọc" đưa về `DEFAULT_REVENUE_FILTERS`.
  - Kỳ trống → bảng hiện "Chưa có dữ liệu trong kỳ này."
  - Lỗi → dòng "Không tải được số liệu" và nút "Thử lại" (gọi `retry`).

- [ ] **Step 1: Viết test thất bại** (mock `adminStatisticsService` bằng `vi.mock`).
  - `adminStatistics.test.tsx`:
    - mở trang → gọi `revenue` **đúng 1 lần** với `from` / `to` của Tháng này, `compare: false`, không có `groupBy`;
    - đổi sang tab "Người dùng" rồi quay lại → bộ lọc chung và bộ lọc doanh thu giữ nguyên.
  - `useAdminStats`:
    - request A chậm, request B nhanh → `data` cuối cùng là của B; A bị abort;
    - `query = null` → không gọi `load`.
  - `revenueStatsTab.test.tsx`:
    - chọn 2 gói → `revenue` được gọi với `planIds: [1, 2]`;
    - `revenueExcludedByStatusFilter: true` → hiện ghi chú;
    - `summary.revenue = { value: 99000, previous: 49000, changePercent: 102 }` → thẻ Doanh thu có "▲";
    - lỗi → có nút "Thử lại".

- [ ] **Step 2: Chạy test, phải thất bại.**

  Run: `npx vitest run tests/unit/staff/adminStatistics.test.tsx tests/unit/staff/revenueStatsTab.test.tsx`

  Expected: FAIL.

- [ ] **Step 3: Viết code.**
- [ ] **Step 4: Chạy lại test ở Step 2.** Expected: PASS.

---

### Task 4: Tab Người dùng, Nội dung, Lượt AI

**Việc này làm gì (nói dễ hiểu):**
Làm ba tab còn lại có cùng khuôn với tab Doanh thu:
- **Người dùng:** lọc theo trạng thái tài khoản, đã mua / chưa mua gói.
- **Nội dung:** lọc theo trạng thái truyện, danh mục, nguồn AI / thủ công, phạm vi. Có thêm bảng top 10 truyện đọc nhiều.
- **Lượt AI:** lọc theo nguồn cấp. Có bảng lượt cấp và lượt dùng theo nguồn.

**Cần thêm / còn thiếu:**
- Đã có: mọi phần dùng chung từ Task 1–3.
- Cần thêm: `UsersStatsTab.tsx`, `ContentStatsTab.tsx`, `CreditsStatsTab.tsx`, mỗi file có kiểu bộ lọc, giá trị mặc định và nút "Xoá lọc".
- Còn thiếu / ngoài phạm vi: tab Nhà sáng tạo (Task 5).

**Files:**
- Create: `app/features/staff/admin-statistics/UsersStatsTab.tsx`
- Create: `app/features/staff/admin-statistics/ContentStatsTab.tsx`
- Create: `app/features/staff/admin-statistics/CreditsStatsTab.tsx`
- Modify: `app/features/staff/admin-statistics/AdminStatistics.tsx` (gắn 3 tab)
- Modify: `app/styles/features/staff/admin-statistics/AdminStatistics.css` (nếu cần)
- Test: `tests/unit/staff/adminStatisticsTabs.test.tsx`

**Interfaces:**
- Consumes: Task 3 (`useAdminStats`, `StatsMultiSelect`, `statLabels`, khuôn props tab).
- Produces: `UsersStatsTab`, `ContentStatsTab`, `CreditsStatsTab`, cùng props `{ common, filters, onFilters }`, và `DEFAULT_USERS_FILTERS`, `DEFAULT_CONTENT_FILTERS`, `DEFAULT_CREDITS_FILTERS`.

  | Tab | Chỉ số biểu đồ (mặc định trước) | Phân tách | Bảng |
  |---|---|---|---|
  | Người dùng | `newAccounts`, `activeAccounts` | `byStatus`, `byPurchase` | — |
  | Nội dung | `storiesCreated`, `storiesApproved`, `readingSessionsCompleted` | `byCategory`, `bySource`, `byScope`, `byStatusGroup` | `topStories` (Tên truyện, Nguồn, Phạm vi, Lượt đọc hoàn thành) |
  | Lượt AI | `granted`, `used` | `grantedBySource`, `usedBySource` | — |

  - Tab Nội dung: ô "Trạng thái" có các lựa chọn Nháp / Đang duyệt / Đã duyệt / Bị từ chối, gửi `Draft`, `InReview`, `Approved`, `Rejected`. Danh mục lấy từ `categoryOptions`.
  - Tab Lượt AI: `usageRate` hiện "—" khi `summary.granted.value === 0`. Nhãn nguồn thêm `EventGrant` = "Sự kiện cấp" và `EventReward` = "Thưởng sự kiện".

- [ ] **Step 1: Viết test thất bại** `adminStatisticsTabs.test.tsx`.
  - Người dùng: chọn "Đã mua" → `users` được gọi với `purchase: 'Buyer'`.
  - Nội dung:
    - chọn "Đang duyệt" → `storyStatuses: ['InReview']`;
    - `topStories` 2 dòng → bảng có 2 hàng;
    - danh mục lấy từ `categoryOptions`.
  - Lượt AI:
    - `granted.value = 0` → thẻ "Tỉ lệ sử dụng" hiện "—";
    - nguồn `EventReward` hiện "Thưởng sự kiện".

- [ ] **Step 2: Chạy test, phải thất bại.**

  Run: `npx vitest run tests/unit/staff/adminStatisticsTabs.test.tsx`

  Expected: FAIL.

- [ ] **Step 3: Viết code.**
- [ ] **Step 4: Chạy lại test ở Step 2, cùng với test của Task 3.** Expected: PASS.

---

### Task 5: Tab Nhà sáng tạo

**Việc này làm gì (nói dễ hiểu):**
Tab hiện số liệu Creator và bảng từng Creator. Có thể lọc theo cấp và trạng thái, tìm theo tên (gõ xong 300 ms mới tìm), bấm tiêu đề cột để sắp xếp và chuyển trang. Đổi bộ lọc hay ô tìm thì quay về trang 1.

**Cần thêm / còn thiếu:**
- Đã có: `CreatorStatsTable` trong `AdminCreatorsStatsTab.tsx`. Báo cáo đã lưu cũng dùng component này.
- Cần thêm:
  - chuyển `CreatorStatsTable` sang `admin-statistics/CreatorStatsTable.tsx`;
  - thêm props tuỳ chọn cho sắp xếp, giữ nguyên cách hiển thị khi không truyền;
  - `CreatorsStatsTab.tsx` có phân trang.
- Còn thiếu / ngoài phạm vi: xoá file cũ (Task 6).

**Files:**
- Create: `app/features/staff/admin-statistics/CreatorStatsTable.tsx` (chuyển từ `AdminCreatorsStatsTab.tsx`)
- Create: `app/features/staff/admin-statistics/CreatorsStatsTab.tsx`
- Modify: `app/features/staff/AdminCreatorsStatsTab.tsx` (import `CreatorStatsTable` từ chỗ mới để chưa gãy; Task 6 xoá file này)
- Modify: `app/features/staff/AdminReportDetailDialog.tsx` và `AdminSavedReportsTab.tsx`, nếu đang import `CreatorStatsTable`
- Modify: `app/features/staff/admin-statistics/AdminStatistics.tsx`
- Test: `tests/unit/staff/creatorsStatsTab.test.tsx`

**Interfaces:**
- Consumes: Task 3.
- Produces:
  ```ts
  export function CreatorStatsTable(props: { rows: AdminCreatorStatisticsRow[];
    sort?: { by: CreatorsStatsQuery['sortBy']; dir: 'Desc' | 'Asc'; onSort: (by: CreatorsStatsQuery['sortBy']) => void } }): JSX.Element;
  // bấm cùng cột → đảo chiều; cột khác → 'Desc'. Cột sắp xếp được: Truyện tạo trong kỳ, Lượt xem, Yêu thích, Đọc hợp lệ, Thu nhập dự kiến

  export type CreatorsFilters = Omit<CreatorsStatsQuery, keyof CommonStatsQuery>;
  export const DEFAULT_CREATORS_FILTERS: CreatorsFilters;  // [], [], '', 'ValidReads', 'Desc', 1, 20
  export function CreatorsStatsTab(props: { common: CommonStatsQuery | null; filters: CreatorsFilters; onFilters: (f: CreatorsFilters) => void }): JSX.Element;
  ```
  - Ô tìm chờ 300 ms rồi mới gọi `onFilters`.
  - Mọi thay đổi khác `pageIndex` đều đặt lại `pageIndex: 1`. Đổi bộ lọc chung ở `AdminStatistics` cũng đặt lại `pageIndex` của tab này về 1.
  - Thẻ "Nhà sáng tạo đang hoạt động" và "Yêu thích" có `info` "Số hiện tại, không tính theo kỳ".

- [ ] **Step 1: Viết test thất bại** `creatorsStatsTab.test.tsx` (dùng fake timers cho ô tìm).
  - Gõ "ech" → sau 300 ms gọi `creators` với `search: 'ech'`, `pageIndex: 1`.
  - Đang trang 3, chọn cấp "Đối tác" → gọi với `tiers: ['Partner']`, `pageIndex: 1`.
  - Bấm cột "Lượt xem" hai lần → lần 1 `sortBy: 'Views', sortDir: 'Desc'`, lần 2 `'Asc'`.
  - `CreatorStatsTable` không có `sort` → hiển thị như trước, tiêu đề cột không phải nút.

- [ ] **Step 2: Chạy test, phải thất bại.**

  Run: `npx vitest run tests/unit/staff/creatorsStatsTab.test.tsx`

  Expected: FAIL.

- [ ] **Step 3: Viết code.**
- [ ] **Step 4: Chạy lại test ở Step 2, cùng với `tests/unit/staff`.** Expected: PASS.

---

### Task 6: Gắn vào menu, làm gọn Tổng quan, tách Báo cáo đã lưu, xoá code cũ

**Việc này làm gì (nói dễ hiểu):**
Đưa trang Thống kê mới vào chỗ "Báo cáo nghiệp vụ" và thêm mục menu "Báo cáo đã lưu". Trang Tổng quan chỉ còn việc cần xử lý, giao dịch gần đây và nút "Xem thống kê", để mỗi con số chỉ ở một nơi. Sau đó xoá các tab thống kê cũ không còn dùng.

**Cần thêm / còn thiếu:**
- Đã có:
  - menu `StaffApp.tsx` (mục `business`, nhóm "Tài chính");
  - `PAGE_REQUIREMENTS` trong `staffPageAccess.ts`;
  - `AdminSavedReportsTab` (nhận `period` từ trang cũ);
  - `AdminOverview.tsx`.
- Cần thêm:
  - mục `saved-reports`;
  - trang Báo cáo đã lưu chạy độc lập, tự có `PeriodPicker` để chọn kỳ khi tổng hợp báo cáo;
  - nút "Xem thống kê";
  - 5 API trong `docs/core-api-coverage.json`.
- Cần xoá:
  - `AdminBusinessReport.tsx`, `AdminRevenueTab.tsx` (cùng CSS), `AdminAccountsTab.tsx`, `AdminCreatorsStatsTab.tsx`;
  - `tests/unit/staff/adminRevenueTab.test.tsx`;
  - `staffService.revenueStats` và `staffService.accountStats`, `creatorAdminService.creatorStats`, chỉ khi không còn chỗ nào dùng.
- Còn thiếu / ngoài phạm vi: trang thống kê của Moderator và Creator.

**Files:**
- Modify: `app/features/staff/StaffApp.tsx`
- Modify: `app/features/staff/staffPageAccess.ts`
- Modify: `app/features/staff/AdminOverview.tsx`
- Modify: `app/features/staff/AdminSavedReportsTab.tsx`
- Modify: `app/styles/features/staff/AdminDashboard.css` (bỏ style không còn dùng)
- Modify: `docs/core-api-coverage.json`
- Modify: `tests/unit/staff/adminSidebar.test.tsx`
- Delete: các file ở mục "Cần xoá" ở trên
- Test: `tests/unit/staff/adminOverview.test.tsx` (mới)

**Interfaces:**
- Consumes: `AdminStatistics` (Task 3).
- Produces:
  - `StaffApp`: mục `{ id: "business", label: "Thống kê", icon: ChartColumn, view: AdminStatistics }` và `{ id: "saved-reports", label: "Báo cáo đã lưu", icon: <icon lucide phù hợp, ví dụ FileArchive>, view: AdminSavedReports }`. Nhóm "Tài chính" có `items: ["business", "saved-reports", "payments", "plans", "quota"]`.
  - `staffPageAccess.ts`: `'saved-reports': ['report.business.view']`.
  - `export function AdminSavedReports(): JSX.Element`: `Page` có tiêu đề "Báo cáo đã lưu", có `PeriodPicker`, bên trong dùng lại nội dung `AdminSavedReportsTab`.
  - `AdminOverview`:
    - bỏ 3 `StatCard` theo kỳ, `RevenueChart`, dòng mô tả kỳ và pill kỳ;
    - không gọi `revenueStats`, `accountStats`, `creatorStats`;
    - giữ thẻ "Giao dịch cần xử lý", "Việc cần xử lý", "Giao dịch gần đây";
    - thêm nút `btn btn-s` "Xem thống kê" → `go("business")`, chỉ khi có quyền `report.business.view`.

- [ ] **Step 1: Viết test thất bại.**
  - `adminOverview.test.tsx`:
    - có quyền → có nút "Xem thống kê" và không gọi `staffService.revenueStats`, `accountStats`, `creatorAdminService.creatorStats`;
    - không có quyền `report.business.view` → không có nút.
  - Cập nhật `adminSidebar.test.tsx` theo menu mới: thấy "Thống kê" và "Báo cáo đã lưu" khi có quyền; ẩn cả hai khi không có quyền.

- [ ] **Step 2: Chạy test, phải thất bại.**

  Run: `npx vitest run tests/unit/staff/adminOverview.test.tsx tests/unit/staff/adminSidebar.test.tsx`

  Expected: FAIL.

- [ ] **Step 3: Viết code và xoá file cũ.**
  - Trước khi xoá một hàm service, tìm mọi chỗ dùng nó trong `app/` và `tests/`. Còn chỗ dùng thì giữ lại và báo.
  - Không sửa kỳ vọng của test cũ khác. Nếu test cũ hỏng thì dừng và báo.

- [ ] **Step 4: Chạy toàn bộ kiểm tra.**

  Run: `npm test` rồi `npm run build` rồi `npx eslint app tests`

  Expected: mọi test PASS, build thành công, không có lỗi lint mới.
