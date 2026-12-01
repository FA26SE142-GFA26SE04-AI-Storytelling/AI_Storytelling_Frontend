# Thống kê Admin có bộ lọc — thiết kế Frontend

Ngày: 2026-12-01 · Hợp đồng API: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-01-admin-statistics-design.md` (gọi tắt là "spec Backend"). Phần frontend phải chờ backend xong mới làm.

## 1. Lý do

Số liệu cho Administrator đang rối và trùng. Trang **Tổng quan** (`AdminOverview.tsx`) và trang **Báo cáo nghiệp vụ** (`AdminBusinessReport.tsx`) cùng hiện doanh thu, tài khoản mới và Creator, mỗi trang dùng một cách chọn kỳ khác nhau. Người dùng muốn một trang thống kê đầy đủ chi tiết, lọc được nhiều tiêu chí, và mỗi con số chỉ xuất hiện ở một nơi.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**

- **Tổng quan** chỉ trả lời "hôm nay cần làm gì": việc cần xử lý, giao dịch gần đây, một lối tắt sang Thống kê.
- **Thống kê** (thay cho "Báo cáo nghiệp vụ") là nơi duy nhất có số liệu theo kỳ: một thanh lọc chung và 5 tab.
- **Báo cáo đã lưu** tách thành một mục riêng trong menu, giữ nguyên chức năng.

**Không làm**

- Không xuất file.
- Không đổi trang thống kê của Moderator và Creator.
- Không đổi `PeriodPicker`, `MonthBars`, `MonthAreaChart`, vì Moderator và Creator vẫn dùng chúng.

**Phản mục tiêu**

- Một con số theo kỳ (doanh thu, tài khoản mới…) vẫn còn hiện ở Tổng quan.
- Một tab gọi API nhiều lần cho một lần lọc, hoặc tự tính số kỳ trước.
- Đổi tab làm mất bộ lọc chung.

## 3. Bố cục

**Menu Admin, nhóm "Tài chính"** (`StaffApp.tsx`)

- `business` → nhãn **"Thống kê"**. Giữ id `business` để không phải đổi `staffPageAccess.ts`.
- **"Báo cáo đã lưu"** là một mục mới, id `saved-reports`, cần quyền `report.business.view`.

**Trang Thống kê**

```
Thống kê
┌────────────────────────────────────────────────────────────────────┐
│ [7 ngày][30 ngày][Tháng này][Tháng trước][Quý này][Năm nay][Tùy chọn] │
│ Từ [__/__/____] Đến [__/__/____]   Xem theo [Ngày|Tuần|Tháng]  ☐ So với kỳ trước │
└────────────────────────────────────────────────────────────────────┘
[Doanh thu] [Người dùng] [Nội dung] [Nhà sáng tạo] [Lượt AI]
┌ Bộ lọc của tab: [Gói ▾] [Loại gói ▾] [Trạng thái ▾] [Xác nhận ▾]  Xoá lọc ┐
┌──────────┐┌──────────┐┌──────────┐┌──────────┐
│Doanh thu ││Giao dịch ││Giá trị TB││Người mua │   ← StatCard, có ▲12,5% / ▼3% / "mới"
│12,4 tr   ││ 86       ││ 144 k    ││ 61       │
└──────────┘└──────────┘└──────────┘└──────────┘
┌ Biểu đồ theo thời gian ─────────────────────┐┌ Phân tách ───────────┐
│  (chọn chỉ số: Doanh thu | Giao dịch)        ││ donut theo loại gói  │
└──────────────────────────────────────────────┘└──────────────────────┘
┌ Bảng chi tiết (theo gói / trạng thái / ...) ───────────────────────┐
```

**Trang Tổng quan, sau khi sửa**

- Bỏ 3 thẻ "Doanh thu", "Tài khoản mới", "Creator đang hoạt động", bỏ `RevenueChart`, bỏ dòng mô tả kỳ và pill kỳ.
- Giữ thẻ "Giao dịch cần xử lý" (số đang chờ, không theo kỳ), "Việc cần xử lý" và "Giao dịch gần đây".
- Thêm nút "Xem thống kê" (`go("business")`). Chỉ hiện khi có quyền `report.business.view`.

## 4. Quy tắc

### 4.1 Thanh lọc chung (`StatsFilterBar`)

**Chọn kỳ nhanh**

| Lựa chọn | Khoảng ngày |
|---|---|
| 7 ngày, 30 ngày | tính đến hôm nay |
| Tháng này | đầu tháng đến hôm nay |
| Tháng trước | trọn tháng trước |
| Quý này | đầu quý đến hôm nay |
| Năm nay | 01/01 đến hôm nay |
| Tùy chọn | hai ô ngày |

- Mặc định là **Tháng này**.
- Ngày gửi lên API dạng `yyyy-MM-dd`.

**Xem theo**

- Gồm "Tự động" (không gửi `groupBy`), Ngày, Tuần, Tháng.
- Lựa chọn nào sinh quá 120 điểm thì bị vô hiệu hoá, kèm tooltip giải thích. Cách đếm số điểm giống backend.
- Kỳ tùy chọn quá 731 ngày thì báo lỗi ngay ở ô ngày và không gọi API.

**So với kỳ trước**

- Bật thì gửi `compare=true`.
- StatCard hiện ▲/▼ kèm %. Màu dùng token có trong `tokens.css`: tăng `--ok-ink`, giảm `--danger`.
- `ChangePercent = null` và `Previous = 0` → hiện "mới". `Previous = null` (số chụp hiện tại) → không hiện gì.

**Phạm vi:** bộ lọc chung giữ nguyên khi đổi tab. Bộ lọc riêng của từng tab cũng giữ nguyên khi đổi tab trong cùng lần mở trang. Lưu bằng state ở `AdminStatistics`, không lưu vào localStorage.

### 4.2 Bộ lọc riêng (theo spec Backend, mục 5)

| Tab | Điều khiển |
|---|---|
| Doanh thu | Gói (chọn nhiều, lấy danh sách từ `planOptions` trong phản hồi; gói đã ngừng có hậu tố "(ngừng bán)"), Loại gói (chọn nhiều), Trạng thái giao dịch (chọn nhiều), Xác nhận (Tất cả / Tự động / Đánh dấu tay). Khi `revenueExcludedByStatusFilter = true`, hiện dòng ghi chú "Doanh thu chỉ tính giao dịch đã thanh toán". |
| Người dùng | Trạng thái tài khoản (chọn nhiều), Mua gói (Tất cả / Đã mua / Chưa mua) |
| Nội dung | Trạng thái (Nháp / Đang duyệt / Đã duyệt / Bị từ chối; không chọn = mọi truyện được tạo), Danh mục (chọn nhiều, lấy từ `categoryOptions` trong phản hồi), Nguồn (AI / Thủ công), Phạm vi (Phụ huynh / Creator) |
| Nhà sáng tạo | Cấp, Trạng thái, ô tìm tên (chờ 300 ms rồi mới gọi API), sắp xếp bằng tiêu đề cột của bảng, phân trang |
| Lượt AI | Nguồn cấp (chọn nhiều, dùng lại bảng nhãn `CREDIT_SOURCE_LABELS`, thêm `EventGrant` = "Sự kiện cấp" và `EventReward` = "Thưởng sự kiện") |

- Mỗi tab có nút "Xoá lọc" để về mặc định.
- Thay đổi bộ lọc thì huỷ request cũ (`AbortController`), như code hiện tại.

### 4.3 Nội dung từng tab

Mỗi tab chỉ gọi **một** API, và gồm 4 phần:

1. **Hàng StatCard** — các khoá `summary` ở spec Backend. Mỗi khoá có nhãn tiếng Việt.
2. **Biểu đồ** — các khoá `series`. Có nút chọn chỉ số (seg), chỉ số đầu tiên là mặc định.
3. **Phân tách** — dùng `RevenueByPlanDonut` hoặc thanh ngang cho các bảng `by*`.
4. **Bảng chi tiết**:
   - Doanh thu: theo gói.
   - Nội dung: `topStories`.
   - Nhà sáng tạo: dùng lại `CreatorStatsTable`, thêm sắp xếp và phân trang.
   - Người dùng và Lượt AI: bảng phân tách.

**Trạng thái tải**

- Lần tải đầu: hiện khung chờ.
- Đổi bộ lọc: giữ số cũ, làm mờ nhẹ, không nhấp nháy.
- Lỗi: toast lỗi, kèm dòng "Không tải được số liệu" và nút "Thử lại".

### 4.4 Biểu đồ theo thời gian

Thêm `components/stats/SeriesChart.tsx`:

- Nhận `points: { bucketStart, bucketEnd, value }[]`, `groupBy`, `format`.
- Nhãn trục:

  | groupBy | Nhãn |
  |---|---|
  | day | `dd/MM` |
  | week | `dd/MM–dd/MM` |
  | month | `MM/yyyy` |

- Tooltip ghi đủ khoảng ngày.
- Có hai kiểu vùng và cột, giống công tắc hiện có ở Tổng quan.
- Animation qua `lib/motion.ts`, có tôn trọng `prefersReducedMotion()`.

Không sửa `MonthAreaChart` / `MonthBars`. Có thể tách phần vẽ dùng chung nếu không đổi hành vi của hai component này.

## 5. File cần sửa

**Tạo mới**

- `app/services/adminStatisticsService.ts` — 5 hàm gọi API. Tham số mảng gửi dạng lặp (`planIds=1&planIds=2`).
- `app/types/adminStatistics.ts` — kiểu theo DTO ở spec Backend.
- `app/lib/statPeriods.ts` — các kỳ chọn nhanh, đếm số điểm, kiểm giới hạn. Hàm thuần.
- `app/components/stats/SeriesChart.tsx`
- `app/components/stats/StatsFilterBar.tsx`
- CSS tương ứng trong `app/styles/components/stats/`.
- `app/features/staff/admin-statistics/`:
  - `AdminStatistics.tsx` — trang, giữ state bộ lọc.
  - `RevenueStatsTab.tsx`
  - `UsersStatsTab.tsx`
  - `ContentStatsTab.tsx`
  - `CreatorsStatsTab.tsx`
  - `CreditsStatsTab.tsx`
  - `useAdminStats.ts` — hook gọi API, huỷ request, giữ số cũ khi tải.
  - `statLabels.ts` — nhãn tiếng Việt cho khoá summary, series và enum.
- CSS tương ứng trong `app/styles/features/staff/admin-statistics/`.
- Test trong `tests/unit/staff/` và `tests/unit/lib/` (mục 7).

- `app/features/staff/admin-statistics/StatsMultiSelect.tsx` — ô chọn nhiều dùng chung.
- `app/features/staff/admin-statistics/CreatorStatsTable.tsx` — chuyển từ `AdminCreatorsStatsTab.tsx`, thêm sắp xếp tuỳ chọn.

**Sửa**

- `app/components/stats/StatCard.tsx` — thêm prop `change` để hiện ▲/▼/"mới".
- `app/services/apiClient.ts` — `apiQuery` hỗ trợ tham số mảng (lặp tên).
- `app/features/staff/StaffApp.tsx` — đổi nhãn và view của `business`, thêm `saved-reports`.
- `app/features/staff/staffPageAccess.ts` — thêm `'saved-reports': ['report.business.view']`.
- `app/features/staff/AdminOverview.tsx` — bỏ phần theo kỳ (mục 3), thêm nút "Xem thống kê".
- `app/features/staff/AdminSavedReportsTab.tsx` — chỉ khi cần để chạy độc lập: tự giữ `period`, bọc trong `Page` "Báo cáo đã lưu".
- `docs/core-api-coverage.json` — thêm 5 API.

**Xoá** (khi không còn chỗ nào import)

- `AdminBusinessReport.tsx`
- `AdminRevenueTab.tsx` cùng CSS và test `adminRevenueTab.test.tsx`. Test này được thay bằng test tab mới.
- `AdminAccountsTab.tsx`
- `AdminCreatorsStatsTab.tsx`. Riêng `CreatorStatsTable` chuyển sang `admin-statistics/` hoặc giữ ở file riêng, vì Báo cáo đã lưu vẫn dùng.
- Các hàm `revenueStats`, `accountStats`, `creatorStats` trong service chỉ được xoá khi không còn chỗ nào dùng. Báo cáo đã lưu có thể vẫn dùng.

## 6. Trường hợp biên

- Không có quyền `report.business.view`: menu ẩn "Thống kê" và "Báo cáo đã lưu". Tổng quan không hiện nút "Xem thống kê".
- Kỳ không có dữ liệu: biểu đồ vẫn có trục với các điểm 0, bảng hiện "Chưa có dữ liệu trong kỳ này."
- Kỳ tùy chọn có `to < from`: báo lỗi tại chỗ, không gọi API.
- Tìm Creator rồi xoá ô tìm: quay về trang 1.
- Đổi bộ lọc khi đang ở trang 3 của bảng Creator: quay về trang 1.
- Màn hẹp: thanh lọc xuống dòng, bảng dùng `stack-table`.
- Theme tối: chỉ dùng biến màu trong `tokens.css`.

## 7. Test cần viết (Vitest)

- `statPeriods`: các kỳ chọn nhanh ở ngày biên (đầu tháng, đầu quý, 01/01), đếm số điểm day/week/month, chặn 731 ngày và 120 điểm.
- `StatsFilterBar`: đổi kỳ chọn nhanh; vô hiệu hoá "Ngày" khi kỳ dài; bật so sánh thì gửi `compare=true`.
- `AdminStatistics`: mỗi tab gọi đúng một API với đủ tham số (dùng network double trong `tests/`); giữ bộ lọc khi đổi tab.
- StatCard hiện ▲/▼/"mới" đúng theo `ChangePercent` và `Previous`.
- Tab Doanh thu: hiện ghi chú khi `revenueExcludedByStatusFilter`.
- Tab Nhà sáng tạo: sắp xếp, phân trang, tìm kiếm; đổi lọc thì về trang 1.
- `AdminOverview`: không còn gọi API doanh thu, tài khoản, Creator; nút "Xem thống kê" theo quyền.
- `adminSidebar.test.tsx`: cập nhật theo menu mới.
- Lệnh chạy: `npm run build`, `npm test`.

## 8. Ràng buộc

- Theo `AGENTS.md`:
  - Import bằng alias.
  - Không mock trong `app/`.
  - Màu và cỡ chữ chỉ dùng token.
  - Chữ hiển thị bằng tiếng Việt.
  - Component quá ~250 dòng thì tách.
- Không đổi backend trong repo này.

## 9. Quyết định của Claude (người dùng chưa duyệt riêng)

- Giữ id `business` cho trang Thống kê. Báo cáo đã lưu là mục menu riêng, cùng nhóm "Tài chính".
- Tổng quan giữ thẻ "Giao dịch cần xử lý" vì đây là số đang chờ, không phải số theo kỳ.
- Mặc định kỳ là "Tháng này", "Xem theo" là Tự động, tắt so sánh.
- Bộ lọc không lưu vào localStorage.
