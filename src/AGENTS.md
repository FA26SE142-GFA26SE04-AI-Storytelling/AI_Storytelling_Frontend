<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Quy tắc kiến trúc frontend Taletale

Ứng dụng kể chuyện AI cho trẻ em, chủ đề "đầm sen" với linh vật ếch. Chỉ sửa frontend: **không thay đổi backend, API hay database**.

## 1. Cấu trúc thư mục

```
app/
├── page.tsx, layout.tsx, not-found.tsx   # Next.js App Router, chỉ một route "/"
├── icon.svg                              # Favicon (mặt ếch)
├── globals.css                           # Chỉ nạp Tailwind; xem styles/
├── styles/        tokens.css · base.css · shell.css · components/ · features/ (toàn bộ CSS tách riêng)
├── components/
│   ├── brand/     Linh vật và trang trí đầm sen (Frog, Lotus, PondBackdrop, LilyStepper, HeroPond)
│   └── shell/     Khung ứng dụng (AppShell, LoginScreen, nav.ts)
├── features/      Mỗi màn một thư mục; file CSS đặt tương ứng trong styles/features/<tên>/ và import qua `@/app/styles/...`
│   ├── home/ library/ review/ report/ safety/ kid/
│   ├── studio/          Studio tạo truyện (giao diện + useStoryPipeline)
│   └── story-workflow/  Logic nghiệp vụ tạo/duyệt truyện AI (hook + hàm thuần), không có JSX
├── context/       Auth, Theme, WorkspaceData (hồ sơ bé + số đếm truyện)
├── services/      Gọi API backend, mỗi nhóm endpoint một file
├── lib/           Hàm tiện ích: motion.ts (animejs), storyView.ts (định dạng truyện)
└── types/         Kiểu dữ liệu theo DTO backend
tests/unit/        Vitest, cấu trúc thư mục giống app/
```

## 2. Quy ước

- **Import**: dùng alias `@/app/...` khi đi ra ngoài thư mục hiện tại, `./` cho file cùng thư mục. Không dùng `../`.
- **Thêm một màn (không gian)**: khai báo id, nhãn, icon trong `components/shell/nav.ts`, tạo `features/<tên>/`, rồi thêm vào bảng `VIEWS` trong `components/shell/ParentShell.tsx` (khu phụ huynh) hoặc `PAGES` trong `features/staff/StaffApp.tsx` (khu nhân viên) bằng `dynamic(() => import(...), { loading: ... })`. Không `import` thẳng một màn vào hai file khung này: code của màn sẽ bị tải cùng mọi màn khác (test `screenSplitting` chặn). Component nhận `WorkspaceProps` (`go`, `onKid`).
- **CSS của màn**: màn vẫn tự import CSS nó cần, và file CSS đó phải có trong `components/shell/parentStyles.ts` hoặc `features/staff/staffStyles.ts` để mọi CSS nạp theo một thứ tự cố định. File mới thêm vào cuối; không đổi thứ tự các file cũ vì sẽ đổi giao diện.
- **Dữ liệu**: lấy hồ sơ bé và số đếm truyện (`storyCounts`) qua `useWorkspaceData()`; màn cần danh sách truyện thì tự tải. Gọi API qua `services/`, không `fetch` trực tiếp trong component. Logic nhiều bước (polling, duyệt) đặt trong hook ở `features/story-workflow/`.
- **Dữ liệu thật**: ứng dụng chỉ lấy dữ liệu từ API backend. Không thêm mock, seed, bộ máy mô phỏng hoặc fallback local vào `app/`; API chưa có trả trạng thái chưa hỗ trợ. Fixture và network doubles chỉ nằm trong `tests/`, không import vào ứng dụng. Quy tắc này theo yêu cầu xóa mock của người dùng ngày 22/10/2026.
- **Link từ email**: `next.config.ts` chuyển `/reset-password`, `/forgot-password` về `/?auth=...`; `LoginScreen` đọc các tham số này (`auth`, `token`, `email`).
- **Kích thước file**: component quá ~250 dòng thì tách theo vùng giao diện (xem `features/studio/`).

## 3. Giao diện

- **Màu**: chỉ dùng biến trong `styles/tokens.css` (`--primary`, `--surface`, `--line`…). Không viết mã màu cứng trong component; cần tông nhạt thì dùng `color-mix(in srgb, var(--primary) 14%, transparent)` (ngoại lệ được giữ: `#000` trong mask, nền trắng của mã QR, màu hình vẽ minh hoạ và ảnh xuất canvas).
- **Theme tối**: tự có khi dùng biến. Kiểm tra cả hai theme khi thêm giao diện.
- **Khung**: vùng lớn dùng `.pane` (`.pb` nội dung cuộn). Không dùng thanh tên ở đầu khung; tiêu đề mục dùng `.sec-h`, hàng nút của khung dùng `.pane-tools`. Nút dùng `.btn` + `.btn-p|s|g|ok|no|k`, đã có sẵn vân lá.
- **Cỡ chữ**: chỉ dùng thang `--fs-3xs|2xs|xs|sm|md|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl` trong `styles/tokens.css` (bậc 3xl trở lên chỉ cho số/emoji hiển thị lớn), không ghi px trực tiếp.
- **Ảnh**: dùng `components/SafeImage` thay cho `<img>`, ảnh lỗi tự hiện `public/default-image.svg`.
- **Form và xác nhận**: form điền thông tin dùng `components/Dialog` (popup); xoá, gỡ, lưu trữ phải qua `confirmDialog`; thông báo kết quả/lỗi sau thao tác hiện dạng toast (ToastHost tự chuyển `.notice`, thêm `data-inline-notice` nếu cần giữ tại chỗ); nút Lưu chỉ hiện khi form có thay đổi.
- **Chữ**: tiêu đề `.display` (Baloo 2), nội dung Nunito. Toàn bộ chữ hiển thị bằng tiếng Việt.
- **Icon**: `lucide-react`. Linh vật: `<Frog mood="idle|happy|think" />`.

## 4. Chuyển động

- Dùng animejs qua các hook trong `lib/motion.ts` (`useRiseIn`, `useGrowBars`, `useDrawDonut`, `usePop`, `useSwap`, `shake`, `bounce`, `circleReveal`, `useClickRipple`).
- Luôn tôn trọng `prefersReducedMotion()` và dọn animation trong cleanup (`anim.revert()`).
- Khi animation ghi đè style mà React cũng quản lý (chiều cao, thuộc tính SVG), lưu giá trị đích trong `data-*` để không đọc nhầm giá trị cũ.
