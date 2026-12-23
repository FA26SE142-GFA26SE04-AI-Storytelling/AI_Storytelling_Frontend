# Phân trang lưới truyện ở Thư viện cộng đồng

Ngày: 2026-12-22. Trạng thái: đã duyệt.

## 1. Lý do
Backend `GET /Story/community` đã phân trang (`pageIndex`, `pageSize`, trả `PagedResult`). Frontend thì tải lần lượt mọi trang (`loadAllPages`) rồi `LibraryStoriesView` vẽ toàn bộ truyện vào một lưới. Càng nhiều truyện, trang càng dài và càng nhiều thẻ, ảnh bìa phải vẽ.

## 2. Mục tiêu / Không làm / Phản mục tiêu
**Mục tiêu:** lưới "Tất cả truyện" và lưới kết quả lọc/tìm kiếm hiện 24 truyện mỗi trang, có nút chuyển trang. Áp dụng cho Thư viện của phụ huynh và của Content Creator (dùng chung `LibraryStoriesView`).

**Không làm**
- Không sửa backend, API, DTO.
- Không đổi cách tải dữ liệu trong `useLibraryCatalog`: vẫn tải đủ danh mục.
- Không phân trang các kệ (nổi bật, mới thêm, đề xuất, sự kiện), tab Lộ trình và thư viện của bé.
- Không đưa số trang lên URL.

**Phản mục tiêu:** tìm kiếm, bộ lọc, số đếm thể loại/tác giả hoặc thứ hạng chỉ tính trên trang đang xem.

## 3. Phương án

| Phương án | Đánh đổi |
|---|---|
| **A. Chia trang phía client trên danh sách đã lọc (chọn)** | Sửa ít; tìm kiếm, bộ lọc, số đếm và thứ hạng vẫn đúng trên toàn danh mục. Lần đầu vẫn tải đủ danh sách. |
| B. Phân trang từ server | Tải nhẹ hơn, nhưng thư viện phụ huynh gộp hai API (`/Story` và `/Story/community`), còn bộ lọc tác giả, thời lượng, số đếm đều tính ở client. Phải thêm API gộp và API đếm. Chỉ đáng làm khi danh mục lên hàng nghìn truyện. |
| C. Nút "Xem thêm" | Trang vẫn dài dần, không quay lại được một vị trí cụ thể. |

## 4. Quy tắc
1. `LIBRARY_PAGE_SIZE = 24`, đặt trong `libraryFilters.ts`.
2. Chia trang **sau** khi lọc và sắp xếp: `focused ? results : sorted`.
3. Đổi từ khóa, bất kỳ bộ lọc nào, hoặc cách sắp xếp thì về trang 1, không vẽ thoáng qua trang cũ.
4. Số trang nằm trong `useLibraryDiscovery`, không nằm trong `LibraryStoriesView`: màn đọc thử thay thế cả cây giao diện, nên state trong view sẽ mất. Đóng chi tiết hoặc đọc thử phải về đúng trang đang xem.
5. Danh mục tải lại ở nền (realtime) thì giữ trang. Nếu số trang giảm, hiện trang cuối còn tồn tại.
6. Bấm chuyển trang thì cuộn và đưa focus tới tiêu đề của lưới (`lib-all-heading` hoặc `lib-results-heading`) bằng `jumpToSection` có sẵn.
7. Thứ hạng khi sắp theo lượt đọc/yêu thích tính theo vị trí toàn danh sách: truyện đầu trang 2 là hạng 25.
8. Số "N truyện" và số kết quả vẫn là tổng, không phải số trên trang.
9. Dùng component `Pager` có sẵn, đặt ngay dưới lưới; chỉ một trang thì tự ẩn.

## 5. File cần sửa (gốc `src/`)
- `app/features/library/libraryFilters.ts`: thêm `LIBRARY_PAGE_SIZE` và hàm thuần `paginateStories(items, page)` trả `{ items, page, totalPages, offset }`; `page` được kẹp trong `1..totalPages`, `totalPages` tối thiểu là 1.
- `app/features/library/useLibraryDiscovery.ts`: giữ `{ filter, page }`; `page` là trang đã lưu nếu `filter === filterState`, ngược lại là 1 (không cần effect). Trả thêm `page`, `setPage`.
- `app/features/library/LibraryStoriesView.tsx`: thêm prop bắt buộc `page: number`, `onPageChange: (page: number) => void`; hai lưới vẽ phần đã chia, hạng dùng `offset + idx`, `gridAnimKey` tính theo truyện trên trang. Các kệ và ô thể loại vẫn nhận danh sách đầy đủ.
- `app/features/library/LibraryWorkspace.tsx`, `app/features/staff/CreatorLibrary.tsx`: truyền hai prop mới.
- `app/styles/features/library/library.css`: khoảng cách phía trên `.pager` trong thư viện.
- Test: `tests/unit/library/libraryFilters.test.ts`, `tests/unit/library/libraryUi.test.tsx`, và file mới `tests/unit/library/libraryPagination.test.tsx`. Fixture cũ được bổ sung hai prop mới; không sửa kỳ vọng cũ.

## 6. Trường hợp biên
- 0 truyện: giữ nguyên các trạng thái trống và lỗi hiện có, không có nút trang.
- Đúng 24 truyện: một trang, ẩn nút. 25 truyện: hai trang, trang 2 có một truyện.
- Đang ở trang 3, danh mục còn hai trang: hiện trang 2; nút "Trang trước" sang trang 1.

## 7. Test
- `paginateStories`: 0, 24, 25, 60 phần tử; trang vượt quá và trang nhỏ hơn 1.
- `LibraryStoriesView`: 30 truyện, trang 1 có 24 thẻ trong lưới, trang 2 có 6; tổng vẫn ghi 30; cả chế độ thường và chế độ lọc; 24 truyện thì không có nút trang.
- Sắp theo lượt đọc, trang 2: thẻ đầu mang hạng 25.
- `useLibraryDiscovery`: chuyển trang 2 rồi đổi từ khóa, từng bộ lọc hoặc cách sắp xếp thì về 1; danh sách truyện đổi mà bộ lọc không đổi thì giữ trang.
- Bấm "Trang sau" gọi `onPageChange` và chuyển focus tới tiêu đề lưới.

Chạy trong `src/`: `npx vitest run tests/unit/library tests/unit/staff`, `npm run typecheck:strict`, `npm run lint`, `npm run build`.

## 8. Ràng buộc và tài liệu
Không thêm thư viện. Không đổi dữ liệu nào được hiện: truyện vẫn phải qua duyệt như hiện nay. Không có tài liệu khác cần cập nhật.
