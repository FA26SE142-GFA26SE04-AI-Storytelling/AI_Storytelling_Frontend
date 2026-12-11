# Khung đối tác cho avatar của creator

Ngày: 11/12/2026 · Phạm vi: Backend (một trường trong `UserProfileDto`) + Frontend (khung avatar). Thay đổi nhỏ, hai repo. Tiếp nối `2026-12-11-partner-author-badge-design.md`.

## Lý do

Creator đã lên đối tác nhưng avatar của chính họ không có dấu hiệu gì. Khung vàng ở avatar cho creator thấy mình đang ở cấp đối tác mỗi khi dùng app. (Phụ huynh/người đọc nhận ra đối tác qua huy hiệu ở thư viện — đã làm ở spec trước; họ không thấy avatar của creator.)

## Mục tiêu / Không làm / Phản mục tiêu

- **Mục tiêu:** avatar góc phải (nút mở menu và dòng tên trong menu) và ảnh đại diện ở trang hồ sơ có khung vàng khi tài khoản là đối tác; trang hồ sơ có thêm huy hiệu "Đối tác".
- **Không làm:** cập nhật khung tức thì khi admin cấp/thu hồi lúc creator đang mở app (đổi sau khi tải lại trang hoặc đăng nhập lại); avatar ở màn khác.
- **Phản mục tiêu:** khung hiện cho phụ huynh/staff hoặc creator thường; khung làm lệch bố cục thanh trên.

## Phương án

1. **Chọn — Backend thêm `IsPartner` vào `UserProfileDto`** (`/Auth/me`, đăng nhập, cập nhật hồ sơ, đổi/gỡ ảnh đều dùng chung `MapToUserProfileDtoAsync`). Frontend đọc `user.isPartner` có sẵn trong `AuthContext`, không gọi thêm API.
2. Loại — Frontend gọi `GET /CreatorStatistics/content` khi mở app để lấy `tier`: chạy API thống kê nặng chỉ để lấy một trường; API lỗi thì mất khung.

Người dùng chọn phương án 1.

## Backend

- `UserProfileDto` (`Application/Features/Auth/DTOs/AuthDtos.cs`): thêm `public bool IsPartner { get; set; }` sau `Status`.
- `AuthService.MapToUserProfileDtoAsync`: `IsPartner = user.CreatorTier == CreatorTier.Partner`.
- Không đổi schema/route.
- Test (`tests/StoryPlatform.UnitTests/Features/Auth/AuthServiceTests.cs`, dùng harness có sẵn): `GetCurrentUserProfileAsync` với tài khoản `CreatorTier.Partner` → `IsPartner == true`; `Standard` → `false`.

## Frontend

- Kiểu user trong `app/types/auth.ts` (cả hai interface đang có `avatarUrl`): thêm `isPartner?: boolean`.
- **Avatar góc phải** (`components/shell/AccountMenu.tsx`): khi `user?.isPartner`, hai span `.av.me` (nút và trong menu) thêm class `is-partner`; nút có `title` thêm " · Nhà sáng tạo đối tác" sau email. CSS: `.av.me.is-partner { box-shadow: 0 0 0 2px var(--gold-deep); }` cộng một chấm huy chương nhỏ ở góc dưới phải (pseudo-element, nền `var(--gold)`), chỉ dùng token màu, không làm đổi kích thước ô (dùng `box-shadow`, không dùng `border`).
- **Trang hồ sơ** (`features/account/ProfileSection.tsx`): khi `user?.isPartner`, ảnh/ô chữ cái 72px đổi viền từ `var(--line)` sang `var(--gold-deep)`; ô "Loại tài khoản" hiện `PartnerBadge` sau tên vai trò.
- Thiếu trường (backend cũ) hoặc `false` → như cũ.
- CSS đặt trong `app/styles/` (khung avatar ở `shell.css` cạnh `.av`); kiểm tra theme sáng và tối.

## Trường hợp biên

- Phụ huynh/staff: `CreatorTier` mặc định `Standard` → không khung.
- `localStorage` còn user cũ không có `isPartner`: không khung cho tới khi `/Auth/me` trả về (đã gọi lại mỗi lần tải trang).
- Màn hình mobile: `.acc-pick .av` vẫn hiện (theo `mobile.css`), khung đi theo.

## Test Frontend

- `AccountMenu`: `isPartner: true` → nút có `av me is-partner`; `false`/thiếu → không có.
- `ProfileSection`: `isPartner: true` → có `partner-badge` và viền `var(--gold-deep)`; thiếu → không.

## Quyết định do Claude chọn

- Tên trường `isPartner` (bool), cùng kiểu với `authorIsPartner`.
- Khung = viền vàng 2px bằng `box-shadow` + chấm huy chương ở góc avatar thanh trên; trang hồ sơ thêm huy hiệu "Đối tác" ở ô "Loại tài khoản".
