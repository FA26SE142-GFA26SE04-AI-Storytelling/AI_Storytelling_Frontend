# Huy hiệu tác giả đối tác trong thư viện

Ngày: 11/12/2026 · Phạm vi: Backend (một trường mới trong DTO truyện) + Frontend (hiển thị). Thay đổi nhỏ, hai repo.

## Lý do

Nhà sáng tạo được cấp đối tác nhưng phụ huynh và người đọc không có cách nào nhận ra. Mục tiêu là để **phụ huynh và người đọc** thấy ngay tác giả nào là nhà sáng tạo đối tác khi duyệt thư viện. Hiện API truyện chỉ trả `AuthorName`, phụ huynh không gọi được API admin, nên không làm được chỉ bằng frontend.

## Mục tiêu / Không làm / Phản mục tiêu

- **Mục tiêu:** ba chỗ người đọc gặp tên tác giả trong thư viện có dấu đối tác: thẻ truyện, popup chi tiết, khung "Tác giả nổi bật".
- **Không làm:** khung trên avatar của chính creator (góc phải, trang hồ sơ); trang hồ sơ công khai của tác giả; màn của bé (Kid). Có thể làm sau.
- **Phản mục tiêu:** huy hiệu còn hiện khi admin đã thu hồi cấp; huy hiệu hiện cho tác giả không phải đối tác; làm chậm thư viện thấy rõ.

## Phương án

1. **Chọn — Backend thêm `AuthorIsPartner` vào `StoryDto`, tính từ cấp hiện tại của tác giả.** Luôn khớp cấp hiện tại; thu hồi là mất ngay. Navigation `story.Author` đã được nạp để lấy `AuthorName`, nên không thêm truy vấn.
2. Loại — Lưu cấp vào truyện lúc xuất bản: tác giả bị thu hồi vẫn mang huy hiệu ở truyện cũ, gây hiểu sai cho phụ huynh.
3. Loại — API công khai riêng trả danh sách tác giả đối tác: thêm endpoint và một lần gọi nữa mà không được gì hơn phương án 1.

Người dùng chọn phương án 1.

## Backend

- `StoryDto` (`Application/Features/Stories/DTOs/StoryDtos.cs`): thêm `public bool AuthorIsPartner { get; set; }`, ngay sau `AuthorName`. Các DTO kế thừa (`CommunityStoryDto`…) tự có.
- `StoryService.MapToStoryDto`: `dto.AuthorIsPartner = story.Author?.CreatorTier == CreatorTier.Partner;`
- Quy tắc: `true` chỉ khi tác giả hiện có `CreatorTier.Partner`. Không có Author (null) → `false`. Phụ huynh có `CreatorTier` mặc định `Standard` → `false`.
- Không đổi schema, không migration, không đổi route.
- Test (`StoryService`): tác giả Partner → `true`; Standard → `false`; Author null → `false`; sau khi đổi cấp về Standard, lần map sau trả `false`.
- Cập nhật mô tả DTO trong tài liệu API nếu repo có tài liệu liệt kê trường của `StoryDto`.

## Frontend

- Kiểu: thêm `'authorIsPartner'?: boolean` vào các kiểu truyện trong `app/types/backendContracts.ts` đang có `authorName` cho truyện thư viện (tuỳ chọn để không vỡ khi backend cũ chưa trả).
- Component dùng chung mới `app/components/PartnerBadge.tsx`: pill nhỏ, icon `Award` (lucide) + chữ "Đối tác", `title="Nhà sáng tạo đối tác"`. Màu theo token: nền `color-mix(in srgb, var(--gold) 22%, transparent)`, chữ `var(--warn-ink)`; cỡ chữ `--fs-xs`. CSS ở `app/styles/components/`.
- **Thẻ truyện** (`LibraryCards.tsx`, dòng tác giả): huy hiệu sau tên khi `story.raw.authorIsPartner`. Tên vẫn cắt `…` khi dài, huy hiệu không bị cắt.
- **Popup chi tiết** (`LibraryDetailDialog.tsx`, dòng "Người tạo"): huy hiệu sau tên.
- **Tác giả nổi bật** (`libraryFilters.ts` → `LibraryAuthor` thêm `isPartner: boolean`, lấy `true` nếu bất kỳ truyện nào của tác giả có `authorIsPartner`; `LibraryExtraFilters.tsx`): ô chữ cái `.lib-author-initial` có thêm class `is-partner` → viền 2px `var(--gold-deep)`; cạnh tên hiện `PartnerBadge`.
- Chỉ hiện khi trường là `true`; thiếu trường hoặc `false` thì giao diện như cũ.
- Kiểm tra cả theme sáng và tối.

Sketch thẻ truyện:

```
[ảnh bìa]
Ếch con qua suối
Đặng Lê Anh Tuấn  [🏅 Đối tác]
```

## Trường hợp biên

- Tác giả bị thu hồi cấp: lần tải thư viện sau không còn huy hiệu.
- Truyện của phụ huynh / truyện AI: không có huy hiệu (tác giả không phải Partner).
- Tên tác giả dài trên thẻ hẹp: tên cắt `…`, huy hiệu giữ nguyên.
- Backend chưa deploy (không có trường): frontend không hiện gì, không lỗi.

## Test Frontend

- `PartnerBadge` render chữ "Đối tác" và `title`.
- `LibraryCards` / `LibraryDetailDialog`: có huy hiệu khi `authorIsPartner: true`; không có khi `false` hoặc thiếu.
- `collectLibraryAuthors`: `isPartner` đúng khi một truyện của tác giả có cờ; `false` khi không truyện nào có.
- `LibraryTopAuthors`: ô chữ cái có class `is-partner` và huy hiệu với tác giả đối tác.

## Ràng buộc

- Frontend: chỉ dùng token màu, thang cỡ chữ; icon lucide; import theo alias `@/app/...`.
- Backend: không đổi schema/route; giữ nguyên ràng buộc an toàn trẻ em (thay đổi chỉ là hiển thị).
- Thứ tự deploy: backend trước, frontend sau (frontend chịu được thiếu trường).

## Các quyết định do Claude chọn (người dùng xem lại)

- Tên trường `authorIsPartner` (bool) thay vì trả chuỗi cấp, để tránh lặp lại lỗi `Partner`/`PartnerCreator` vừa sửa.
- Chữ huy hiệu "Đối tác", tông vàng; viền vàng cho ô chữ cái ở "Tác giả nổi bật".
- Không làm khung avatar của chính creator trong đợt này.
