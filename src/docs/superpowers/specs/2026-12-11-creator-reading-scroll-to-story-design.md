# Tab Lượt đọc: bấm "Xem riêng" tự cuộn lên phần thống kê — Thiết kế

Ngày: 2026-12-11
Phạm vi: Frontend (`AI_Storytelling_Frontend/src`), màn Thống kê của Creator, tab Lượt đọc (`/staff/stats?tab=reading`)

## 1. Lý do

Ở tab Lượt đọc, bảng "Theo từng truyện" nằm cuối trang và có thể dài. Khi Creator bấm **Xem riêng** ở một dòng phía dưới, `CreatorReadingTab` cập nhật dòng "Đang xem riêng «…»", các thẻ KPI, biểu đồ 6 tháng và phễu ở **đầu** tab, nhưng trang vẫn đứng yên ở bảng. Creator phải tự cuộn lên mới thấy biểu đồ, và dễ tưởng bấm nút không có tác dụng.

## 2. Mục tiêu / Không làm / Phản mục tiêu

**Mục tiêu**
- Bấm **Xem riêng** trên một truyện thì trang tự cuộn mượt lên dòng "Đang xem riêng «…»" (đầu phần thống kê), để thấy ngay KPI và biểu đồ của truyện đó.

**Không làm**
- Không đổi bố cục, dữ liệu, API hay cách tính số liệu.
- Không đổi tab Thu nhập hay các tab khác.
- Không thêm popup hay dòng mở rộng trong bảng (đã cân nhắc và người dùng chọn tự cuộn).

**Phản mục tiêu**
- Cuộn khi tab vừa mở lần đầu hoặc khi đổi kỳ/bộ lọc mà không bấm Xem riêng.
- Cuộn khi bấm **Xem tất cả** (nút này đã ở đầu trang).
- Dùng `window.scrollTo` cố định toạ độ: trang chạy trong khung `.pane` / `.pb` có thanh cuộn riêng, nên phải cuộn theo phần tử.

## 3. Phương án

Trong `CreatorReadingTab.tsx`:
1. Gắn `ref` cho phần tử đầu phần thống kê, là khối `.creator-reading-selection` ("Đang xem riêng «…»").
2. Khi người dùng bấm Xem riêng (`selectStory(story)` với `story` khác null và khác truyện đang chọn), đánh dấu "cần cuộn" (ví dụ một `useRef<boolean>`). Sau khi render xong (`useEffect` phụ thuộc `selectedStoryId`), nếu cờ bật và phần tử tồn tại:
   - gọi `element.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })`, với `prefersReducedMotion` lấy từ `@/app/lib/motion`;
   - chuyển focus vào khối đó bằng `focus({ preventScroll: true })` (khối có `tabIndex={-1}`) để người dùng bàn phím/trình đọc màn hình biết nội dung đã đổi;
   - tắt cờ.
3. Bấm Xem riêng lại đúng truyện đang chọn thì `selectStory` hiện trả về sớm. Trường hợp này vẫn cuộn lên (người dùng có thể đã cuộn xuống lại), nhưng không gọi API.

## 4. Trường hợp biên

| Tình huống | Kết quả |
|---|---|
| Bấm Xem riêng ở dòng cuối bảng | Cuộn mượt tới "Đang xem riêng «…»" |
| Bấm Xem riêng lại đúng truyện đang chọn | Vẫn cuộn lên, không tải lại dữ liệu |
| Bấm Xem tất cả | Không cuộn |
| Đổi kỳ, đổi bộ lọc, mở tab lần đầu | Không cuộn |
| Bật "giảm chuyển động" trong hệ điều hành | Nhảy ngay, không cuộn mượt |
| Kỳ đang xem không có dữ liệu (`StatsEmpty`) | Vẫn cuộn tới dòng "Đang xem riêng", dòng này luôn hiện khi có truyện được chọn |

## 5. File cần sửa
- `app/features/staff/CreatorReadingTab.tsx`
- `app/styles/features/staff/creator-statistics/CreatorStatistics.css`: chỉ nếu cần `scroll-margin-top` để khối không bị header dính che (dùng biến/khoảng cách có sẵn) và bỏ viền focus mặc định thô (giữ `:focus-visible` rõ ràng bằng token).
- `tests/unit/staff/creatorStatistics.test.tsx`

## 6. Test cần viết
Mock `Element.prototype.scrollIntoView` (jsdom không có):
1. Bấm "Xem riêng" ở một dòng → `scrollIntoView` được gọi đúng một lần trên khối "Đang xem riêng", với `block: 'start'`.
2. Bấm "Xem tất cả" → không gọi `scrollIntoView`.
3. Render tab lần đầu (chưa chọn truyện) → không gọi `scrollIntoView`.
4. Bấm "Xem riêng" lại đúng truyện đang chọn → gọi `scrollIntoView` lần nữa, service `reading` không bị gọi thêm.
5. `prefersReducedMotion` trả true (mock `matchMedia`) → `behavior: 'auto'`.

## 7. Ràng buộc
- Theo `src/AGENTS.md`: import alias `@/app/...`, màu và cỡ chữ chỉ dùng token, chữ hiển thị tiếng Việt.
- Không đổi API, type hay service.

## 8. Lệnh kiểm chứng
Chạy trong `AI_Storytelling_Frontend/src`:
```powershell
npx vitest run tests/unit/staff
npx tsc --noEmit -p .
npm run build
```
