# Sửa phân trang hàng chờ kiểm duyệt và thêm phân trang cho 4 danh sách

Ngày: 2026-12-22. Trạng thái: đã duyệt (Claude tự code cả hai việc theo sự cho phép của người dùng).

## 1. Lý do
Rà soát các danh sách trên web cho thấy:

- **Lỗi:** tab "Cần xử lý" của hàng chờ kiểm duyệt (`useModerationSectionQueue`, `status === 'Open'`) chỉ tải trang đầu của Claimed và Pending, mỗi loại tối đa 50 hồ sơ, rồi chia trang trên phần đã tải. Tổng lại lấy từ `totalCount` của backend. Có 80 hồ sơ Pending thì màn hình ghi "80 hồ sơ" nhưng chỉ lật được 50. Ảnh hưởng 6 hàng chờ: duyệt truyện, vùng xám, báo cáo nội dung, đánh giá truyện, yêu cầu gỡ, lộ trình.
- **Thiếu phân trang:** kệ mở rộng ở "Truyện đã tạo" (phụ huynh) và "Truyện của tôi" (Creator), tab Thùng rác của hai trang này, bảng "Theo từng truyện" trong thống kê đọc của Creator. Tất cả vẽ hết danh sách một lần.

## 2. Mục tiêu / Không làm / Phản mục tiêu
**Mục tiêu**
- Mọi hồ sơ được đếm trong tab "Cần xử lý" đều lật tới được.
- Bốn danh sách trên có nút chuyển trang, dùng `Pager` có sẵn.

**Không làm**
- Không sửa backend, API, DTO.
- Không sửa thông báo, danh sách của sự kiện và các danh sách ngắn (lộ trình mẫu, báo cáo đã gửi, tài khoản vận hành, lịch sử chi trả).
- Không đưa số trang lên URL. Link `?itemId=` vẫn chỉ chọn lại hồ sơ có ở trang đầu như hiện nay.
- Không sửa hoặc xóa `features/trash/StoryTrashView.tsx`: hiện không trang nào dùng nó; cả hai trang dùng `CreatorTrashView`.

**Phản mục tiêu**
- Bộ lọc, tổng số, KPI hoặc "Xóa tất cả" chỉ tính trên trang đang xem.
- Đổi thứ tự ưu tiên hồ sơ kiểm duyệt, hoặc im lặng bỏ sót hồ sơ khi một trang tải lỗi.

## 3. Phương án

**Hàng chờ kiểm duyệt**

| Phương án | Đánh đổi |
|---|---|
| **A. Tải đủ mọi trang Claimed và Pending rồi gộp (chọn)** | Sửa nhỏ, giữ đúng thứ tự hiện có. Dưới 100 hồ sơ mỗi loại thì số request vẫn như bây giờ; nhiều hơn thì thêm một request cho mỗi 100 hồ sơ. |
| B. Tính cửa sổ, chỉ tải trang Pending cần xem | Ít dữ liệu hơn khi hàng chờ rất dài, nhưng phải tải Claimed trước rồi mới biết vị trí của Pending, logic ghép phức tạp hơn. |
| C. Backend thêm trạng thái gộp "Open" | Gọn nhất về lâu dài, nhưng phải đổi API và triển khai backend. |

**Bốn danh sách:** chia trang phía client sau khi lọc và sắp xếp, vì dữ liệu đã được tải đủ và bộ lọc, tổng số đều tính ở client (cùng lý do với spec phân trang thư viện). Phân trang từ server sẽ buộc chuyển toàn bộ bộ lọc sang backend.

## 4. Quy tắc

### 4.1. Hàng chờ kiểm duyệt (`status === 'Open'`)
1. Tải lần lượt mọi trang của Claimed và của Pending, mỗi trang 100 (giới hạn của backend), dừng khi `hasNextPage` là false hoặc trang rỗng, tối đa 50 trang. Hai loại tải song song; request đầu của Claimed được gọi trước Pending.
2. Các bộ lọc `priority`, `onlyOverdue`, `onlyMyEventSubmissions` gửi kèm ở **mọi** trang.
3. Gộp bằng `mergeOpenQueueItems`, thứ tự giữ nguyên: Claimed của tôi, Pending, Claimed của người khác. Hồ sơ trùng `id` (vừa được nhận giữa hai request) chỉ giữ một, ưu tiên bản Claimed.
4. `totalCount` = số hồ sơ sau khi gộp, để số hiển thị luôn khớp số lật được.
5. Bất kỳ trang nào lỗi thì báo lỗi như hiện nay, không hiện danh sách thiếu.
6. Truyền `controller.signal` cho mọi request; lượt tải cũ không được ghi đè lượt mới (`scope.current !== run`) và phải ngừng gọi trang tiếp theo.
7. Nếu `pageIndex` lớn hơn số trang (vừa xử lý xong hồ sơ cuối của trang cuối), hiện trang cuối còn tồn tại và cập nhật `pageIndex` theo. Lần tải lại do việc này là tải ngầm, không làm danh sách nháy.
8. Các trạng thái khác `Open` giữ nguyên phân trang từ server.

### 4.2. Quy tắc chung của bốn danh sách
1. Chia trang **sau** khi lọc và sắp xếp. Mọi con số tổng vẫn tính trên toàn danh sách.
2. Đổi từ khóa, bộ lọc, cách sắp xếp hoặc kệ đang mở thì về trang 1, không vẽ thoáng qua trang cũ.
3. Dữ liệu tải lại ở nền thì giữ trang. Số trang giảm thì hiện trang cuối còn tồn tại.
4. Bấm chuyển trang thì cuộn và đưa focus về đầu danh sách bằng `jumpToSection` có sẵn. Khung bao quanh danh sách (hoặc tiêu đề "Theo từng truyện") cần có `id` và `tabIndex={-1}`, vì hàm này tìm theo `id` và phần tử phải nhận được focus. Không sửa component `Shelf` dùng chung.
5. `Pager` đặt ngay dưới danh sách, chỉ một trang thì tự ẩn.

### 4.3. Từng màn hình

| Màn hình | Mỗi trang | Ghi chú |
|---|---|---|
| Truyện đã tạo (phụ huynh), kệ đang mở | 24 | Chọn truyện, đọc thử rồi quay lại vẫn ở trang đang xem. |
| Truyện của tôi (Creator), kệ đang mở | 24 | Như trên. |
| Thùng rác (`CreatorTrashView`) | 12 | "Xóa tất cả" vẫn xóa **toàn bộ** thùng rác; hộp xác nhận không đổi. |
| Thống kê đọc, bảng "Theo từng truyện" | 20 | Đổi kỳ cũng về trang 1. KPI và phễu vẫn tính trên mọi truyện đã lọc. "Xem riêng" không đổi trang. |

Khi chưa mở kệ, mỗi hàng ngang ở hai trang truyện chỉ vẽ **12 truyện đầu**. Hiện hàng này vẽ hết truyện, nên chỉ phân trang kệ đang mở thì màn hình mặc định vẫn nặng. Nút "Xem tất cả" đã có sẵn khi kệ có hơn 5 truyện, và số "N truyện" vẫn là tổng.

## 5. File cần sửa (gốc `src/`)

**Việc 1: hàng chờ kiểm duyệt**
- `app/features/staff/useModerationSectionQueue.ts`: thêm hàm tải đủ trang; `mergeOpenQueueItems` bỏ `id` trùng; nhánh `Open` theo mục 4.1. Không dùng `useMemo` trong hook: bộ giả lập React của `moderationQueueLifecycle.test.ts` không có.
- `tests/unit/staff/moderationQueueLifecycle.test.ts`: thêm test.

**Việc 2: bốn danh sách**
- `app/lib/paginate.ts` (mới): hàm thuần `paginate(items, page, pageSize)` trả `{ items, page, totalPages, offset }`, `page` kẹp trong `1..totalPages`, `totalPages` tối thiểu là 1.
- `app/features/library/libraryFilters.ts`: `paginateStories` gọi lại `paginate`, giữ nguyên tên, tham số và kết quả.
- `app/hooks/usePageState.ts` (mới): `usePageState(key: string)` trả `[page, setPage]`; `page` là trang đã lưu nếu `key` không đổi, ngược lại là 1, không cần effect.
- `app/features/created/StoryShelves.tsx` (mới): phần vẽ các kệ dùng chung cho hai trang truyện (tách ra để kiểm được bằng `renderToStaticMarkup`, theo mục 7).
- `app/features/created/CreatedStories.tsx`, `app/features/staff/CreatorMyStories.tsx`: `key` gồm kệ đang mở, từ khóa, nguồn, chủ đề, độ tuổi. Truyền truyện của trang đang xem vào `items` của `Shelf` để hiệu ứng chạy đúng. Hook đặt trước lệnh `return` sớm của màn đọc thử.
- `app/features/staff/CreatorTrashView.tsx`: giữ trang trong component.
- `app/features/staff/CreatorReadingTab.tsx`: giữ trang và vẽ `Pager`; `key` gồm bộ lọc, sắp xếp và kỳ; hook đặt trước `if (!data) return`. `CreatorReadingTable` nhận danh sách đã chia, không phải sửa.
- `app/styles/features/created/created.css`, `app/styles/features/staff/CreatorReadingTab.css`: khoảng cách phía trên `.pager`.
- Test: mục 7.

Hai việc không đụng chung file. Nhánh làm việc phải có commit `48d6899` (phân trang thư viện, PR 222), vì `paginateStories` nằm ở đó.

## 6. Trường hợp biên
- Hàng chờ rỗng: tổng 0, một trang, trạng thái trống như hiện nay.
- 80 Pending và 5 Claimed, 10 hồ sơ mỗi trang: tổng 85, 9 trang, trang 9 có 5 hồ sơ.
- 230 Pending: tải 3 trang Pending. Trang 2 lỗi thì báo lỗi, không hiện 100 hồ sơ đầu.
- Đổi bộ lọc khi đang tải trang 2: không gọi trang 3 của lượt cũ, kết quả cũ bị bỏ.
- Người khác nhận hồ sơ giữa lúc đang tải các trang có thể làm lệch vị trí và sót tạm một hồ sơ; lần cập nhật realtime kế tiếp tải lại đủ.
- Khôi phục hoặc xóa truyện cuối cùng ở trang cuối của thùng rác: hiện trang trước đó.
- Đúng 24 truyện: ẩn nút. 25 truyện: hai trang.

## 7. Test
**Việc 1**
- 80 Pending, 5 Claimed: `totalCount` 85, `totalPages` 9, trang 9 có 5 hồ sơ.
- 230 Pending: gọi `pageIndex` 1, 2, 3 với `pageSize` 100, bộ lọc có mặt ở cả ba request.
- Trang 2 lỗi: có `error`, `items` rỗng.
- Đổi bộ lọc giữa chừng: không gọi tiếp trang của lượt cũ, kết quả cũ không ghi đè.
- `mergeOpenQueueItems`: `id` trùng chỉ còn một, là bản Claimed.
- Đang ở trang 2, danh sách còn một trang: `pageIndex` về 1 và có hồ sơ.

**Việc 2**
- `paginate`: 0, đúng một trang, thừa một phần tử, trang vượt quá, trang nhỏ hơn 1.
- `usePageState`: giữ trang khi `key` không đổi, về 1 khi `key` đổi.
- `CreatorTrashView`: 13 mục thì hiện 12 và có nút trang; 12 mục thì không có nút; "Xóa tất cả" vẫn hiện.
- Kệ đang mở của hai trang truyện: 25 truyện thì trang 1 có 24 thẻ, tổng vẫn ghi 25; hàng ngang chỉ vẽ 12.
- Thống kê đọc: 21 truyện thì bảng có 20 dòng, KPI vẫn cộng đủ 21.
- Test cũ của `paginateStories` phải pass nguyên vẹn.

Nếu một màn hình khó dựng trong Vitest (không có DOM), tách phần vẽ danh sách thành component nhỏ để kiểm bằng `renderToStaticMarkup`, không bỏ test.

Chạy trong `src/`: `npx vitest run tests`, `npm run typecheck:strict`, `npm run lint`, `npm run build`. Sau đó xem trên trình duyệt: hàng chờ kiểm duyệt có hơn 50 hồ sơ, một kệ truyện, thùng rác và bảng thống kê đọc.

## 8. Ràng buộc và tài liệu
- Không thêm thư viện. Không sửa kỳ vọng của test cũ.
- An toàn trẻ em: không đổi quyền, điều kiện nhận hồ sơ hay quy trình duyệt. Việc 1 chỉ làm lộ ra những hồ sơ đang bị ẩn.
- Không có tài liệu khác cần cập nhật.
