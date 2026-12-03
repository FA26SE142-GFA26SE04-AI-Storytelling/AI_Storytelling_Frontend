# Giữ khung trang vận hành (staff) khi đổi mục trên sidebar

## Lý do

Trên `/staff/<section>`, mỗi lần bấm một mục ở sidebar, toàn bộ giao diện "giựt": sidebar, nền đầm sen, header nháy lại, animation chạy lại, vị trí cuộn của sidebar mất.

Nguyên nhân gốc: `StaffApp` được render trong `app/staff/[section]/page.tsx`. Sidebar gọi `go()` → `onNavigate` → `router.push("/staff/<mục>")`. Với App Router (Next 16.4.6), đổi giá trị của dynamic segment `[section]` là chuyển sang **một page khác**, nên React gỡ và dựng lại cả cây `StaffApp`. Tài liệu Next (`node_modules/next/dist/docs/01-app/01-getting-started/03-layouts-and-pages.md`) ghi: chỉ **layout** "preserve state, remain interactive, and do not rerender" khi điều hướng. Kéo theo khi remount:

- `AdminSidebar`, `PondBackdrop`, header bị dựng lại; `useRiseIn` và animation chạy lại.
- `useMyAccess` về `map = null`, `ready = false` rồi gọi lại API → `visibleNav`, badge và `allowed` đổi trạng thái trong lúc chờ.
- `useAdminTodo`, badge kiểm duyệt gọi lại API.
- `router.push` không có `{ scroll: false }` nên trang nhảy về đầu.

`StaffApp` vốn đã tự đồng bộ `initialSection`/`initialTarget` qua `useEffect` (StaffApp.tsx dòng 260–264), nên nó **không cần** remount để đổi mục.

## Mục tiêu

- Đổi mục trên sidebar (và nav trên header/thanh tab mobile) chỉ thay vùng nội dung `main.stage`; sidebar, header, nền giữ nguyên instance.
- URL vẫn là `/staff/<section>?storyId=...`; nút Back/Forward, tải lại trang, mở link trực tiếp vẫn đúng mục.

## Không làm

- Không đổi `StaffApp`, `AdminSidebar`, CSS, API, DTO.
- Không sửa `app/app/[workspace]` (không gian phụ huynh có cùng mẫu; xử lý riêng nếu người dùng muốn).

## Phương án đã chọn

Chuyển phần render `StaffApp` từ page lên **layout client** `app/staff/layout.tsx`:

1. Tạo `app/staff/layout.tsx` (`"use client"`):
   - Đọc `section` bằng `useParams()`; `storyId` bằng `useSearchParams()` → `positiveStoryId`.
   - Bọc phần đọc `useSearchParams` trong `<Suspense>` (fallback `<div className="splash">Đang mở khu vực vận hành…</div>`).
   - Khi **không có** `section` (đang ở `/staff`, trang index chuyển hướng): chỉ render `children`.
   - Khi có `section`: chuyển nguyên logic hiện tại của `StaffSectionInner` (kiểm phiên, chuyển hướng `/login`, `/app/library`, `CreatorApplicantScreen`, `useClickRipple`, `onNavigate`) sang đây và render `<StaffApp .../>`. Không render `children` trong nhánh này (page con trả `null`).
2. `app/staff/[section]/page.tsx` chỉ còn `export default function StaffSectionPage() { return null; }`.
3. Trong `onNavigate`, `router.push(\`/staff/${nextSection}${q}\`, { scroll: false })` (giống nhánh events đã có).
4. `app/staff/page.tsx` giữ nguyên.

`StaffApp` vẫn có `key={role:userId}` bên trong nên đổi tài khoản vẫn reset như cũ. `View` vẫn có key theo `page.id:target` nên nội dung mục vẫn mount mới mỗi lần đổi mục (đúng hành vi hiện tại).

## Trường hợp biên

- Back/Forward: `useParams` đổi → `initialSection` đổi → effect trong `StaffApp` set `pageId`. Không remount.
- `go()` bị `leaveGuard` chặn: không push URL, không đổi gì (giữ hành vi cũ).
- `section` không hợp lệ: `StaffApp` tự fallback như cũ.
- `/staff` → index page `router.replace` sang `/staff/<mục>`; layout lúc đó mới mount `StaffApp` lần đầu.

## Test cần viết

`tests/unit/staff/staffLayout.test.tsx` (Vitest + Testing Library, mock `next/navigation`, `useAuth`, và `StaffApp` bằng component giả ghi nhận số lần mount qua `useEffect(() => { mounts++ }, [])` và hiện `initialSection`):

1. Render layout với `section = "permissions"`, rồi rerender với `section = "audit"` → `StaffApp` giả chỉ mount **1 lần**, prop `initialSection` đổi thành `"audit"`.
2. `section` rỗng → render `children`, không render `StaffApp`.
3. Gọi `onNavigate("audit", 5)` → `router.push` được gọi với `"/staff/audit?storyId=5"` và `{ scroll: false }`.
4. Chưa đăng nhập → `router.replace("/login")`.

## Kiểm chứng

`npx vitest run tests/unit/staff`, `npm test`, `npm run lint`, `npm run build`.

## Tài liệu

Không cần cập nhật tài liệu khác.
