# Tải khu phụ huynh, khu nhân viên và sảnh của bé nhanh hơn

Ngày: 2026-12-23. Trạng thái: đã duyệt ngày 23/12/2026.

Phạm vi hai repo: phần lớn ở `AI_Storytelling_Frontend`, thêm một API đọc ở `AI_Storytelling_Backend`.

## 1. Lý do

Kích thước JS đo trên bản build production ngày 23/12/2026 (gzip, tổng các chunk mà trang khai báo tải ngay). Phần còn lại đếm từ code, chưa đo trên hệ thống chạy thật.

| Vấn đề | Hiện tại |
|---|---|
| Khu phụ huynh `/app/[workspace]` | 425 KB JS. `ParentShell.tsx` import sẵn mọi màn và cả `KidMode` |
| Khu nhân viên `/staff/[section]` | 492 KB JS. `StaffApp.tsx` import sẵn mọi màn của cả ba vai trò, nên Creator cũng tải code của Admin |
| Để so sánh: khu của bé `/kid` | 152 KB JS |
| `WorkspaceDataContext` | Vào khu phụ huynh là tải **mọi** truyện của tài khoản, mỗi lượt 100 truyện, kèm ảnh bìa và chủ đề. Thanh menu chỉ cần số truyện chờ duyệt; chỉ màn Báo cáo dùng danh sách, và cũng chỉ cần các con số cùng 12 truyện mới nhất |
| Sảnh của bé (`ConnectedKidHome`) | Gọi `GET /ChildAccessCredential/me` hai lần khi mở: một lần lấy tên và chức năng bị tắt, một lần trong `useChildStatus` |
| Ảnh trong danh sách | Phần lớn chỗ dùng `SafeImage` tải ngay cả ảnh nằm ngoài màn hình |

## 2. Phạm vi

**Mục tiêu**

- Người dùng chỉ tải code của khung trang và màn đang mở.
- JS mà trang khai báo tải ngay của `/app/[workspace]` và `/staff/[section]` còn tối đa 200 KB (gzip). Không đạt thì báo số đo thật và lý do; không tự tách thêm ngoài phạm vi.
- Vào khu phụ huynh không tải danh sách truyện, trừ màn cần danh sách.
- Mở sảnh của bé chỉ gọi `/me` một lần.

**Không làm**

- Không đổi giao diện, đường dẫn, quyền, thứ tự menu.
- Không đổi cách `CreatedStories` tải truyện: màn này lọc và tìm trên toàn bộ danh sách ở máy người dùng.
- Không chuyển `WorkspaceDataProvider` lên layout.
- Không tách nhỏ bên trong từng màn.
- **Không đổi các câu nói của Tale từ WAV sang MP3.** Mỗi câu chỉ tải khi cần phát, khoảng 200 KB. Máy phát triển không có công cụ chuyển đổi, và tên file đang được test khóa lại. Lợi ích nhỏ so với phần còn lại.

**Phản mục tiêu**

- Chuyển màn nhanh hơn lần đầu nhưng làm vỡ CSS của màn khác.
- Người dùng gặp trang trắng khi tải code của một màn bị lỗi.
- Phụ huynh hoặc bé thấy khu người lớn trong lúc chờ tải khu của bé.
- Số đếm trên menu và màn Báo cáo khác với danh sách truyện.

## 3. Phương án

**Tách JS**

| Phương án | Đánh giá |
|---|---|
| A. `next/dynamic` cho từng màn trong `VIEWS` và `PAGES` **(chọn)** | Ít sửa, giữ nguyên bảng khai báo trang và mọi quy tắc chọn trang |
| B. Mỗi màn thành một route riêng | Next tự tách, nhưng phải viết lại điều hướng, quyền, chặn rời trang và lưu trang đang mở |
| C. Chỉ tách khu nhân viên theo vai trò | Creator nhẹ hơn, nhưng Admin và phụ huynh gần như không đổi |

**Số truyện chờ duyệt**

| Phương án | Đánh giá |
|---|---|
| A. API trả số truyện theo nhóm trạng thái **(chọn)** | Một truy vấn gộp. Frontend vẫn dùng `statusKey` để xếp nhóm, nên quy tắc trạng thái chỉ có một bản |
| B. Thêm bộ lọc trạng thái vào `GET /Story` rồi đọc `totalCount` | Không đủ cho màn Báo cáo, phải gọi nhiều lần |
| C. Chỉ hoãn tải danh sách | Vẫn tải hết truyện, chỉ muộn hơn |

## 4. Quy tắc

### R1. Mỗi màn là một chunk riêng

- `ParentShell.tsx`: mọi màn trong `VIEWS` và `KidMode` dùng `dynamic(() => import("..."), { loading })`.
- `StaffApp.tsx`: mọi màn trong `PAGES` dùng cùng cách. Màn export có tên thì trả đúng export đó trong `import().then(...)`.
- Lời gọi `dynamic` đặt ở đầu module, đường dẫn viết rõ trong `import()`, theo yêu cầu của Next.
- Khung trang vẫn import tĩnh: `AppShell`, `AdminSidebar`, `NotificationBell`, `AccountMenu`, `adminTodo`, `staffAccess`.
- File khung không được import tĩnh bất cứ thứ gì từ file của một màn. Cụ thể, `ROADMAP_REVIEW_NOTIFICATION_FLAG` và `ROADMAP_REVIEW_NOTIFICATION_EVENT` chuyển từ `RoadmapTemplates.tsx` sang file nhỏ `roadmapReviewNotification.ts`; cả hai nơi import từ đó. Chỉ `import type` là được phép.
- Trong lúc tải, vùng nội dung hiện `<div className="splash">Đang mở trang…</div>`. Menu vẫn bấm được.
- Khi `KidMode` đang tải, lớp phủ toàn màn hình (`className="kid"`, `role="dialog"`) phải hiện ngay như `kidPending` hiện nay, và khu phụ huynh phía sau vẫn `inert`.
- Mở "Lộ trình mẫu" từ thông báo vẫn vào đúng tab duyệt khi code của màn chưa tải xong: cờ trong `sessionStorage` được đọc lúc màn dựng lần đầu, sự kiện dùng cho trường hợp màn đang mở.

### R2. Tải code thất bại thì có cách thoát

Sau mỗi lần deploy, tab đang mở có thể xin một chunk không còn tồn tại. App hiện không có error boundary nào.

- Thêm `components/ScreenBoundary.tsx` bọc vùng nội dung của hai khung và `KidMode`.
- Khi lỗi, hiện "Chưa mở được trang này. Bạn tải lại trang nhé." và nút "Tải lại trang" (`window.location.reload()`). Không tự tải lại, để không lặp vô hạn và không mất nội dung đang soạn.
- Chuyển sang màn khác thì boundary tự về trạng thái bình thường.
- Lỗi được ghi `console.error`; không hiện chi tiết kỹ thuật cho người dùng.
- Boundary của `KidMode` có thêm nút "Thoát", gọi `onExit`.

### R3. CSS nạp cùng khung trang, theo một thứ tự cố định

**Thay đổi khi triển khai (23/12/2026):** ban đầu quy tắc này là "mỗi màn tự import CSS nó cần". So ảnh cho thấy cách đó làm lệch giao diện, nhất là ở 390 px: `mobile.css` nạp trước CSS của màn, và kết quả đổi theo thứ tự mở màn. Vì vậy chỉ tách JS. CSS của mọi màn nằm trong `components/shell/parentStyles.ts` và `features/staff/staffStyles.ts`, đúng thứ tự của bản build trước khi tách. Các bước so ảnh bên dưới giữ nguyên.

Hiện CSS của mọi màn được nạp cùng lúc, nên một màn có thể đang dùng nhờ CSS do màn khác import. Tách chunk sẽ làm lộ chỗ thiếu và có thể đổi thứ tự CSS.

- Trước khi tách: chụp ảnh từng màn của bốn vai trò trên bản build production, bằng dữ liệu giả của smoke test, ở 1366 px và 390 px.
- Sau khi tách: mở **thẳng** từng màn bằng URL, chụp lại và so sánh. Có khác biệt thì sửa danh sách CSS của khung trang.
- Mở thêm chuỗi chuyển màn A → B → A cho các màn dùng chung `library.css`, `created.css`, `children.css`, `review-tools.css`, `moderator-workspaces.css`, vì CSS nạp sau có thể đè CSS nạp trước.
- Không đổi nội dung file CSS, trừ khi thứ tự nạp gây lệch mà import không sửa được. Khi đó dừng lại và báo.

### R4. API đếm truyện (Backend)

`GET /api/v1/Story/summary`, quyền `Parent.StoryAuthor` như `GET /Story`.

```json
{ "groups": [ { "status": "Ready", "isPublished": false, "source": "Ai", "count": 12 } ] }
```

- Người dùng lấy từ token. Không nhận tham số nào.
- Tập truyện đúng bằng `GET /Story` không có bộ lọc: `Scope == Parent`, đúng tác giả, bỏ truyện do trình soạn thảo thủ công tạo, bỏ truyện đã xóa.
- `status` và `source` dùng đúng chuỗi mà `StoryDto` trả.
- Một truy vấn `GROUP BY` trong DB. Không nạp truyện về RAM, không trả nội dung hay tên truyện.
- Không có truyện: `groups` là mảng rỗng.
- Không cache.

### R5. Khu phụ huynh dùng số đếm

- `WorkspaceDataContext` bỏ `stories`, `storiesLoading`, `reviewQueue`; thêm `storyCounts` tính từ `groups`:
  - `total`, `ai`: `ai` dùng cùng cách nhận biết nguồn AI với `toCard`.
  - `ok`, `wait`, `draft`: theo tông màu của `STATUS[statusKey(...)]`; trạng thái lạ tính là `draft`, như `toCard`. Truyện bị chặn (tông `flag`) chỉ tính vào `total`, như màn Báo cáo hiện nay.
  - `review`: số truyện có `statusKey` là `content_review`.
- Quy tắc xếp nhóm nằm trong `lib/storyView.ts` và dùng chung với `toCard`, không viết bản thứ hai.
- `reload()` giữ tên và thời điểm gọi (lúc mở, sau khi duyệt, hủy hoặc bỏ truyện), nhưng chỉ tải lại số đếm.
- Tải số đếm lỗi thì giữ số cũ và hiện "Lỗi kết nối" như hiện nay.
- Phản hồi của lần gọi cũ về sau lần gọi mới thì bị bỏ.
- `ReportWorkspace` lấy các con số và biểu đồ từ `storyCounts`; bảng "Nhật ký truyện gần đây" tự gọi `getStories({ pageIndex: 1, pageSize: 12, isDescending: true })`. Bảng lỗi không làm mất các con số, và ngược lại.
- Trong lúc bảng đang tải, không hiện câu "Chưa có dữ liệu."

### R6. Sảnh của bé gọi `/me` một lần

- `useChildStatus` trả thêm tên bé, danh sách chức năng bị tắt, cờ đã nhận phản hồi lần đầu và lỗi của lần đầu. `ConnectedKidHome` dùng các giá trị này và bỏ lần gọi riêng.
- Giữ kiểm tra `childProfileId` của phản hồi phải khớp bé đang mở. Không khớp thì xử lý như lỗi hiện nay.
- Lần đầu lỗi: hiện lỗi như hiện nay, chức năng bị tắt giữ giá trị mặc định, và sảnh không bị kẹt ở trạng thái chờ.
- Lần sau lỗi: giữ giá trị cũ, không báo.
- Lần gọi đầu bị hủy vì có lần gọi mới hơn: chờ lần mới, không coi là lỗi.
- **Hành vi đổi:** danh sách chức năng bị tắt được cập nhật mỗi phút cùng giờ đọc, thay vì chỉ lúc mở sảnh. Khi một chức năng bị tắt trong lúc bé đang dùng, bé rời khu đó trong khoảng một phút. Truyện đang đọc không bị đóng vì lý do này.

### R7. Ảnh trong danh sách tải khi cần

Thêm `loading="lazy"` tại chỗ dùng, đặt trước `src`:

- `EventListView`, `KidJourneyPath`, `CoverPickerDialog`, `MediaAssets`, danh sách trong `BadgeManagement`, `OverviewTab` (huy hiệu), `SummaryPart`, `ChangePartsEditor`, `PublicReviewEvidence`.

`SafeImage` không đổi mặc định, vì nó còn dùng cho mã QR, ảnh kéo thả và tranh trong màn đọc, là những ảnh phải hiện ngay. Ảnh qua `AuthedMedia` không đổi, vì được tải bằng JS trước khi gắn vào trang.

## 5. File cần sửa

| Repo | File | Quy tắc |
|---|---|---|
| Frontend | `components/shell/ParentShell.tsx`, `features/staff/StaffApp.tsx` | R1, R2 |
| Frontend | `features/staff/RoadmapTemplates.tsx`; **tạo** `features/staff/roadmapReviewNotification.ts` | R1 |
| Frontend | **tạo** `components/ScreenBoundary.tsx` | R2 |
| Frontend | **tạo** `components/shell/parentStyles.ts`, `features/staff/staffStyles.ts` | R3 |
| Frontend | `context/WorkspaceDataContext.tsx`, `components/shell/AppShell.tsx`, `features/report/ReportWorkspace.tsx`, `lib/storyView.ts`, `services/storyService.ts`, `types/story.ts` | R5 |
| Frontend | `features/kid/useChildStatus.ts`, `features/kid/ConnectedKidHome.tsx` | R6 |
| Frontend | 9 file ở R7 | R7 |
| Frontend | `src/docs/core-api-coverage.json` (tạo lại bằng `scripts/audit-core-api.mjs --write`) | R4 |
| Backend | `StoryController.cs`, `IStoryService.cs`, `StoryService.cs`, `StoryDtos.cs` | R4 |

Đường dẫn Frontend tính từ `src/app/`, trừ khi ghi rõ.

## 6. Test

**Backend** (`ParentStoryReadAccessTests`)

- Chỉ đếm truyện của người gọi; truyện của phụ huynh khác và truyện Creator không được tính.
- Tổng `count` bằng `totalCount` của `GET /Story` không bộ lọc trên cùng dữ liệu, gồm truyện tự soạn, truyện nhập cũ không có `CreateOperationId`, truyện nháp và truyện đã công khai.
- Cùng trạng thái nhưng khác `isPublished` hoặc `source` thành hai nhóm.
- Không có truyện: mảng rỗng.
- `status` và `source` trùng chuỗi trong `StoryDto`.
- Truy vấn gộp dịch được sang SQL Postgres (`ToQueryString()`, ngoài repo).

**Frontend**

- `storyCounts`: cộng đúng từng tông; `isPublished` ưu tiên hơn `status`; trạng thái lạ tính là `draft`; mảng rỗng ra toàn 0; kết quả trùng với việc chạy `toCard` trên từng truyện tương ứng.
- `WorkspaceDataProvider`: vào khu phụ huynh không gọi `getStories`; `reload()` gọi lại số đếm; lỗi thì giữ số cũ; phản hồi cũ bị bỏ.
- `ReportWorkspace`: bảng lỗi vẫn hiện các con số; đang tải thì không hiện "Chưa có dữ liệu.".
- Kiểm tra mã nguồn: `ParentShell.tsx` và `StaffApp.tsx` không import tĩnh component của màn nào; mọi trang trong `PAGES` và `VIEWS` đều có component tải động.
- `ScreenBoundary`: màn ném lỗi thì hiện thông báo và nút; đổi màn thì hết lỗi; boundary của `KidMode` thoát được.
- `useChildStatus`: mở sảnh chỉ gọi `/me` một lần; sai `childProfileId`; lần đầu lỗi; lần sau lỗi giữ giá trị cũ; lần đầu bị hủy bởi lần mới; chức năng bị tắt được cập nhật ở lần hỏi sau.
- Các test đang có (`staffNavCoverage`, `staffPageAccess`, `adminSidebar`, `staffLayout`, `libraryUi`, `kidFeatures`) giữ nguyên kỳ vọng.

**Kiểm chứng cuối**

- `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run test:smoke`.
- Đo lại JS theo từng route bằng cùng cách ở mục 1, và JS thật sự tải khi mở `/app/library`, `/staff/overview` của từng vai trò.
- So ảnh theo R3.
- Chặn request của một chunk trong trình duyệt để xem thông báo ở R2.

## 7. Thứ tự và rủi ro

- **Deploy Backend trước.** Nếu Frontend lên trước, số đếm lỗi, menu không hiện số truyện chờ duyệt và khu phụ huynh báo "Lỗi kết nối".
- Một branch và một PR cho mỗi repo (chốt khi viết plan). Chia đôi phần Frontend không giúp gì, vì PR Frontend nào cũng phải chờ người dùng xem lại giao diện, còn Backend chỉ thêm một API nên lên trước được ngay.
- Lần đầu mở mỗi màn phải chờ tải code của màn đó. Những lần sau trình duyệt lấy từ cache.
- Rủi ro lớn nhất là CSS (R3). Vì vậy bước chụp ảnh trước khi tách là bắt buộc.

## 8. Tài liệu cần cập nhật

- `AI_Storytelling_Backend/docs/API_FRONTEND_ACTOR_FLOWS.md`: thêm `GET /Story/summary`.
- `AI_Storytelling_Frontend/src/AGENTS.md`, mục "Thêm một màn": khai báo màn bằng `dynamic`, CSS của màn có trong danh sách CSS của khung trang; mục "Dữ liệu": `useWorkspaceData()` có hồ sơ bé và số đếm truyện, không còn danh sách truyện.
