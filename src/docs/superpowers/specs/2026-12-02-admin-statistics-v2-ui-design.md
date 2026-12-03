# Thống kê Admin v2 (bản trình bày bảo vệ): thiết kế giao diện

Ngày: 02/12/2026. Thay phần giao diện tab của `2026-12-01-admin-statistics-ui-design.md`.
Spec backend đi kèm: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-02-admin-statistics-v2-design.md`. Mọi tên khoá, route và kiểu dữ liệu lấy theo spec đó.

## 1. Lý do

Trang Thống kê v1 trên prod trông xấu và khó trình bày. Các lỗi quan sát được (localhost, admin_demo, tab Doanh thu, kỳ "Năm nay"):

- 10 thẻ KPI to bằng nhau, dùng chung một kiểu icon, không có thẻ nào nổi bật.
- Ô "So với kỳ trước" mặc định tắt, nên thẻ chỉ hiện số trơn.
- Bộ lọc nằm rải trên 3 hàng: kỳ ở trên, tab ở giữa, bộ lọc gói ở dưới.
- Dữ liệu thưa nên biểu đồ chỉ còn một đỉnh nhọn. Biểu đồ tròn và bảng "Doanh thu theo gói" hiện cùng một số.
- Thẻ chiếm nhiều chỗ, còn tiêu đề mục và nhãn lại rất nhỏ.

Trang dùng để **trình bày khi bảo vệ đồ án trên prod**. Người xem là hội đồng: họ nhìn trên máy chiếu và chỉ có vài giây cho mỗi màn.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**

- Bố cục "kim tự tháp ngược": số chính, rồi biểu đồ chính, rồi chi tiết. Nhìn 5 giây là biết tab đang nói gì.
- 5 tab: Toàn cảnh, Bé học tập, AI & an toàn, Doanh thu, Nhà sáng tạo.
- Mỗi thẻ số chính có ▲▼ % so với kỳ trước, nhãn kỳ so sánh và sparkline.
- Biểu đồ chính vẽ kỳ trước (nét đứt, nhạt) chồng lên kỳ này.
- Bộ lọc gom vào một hàng. Có kỳ "Toàn thời gian" và trạng thái trống dễ chịu.
- Đọc rõ trên máy chiếu: số chính dùng `--fs-2xl`, nhãn tối thiểu `--fs-sm`.

**Không làm**

- Không thêm thư viện biểu đồ. Tiếp tục tự vẽ bằng SVG và animejs.
- Không đổi trang Tổng quan (`AdminOverview`) và Báo cáo đã lưu.
- Không thêm mock hay dữ liệu giả vào `app/`. Dữ liệu demo nằm ở DB (spec backend, mục 6).

**Phản mục tiêu**

- Hai thẻ hoặc hai tab hiện hai số khác nhau cho cùng một khái niệm.
- Biểu đồ tràn khung, phải cuộn ngang, hoặc tooltip bị cắt (lỗi đã sửa ở v1, không được tái phát).
- Trang trống mà không giải thích vì sao, hoặc trông như hỏng khi kỳ không có dữ liệu.
- Màu hoặc cỡ chữ ghi cứng, sai quy tắc `AGENTS.md`.

## 3. Phương án đã chọn

Hướng A, xem bảng ở spec backend mục 3. Giao diện dùng lại `SeriesChart`, `chartLayout`, `StatsFilterBar`, `statPeriods` và `useAdminStats`, có sửa. Các component mới đặt trong `app/components/stats/`.

## 4. Khung chung của mọi tab

```
┌ Hàng bộ lọc ─────────────────────────────────────────────────────────┐
│ [7 ngày][30 ngày][Tháng này][Quý này][Năm nay][Toàn thời gian][Tùy chọn]  Xem theo [Tự động ▾]  [Lọc (2) ▾] │
└──────────────────────────────────────────────────────────────────────┘
[ Toàn cảnh | Bé học tập | AI & an toàn | Doanh thu | Nhà sáng tạo ]     ← thanh tab

┌ KPI chính (nổi bật) ┐┌ KPI ┐┌ KPI ┐┌ KPI ┐                              ← hàng số chính
│ 128.000 đ  ▲ 12,3 % ││     ││     ││     │
│ so với 30 ngày trước ││     ││     ││     │
│ ▁▂▁▃▅▆ sparkline     ││     ││     ││     │
└──────────────────────┘└─────┘└─────┘└─────┘
┌ Biểu đồ chính (8/12 cột) ─────────────┐┌ Khối phụ (4/12 cột) ┐
│ ━ Kỳ này  ┄ Kỳ trước    [chỉ số ▾]    ││ phễu / thanh ngang   │
└───────────────────────────────────────┘└──────────────────────┘
┌ Chi tiết 1 (6/12) ┐┌ Chi tiết 2 (6/12) ┐                          ← hàng chi tiết
```

**Bố cục**

- Lưới 12 cột, khoảng cách 16px.
- Dưới 1100px: khối phụ xuống dưới biểu đồ chính.
- Dưới 768px:
  - hàng KPI thành 2 cột;
  - mọi khối chiếm cả hàng;
  - nhãn preset kỳ cuộn ngang **bên trong** hàng bộ lọc, không làm trang cuộn ngang.
- 375px: KPI vẫn 2 cột, sparkline ẩn.

**Hàng bộ lọc** (`StatsFilterBar`, sửa)

- Một hàng, gồm:
  - các preset;
  - nút "Tùy chọn" mở hai ô ngày;
  - "Xem theo" chuyển thành `<select>` nhỏ gồm Tự động / Ngày / Tuần / Tháng;
  - nút **"Lọc"** mở popover chứa bộ lọc riêng của tab.
- Nút "Lọc" hiện số bộ lọc đang bật, ví dụ "Lọc (2)", và có nút "Xoá lọc" bên trong popover. Tab không có bộ lọc riêng (Toàn cảnh) thì ẩn nút này.
- **Bỏ ô "So với kỳ trước".** Frontend luôn gửi `compare=true`.
- Preset mới **"Toàn thời gian"**: gọi `GET /meta` một lần khi vào trang, rồi tính `from = max(dataStartDate, today − 730 ngày)`, `to = today`. Nếu gọi `meta` lỗi, preset bị vô hiệu kèm tooltip "Chưa lấy được mốc dữ liệu".
- Preset mặc định khi mở trang: **30 ngày**.
- Bộ lọc chung (kỳ, Xem theo) giữ nguyên khi đổi tab. Bộ lọc riêng của tab nào thì giữ trong tab đó, như v1.

**Thẻ KPI** (`KpiCard`, mới, thay `StatCard` trong trang này; các trang khác vẫn dùng `StatCard`)

- Nội dung:
  - nhãn (`--fs-sm`, `--muted`);
  - số (`--fs-2xl`, `.display`);
  - pill thay đổi;
  - dòng "so với {nhãn kỳ trước}";
  - sparkline cao 36px ở đáy thẻ.
- Pill thay đổi:

  | Trường hợp | Hiển thị |
  |---|---|
  | Tăng | ▲, màu `--ok-ink` |
  | Giảm | ▼, màu `--danger` |
  | `ChangePercent = 0` | "0,0 %", màu `--muted` (giữ hành vi v1) |
  | `ChangePercent = null` và `Previous = 0`, `Value > 0` | "Mới", màu `--primary` |
  | Cả hai bằng 0 | "—" |

- Prop `invert`: với chỉ số mà giảm mới là tốt (`avgReviewHours`, `guardrailBlocked`, `contentReports`), đảo màu tăng/giảm nhưng giữ hướng mũi tên.
- Nhãn kỳ trước theo preset:
  - 7 ngày → "7 ngày trước đó";
  - 30 ngày → "30 ngày trước đó";
  - các kỳ khác (kể cả Tháng này) → "kỳ liền trước ({dd/MM}–{dd/MM})", lấy ngày từ `previousPeriod` của phản hồi, vì backend tính kỳ trước là đoạn liền trước cùng độ dài, không phải tháng dương lịch.
- Thẻ đầu hàng có biến thể `hero`: nền `color-mix(in srgb, var(--primary) 10%, var(--surface))` và viền `--primary`. Các thẻ khác dùng `--surface`.
- Sparkline:
  - vẽ `Series[key]` của kỳ đang xem, nét `--primary`, có chấm ở điểm cuối;
  - không trục, không lưới;
  - nếu `PreviousSeries` có thì vẽ thêm một nét mảnh `--faint`;
  - ít hơn 2 điểm, hoặc khoá không có trong `Series` (ví dụ `publishedStories`, `creatorFund`; xem spec backend mục 5), thì không có sparkline. Thẻ vẫn giữ chiều cao như thẻ khác.
- Toàn thẻ có `aria-label` dạng "Doanh thu 128.000 đồng, tăng 12,3% so với 30 ngày trước".

**Biểu đồ chính** (`SeriesChart`, sửa)

- Thêm prop `previous?: ChartPoint[]`, vẽ bằng một đường nét đứt màu `--faint`, không tô nền. Ghép theo thứ tự điểm và bỏ điểm thừa (spec backend mục 4.2).
- Có chú giải "━ Kỳ này ┄ Kỳ trước".
- Tooltip hiện cả hai giá trị: "01/11 – 07/11: 128k · kỳ trước 96k".
- Bên trên biểu đồ có nhóm nút `.seg` để đổi chỉ số, gồm 2–3 chỉ số chính của tab.
- Giữ các yêu cầu của v1:
  - đo chiều rộng bằng `ResizeObserver`;
  - không cuộn ngang;
  - thưa nhãn trục theo chiều rộng;
  - tooltip nằm trong khung;
  - `chartLayout` là hàm thuần có test.

**Khối mới** (trong `app/components/stats/`)

- **`FunnelChart`**: các bước xếp dọc. Mỗi bước là một thanh ngang có độ dài tỉ lệ với bước đầu, trên thanh ghi nhãn, số và "% so với bước đầu". Giữa hai bước có mũi tên nhỏ ghi "% chuyển tiếp" (bước ÷ bước liền trước). Bước đầu bằng 0 thì mọi thanh dài 0 và các % hiện "—". Thanh mọc ra bằng `useGrowBars`.
- **`RankedBars`**: danh sách thanh ngang gồm nhãn, thanh, số và tỉ lệ %. Dùng thay cho cả cặp donut + bảng của v1. Có prop `max` (mặc định 8 dòng); thừa thì gộp thành dòng "Khác". Có prop `format`.
- **`AttentionList`**: hiện số liệu của **`useAdminTodo`** có sẵn (`app/features/staff/adminTodo.ts`), cùng nguồn với trang Tổng quan và badge trên menu, nên không có định nghĩa thứ hai. Backend không có `attention`. Năm dòng theo thứ tự của `AdminTodo`:

  | Key | Nhãn | Trang (`go`) |
  |---|---|---|
  | `pendingApplications` | Đơn nhà sáng tạo chờ duyệt | `creators` |
  | `mismatchedPayments` | Giao dịch sai số tiền | `payments` |
  | `openReconciliations` | Giao dịch cần đối soát | `payments` |
  | `payoutsDue` | Kỳ chi trả đến hạn | `creators` |
  | `pendingInvites` | Lời mời nhân sự chưa nhận | `staff` |

  - Nhãn lấy đúng câu chữ trang Tổng quan đang dùng nếu đã có.
  - Dòng có số > 0 in đậm, có chấm `--warn-ink`, và bấm được (kiểm quyền trang bằng `staffPageAccess`).
  - Dòng `null` (thiếu quyền hoặc tải lỗi) bị ẩn.
  - Mọi dòng bằng 0 thì hiện một dòng "Không có việc cần xử lý" kèm `<Frog mood="happy" size={48} />`.
- **`StatsEmpty`**: khi mọi số chính của tab đều bằng 0, thay hàng KPI và biểu đồ bằng một khối gồm `<Frog mood="think" />`, dòng "Chưa có dữ liệu trong kỳ này" và nút "Xem toàn thời gian". Nút bị ẩn nếu kỳ đang chọn đã là Toàn thời gian. Riêng khối "Cần xử lý" vẫn hiện.

**Hiệu ứng**

- Thẻ KPI hiện dần (`useRiseIn`), số đếm lên trong 600ms, biểu đồ vẽ dần như v1.
- Tôn trọng `prefersReducedMotion()`.
- Khi đổi bộ lọc, giữ dữ liệu cũ và làm mờ 50% cho tới khi có dữ liệu mới, không nháy về trạng thái trống.

## 5. Từng tab

Số chính được liệt kê theo thứ tự hiển thị; số in đậm là thẻ `hero`.

### 5.1 Toàn cảnh (`overview`)

- **Số chính:** **`activeParents`** "Phụ huynh hoạt động", `activeChildren` "Bé đọc truyện", `completedReadings` "Lượt đọc hoàn thành", `revenue` "Doanh thu".
- **Biểu đồ chính:** chọn được giữa `completedReadings`, `newParents` và `revenue`. Mặc định là `completedReadings`.
- **Khối phụ:** `FunnelChart` của `funnel`, tiêu đề "Hành trình phụ huynh mới".
- **Chi tiết:** `AttentionList` "Cần xử lý" chiếm cả hàng.

### 5.2 Bé học tập (`learning`)

- **Bộ lọc riêng:** Độ tuổi (`ageBands`) và Nguồn truyện (`storySources`), dùng `StatsMultiSelect`.
- **Số chính:** **`completedReadings`**, `avgMinutesPerChild` "Phút đọc / bé", `quizAccuracy` "Tỉ lệ trả lời đúng", `wordsCollected` "Từ mới đã học". Số `activeChildren` hiện ở dòng phụ dưới thẻ `avgMinutesPerChild`: "trên {n} bé".
- **Biểu đồ chính:** chọn được giữa `completedReadings`, `quizAccuracy` và `wordsCollected`.
- **Khối phụ:** `RankedBars` của `quizScoreBands`, tiêu đề "Điểm quiz mỗi lượt đọc", nhãn "Dưới 50%", "50–69%", "70–89%", "Từ 90%".
- **Chi tiết:**
  - `RankedBars` của `topStories`, tiêu đề "Truyện được đọc nhiều nhất", số là lượt đọc;
  - `RankedBars` của `byFeeling`, tiêu đề "Bé cảm thấy thế nào", nhãn tiếng Việt lấy theo màn phản hồi đọc hiện có;
  - `byAgeBand` là một hàng chip nhỏ dưới tiêu đề "Theo độ tuổi". Chip hiện "{Label} tuổi" (ví dụ "6-8 tuổi"), vì backend trả `Label` dạng chuỗi cho cả tab này và tab AI & an toàn.

### 5.3 AI & an toàn (`aiSafety`)

- **Bộ lọc riêng:** Phạm vi (`scopes`): Phụ huynh / Nhà sáng tạo.
- **Số chính:** **`humanApproved`** "Truyện AI được người duyệt", `approvalRate` "Tỉ lệ duyệt", `avgReviewHours` "Thời gian duyệt TB" (đơn vị "giờ", `invert`), `guardrailBlocked` "Yêu cầu bị chặn tự động" (`invert`). `aiStoriesCreated` hiện ở dòng phụ của thẻ hero: "trên {n} truyện AI tạo ra".
- **Biểu đồ chính:** chọn được giữa `aiStoriesCreated`, `humanApproved` và `contentReports`.
- **Khối phụ:** `FunnelChart` của `pipeline`, tiêu đề "Quy trình an toàn: AI tạo → người duyệt → đến tay bé". Đây là thông điệp chính khi bảo vệ.
- **Chi tiết:**
  - `RankedBars` của `byReviewOutcome`, tiêu đề "Kết quả duyệt";
  - `RankedBars` của `byReportReason`, tiêu đề "Lý do báo cáo nội dung", kèm số `contentReports` ở góc tiêu đề.

### 5.4 Doanh thu (`revenue`)

- **Bộ lọc riêng:** Gói (`planIds`) và Loại gói (`planTypes`), như v1.
- **Số chính:** **`revenue`**, `buyingParents` "Phụ huynh trả phí", `averageOrderValue` "Giá trị TB / giao dịch", `repeatRate` "Tỉ lệ mua lại".
- **Biểu đồ chính:** chọn được giữa `revenue` và `paidTransactions`.
- **Khối phụ:** `RankedBars` của `byPlanType`, tiêu đề "Theo loại gói", dùng định dạng tiền.
- **Chi tiết:**
  - `RankedBars` của `byPlan` "Theo gói";
  - một thẻ nhỏ "Quỹ nhà sáng tạo" gồm `creatorFund` và dòng giải thích ngắn về cách chia quỹ, lấy câu chữ từ UI v1.
- Bỏ: biểu đồ tròn `RevenueByPlanDonut` trong tab này (component vẫn giữ cho nơi khác dùng), bảng trùng số, và các thẻ số vận hành.

### 5.5 Nhà sáng tạo (`creators`)

- **Bộ lọc riêng:** như v1 (`tiers`, `statuses`). Ô `search`, sắp xếp và phân trang nằm trên bảng, không nằm trong popover Lọc.
- **Số chính:** **`validReads`** "Lượt đọc hợp lệ", `publishedStories` "Truyện đã xuất bản", `creatorFund` "Quỹ chi trả", `aiCreditsUsed` "Lượt AI đã dùng". `totalCreators` và `partnerCreators` hiện ở dòng phụ của thẻ hero: "{n} nhà sáng tạo · {m} đối tác".
- **Biểu đồ chính:** chọn được giữa `validReads`, `storiesCreated` và `aiCreditsUsed`.
- **Khối phụ:** `RankedBars` của `byTier` và `creditsUsedBySource`, xếp chồng với hai tiêu đề nhỏ.
- **Chi tiết:** `CreatorStatsTable` (giữ nguyên) chiếm cả hàng.

## 6. Kiểu dữ liệu và service

- `app/types/adminStatistics.ts`:
  - thêm `previousSeries`, `StatFunnelStep`, `StatsMeta`, `OverviewStats`, `LearningStats`, `AiSafetyStats`;
  - sửa `RevenueStats` và `CreatorsStats` theo spec backend;
  - xoá kiểu của `users`, `content`, `credits`.
- `app/services/adminStatisticsService.ts`:
  - thêm `getOverview`, `getLearning`, `getAiSafety`, `getMeta`;
  - xoá `getUsers`, `getContent`, `getCredits`;
  - luôn gửi `compare=true`.
- `docs/core-api-coverage.json`: thêm `overview`, `learning`, `ai-safety`, `meta`; xoá ba route đã bỏ; giữ nguyên các dòng khác.

## 7. File cần sửa

**Tạo mới**

- `app/components/stats/KpiCard.tsx`, `Sparkline.tsx`, `FunnelChart.tsx`, `RankedBars.tsx`, `AttentionList.tsx`, `StatsEmpty.tsx`
- CSS cho các component trên, trong `app/styles/components/stats/`
- `app/features/staff/admin-statistics/OverviewStatsTab.tsx`, `LearningStatsTab.tsx`, `AiSafetyStatsTab.tsx`
- Test trong `tests/unit/components/` và `tests/unit/staff/`

**Sửa**

- `app/components/stats/SeriesChart.tsx` + CSS: thêm `previous`, chú giải và tooltip hai giá trị.
- `app/components/stats/StatsFilterBar.tsx` + CSS: một hàng, popover Lọc, preset Toàn thời gian, bỏ ô so sánh.
- `app/lib/statPeriods.ts`: preset `all`, mặc định 30 ngày, nhãn kỳ trước.
- `app/features/staff/admin-statistics/AdminStatistics.tsx`, `RevenueStatsTab.tsx`, `CreatorsStatsTab.tsx`, `StatsSeriesSection.tsx`, `StatsBreakdown.tsx` (có thể thay bằng `RankedBars`), `statLabels.ts`, `useAdminStats.ts`
- `app/styles/features/staff/admin-statistics/AdminStatistics.css`
- `app/types/adminStatistics.ts`, `app/services/adminStatisticsService.ts`, `docs/core-api-coverage.json`

**Xoá**

- `UsersStatsTab.tsx`, `ContentStatsTab.tsx`, `CreditsStatsTab.tsx` và test của chúng.

## 8. Trường hợp biên

- Kỳ không có dữ liệu: hiện `StatsEmpty` (mục 4), `AttentionList` vẫn hiện.
- `previousSeries` dài hơn hoặc ngắn hơn `series` một điểm: ghép theo thứ tự, bỏ điểm thừa, không lỗi.
- Giá trị âm không xảy ra. Nếu có thì vẫn vẽ đúng, vì `chartLayout` v1 đã xử lý số âm.
- `funnel` hoặc `pipeline` có bước đầu bằng 0: thanh dài 0, các % hiện "—".
- `RankedBars` khi mọi giá trị bằng 0: hiện "Chưa có dữ liệu" nhỏ trong khối.
- API của một tab lỗi: hiện thông báo lỗi trong vùng tab kèm nút "Thử lại", không làm hỏng hàng bộ lọc.
- `GET /meta` lỗi: chỉ vô hiệu preset Toàn thời gian.
- Theme tối: mọi màu lấy từ token. Nét kỳ trước dùng `--faint`, phải đọc được trên `--surface` tối.
- 375px: không cuộn ngang toàn trang. Popover Lọc nằm trọn trong màn hình.

## 9. Test cần viết

Vitest, môi trường Node, mock React kiểu "hook host" như v1. Chỉ dùng `useState`, `useEffect`, `useEffectEvent` và `useId`. Logic tính toán tách thành hàm thuần để test.

- `statPeriods`:
  - preset `all` với `dataStartDate` cách hơn 730 ngày bị cắt còn 730 ngày;
  - mặc định 30 ngày;
  - nhãn kỳ trước của từng preset.
- `KpiCard`: đủ 5 trạng thái pill ở mục 4; `invert` đảo màu; `aria-label`.
- `Sparkline`: dưới 2 điểm thì không render; có nét kỳ trước khi có `previous`.
- `SeriesChart`: `chartLayout` ghép `previous` theo thứ tự khi lệch ±1 điểm; tooltip có cả hai giá trị.
- `FunnelChart`: hàm thuần `funnelRows(steps)` tính % so với bước đầu, % chuyển tiếp và "—" khi chia cho 0.
- `RankedBars`: hàm thuần `rankRows(rows, max)` gộp dòng "Khác" và tính tỉ lệ; trạng thái mọi giá trị bằng 0.
- `AttentionList`: dòng > 0 bấm được và gọi `go` với đúng trang; dòng `null` bị ẩn; mọi dòng bằng 0 thì hiện thông điệp rỗng.
- `StatsFilterBar`: một hàng; "Lọc (n)" đếm đúng; ẩn nút Lọc khi tab không có bộ lọc; không còn ô so sánh.
- Mỗi tab: gọi đúng một API khi đổi bộ lọc; hiện đúng 4 thẻ theo thứ tự; `StatsEmpty` khi mọi số bằng 0.
- `adminStatisticsService`: luôn có `compare=true`; route đúng; mảng gửi thành tham số lặp.
- `coreCompletion` vẫn pass.

Lệnh, chạy trong `src/`:

```
npx vitest run tests
npx tsc --noEmit -p .
npx eslint app/components/stats app/features/staff/admin-statistics tests/unit
npm run build
```

## 10. Kiểm tra trên trình duyệt (Claude làm sau khi code xong)

- DB local có seed gốc và dữ liệu demo đã nạp. Đăng nhập admin_demo.
- Mở cả 5 tab ở kỳ 30 ngày và Toàn thời gian. Kiểm:
  - không lỗi console;
  - mỗi lần đổi bộ lọc có đúng 1 request;
  - số "Lượt đọc hoàn thành" ở Toàn cảnh bằng số ở Bé học tập.
- Kiểm ở 1366px, 768px và 375px, với cả theme sáng và tối.
- Chụp màn hình từng tab để người dùng duyệt trước buổi bảo vệ.

## 11. Quyết định của Claude (người dùng chưa duyệt riêng)

- Kỳ mặc định là 30 ngày, thay cho "Tháng này" của v1, để đầu tháng trang không bị trống.
- Luôn so sánh với kỳ trước và bỏ ô bật/tắt.
- `KpiCard` là component mới; `StatCard` giữ nguyên cho các trang khác.
- Bỏ biểu đồ tròn ở tab Doanh thu, dùng thanh ngang cho mọi phân bổ.
- Mỗi tab có 4 thẻ chính; số phụ đưa vào dòng phụ của thẻ.
- "Cần xử lý" dùng lại `useAdminTodo` thay vì danh sách mới, để khớp trang Tổng quan và badge menu.
- Nhãn kỳ trước luôn ghi ngày cụ thể từ `previousPeriod`.
