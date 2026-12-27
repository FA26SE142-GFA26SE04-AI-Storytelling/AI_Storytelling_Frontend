# Thống kê Nhà sáng tạo nội dung: thiết kế lại giao diện

Ngày: 03/12/2026. Áp dụng cho trang `stats` của role `ContentCreator` (`app/features/staff/StaffApp.tsx`, view `CreatorStatistics`).
Chỉ sửa frontend. Không đổi backend, API, DTO hay database.

## 1. Lý do

Trang hiện tại có 4 tab: Lượt đọc, Thu nhập, Nội dung, Nhận tiền.

- **Bố cục rời rạc:** mỗi tab là một dãy `StatCard` bằng nhau. Tab Nội dung có tới 12 thẻ nhỏ. Không thẻ nào nổi bật, và trang không cho biết số đang tăng hay giảm.
- **Chưa đồng bộ với Admin:** Thống kê Admin v2 (`2026-12-02-admin-statistics-v2-ui-design.md`) đã có `KpiCard`, `FunnelChart`, `RankedBars` và `StatsEmpty`. Trang creator chưa dùng các thành phần này.
- **Thiếu màn tổng quan:** creator phải mở 3 tab mới biết tình hình chung.

Tham khảo các nền tảng creator:

- YouTube Studio mở sẵn tab Tổng quan, gồm vài số chính có so sánh và danh sách nội dung nổi bật.
- Wattpad tách tổng lượt đọc với người đọc thật sự. Taletale đã có khái niệm tương tự là "lượt đọc hợp lệ".
- Medium liệt kê thu nhập theo truyện trong tháng, và chi trả theo tháng.
- Substack có Home với 3–4 số chính, ghi rõ doanh thu là ước tính.

Người dùng đã duyệt hướng này ngày 03/12/2026.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**

- Thêm tab **Tổng quan** ở đầu trang: 4 số chính lấy từ cả ba nhóm, biểu đồ 6 tháng, top 5 truyện, "Việc nên làm".
- Mỗi tab theo bố cục "kim tự tháp ngược" như Admin v2: hàng 4 `KpiCard` (thẻ đầu là `hero`), rồi biểu đồ chính và khối phụ, rồi chi tiết.
- Số có so sánh hiện ▲▼ % so với **cùng kỳ tháng trước** (cách tính ở mục 4).
- Thu nhập luôn ghi rõ là **ước tính**.

**Không làm**

- Không đổi backend hay API. Không thêm chuỗi số theo ngày: quỹ nhà sáng tạo chốt theo tháng, nên xu hướng tính theo tháng là đúng đơn vị.
- Không đổi bộ chọn kỳ theo tháng (`PeriodPicker`, `monthPeriods.ts`).
- Không đổi tab **Nhận tiền** (`CreatorPayoutsTab`) và các file nó dùng.
- Không đổi `StatCard`, `MonthBars`, `useMonthlyStats` (các trang khác đang dùng).
- Không thêm mock, seed hay fallback vào `app/`.

**Phản mục tiêu**

- Một khái niệm hiện hai số khác nhau ở hai tab. Ví dụ: "Lượt đọc hợp lệ" ở Tổng quan phải bằng số ở tab Lượt đọc cho cùng kỳ.
- Thu nhập hiện như số đã chắc chắn.
- Trang trống mà không giải thích, hoặc nháy về "Đang tải…" mỗi lần đổi kỳ.
- Màu hoặc cỡ chữ ghi cứng, chữ tiếng Anh trên giao diện, hoặc cuộn ngang ở 375px.

## 3. Phương án

| Hướng | Mô tả | Đánh đổi |
|---|---|---|
| **A (đã chọn)** | Chỉ sửa frontend. Dùng lại thành phần của Admin v2. Số so sánh lấy bằng cách gọi thêm cùng API cho kỳ trước. Xu hướng 6 cột theo tháng như hiện nay. | Nhanh, không đụng backend. Không xem được theo ngày, nhưng thu nhập theo ngày vốn sẽ gây hiểu sai. |
| B | Thêm `series` và `previous` vào 3 API creator, dùng `StatsFilterBar` và `SeriesChart`. | Đồng bộ Admin nhất, nhưng khối lượng gần gấp đôi (spec backend, C#, test, deploy). |
| C | Gộp tất cả thành một trang cuộn dọc, không tab. | Trang dài, mở trang phải gọi mọi API, lệch kiểu chia tab của Admin. |

## 4. Kỳ so sánh (hàm thuần mới)

Tạo hàm `previousPeriod(period: Period, today: Date): { start: string; end: string; label: string }` trong `app/features/staff/creator-statistics/creatorStatsPeriods.ts`.

1. **Ngày cuối hiệu lực** `effEnd = min(period.end, today)`. Kỳ chứa ngày tương lai chỉ so phần đã qua.
2. **Theo preset:**
   - `thisMonth`: từ ngày 1 tháng trước đến cùng ngày-trong-tháng của `effEnd`, cắt về ngày cuối tháng nếu tháng trước ngắn hơn. Ví dụ 03/12 → 01/11–03/11; 31/03 → 01/02–28/02 (hoặc 29/02).
     - Nhãn: `cùng kỳ tháng trước (01/11–03/11)`.
   - `lastMonth`: trọn tháng liền trước tháng đó.
     - Nhãn: `tháng trước đó (T10/2026)`.
   - `last3Months`: lùi 3 tháng, theo cùng quy tắc cắt ngày như `thisMonth`. Ví dụ 01/10–03/12 → 01/07–03/09.
     - Nhãn: `cùng kỳ 3 tháng trước (01/07–03/09)`.
   - `custom`: đoạn liền trước có cùng số ngày với `start..effEnd`.
     - Nhãn: `kỳ liền trước (dd/MM–dd/MM)`.
3. **Kỳ bắt đầu sau hôm nay** (`start > today`): không so sánh. Thẻ không có pill (mục 5).

Hàm `metric(value: number, previous: number | null): StatMetric` (cùng file hoặc `creatorStatsMetrics.ts`):

- Trả `changePercent = (value − previous) / previous × 100`.
- Khi `previous` là `null` hoặc `0`, trả `changePercent = null`. `changeState` của `KpiCard` sẽ tự hiện "Mới" hoặc "—".
- Tỉ lệ (`completionRate`) cũng so tương đối như số đếm. Đây là quyết định của Claude, mục 12.
  - **Cập nhật 27/12/2026:** tỉ lệ nay so theo điểm phần trăm (`rateMetric`). Xem `2026-12-27-creator-statistics-clarity-design.md`.

Kỳ cho tab Lượt đọc, khi đang xem riêng một truyện, cũng so sánh với `storyId` đó.

## 5. Thay đổi nhỏ ở `KpiCard`

- Thêm prop `showChange?: boolean`, mặc định `true`.
- Khi `false`: ẩn pill và dòng "so với …". Thẻ vẫn giữ chiều cao như các thẻ khác.
- `aria-label` chỉ còn "nhãn + số".

Dùng cho các số chụp tại thời điểm hiện tại (số truyện theo trạng thái, lượt còn lại, yêu thích), vì những số này không có kỳ trước. Hành vi cũ của Admin giữ nguyên.

## 6. Khung chung của trang

```
Thống kê
[Tháng này][Tháng trước][3 tháng][Tuỳ chọn]                ← PeriodPicker, ẩn ở tab Nhận tiền
[ Tổng quan | Lượt đọc | Thu nhập | Nội dung | Nhận tiền ]  ← StatTabs, mặc định Tổng quan
┌ hero ┐┌ KPI ┐┌ KPI ┐┌ KPI ┐                               ← 4 KpiCard
┌ Biểu đồ chính 8/12 ───────────┐┌ Khối phụ 4/12 ┐
┌ Chi tiết 12/12 ──────────────────────────────┐
```

**Bố cục**

- Lưới 12 cột, khoảng cách 16px, cùng điểm gãy với Admin v2:
  - dưới 1100px khối phụ xuống dưới;
  - dưới 768px KPI thành 2 cột và mọi khối chiếm cả hàng;
  - ở 375px sparkline ẩn.
- CSS mới: `app/styles/features/staff/creator-statistics/CreatorStatistics.css`, tiền tố class `crs-`. Không dùng lại class `admin-stats-*`.

**Dữ liệu**

- Mỗi tab tự tải như hiện tại. `CreatorReadingTab`, `CreatorIncomeTab` và `CreatorContentTab` giữ nguyên props (`period`, `months`); tab mới `CreatorOverviewTab` nhận thêm `go` và `onOpenTab`.
- Mỗi lần đổi kỳ, tab gọi API cho kỳ đang chọn **và** kỳ so sánh (song song), cộng 6 lần gọi cho biểu đồ tháng như hiện nay.
- Không thêm cache dùng chung giữa các tab: cache ở cấp module sẽ lộ dữ liệu giữa hai tài khoản đăng nhập trên cùng trình duyệt.

**Trạng thái**

- **Đổi kỳ:** giữ dữ liệu cũ, làm mờ (`opacity: .5`) cho tới khi có dữ liệu mới. Chỉ lần tải đầu hiện "Đang tải…".
- **Kỳ trước lỗi:** vẫn hiện số kỳ này, thẻ hiện pill "—", không báo toast lần hai.
- **Kỳ này lỗi:** toast lỗi như hiện tại. Nếu chưa có dữ liệu nào, hiện khối lỗi kèm nút "Thử lại".
- **Rỗng:** khi mọi số chính của tab bằng 0, thay hàng KPI và biểu đồ bằng `StatsEmpty`, không truyền `onShowAll`. Bảng và khối "Việc nên làm" vẫn hiện.
  - Điều kiện rỗng tính trên **dữ liệu cả kỳ API trả về** (tổng của kỳ, chưa qua bộ lọc), không tính trên kết quả sau bộ lọc hay sau khi chọn một truyện.
  - Bộ lọc của tab Lượt đọc ra 0 dòng thì vẫn hiện KPI bằng 0 và ghi chú biểu đồ như cũ, vì bảng đã có câu "Không có truyện nào khớp bộ lọc." (Quyết định của Claude, 03/12/2026.)

**Hiệu ứng:** dùng lại hiệu ứng có sẵn trong `KpiCard`, `FunnelChart`, `RankedBars` và `MonthBars`. Nếu cần hiệu ứng mới thì đi qua `lib/motion.ts` và tôn trọng `prefersReducedMotion()`.

## 7. Từng tab

### 7.1 Tổng quan (`overview`, mới: `creator-statistics/CreatorOverviewTab.tsx`)

**API:** `reading` và `revenue` cho kỳ này và kỳ trước, `content` cho kỳ này. Biểu đồ tháng dùng `useMonthlyStats` với `revenue`, lấy `myValidReads`. Số này bằng tổng `validReads` của endpoint `reading`, vì cả hai tính cùng tập lượt hợp lệ.

**Số chính**

| Thứ tự | Nhãn | Nguồn | Ghi chú |
|---|---|---|---|
| 1 (hero) | Lượt đọc hợp lệ | `reading.validReads` | |
| 2 | Thu nhập ước tính | `revenue.estimatedEarningsVnd`, định dạng `money` | Dòng phụ "Ước tính, chốt khi hết tháng" |
| 3 | Tỉ lệ đọc xong | `reading.completionRate`, định dạng `pct` | |
| 4 | Truyện đã xuất bản | `content.published` | `showChange={false}`, dòng phụ "Số hiện tại" |

**Biểu đồ chính:** `MonthBars` với tiêu đề "Lượt đọc hợp lệ 6 tháng gần nhất".

**Khối phụ:** `RankedBars` với tiêu đề "Truyện nổi bật kỳ này".
- Dữ liệu: `reading.stories` có `validReads > 0`, xếp giảm dần, tối đa 5 dòng (`max={5}`), định dạng `count`.
- Mỗi dòng: `key = storyId`, `label = title`, `share` do `rankRows` tính.
- Bên dưới có nút `.btn-g` "Xem tất cả" chuyển sang tab Lượt đọc.

**Chi tiết:** khối "Việc nên làm", hàm thuần `creatorTodos(content)` trả danh sách theo thứ tự dưới đây. Chỉ hiện dòng có điều kiện đúng.

| Điều kiện | Câu | Hành động |
|---|---|---|
| `ready > 0` và `remainingSubmitCredits > 0` | "{ready} truyện đã sẵn sàng, chưa gửi duyệt" | `go("my-stories")` |
| `ready > 0` và `remainingSubmitCredits = 0` | "Hết lượt gửi duyệt, còn {ready} truyện chờ gửi" | `go("account-plan")` |
| `pendingReview > 0` | "{pendingReview} truyện đang chờ kiểm duyệt" | không bấm |
| `partnerProgress.isEligible` và `tier` chưa phải hạng đối tác | "Bạn đã đủ điều kiện lên nhà sáng tạo đối tác" | `onOpenTab("content")` |
| không `isEligible` | "Đạt {số tiêu chí met}/{tổng} tiêu chí đối tác" | `onOpenTab("content")` |

- **Hạng đối tác:** kiểm tra cách so `tier` với hạng đối tác ở `CreatorPartnerTierDialog.tsx` hoặc `types/creator.ts`. Nếu không xác định được hạng đối tác thì bỏ dòng thứ tư và ghi lại.
- **Danh sách rỗng:** hiện `<Frog mood="happy" />` và câu "Không có việc cần làm".
- **Cách hiện dòng:** dòng có hành động là `<button>`, dòng không bấm là `<span>`. Kiểu chữ theo `AttentionList` của Admin, nhưng không dùng chính component đó, vì nó gắn với `useAdminTodo`.
- **Câu "yêu cầu sửa" trong đề xuất:** API không có số truyện *đang* bị yêu cầu sửa. Số đang có chỉ là số quyết định "yêu cầu sửa" trong kỳ, nên không đưa vào khối này.

### 7.2 Lượt đọc (`reading`, sửa `CreatorReadingTab.tsx`)

**Giữ nguyên:**
- bộ lọc `CreatorReadingFilters`;
- bảng `CreatorReadingTable` và cách sắp xếp;
- cách chọn và bỏ chọn một truyện;
- dòng "Đang xem riêng: «…»";
- cách tính tổng theo dòng đang lọc (`sumStories`).

**Số chính** (tính trên `totals`, kỳ trước tính bằng cùng bộ lọc trên `stories` của kỳ trước):

| Thứ tự | Nhãn | Giá trị |
|---|---|---|
| 1 (hero) | Lượt đọc hợp lệ | `validReads` |
| 2 | Lượt xem | `views`. Dòng phụ "{favorites} lượt yêu thích (số hiện tại)" |
| 3 | Đọc xong | `completedReadings` |
| 4 | Tỉ lệ hoàn thành | `completionRate` |

**Biểu đồ chính:** `MonthBars` 6 tháng của `validReads`, như hiện tại. Giữ dòng "Tính trên tất cả truyện" khi không chọn truyện.

**Khối phụ:** `FunnelChart` với tiêu đề "Từ lượt xem đến lượt hợp lệ", các bước:
- `views` "Lượt xem";
- `completedReadings` "Đọc xong";
- `validReads` "Lượt hợp lệ".

Thêm câu nhỏ dưới phễu: "Lượt hợp lệ là lượt đọc hết truyện và đủ thời gian, được dùng để chia quỹ."

**Chi tiết:** `h3.sec-h` "Theo từng truyện" và bảng, như hiện tại.

**File:** tách phần tải dữ liệu kỳ này và kỳ trước ra hook `creator-statistics/useCreatorPeriodStats.ts` để giữ file dưới khoảng 250 dòng.
- Hook nhận `load(start, end, signal)` và `period`.
- Hook trả `{ data, previous, loading, error, retry }`.
- Ba tab và tab Tổng quan dùng chung hook này.

### 7.3 Thu nhập (`income`, sửa `CreatorIncomeTab.tsx`)

**Số chính:**

| Thứ tự | Nhãn | Giá trị | Ghi chú |
|---|---|---|---|
| 1 (hero) | Thu nhập ước tính | `estimatedEarningsVnd` | `info` giữ câu giải thích `earningsInfo` hiện có, dòng phụ "Ước tính, chốt khi hết tháng" |
| 2 | Lượt hợp lệ của bạn | `myValidReads` | Dòng phụ "Chiếm {pct} tổng lượt của mọi nhà sáng tạo". Nếu tổng là 0 thì bỏ phần %. |
| 3 | Quỹ nhà sáng tạo kỳ | `creatorFundVnd` | |
| 4 | Thu nhập mỗi lượt hợp lệ | `floor(estimatedEarningsVnd / myValidReads)`, định dạng `money` | Bằng 0 khi `myValidReads = 0`. Hàm thuần `earningsPerRead`. Có so sánh kỳ trước như các thẻ khác. |

> **Cập nhật 09/12/2026:** bỏ thẻ 3 "Quỹ nhà sáng tạo kỳ" và dòng phụ "Chiếm {pct}…" của thẻ 2, vì cả hai cho Creator biết số liệu của toàn nền tảng. Hàng còn 3 thẻ: 1, 2, 4. API cũng không trả `creatorFundVnd`, `totalValidReadsAllCreators` cho Creator nữa. Xem `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-09-hide-creator-fund-from-creators-design.md`.

Ban đầu chỉ số này là "Thu nhập mỗi 1.000 lượt", kiểu RPM của YouTube. Ngày 03/12/2026, khi kiểm trên trình duyệt với `creator_demo` (15 lượt, 6.187 đ), thẻ hiện 412.466 đ, lớn hơn tổng thu nhập, dễ gây hiểu sai. Người dùng đã duyệt đổi sang "mỗi lượt hợp lệ".

**Biểu đồ chính:** `MonthBars` "Thu nhập ước tính 6 tháng gần nhất", như hiện tại.

**Khối phụ:** `RankedBars` "Thu nhập theo truyện", tối đa 5 dòng, định dạng `money`. Chỉ lấy truyện có thu nhập > 0. Nếu không có truyện nào, `RankedBars` tự hiện "Chưa có dữ liệu".

**Chi tiết:** bảng "Theo từng truyện" giữ nguyên (cột Truyện, Lượt hợp lệ, Thu nhập ước tính). Thêm câu dưới bảng: "Số tiền là ước tính trước thuế; số chính thức được cộng vào số dư ở tab Nhận tiền sau khi chốt kỳ."

### 7.4 Nội dung (`content`, sửa `CreatorContentTab.tsx`)

**Số chính:** đều là số hiện tại nên dùng `showChange={false}`. Tiêu đề mục kèm `InfoTip` "Số hiện tại, không tính theo kỳ" như cũ.

| Thứ tự | Nhãn | Giá trị |
|---|---|---|
| 1 (hero) | Đã xuất bản | `published` |
| 2 | Chờ duyệt | `pendingReview` |
| 3 | Sẵn sàng | `ready` |
| 4 | Nháp | `draft` |

**Biểu đồ chính:** `RankedBars` "Kết quả gửi duyệt trong kỳ", `sort={false}`, các dòng theo thứ tự:
- Được duyệt;
- Yêu cầu sửa;
- Từ chối;
- Đã rút.

Góc tiêu đề ghi tổng số lần. Tab này **có so sánh**: gọi thêm `content` cho kỳ trước. Dưới khối có dòng "Tổng {n} lần, {▲▼ %} so với {nhãn kỳ trước}", định dạng giống pill của `KpiCard` (dùng `changeState`).

> **Cập nhật 27/12/2026:** nhãn thay đổi của dòng tổng dùng màu trung tính, không xanh/đỏ. Xem `2026-12-27-creator-statistics-clarity-design.md`.

**Khối phụ:** thẻ "Lượt còn lại" gồm hai dòng kv:
- Lượt tạo truyện AI (`remainingAiCredits`);
- Lượt gửi duyệt (`remainingSubmitCredits`).

Kèm nút `.btn-g` "Xem gói và lượt", gọi `go("account-plan")`. Vì thế `CreatorContentTab` nhận thêm prop `go` (không bắt buộc, để test cũ vẫn chạy).

**Chi tiết:** khối "Tiến độ lên nhà sáng tạo đối tác" giữ nguyên nội dung và logic (`criterionLabel`, `criterionPct`, `criterionValue`, pill hạng, pill "Đủ điều kiện"). Chỉ chiếm cả hàng trong lưới mới.

### 7.5 Nhận tiền

Không đổi.

## 8. File

**Tạo mới**

- `app/features/staff/creator-statistics/CreatorOverviewTab.tsx`
- `app/features/staff/creator-statistics/CreatorTodoList.tsx` (khối "Việc nên làm")
- `app/features/staff/creator-statistics/useCreatorPeriodStats.ts`
- `app/features/staff/creator-statistics/creatorStatsPeriods.ts` (`previousPeriod`, `metric`)
- `app/features/staff/creator-statistics/creatorStatsMetrics.ts` (`creatorTodos`, `earningsPerRead`, `topStories`, các hàm dựng hàng cho `RankedBars` và `FunnelChart`)
- `app/styles/features/staff/creator-statistics/CreatorStatistics.css`
- `tests/unit/staff/creatorStatsPeriods.test.ts`
- `tests/unit/staff/creatorStatsMetrics.test.ts`
- `tests/unit/staff/creatorOverviewTab.test.tsx`

**Sửa**

- `app/features/staff/CreatorStatistics.tsx`: thêm tab Tổng quan làm mặc định, truyền `go` và `onOpenTab`.
- `app/features/staff/CreatorReadingTab.tsx`, `CreatorIncomeTab.tsx`, `CreatorContentTab.tsx`
- `app/components/stats/KpiCard.tsx` (+ CSS nếu cần): prop `showChange`.
- `app/styles/features/staff/CreatorContentTab.css`, `CreatorReadingTab.css`: chỉ khi cần cho lưới mới.
- `tests/unit/staff/creatorStatistics.test.tsx`: thêm test mới. Được mở rộng mock (ví dụ thêm hook của `lib/motion` hoặc hook React mà component mới dùng). **Không** đổi kỳ vọng của các test cũ (mục 10).
- Test của `KpiCard` hiện có (tìm trong `tests/unit/components/`): thêm ca `showChange={false}`.

**Không sửa:** `StaffApp.tsx`, `app/staff/layout.tsx`, `CreatorPayoutsTab.tsx` và các file payout, `MonthBars.tsx`, `useMonthlyStats.ts`, `StatCard.tsx`, `monthPeriods.ts`, `PeriodPicker.tsx`, service và type.

## 9. Trường hợp biên

- **Ngày cuối tháng:** hôm nay 31/03, kỳ Tháng này → so với 01/02–28/02 (29/02 nếu năm nhuận). Hôm nay 31/05, kỳ 3 tháng → so với 01/12–29/02 hoặc 28/02 (cắt về ngày cuối tháng).
- **Tháng Một:** kỳ trước rơi vào tháng 12 năm trước.
- **Kỳ tùy chọn hoàn toàn trong tương lai:** không gọi API kỳ trước, thẻ không có pill.
- **Kỳ trước bằng 0, kỳ này > 0:** pill "Mới". Cả hai bằng 0: "—".
- **Kỳ trước lỗi:** chỉ mất pill, không chặn tab.
- **Đang xem riêng một truyện mà truyện không có trong kỳ trước:** kỳ trước tính là 0.
- **`myValidReads = 0`:** "Thu nhập mỗi lượt hợp lệ" là 0 đ. Dòng phụ thị phần bỏ phần %.
- **Không có truyện nào có lượt hợp lệ:** khối Truyện nổi bật hiện "Chưa có dữ liệu", tab Tổng quan hiện `StatsEmpty` nếu cả 3 số có so sánh đều bằng 0.
- **Tiêu đề truyện dài:** cắt bằng dấu "…" trong `RankedBars`, không tràn khung.
- **Theme tối, 1366px, 768px, 375px:** không cuộn ngang, màu chỉ lấy từ token.
- **Khung `/staff` giữ nguyên khi đổi mục** (`app/staff/layout.tsx`): rời trang Thống kê rồi quay lại thì tab trở về Tổng quan. Chấp nhận như hiện tại.

## 10. Test

Vitest, cùng kiểu "hook host" của `tests/unit/staff/creatorStatistics.test.tsx`. Logic tách thành hàm thuần để test.

**`creatorStatsPeriods.test.ts`**

- `previousPeriod`:
  - `thisMonth` ngày 03/12/2026 → 2026-11-01..2026-11-03, nhãn `cùng kỳ tháng trước (01/11–03/11)`;
  - `thisMonth` ngày 31/03/2026 → 2026-02-01..2026-02-28;
  - `thisMonth` ngày 15/01/2026 → 2025-12-01..2025-12-15;
  - `lastMonth` → trọn tháng liền trước, nhãn `tháng trước đó (T…/…)`;
  - `last3Months` ngày 03/12/2026 → 2026-07-01..2026-09-03;
  - `custom` 2026-11-10..2026-11-19 → 2026-10-31..2026-11-09;
  - `custom` có `end` sau hôm nay thì cắt về hôm nay trước khi tính độ dài;
  - `custom` hoàn toàn trong tương lai → không có kỳ so sánh.
- `metric`:
  - tăng, giảm và không đổi;
  - `previous = 0` → `changePercent = null`;
  - `previous = null` → `changePercent = null`.

**`creatorStatsMetrics.test.ts`**

- `creatorTodos`: đủ 5 điều kiện, đúng thứ tự, rỗng khi không có gì.
- `earningsPerRead`: chia cho 0 → 0; 6.187 đ / 15 lượt → 412 đ (làm tròn xuống).
- `topStories`: bỏ dòng 0, xếp giảm dần, tối đa 5.

**`creatorOverviewTab.test.tsx`**

- Hiện đúng 4 nhãn theo thứ tự, thẻ đầu là `hero`.
- "Lượt đọc hợp lệ" bằng `reading.validReads`.
- Gọi `reading` và `revenue` cho cả kỳ này lẫn kỳ trước, đúng ngày.
- Bấm dòng "truyện đã sẵn sàng" gọi `go("my-stories")`.
- `StatsEmpty` khi mọi số bằng 0.

**`creatorStatistics.test.tsx`**

- Mọi test cũ giữ nguyên kỳ vọng và phải pass. Các nhãn cũ ("Quỹ nhà sáng tạo kỳ", "Đủ điều kiện", tên truyện, số đã định dạng) phải giữ đúng chữ.
- Thêm:
  - tab Lượt đọc có phễu 3 bước với đúng số;
  - pill so sánh dùng số kỳ trước;
  - lỗi API kỳ trước không gọi toast thêm và thẻ hiện "—";
  - tab Nội dung không có pill ở 4 thẻ trạng thái;
  - tab Thu nhập hiện "Thu nhập mỗi lượt hợp lệ".

**KpiCard:** `showChange={false}` không render pill, không render "so với", và `aria-label` không có phần thay đổi.

**Lệnh** (chạy trong `src/`):

```
npx vitest run tests
npx tsc --noEmit -p .
npm run lint
npm run build
```

Nếu một test cũ hỏng vì hành vi mới theo spec, dừng lại và báo, không tự sửa kỳ vọng.

**Quyết định 03/12/2026 (Claude, khi Codex dừng ở bước 3):** test "giữ tổng và biểu đồ của truyện xem riêng khi bộ lọc ẩn dòng" tìm thẻ "Lượt xem" qua prop `value` của `StatCard`. Sau khi đổi sang `KpiCard`, số nằm ở `metric.value`.

- Được đổi **cách tìm thẻ** (đọc `props.metric.value` của `KpiCard` có `label === 'Lượt xem'`).
- **Giữ nguyên số kỳ vọng:** 80 khi đang xem riêng và bộ lọc ẩn dòng, 0 sau khi bấm "Xem tất cả".
- Quy tắc này áp dụng tương tự cho test cũ khác chỉ hỏng vì đổi `StatCard` thành `KpiCard`. Số và chữ kỳ vọng không được đổi.

## 11. Kế hoạch triển khai (một task, theo thứ tự)

1. Viết `creatorStatsPeriods.ts` và `creatorStatsMetrics.ts`, test trước (mục 10).
2. Thêm `showChange` vào `KpiCard`, kèm test.
3. Viết `useCreatorPeriodStats.ts`, rồi chuyển `CreatorReadingTab`, `CreatorIncomeTab`, `CreatorContentTab` sang bố cục mới. Chạy lại test cũ sau mỗi tab.
4. Viết `CreatorTodoList.tsx`, `CreatorOverviewTab.tsx` và CSS, rồi nối vào `CreatorStatistics.tsx`.
5. Chạy toàn bộ lệnh ở mục 10.

## 12. Quyết định của Claude (người dùng chưa duyệt riêng)

- **Tab Tổng quan là tab mặc định.** "Nhận tiền" giữ nguyên ở cuối.
- **Tỉ lệ đọc xong so sánh tương đối (%)**, không so theo điểm phần trăm, để cùng cách hiển thị với `KpiCard`. **Cập nhật 27/12/2026:** đã đổi sang điểm phần trăm, xem `2026-12-27-creator-statistics-clarity-design.md`.
- **Không cache dữ liệu giữa các tab:** đổi tab thì tải lại, như hiện nay, để tránh lộ dữ liệu khi đổi tài khoản.
- **"Việc nên làm" không có dòng "truyện bị yêu cầu sửa"**, vì API không có số hiện tại.
- **Thêm chỉ số "Thu nhập mỗi lượt hợp lệ"**, tính hoàn toàn từ API sẵn có. Bản đầu là "mỗi 1.000 lượt"; người dùng đã duyệt đổi ngày 03/12/2026 (mục 7.3).
- **Biểu đồ tháng ở Tổng quan dùng `revenue.myValidReads`**, để Tổng quan và tab Thu nhập dùng chung một nguồn.
