# Thống kê Admin v2 (bản trình bày bảo vệ) — Kế hoạch triển khai Frontend

> **For agentic workers:** Người triển khai là Codex (`codex exec`), mỗi lần một Task, theo `D:\University\Term9\SEP490\CLAUDE.md`. Claude review diff và tự chạy test sau mỗi Task. Steps dùng checkbox (`- [ ]`). Không commit. **Chỉ bắt đầu khi plan Backend `AI_Storytelling_Backend/docs/superpowers/plans/2026-12-02-admin-statistics-v2.md` đã xong Task 6**, vì kiểu dữ liệu theo DTO thật.

**Goal:** Làm lại trang Thống kê theo bố cục "kim tự tháp ngược" cho buổi bảo vệ: 5 tab (Toàn cảnh, Bé học tập, AI & an toàn, Doanh thu, Nhà sáng tạo), mỗi tab 4 thẻ số chính có ▲▼ và sparkline, biểu đồ chồng kỳ trước, phễu / thanh ngang, bộ lọc gom một hàng, kỳ "Toàn thời gian", trạng thái trống.

**Architecture:**
- Giữ `AdminStatistics.tsx` (state bộ lọc), `useAdminStats`, `SeriesChart` + `chartLayout`, `StatsFilterBar`, `statPeriods`.
- Component mới trong `app/components/stats/`: `KpiCard`, `Sparkline`, `FunnelChart`, `RankedBars`, `AttentionList`, `StatsEmpty`. Logic tính toán là hàm thuần export cạnh component để test trong môi trường Node.
- Tab mới `OverviewStatsTab`, `LearningStatsTab`, `AiSafetyStatsTab`; làm lại `RevenueStatsTab`, `CreatorsStatsTab`; xoá `UsersStatsTab`, `ContentStatsTab`, `CreditsStatsTab`.
- "Cần xử lý" dùng `useAdminTodo` có sẵn.

**Tech Stack:** Next.js (App Router, một route), React, TypeScript, lucide-react, animejs qua `lib/motion.ts`, Vitest (Node, mock React "hook host").

**Spec:**
- `docs/superpowers/specs/2026-12-02-admin-statistics-v2-ui-design.md`
- Hợp đồng API: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-02-admin-statistics-v2-design.md`

## Global Constraints

- **`AGENTS.md`:** import `@/app/...` khi ra ngoài thư mục, `./` cùng thư mục, không `../`; không mock/seed/fallback trong `app/`; màu chỉ bằng token trong `styles/tokens.css` (tông nhạt bằng `color-mix`); cỡ chữ chỉ `--fs-xs|sm|md|lg|xl|2xl`; CSS ở `app/styles/...`; chữ hiển thị tiếng Việt; icon `lucide-react`; hiệu ứng qua `lib/motion.ts`, tôn trọng `prefersReducedMotion()`, dọn trong cleanup.
- **Hook trong component được test bằng mock "hook host":** chỉ `useState`, `useEffect`, `useEffectEvent`, `useId` (không `useCallback`, `useMemo`, `useRef` mới trong component đã có test dùng mock đó — callback ref dùng `useState` setter như `SeriesChart` v1).
- **Mọi request thống kê gửi `compare=true`.** Mỗi lần đổi bộ lọc đúng 1 request cho tab đang mở.
- **Định dạng:** tiền `money`/`shortMoney`, % 1 chữ số thập phân dấu phẩy (`pct`), số `count` (`statFormat.ts`).
- **Không phá lỗi đã sửa ở v1:** biểu đồ không cuộn ngang, tooltip nằm trong khung, preset đang chọn dùng `btn btn-p`, `.seg` không xuống dòng, thay đổi 0 hiện "0,0 %" xám.
- Kiểm cả theme sáng/tối; 375px không cuộn ngang toàn trang.

## Review Focus

1. **`previousSeries` lệch 1 điểm** (kỳ tuần/tháng): `chartLayout` và `Sparkline` ghép theo thứ tự, bỏ điểm thừa, không ném lỗi, không vẽ điểm `undefined`. Test ở Task 3 và Task 2.
2. **Pill "Mới" vs "—" vs "0,0 %"**: `Previous = 0, Value > 0` → "Mới"; `Previous = 0, Value = 0` → "—"; `ChangePercent = 0` → "0,0 %". Test ở Task 2.
3. **Preset "Toàn thời gian" khi `dataStartDate` cách hôm nay > 730 ngày** → `from = today − 730`; khi `meta` lỗi → nút bị vô hiệu, các preset khác vẫn chạy. Test ở Task 1 và Task 4.
4. **Đổi tab giữ bộ lọc chung, không giữ bộ lọc riêng của tab khác; đổi nhanh hai lần không hiện số của request cũ.** Test ở Task 5.
5. **Tab có mọi số chính bằng 0** → `StatsEmpty` thay KPI + biểu đồ, khối "Cần xử lý" (Toàn cảnh) vẫn hiện; nút "Xem toàn thời gian" chuyển preset và gọi lại API. Test ở Task 5.

---

### Task 1: Kiểu dữ liệu, service, kỳ "Toàn thời gian" và manifest API

**Việc này làm gì (nói dễ hiểu):**
Cập nhật phần "đường ống dữ liệu" của trang cho khớp API mới: thêm cách gọi các tab mới và API mốc dữ liệu, bỏ các API đã xoá, luôn xin số của kỳ trước. Thêm lựa chọn kỳ "Toàn thời gian" và đổi kỳ mặc định thành 30 ngày gần nhất.

**Cần thêm / còn thiếu:**
- Đã có: `app/types/adminStatistics.ts`, `adminStatisticsService`, `statPeriods.ts`, `docs/core-api-coverage.json`.
- Cần thêm: kiểu và hàm gọi `overview`, `learning`, `ai-safety`, `meta`; `previousSeries`; preset `all`; nhãn kỳ trước; cập nhật manifest.
- Còn thiếu / ngoài phạm vi: giao diện dùng các thứ này ở Task 2–6.

**Files:**
- Modify: `app/types/adminStatistics.ts`, `app/services/adminStatisticsService.ts`, `app/lib/statPeriods.ts`, `docs/core-api-coverage.json`
- Test: `tests/unit/services/adminStatisticsService.test.ts`, `tests/unit/lib/statPeriods.test.ts`

**Interfaces:**
- Produces:
  - Kiểu: `StatFunnelStep { key; label; value }`, `StatsMeta { dataStartDate: string; today: string }`, base thêm `previousSeries: StatSeriesPoint[] | null`; `OverviewStats` (`funnel`), `LearningStats` (`byAgeBand`, `byFeeling`, `quizScoreBands`, `topStories`), `AiSafetyStats` (`pipeline`, `byReportReason`, `byReviewOutcome`, `byAgeBand`); `RevenueStats`, `CreatorsStats` theo spec backend 5.4/5.5; query `LearningStatsQuery { ageBands?, storySources? }`, `AiSafetyStatsQuery { scopes? }`, `RevenueStatsQuery` chỉ `planIds?`, `planTypes?`.
  - Service: `getOverview(q)`, `getLearning(q)`, `getAiSafety(q)`, `getRevenue(q)`, `getCreators(q)`, `getMeta()`; xoá `getUsers`, `getContent`, `getCredits`. Mọi hàm tab gửi `compare=true` bất kể tham số.
  - `statPeriods`: `StatPreset` thêm `'all'`; `allTimeRange(meta: StatsMeta): StatRange`; `DEFAULT_PRESET = 'last30'`; `previousLabel(previous: { from: string; to: string }): string` → `"kỳ liền trước (16/11–30/11)"`, riêng `last7` → `"7 ngày trước đó"`, `last30` → `"30 ngày trước đó"` (hàm nhận thêm tham số `preset`).
  - `STAT_PRESET_LABEL.all = 'Toàn thời gian'`.

- [ ] **Step 1: Viết test fail:**
  - service: `everyTabCall_sendsCompareTrue`; `routes` (`/AdminStatistics/overview|learning|ai-safety|revenue|creators|meta`); mảng thành tham số lặp.
  - statPeriods: `allTimeRange_clampsTo730Days` (`dataStartDate = 2024-01-01`, `today = 2026-12-02` → `from = 2024-12-02`); `allTimeRange_usesDataStart` (`2026-06-03` → `from = 2026-06-03`); `defaultPreset_isLast30`; `previousLabel` cho `last7`, `last30`, `thisMonth` (`{from:'2026-11-16',to:'2026-11-30'}` → `"kỳ liền trước (16/11–30/11)"`).
- [ ] **Step 2: Chạy, thấy fail:** `npx vitest run tests/unit/services/adminStatisticsService.test.ts tests/unit/lib/statPeriods.test.ts`.
- [ ] **Step 3: Cài đặt.** Manifest: thêm 4 route mới, bỏ `users`/`content`/`credits`, giữ nguyên dòng khác. Giữ tạm `getUsers`/`getContent`/`getCredits` và kiểu của chúng, đánh dấu `/** @deprecated xoá ở Task 6 */`, để các tab cũ vẫn build tới Task 6.
- [ ] **Step 4: Chạy lại** → PASS; `npx tsc --noEmit -p .` → 0 lỗi; `npx vitest run tests` → chỉ được phép fail `coreCompletion` nếu backend chưa có route (ghi rõ trong báo cáo).

---

### Task 2: `KpiCard` và `Sparkline`

**Việc này làm gì (nói dễ hiểu):**
Tạo thẻ số chính mới: số to, mũi tên tăng/giảm có màu, dòng "so với kỳ nào", và một đường xu hướng nhỏ ở đáy thẻ. Thẻ đầu hàng nổi bật hơn. Với chỉ số mà giảm mới là tốt (thời gian duyệt, số bị chặn) thì màu đảo lại.

**Cần thêm / còn thiếu:**
- Đã có: `StatCard` (giữ cho trang khác), `statFormat`, `useRiseIn`.
- Cần thêm: `KpiCard`, `Sparkline`, CSS, test.
- Còn thiếu / ngoài phạm vi: số đếm lên khi xuất hiện dùng animejs trong `KpiCard`, không test chuyển động.

**Files:**
- Create: `app/components/stats/KpiCard.tsx`, `app/components/stats/Sparkline.tsx`, `app/styles/components/stats/KpiCard.css`, `app/styles/components/stats/Sparkline.css`
- Test: `tests/unit/components/kpiCard.test.tsx`, `tests/unit/components/sparkline.test.tsx`

**Interfaces:**
- Produces:
  - `export function changeState(metric: { value: number; previous: number | null; changePercent: number | null }): { kind: 'up' | 'down' | 'flat' | 'new' | 'none'; text: string }`
  - `KpiCard({ label, metric, format, previousLabel, series?, previousSeries?, hero?, invert?, sub?, unit? })` — `series`/`previousSeries`: `number[]`.
  - `export function sparkPath(values: number[], width: number, height: number): string` (rỗng khi < 2 điểm); `Sparkline({ values, previous?, label })`.
  - `aria-label` thẻ: `"{label} {giá trị đọc được}, {tăng|giảm|không đổi|mới} {x}% so với {previousLabel}"`.

- [ ] **Step 1: Viết test fail:**
  - `changeState`: up `{v:128,p:100,c:28}` → `{kind:'up', text:'28,0 %'}`; down; flat `c:0` → `'0,0 %'`; new `{v:5,p:0,c:null}` → `{kind:'new', text:'Mới'}`; none `{v:0,p:0,c:null}` → `'—'`.
  - `KpiCard`: `invert` đổi class màu (`is-good`/`is-bad`) nhưng giữ mũi tên; `hero` có class `kpi-card--hero`; không có `series` → không render `Sparkline`, thẻ vẫn có khối giữ chỗ cùng chiều cao; `aria-label` đúng câu.
  - `sparkPath`: 1 điểm → `''`; 3 điểm `[0,5,10]` trong 100×36 → bắt đầu `M 0 36` và kết thúc ở `x = 100`; mọi giá trị bằng nhau → đường ngang giữa.
  - `Sparkline`: có `previous` dài hơn 1 điểm → nét kỳ trước chỉ dùng `values.length` điểm đầu.
- [ ] **Step 2: Chạy, thấy fail:** `npx vitest run tests/unit/components/kpiCard.test.tsx tests/unit/components/sparkline.test.tsx`.
- [ ] **Step 3: Cài đặt** theo spec UI mục 4 (thẻ KPI). Màu: tăng `--ok-ink`, giảm `--danger`, flat `--muted`, mới `--primary`; hero nền `color-mix(in srgb, var(--primary) 10%, var(--surface))`, viền `--primary`; sparkline nét `--primary`, kỳ trước `--faint`.
- [ ] **Step 4: Chạy lại** → PASS; `npx eslint app/components/stats tests/unit/components`.

---

### Task 3: `SeriesChart` chồng kỳ trước, `FunnelChart`, `RankedBars`

**Việc này làm gì (nói dễ hiểu):**
Biểu đồ chính vẽ thêm đường nét đứt của kỳ trước để thấy ngay đang tăng hay giảm, tooltip ghi cả hai số. Thêm biểu đồ phễu (ví dụ hành trình phụ huynh, quy trình duyệt truyện AI) và danh sách thanh ngang dùng cho mọi phân bổ, thay cặp biểu đồ tròn + bảng bị trùng.

**Cần thêm / còn thiếu:**
- Đã có: `SeriesChart`, `chartLayout` (hàm thuần), `useGrowBars`.
- Cần thêm: prop `previous`, chú giải, tooltip hai giá trị; `FunnelChart` + `funnelRows`; `RankedBars` + `rankRows`.
- Còn thiếu / ngoài phạm vi: nhóm nút đổi chỉ số nằm ở `StatsSeriesSection` (Task 5).

**Files:**
- Modify: `app/components/stats/SeriesChart.tsx`, `app/styles/components/stats/SeriesChart.css`
- Create: `app/components/stats/FunnelChart.tsx`, `app/components/stats/RankedBars.tsx`, CSS tương ứng trong `app/styles/components/stats/`
- Test: `tests/unit/components/seriesChart.test.tsx` (thêm ca), `tests/unit/components/funnelChart.test.tsx`, `tests/unit/components/rankedBars.test.tsx`

**Interfaces:**
- Produces:
  - `SeriesChart({ points, previous?, groupBy, format, kind, label })`; `chartLayout(width, points, groupBy, format, activeKey, previous?)` trả thêm `previousLine: string | null` và tooltip dạng `"01/11 – 07/11: 128k · kỳ trước 96k"` khi có `previous`.
  - `export function funnelRows(steps: StatFunnelStep[]): { key; label; value; ofFirst: string; stepRate: string | null; widthPct: number }[]` — `ofFirst`/`stepRate` là chuỗi % ("50,0 %") hoặc `"—"`; bước đầu `stepRate = null`.
  - `FunnelChart({ steps, title })`.
  - `export function rankRows(rows: StatBreakdownRow[], max = 8): { key; label; value; sharePct: number }[]` — sắp giảm dần, phần thừa gộp `{ key: 'other', label: 'Khác' }`, `sharePct` theo tổng giá trị (0 khi tổng 0).
  - `RankedBars({ rows, format, max?, title?, labelOf?(key, label) })` — mọi giá trị 0 → dòng "Chưa có dữ liệu".

- [ ] **Step 1: Viết test fail:**
  - `chartLayout_previousShorterOrLonger_byOne_noThrow` — `previous` 4 điểm cho `points` 5 điểm và 6 điểm cho 5 điểm; `previousLine` chỉ dùng tối đa `points.length` điểm.
  - `chartLayout_tooltipHasPrevious`.
  - `chartLayout_noPrevious_unchanged` — kết quả bằng v1 (các test v1 giữ nguyên, không sửa).
  - `funnelRows`: `[100, 60, 30]` → `ofFirst ['100,0 %','60,0 %','30,0 %']`, `stepRate [null,'60,0 %','50,0 %']`; bước đầu 0 → mọi `widthPct = 0`, `ofFirst` và `stepRate` = `'—'`; bước giữa 0 → bước sau `stepRate = '—'`.
  - `rankRows`: 10 dòng, `max = 8` → 8 dòng, dòng cuối `'Khác'` cộng 3 dòng nhỏ nhất; tổng 0 → mọi `sharePct = 0`.
  - `RankedBars_allZero_showsEmpty`.
- [ ] **Step 2: Chạy, thấy fail.**
- [ ] **Step 3: Cài đặt.** Nét kỳ trước: `stroke: var(--faint)`, `stroke-dasharray`, không tô nền. Chú giải "━ Kỳ này ┄ Kỳ trước" chỉ hiện khi có `previous`. `FunnelChart`/`RankedBars` dùng `useGrowBars`.
- [ ] **Step 4: Chạy lại** → PASS (kể cả mọi test `seriesChart` cũ).

---

### Task 4: Hàng bộ lọc một hàng, `AttentionList`, `StatsEmpty`

**Việc này làm gì (nói dễ hiểu):**
Gom bộ lọc về một hàng: các kỳ có sẵn (thêm "Toàn thời gian"), chọn xem theo ngày/tuần/tháng, và một nút "Lọc" mở bảng nhỏ chứa bộ lọc riêng của tab. Bỏ ô bật/tắt so sánh (luôn so sánh). Tạo khối "Cần xử lý" lấy đúng số của trang Tổng quan, và khối trạng thái trống có chú ếch khi kỳ không có dữ liệu.

**Cần thêm / còn thiếu:**
- Đã có: `StatsFilterBar` (3 hàng), `useAdminTodo`/`AdminTodo` trong `app/features/staff/adminTodo.ts`, `Frog`, `staffPageAccess`.
- Cần thêm: bố cục một hàng, `<select>` "Xem theo", popover Lọc (slot `filters` + đếm `activeFilterCount` + nút "Xoá lọc"), preset `all` (vô hiệu khi chưa có `meta`, `title="Chưa lấy được mốc dữ liệu"`), bỏ checkbox so sánh; `AttentionList`; `StatsEmpty`.
- Còn thiếu / ngoài phạm vi: gọi `getMeta` ở `AdminStatistics.tsx` (Task 5).

**Files:**
- Modify: `app/components/stats/StatsFilterBar.tsx`, `app/styles/components/stats/StatsFilterBar.css`
- Create: `app/components/stats/AttentionList.tsx`, `app/components/stats/StatsEmpty.tsx`, CSS tương ứng
- Test: `tests/unit/components/statsFilterBar.test.tsx` (sửa ca so sánh), `tests/unit/components/attentionList.test.tsx`, `tests/unit/components/statsEmpty.test.tsx`

**Interfaces:**
- Consumes: `statPeriods` (Task 1), `AdminTodo`.
- Produces:
  - `StatsFilterValue = { range: StatRange; groupBy: StatGroupBy | 'auto' }` (bỏ `compare`).
  - `StatsFilterBar({ value, onChange, meta: StatsMeta | null, filters?: ReactNode, activeFilterCount?: number, onClearFilters?: () => void })` — không có `filters` → ẩn nút Lọc.
  - `export function attentionRows(todo: AdminTodo | null): { key: keyof AdminTodo; label: string; count: number; page: string }[]` — thứ tự và trang theo spec UI mục 4; bỏ dòng `null`.
  - `AttentionList({ todo, go, canOpen: (page: string) => boolean })`.
  - `StatsEmpty({ onShowAll?: () => void })` — không có `onShowAll` → ẩn nút.

- [ ] **Step 1: Sửa / viết test fail:**
  - FilterBar: `singleRow_noCompareCheckbox`; `filterButton_showsCount` ("Lọc (2)"); `filterButton_hiddenWithoutFilters`; `allPreset_disabledWithoutMeta`; `allPreset_click_setsAllTimeRange`; preset đang chọn có `btn-p` (ca v1 giữ). Ca v1 về checkbox so sánh: **xoá** (spec bỏ tính năng) — ghi rõ trong báo cáo.
  - `attentionRows`: `{pendingApplications:2, mismatchedPayments:0, openReconciliations:null, payoutsDue:1, pendingInvites:0}` → 4 dòng (bỏ `null`), thứ tự `pendingApplications, mismatchedPayments, payoutsDue, pendingInvites`, trang `creators, payments, creators, staff`.
  - `AttentionList`: dòng > 0 và `canOpen` → click gọi `go('creators')`; dòng 0 không bấm được; mọi dòng 0 → "Không có việc cần xử lý"; `todo = null` → không lỗi, không hiện dòng nào ngoài trạng thái tải.
  - `StatsEmpty`: có nút khi có `onShowAll`, click gọi hàm.
- [ ] **Step 2: Chạy, thấy fail.**
- [ ] **Step 3: Cài đặt.** Popover nằm trọn màn hình ở 375px (`max-width: calc(100vw - 32px)`), đóng khi bấm ngoài hoặc Esc. Nhãn preset cuộn ngang bên trong hàng (`overflow-x: auto`), trang không cuộn ngang.
- [ ] **Step 4: Chạy lại** → PASS; `npx tsc --noEmit -p .` (component đang truyền `compare` sẽ lỗi type → sửa nơi gọi trong `AdminStatistics.tsx`/`useAdminStats.ts` tối thiểu để hết lỗi; gửi `compare=true` đã nằm ở service).

---

### Task 5: Khung trang và ba tab mới (Toàn cảnh, Bé học tập, AI & an toàn)

**Việc này làm gì (nói dễ hiểu):**
Lắp các mảnh lại thành trang: thanh tab mới, gọi API mốc dữ liệu một lần, và ba tab mới theo đúng bố cục spec — hàng 4 thẻ số, biểu đồ chính có nút đổi chỉ số, khối phễu / thanh ngang bên cạnh, các khối chi tiết bên dưới.

**Cần thêm / còn thiếu:**
- Đã có: `AdminStatistics.tsx`, `useAdminStats`, `StatsSeriesSection`, `StatsMultiSelect`, `statLabels.ts`.
- Cần thêm: thứ tự tab `overview, learning, aiSafety, revenue, creators` (mặc định `overview`); `getMeta` khi mở trang; `StatsSeriesSection` nhận `previousSeries` và danh sách chỉ số `.seg`; nhãn mới trong `statLabels.ts`; ba tab mới; xử lý lỗi tab ("Thử lại"); làm mờ 50% khi đang tải lại.
- Còn thiếu / ngoài phạm vi: Doanh thu / Nhà sáng tạo ở Task 6.

**Files:**
- Modify: `app/features/staff/admin-statistics/AdminStatistics.tsx`, `StatsSeriesSection.tsx`, `statLabels.ts`, `useAdminStats.ts`, `app/styles/features/staff/admin-statistics/AdminStatistics.css`
- Create: `app/features/staff/admin-statistics/OverviewStatsTab.tsx`, `LearningStatsTab.tsx`, `AiSafetyStatsTab.tsx`
- Test: `tests/unit/staff/adminStatistics.test.tsx` (sửa), `tests/unit/staff/overviewStatsTab.test.tsx`, `tests/unit/staff/learningStatsTab.test.tsx`, `tests/unit/staff/aiSafetyStatsTab.test.tsx`

**Interfaces:**
- Consumes: Task 1–4.
- Produces:
  - Nhãn (`statLabels.ts`): `SUMMARY_LABEL` thêm đúng các nhãn ở spec UI mục 5; `AGE_BAND_CHIP(label) = \`${label} tuổi\``; `FEELING_LABEL` lấy theo màn phản hồi đọc hiện có (tìm `VeryLike` trong `app/`); `QUIZ_BAND_LABEL = { '0-49': 'Dưới 50%', '50-69': '50–69%', '70-89': '70–89%', '90-100': 'Từ 90%' }`; `REPORT_REASON_LABEL`, `REVIEW_OUTCOME_LABEL` (tiếng Việt cho 6 lý do và các `ModerationItemStatus`); `INVERT_KEYS = new Set(['avgReviewHours','guardrailBlocked','contentReports'])`.
  - `export function isAllZero(summary: Record<string, StatMetric>, keys: string[]): boolean`.
  - Mỗi tab nhận `{ filter: StatsFilterValue; meta; go; onShowAll }`.

- [ ] **Step 1: Viết test fail:**
  - Trang: tab mặc định `overview`; thứ tự 5 tab đúng nhãn; gọi `getMeta` đúng 1 lần; đổi tab giữ `range`/`groupBy`; meta lỗi → preset all vô hiệu, tab vẫn tải.
  - Mỗi tab: gọi đúng 1 API mỗi lần đổi bộ lọc; render đúng 4 thẻ theo thứ tự spec, thẻ đầu `hero`; dòng phụ (`"trên 12 bé"`, `"trên 140 truyện AI tạo ra"`); khối phụ đúng (`FunnelChart` "Hành trình phụ huynh mới" / `RankedBars` "Điểm quiz mỗi lượt đọc" / `FunnelChart` pipeline); mọi số chính 0 → `StatsEmpty`; Toàn cảnh vẫn có `AttentionList` khi trống; lỗi API → thông báo + "Thử lại" gọi lại.
  - `isAllZero`.
  - Đổi bộ lọc hai lần liên tiếp, request đầu trả sau → không hiện số của request đầu (giữ hành vi huỷ của `useAdminStats` v1).
- [ ] **Step 2: Chạy, thấy fail:** `npx vitest run tests/unit/staff`.
- [ ] **Step 3: Cài đặt** theo spec UI mục 4 (lưới 12 cột, điểm gãy 1100/768/375) và mục 5.1–5.3.
- [ ] **Step 4: Chạy lại** → PASS.

---

### Task 6: Làm lại Doanh thu, Nhà sáng tạo; xoá tab cũ; kiểm tra toàn bộ

**Việc này làm gì (nói dễ hiểu):**
Chuyển hai tab còn lại sang khung mới: Doanh thu còn 4 số kinh doanh và thanh ngang theo loại gói / gói (bỏ biểu đồ tròn và bảng trùng); Nhà sáng tạo có thêm lượt AI và giữ bảng xếp hạng. Xoá ba tab không còn dùng và mọi thứ chỉ chúng dùng.

**Cần thêm / còn thiếu:**
- Đã có: `RevenueStatsTab`, `CreatorsStatsTab`, `CreatorStatsTable` (giữ nguyên, `AdminReportDetailDialog` đang dùng), `StatsBreakdown`.
- Cần thêm: hai tab theo spec UI 5.4/5.5; xoá `UsersStatsTab`, `ContentStatsTab`, `CreditsStatsTab` cùng test; xoá hàm service `@deprecated`; xoá nhãn/kiểu không còn ai dùng; `StatsBreakdown` xoá nếu không còn nơi dùng.
- Còn thiếu / ngoài phạm vi: `RevenueByPlanDonut` giữ lại (trang khác có thể dùng) — kiểm bằng grep, không còn ai dùng thì giữ nguyên, không xoá.

**Files:**
- Modify: `app/features/staff/admin-statistics/RevenueStatsTab.tsx`, `CreatorsStatsTab.tsx`, `statLabels.ts`, `app/services/adminStatisticsService.ts`, `app/types/adminStatistics.ts`, `AdminStatistics.css`
- Delete: `app/features/staff/admin-statistics/UsersStatsTab.tsx`, `ContentStatsTab.tsx`, `CreditsStatsTab.tsx`, (có điều kiện) `StatsBreakdown.tsx`; test của chúng trong `tests/unit/staff/adminStatisticsTabs.test.tsx` (chỉ phần của 3 tab)
- Test: `tests/unit/staff/revenueStatsTab.test.tsx`, `tests/unit/staff/creatorsStatsTab.test.tsx` (sửa), `tests/unit/services/adminStatisticsService.test.ts` (ca "không còn hàm cũ")

**Interfaces:**
- Consumes: Task 1–5.

- [ ] **Step 1: Sửa / viết test fail:**
  - Doanh thu: 4 thẻ `revenue`(hero), `buyingParents`, `averageOrderValue`, `repeatRate`; không còn donut, bảng trùng, thẻ số vận hành; popover Lọc có Gói + Loại gói; khối "Quỹ nhà sáng tạo" hiện `creatorFund`.
  - Nhà sáng tạo: 4 thẻ `validReads`(hero, dòng phụ "{n} nhà sáng tạo · {m} đối tác"), `publishedStories`, `creatorFund`, `aiCreditsUsed`; `publishedStories`/`creatorFund` không có sparkline; ô tìm kiếm/sắp xếp/phân trang nằm trên bảng; bộ lọc `tiers`/`statuses` trong popover.
  - Service: `getUsers`, `getContent`, `getCredits` không còn.
- [ ] **Step 2: Chạy, thấy fail.**
- [ ] **Step 3: Cài đặt và xoá** theo mục Files.
- [ ] **Step 4: Chạy toàn bộ trong `src/`:**
  - `npx vitest run tests` → PASS (kể cả `coreCompletion`)
  - `npx tsc --noEmit -p .` → 0 lỗi
  - `npx eslint app/components/stats app/features/staff/admin-statistics tests/unit` → 0 lỗi
  - `npm run build` → thành công

---

## Sau khi xong (Claude)

- Kiểm trên trình duyệt theo spec UI mục 10: DB local có seed gốc + demo (backend Task 8), đăng nhập admin_demo, 5 tab ở kỳ 30 ngày và Toàn thời gian, 1366/768/375px, theme sáng/tối, không lỗi console, mỗi lần đổi bộ lọc 1 request, "Lượt đọc hoàn thành" Toàn cảnh = Bé học tập.
- Chụp màn hình từng tab gửi người dùng duyệt trước buổi bảo vệ.
- Báo cáo theo mẫu Created / Modified / Deleted / Tests / Notes.

## Quyết định khi triển khai

- **Task 1:** giữ tạm hàm/kiểu cũ (`@deprecated`) tới Task 6 để tab cũ vẫn build.
- **Task 2:** số đếm lên dùng `requestAnimationFrame` (lib/motion.ts chưa có hook đếm số; task không được sửa file đó), vẫn tôn trọng `prefersReducedMotion()` và dọn trong cleanup.
- **Task 3:** `RankedBars`/`FunnelChart` dùng `useGrowBars` (animate chiều cao) nên thanh ngang dựng bằng thanh đứng xoay −90°.
- **Task 4:** popover "Lọc" dùng Popover API của trình duyệt (`popover="auto"`) để có light-dismiss và Esc. Xoá ca test v1 "bật so sánh" (spec bỏ ô so sánh).
- **Task 5 (kiểm trên trình duyệt):** tooltip bucket 1 ngày chỉ hiện một ngày; phễu ẩn "chuyển tiếp" khi tỉ lệ > 100% (bước sau không bắt buộc là tập con); `RankedBars` thêm `sort` (nhóm điểm quiz giữ thứ tự); top truyện `max={10}`; `FEELING_LABEL.None = 'Không chọn'`; chip độ tuổi kèm số; dưới 768px preset chiếm cả hàng, thanh tab cuộn ngang; dưới 480px số KPI `--fs-xl` không xuống dòng, ẩn sparkline. Xoá 7 ca test chỉ kiểm 3 tab đã bỏ.
- **Task 6:** `money` làm tròn về đồng (backend trả `averageOrderValue` thập phân). `npm run build` không chạy được trong sandbox của Codex (không có mạng tải Google Fonts) — Claude chạy ngoài sandbox.
