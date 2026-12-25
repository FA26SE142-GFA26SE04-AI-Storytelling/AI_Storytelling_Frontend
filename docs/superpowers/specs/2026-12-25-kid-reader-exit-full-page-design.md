# Nút "Cả trang" đổi thành "Thu nhỏ" khi đang xem cả trang

Trạng thái: người dùng đã duyệt ngày 25/12/2026. Codex hết hạn mức nên người dùng cho phép Claude code riêng task này.

## Lý do

Ở `/kid/read/:id`, bấm "Cả trang" thì tranh phủ kín màn hình, nhưng nút vẫn ghi "Cả trang" và chỉ đổi sang màu vàng. Người đọc không biết đó là nút để quay lại.

Nguyên nhân: trong `src/app/features/kid/ChildReader.tsx` (khoảng dòng 597), chữ và biểu tượng của nút là cố định. Chỉ `aria-pressed` và `title` đổi theo trạng thái.

## Mục tiêu

- Nút luôn nói đúng việc sẽ xảy ra khi bấm.

## Không làm

- Không bỏ nút khi đang xem cả trang: máy cảm ứng không có phím Esc nên cần nút để thoát.
- Không gọi Fullscreen API của trình duyệt.
- Không đổi nút phụ đề, "Chỉ nghe", loa, bố cục, CSS, hay bản Mobile.

## Quy tắc

| Trạng thái | Chữ | Biểu tượng lucide | `title` | Bấm vào |
|---|---|---|---|---|
| `captionMode` = false | Cả trang | `Maximize` | Xem tranh cả trang | `setCaption(true)` |
| `captionMode` = true | Thu nhỏ | `Minimize` | Về trang đọc thường | `setCaption(false)` |

- Chữ, biểu tượng, `title` và hành động đều dựa vào `captionMode` (trạng thái đang hiển thị), không dựa vào `captionOn` (lựa chọn đã lưu).
- Bỏ `aria-pressed` ở nút này: chữ đã đổi theo trạng thái, giữ thêm `aria-pressed` sẽ đọc thành "Thu nhỏ, đang bật". Nút vì thế giữ màu xanh ở cả hai trạng thái.
- Dùng chung một phần tử `<button>` để không mất focus bàn phím sau khi bấm.

## Trường hợp biên

- Truyện không có mốc thời gian chữ: nút mờ "Cả trang" và thông báo giữ nguyên.
- Nhấn Esc: thoát như cũ, nút trở lại "Cả trang".
- Đã lưu `kid-caption-mode=on`: vào thẳng chế độ cả trang, nút hiện "Thu nhỏ".
- Khi `captionOn` = true nhưng chế độ tạm tắt (đang luyện tập, đọc to): nút hiện "Cả trang"; bấm giữ lựa chọn là bật.

## File cần sửa

- `src/app/features/kid/ChildReader.tsx`: nút và import `Minimize`.
- `src/tests/smoke/core-flows.mjs`: thêm case `KidFullPageToggle`. Repo không có jsdom nên không dựng `ChildReader` trong Vitest; smoke chạy trình duyệt thật và đã có truyện mẫu có `wordTimingsJson`.

## Test

Viết trước, chạy thấy fail rồi mới sửa code. Dùng truyện có `wordTimingsJson`, màn ngang rộng từ 720px.

1. Ban đầu có nút "Cả trang", không có "Thu nhỏ". Bấm thì có "Thu nhỏ", không còn "Cả trang", `.kid-theater` có class `is-caption`.
2. Bấm "Thu nhỏ" thì trở lại "Cả trang", mất class `is-caption`, `localStorage['kid-caption-mode']` là `off`.
3. Nhấn Esc khi đang xem cả trang thì nút trở lại "Cả trang".

Lệnh, chạy trong `src/`: `SMOKE_CASES=KidFullPageToggle,KidScenePictures node tests/smoke/core-flows.mjs` (cần `next dev -p 3107`), `npm test`, `npx tsc --noEmit`, `npx eslint app/features/kid/ChildReader.tsx`.

## Tài liệu

Claude cập nhật dòng về nút "Cả trang" trong `TASKS.md` sau khi kiểm chứng xong.

## Ràng buộc

Không đổi API, DTO hay nội dung truyện. Không commit hoặc push.
