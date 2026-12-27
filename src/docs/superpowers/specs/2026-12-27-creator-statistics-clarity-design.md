# Thống kê của creator: ba chỗ dễ hiểu sai — Thiết kế

Ngày: 2026-12-27
Phạm vi: Frontend (`AI_Storytelling_Frontend/src`)
Trạng thái: đã duyệt và đã triển khai ngày 27/12/2026 (Claude code, vì Codex hết hạn mức)
Spec liên quan: `2026-12-03-creator-statistics-redesign-design.md` (spec này thay ba quyết định trong đó, xem mục 8), và `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-27-violation-removal-month-scope-design.md` (làm độc lập).

## 1. Lý do

Ba chỗ ở trang `/staff/stats` hiện đúng dữ liệu nhưng khiến creator hiểu sai:

| | Hiện tại | Vì sao sai |
|---|---|---|
| A | Tab Lượt đọc mặc định lọc "Đang xuất bản" | "Lượt đọc hợp lệ" có thể thấp hơn số cùng tên ở Tổng quan, "Lượt hợp lệ của bạn" ở Thu nhập và biểu đồ 6 tháng ngay bên dưới. Spec 03/12 ghi rõ đây là phản mục tiêu |
| B | "Tỉ lệ đọc xong" từ 50% lên 60% hiện "▲ 20,0 %" | Người đọc tưởng tăng 20 điểm. Trang Admin đã hiện tỉ lệ theo "điểm" |
| C | Tổng số lần gửi duyệt tăng thì hiện màu xanh, giảm thì màu đỏ | Tổng gồm cả bị từ chối, yêu cầu sửa và tự rút. Bị từ chối nhiều hơn vẫn trông như tin tốt |

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- Mở tab Lượt đọc, chưa chạm bộ lọc: "Lượt đọc hợp lệ" bằng Tổng quan cho cùng kỳ.
- Khi bộ lọc làm các ô số khác với biểu đồ thì có câu giải thích.
- Thay đổi của tỉ lệ hiện theo điểm phần trăm ở cả Tổng quan và Lượt đọc.
- Màu tốt/xấu không dùng cho số không có nghĩa tốt/xấu.

**Không làm**
- Không đổi API, `KpiCard`, `changeState`, `metric`, `StatCard`, trang Admin.
- Không đổi các góp ý nhỏ của lần rà soát: ghi chú "Số hiện tại", "Việc nên làm", cách đếm của phễu, câu giải thích lượt hợp lệ, tên bộ lọc "Đã gỡ", ghi chú biểu đồ ở Tổng quan và Thu nhập.
- Không thêm chỉ số "tỉ lệ được duyệt".

**Phản mục tiêu**
- Bỏ bộ lọc trạng thái, hoặc bỏ "Đang xuất bản" khỏi các lựa chọn.
- Nhân 100 bên trong `KpiCard`: các trang Admin truyền tỉ lệ theo thang 0–100 sẽ sai.
- Hiện "điểm" cho số đếm hoặc số tiền.

## 3. Thay đổi A: bộ lọc mặc định "Tất cả"

- `readingFilters.ts`: `defaultFilters.status` đổi từ `'published'` thành `'all'`.
- `CreatorReadingFilters.tsx`: thứ tự lựa chọn của "Trạng thái" là `Tất cả`, `Đang xuất bản`, `Đã gỡ`, giống hai bộ lọc kia (Tất cả đứng đầu).
- `CreatorReadingTab.tsx`: thay điều kiện và nội dung của ghi chú phía trên hàng ô số.
  - Hiện khi **không** xem riêng một truyện và có ít nhất một bộ lọc đang bật (tìm tên khác rỗng sau khi `trim`, độ tuổi, thể loại, hoặc trạng thái khác `all`).
  - Nội dung: `Các ô số và phễu chỉ tính truyện khớp bộ lọc. Biểu đồ 6 tháng tính tất cả truyện.`
  - Thêm hàm thuần `hasActiveFilters(filters: ReadingFilters): boolean` vào `readingFilters.ts`. `genre === null` ("Chưa phân loại") là đang lọc, `undefined` là không lọc.

Bảng sẽ có thêm truyện không còn xuất bản nhưng có lượt mở hoặc lượt hợp lệ trong kỳ. API đã trả sẵn các dòng này.

## 4. Thay đổi B: tỉ lệ theo điểm phần trăm

`KpiCard` đã có prop `points`, lấy hiệu `value − previous` và ghi "điểm". Creator trả tỉ lệ 0–1 nên phải đổi sang 0–100 trước khi truyền.

- `creator-statistics/creatorStatsPeriods.ts`: thêm

```ts
/** Tỉ lệ 0..1 đổi sang thang 0..100 để `KpiCard points` hiện thay đổi theo điểm phần trăm. */
export function rateMetric(rate: number, previous: number | null): StatMetric {
  return metric(rate * 100, previous === null ? null : previous * 100);
}
```

- Ô "Tỉ lệ đọc xong" ở `CreatorOverviewTab.tsx` và `CreatorReadingTab.tsx`: dùng `rateMetric(...)`, thêm `points`, và `format={(value) => pct(value / 100)}`.

Kết quả:

| Kỳ này | Kỳ trước | Ô hiện |
|---|---|---|
| 60% | 50% | `60%` và `▲ 10,0 điểm` |
| 40% | 50% | `40%` và `▼ 10,0 điểm` |
| 50% | 50% | `50%` và `0,0 điểm` |
| 50% | 0% | `50%` và `Mới` (như hiện tại) |
| 50% | không có kỳ trước | Như hiện tại |

Trình đọc màn hình nhận "tăng 10,0 điểm phần trăm so với…". `KpiCard` đã làm sẵn.

## 5. Thay đổi C: tổng gửi duyệt dùng màu trung tính

`CreatorContentTab.tsx`, dòng "Tổng n lần, ▲ x % so với…": bỏ biến `color` và không gắn `is-good` / `is-bad`. Giữ mũi tên, phần trăm và nhãn kỳ trước. Nhãn khi đó dùng màu `--muted` có sẵn của `.kpi-card-change`.

Đã cân nhắc thay bằng "tỉ lệ được duyệt". Không chọn: số lần gửi mỗi kỳ thường rất ít, tỉ lệ sẽ nhảy mạnh (1/2 rồi 1/1), và bốn thanh ngay phía trên đã cho thấy cơ cấu.

## 6. Trường hợp biên

| Tình huống | Kết quả |
|---|---|
| Mọi truyện đều đang xuất bản | Số không đổi so với trước |
| Chọn "Đang xuất bản" | Danh sách và số như mặc định cũ, có ghi chú mới |
| Chỉ gõ khoảng trắng vào ô tìm | Không coi là đang lọc, không có ghi chú |
| Xem riêng một truyện khi đang lọc | Không có ghi chú: số và biểu đồ cùng tính truyện đó |
| Lọc ra 0 truyện | Ô số bằng 0, có ghi chú, bảng báo không có truyện khớp |
| Kỳ rỗng (`empty`) | Giữ `StatsEmpty`, không có ghi chú |
| Tổng gửi duyệt kỳ trước bằng 0 | Hiện "Mới" như hiện tại |

## 7. File và test

**File sửa** (dưới `app/features/staff/`)
- `creator-reading/readingFilters.ts`
- `creator-reading/CreatorReadingFilters.tsx`
- `CreatorReadingTab.tsx`
- `CreatorContentTab.tsx`
- `creator-statistics/creatorStatsPeriods.ts`
- `creator-statistics/CreatorOverviewTab.tsx`

**Test cũ được phép đổi kỳ vọng**: đúng ba test dưới đây, vì chúng khẳng định mặc định cũ. Đã áp thử trên bản sao tạm: 3 test này fail, 1007 test còn lại của `tests/unit/staff` và `kpiCard.test.tsx` pass. Lần thử đó chưa gồm đổi nội dung ghi chú và thứ tự lựa chọn.

| File | Test | Đổi thành |
|---|---|---|
| `tests/unit/staff/creatorReadingFilters.test.ts` | `kết hợp bộ lọc độ tuổi, thể loại và trạng thái` | `defaultFilters` trả mọi truyện, `status: 'published'` chỉ trả `bachDang`. Giữ các dòng còn lại |
| `tests/unit/staff/creatorStatistics.test.tsx` | `mặc định ẩn truyện đã gỡ, chọn tất cả thì hiện và tính lại tổng` | Đổi tên thành `mặc định hiện cả truyện đã gỡ, chọn đang xuất bản thì ẩn và tính lại tổng`. Đảo hai bước kiểm tra |
| cùng file | `ghi rõ khi số tổng chỉ tính truyện đang xuất bản…` | Đổi tên thành `ghi rõ khi số tổng chỉ tính truyện khớp bộ lọc…`. Mặc định không có ghi chú; `published` và `unpublished` có; `all` không; xem riêng thì không. Giữ kiểm tra nhãn các ô |

Test khác hỏng thì dừng và báo.

**Test mới**
1. `hasActiveFilters`: mặc định `false`; `query: '  '` là `false`; từng bộ lọc riêng lẻ là `true`, gồm cả `genre: null`.
2. `rateMetric`: `(0.6, 0.5)` có giá trị gần 60 và 50 (dùng `toBeCloseTo`); `(0.5, null)` có `previous === null` và `changePercent === null`; `(0.5, 0)` có `changePercent === null`.
3. Tổng quan và Lượt đọc: `completionRate` 0.6 so với 0.5 thì ô "Tỉ lệ đọc xong" hiện `60%` và `10,0 điểm`, không có `20,0 %`.
4. Cùng dữ liệu có một truyện đã gỡ: ô "Lượt đọc hợp lệ" ở tab Lượt đọc, khi chưa lọc, bằng `reading.validReads`.
5. Tab Nội dung: tổng tăng và tổng giảm đều có mũi tên, không có `is-good` và `is-bad` ở dòng tổng.
6. Bộ lọc trạng thái: thứ tự lựa chọn là Tất cả, Đang xuất bản, Đã gỡ.

**Lệnh kiểm chứng** (chạy trong `AI_Storytelling_Frontend/src`)

```powershell
npx vitest run tests/unit/staff tests/unit/components/kpiCard.test.tsx
npm run lint
npm run build
```

Sau đó mở `/staff/stats` ở 375px và desktop, theme sáng và tối, để kiểm tra ghi chú, nhãn "điểm" và màu dòng tổng.

## 8. Quyết định thay thế và tài liệu

Sau khi code xong, Claude thêm ghi chú "Cập nhật 27/12/2026" trỏ tới spec này vào:
- `2026-12-03-creator-statistics-redesign-design.md` mục 4 và mục 12 (tỉ lệ so tương đối, nay theo điểm phần trăm) và mục 7.4 (màu của dòng tổng);
- `AI_Storytelling_Backend/docs/superpowers/specs/2026-11-30-creator-reading-filters-design.md` (mặc định "Đang xuất bản", nay là "Tất cả").

An toàn trẻ em: không ảnh hưởng, đây là màn chỉ dành cho creator.
