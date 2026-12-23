# Tải khu phụ huynh, khu nhân viên và sảnh của bé nhanh hơn: kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Người dùng chỉ tải code và dữ liệu của màn đang mở.

**Architecture:** Mỗi màn trong `VIEWS` và `PAGES` thành một chunk qua `next/dynamic`, bọc bằng một error boundary. Backend thêm một API đếm truyện theo nhóm trạng thái; Frontend xếp nhóm bằng đúng quy tắc của `toCard`. Sảnh của bé lấy mọi thông tin `/me` từ `useChildStatus`.

**Tech Stack:** Next.js 16.4.6, React 19, Vitest, Playwright (Edge); .NET 10, EF Core, xUnit, Moq.

**Spec:** `AI_Storytelling_Frontend/docs/superpowers/specs/2026-12-23-workspace-loading-design.md`

## Global Constraints

- Branch `perf/workspace-loading`, tách từ `origin/main` ở cả hai repo. Không commit, không push; bước commit thuộc về người dùng.
- Đọc `src/AGENTS.md` và `src/node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md` trước khi sửa Frontend.
- JS tải ngay của `/app/[workspace]` và `/staff/[section]`: tối đa 200 KB gzip mỗi route.
- Không đổi giao diện, đường dẫn, quyền, thứ tự menu. Không đổi kỳ vọng của test cũ.
- `import type` là import tĩnh duy nhất được phép từ file của một màn vào `ParentShell.tsx` và `StaffApp.tsx`.
- Chữ hiển thị bằng tiếng Việt, đúng nguyên văn trong spec.
- Không đọc `appsettings.*.json`, `.env` hay connection string.
- Đường dẫn Frontend tính từ `AI_Storytelling_Frontend/src/`.

## Review Focus

1. Đổi màn khi màn trước đang báo lỗi tải: màn mới phải mở bình thường (Task 2).
2. Bấm thông báo "Lộ trình mẫu" khi code của màn chưa tải: vẫn vào tab duyệt (Task 3).
3. Truyện bị chặn (`flag`): có trong tổng số, không nằm trong ba nhóm ok/wait/draft (Task 5).
4. `/me` được hỏi lại mỗi phút với cùng danh sách chức năng bị tắt: không tạo giá trị mới, để sảnh không dựng lại vô ích (Task 6).
5. `/me` lần đầu lỗi rồi lần sau thành công: thông báo lỗi biến mất và tên bé hiện ra (Task 6).

---

### Task 1: API đếm truyện (Backend)

**Files** (từ `AI_Storytelling_Backend/`):
- Modify: `src/Core/StoryPlatform.Application/Features/Stories/DTOs/StoryDtos.cs`, `.../Stories/Interfaces/IStoryService.cs`, `.../Stories/Services/StoryService.cs`, `src/Core/StoryPlatform.Api/Controllers/StoryController.cs`
- Modify: `docs/API_FRONTEND_ACTOR_FLOWS.md` (mục Story: thêm một dòng bảng, một mục endpoint, đổi "9 route" thành "10 route")
- Test: `tests/StoryPlatform.UnitTests/ParentStoryReadAccessTests.cs`

**Interfaces:**
- Produces:

```csharp
public sealed record StoryStatusGroupDto(string Status, bool IsPublished, string Source, int Count);
public sealed record StorySummaryDto(IReadOnlyList<StoryStatusGroupDto> Groups);
Task<StorySummaryDto> GetStorySummaryAsync(int currentUserId, CancellationToken cancellationToken = default);
// GET /api/v1/Story/summary, [HasPermission(Permissions.Parent.StoryAuthor)]
```

- [ ] **Bước 1: Viết test.** Cho `Service()` nhận `Story[]? rows = null` (mặc định `Rows`) và setup thêm `Query()` trả `rows.AsQueryable()`. Dữ liệu `Mixed` gồm, đều của `Me` trừ khi ghi khác: AI `Draft`; AI `Ready` chưa công khai (2 truyện); AI `Ready` đã công khai; Manual `CreateOperationId = null`; Manual `CreateOperationId = ""`; Manual `CreateOperationId = "op"`; một truyện của `Other`; một truyện `Scope = Creator` của `Me`.

```csharp
[Fact]
public async Task Summary_CountsTheSameStoriesAsTheList()
{
    var list = await Service(Mixed).GetStoriesAsync(Me, new StoryFilterRequestDto());
    var summary = await Service(Mixed).GetStorySummaryAsync(Me);

    Assert.Equal(6, summary.Groups.Sum(g => g.Count));
    Assert.Equal(
        list.Items.GroupBy(s => (s.Status, s.IsPublished, s.Source)).ToDictionary(g => g.Key, g => g.Count()),
        summary.Groups.ToDictionary(g => (g.Status, g.IsPublished, g.Source), g => g.Count));
}

[Fact]
public async Task Summary_WithoutStories_IsEmpty() =>
    Assert.Empty((await Service([]).GetStorySummaryAsync(Me)).Groups);
```

- [ ] **Bước 2:** `dotnet test tests/StoryPlatform.UnitTests --filter FullyQualifiedName~ParentStoryReadAccessTests`. Kỳ vọng: lỗi biên dịch vì chưa có `GetStorySummaryAsync`.
- [ ] **Bước 3: Viết code.** Một câu `Repository<Story>().Query().Where(...).GroupBy(s => new { s.Status, s.IsPublished, s.Source }).Select(...).ToList()`, như cách `ParentStoryPackageService` đang dùng. Điều kiện là ba điều kiện đầu của `GetStoriesAsync` (Scope, tác giả, nguồn thủ công). Đổi enum sang chuỗi sau khi đọc về. Truyện đã xóa do query filter của EF loại.
- [ ] **Bước 4:** Chạy lại lệnh ở bước 2. Kỳ vọng: pass.
- [ ] **Bước 5:** In `ToQueryString()` của câu truy vấn bằng project tạm ngoài repo. Kỳ vọng: một câu SQL có `GROUP BY` và điều kiện `IsDeleted`.
- [ ] **Bước 6:** Cập nhật tài liệu API. Chạy `dotnet build StoryPlatform.sln`: 0 lỗi, 0 cảnh báo.

### Task 2: Ảnh nền và error boundary (Frontend)

**Files:**
- Modify: `tests/smoke/core-flows.mjs`
- Create: `app/components/ScreenBoundary.tsx`, `app/components/ScreenLoading.tsx`
- Test: `tests/unit/components/screenBoundary.test.tsx`

**Interfaces:**
- Produces:

```tsx
export default class ScreenBoundary extends Component<{ children: ReactNode; onExit?: () => void }, { failed: boolean }>
export default function ScreenLoading(): JSX.Element // <div className="splash">Đang mở trang…</div>
```

- [ ] **Bước 1: Thêm chế độ chụp ảnh.** Khi có `SMOKE_SCREENS=<tên thư mục>`, `core-flows.mjs` chỉ chạy một nhóm trường hợp mới, dùng lại `api()` và `smoke()` sẵn có: với mỗi vai trò (`User`, `Administrator`, `Moderator`, `ContentCreator`), mở thẳng từng URL trong danh sách id của `WORKSPACES` và `PAGES`, chờ mạng yên và không còn `.splash`, rồi chụp toàn trang ở 1366 px và 390 px vào `out/screens/<tên thư mục>/<vai trò>-<id>-<rộng>.png`. Ghi `screens.json` gồm URL cuối, các request 404 của fixture và tổng KB JS đã tải (đọc từ `performance.getEntriesByType('resource')`). Không có biến này thì bộ smoke chạy như cũ.
- [ ] **Bước 2: Chụp trước khi tách.** `npm run build`, chạy `next start` ở cổng 3107, rồi chạy smoke thường và `SMOKE_SCREENS=before`. Lưu kết quả smoke thường làm mốc: trường hợp đã hỏng từ trước thì ghi lại, không sửa trong plan này. Màn chỉ hiện trạng thái lỗi vì thiếu fixture thì thêm dữ liệu vào `api()` để có nội dung thật; màn nào không thêm được thì ghi tên vào báo cáo.
- [ ] **Bước 3: Viết test cho boundary.**

```tsx
const failed = (props = {}) => {
  const b = new ScreenBoundary({ children: "Nội dung", ...props });
  b.state = ScreenBoundary.getDerivedStateFromError();
  return renderToStaticMarkup(<>{b.render()}</>);
};
it("hiện nội dung khi không lỗi", () => {
  expect(renderToStaticMarkup(<ScreenBoundary>Nội dung</ScreenBoundary>)).toBe("Nội dung");
});
it("báo lỗi và cho tải lại trang", () => {
  expect(failed()).toContain("Chưa mở được trang này. Bạn tải lại trang nhé.");
  expect(failed()).toContain("Tải lại trang");
  expect(failed()).not.toContain("Thoát");
});
it("có nút Thoát khi được truyền onExit", () => {
  expect(failed({ onExit: () => {} })).toContain("Thoát");
});
```

- [ ] **Bước 4:** `npx vitest run tests/unit/components/screenBoundary.test.tsx`. Kỳ vọng: fail vì chưa có file.
- [ ] **Bước 5: Viết hai component.** Khung lỗi dùng lại các class `ws dock`, `pane`, `empty`, `btn` như khối "Bạn không có quyền dùng trang này" trong `ParentShell`; có `role="alert"`. `componentDidCatch` gọi `console.error`. Nút tải lại gọi `window.location.reload()`.
- [ ] **Bước 6:** Chạy lại test. Kỳ vọng: pass.

### Task 3: Tách từng màn thành chunk riêng (Frontend)

**Files:**
- Modify: `app/components/shell/ParentShell.tsx`, `app/features/staff/StaffApp.tsx`, `app/features/staff/RoadmapTemplates.tsx`
- Create: `app/features/staff/roadmapReviewNotification.ts` (hai hằng `ROADMAP_REVIEW_NOTIFICATION_FLAG`, `ROADMAP_REVIEW_NOTIFICATION_EVENT`, giữ nguyên giá trị)
- Modify: `src/AGENTS.md`, các màn thiếu `import` CSS (xác định ở bước 5)
- Test: `tests/unit/components/screenSplitting.test.ts`

**Interfaces:**
- Consumes: `ScreenBoundary`, `ScreenLoading` từ Task 2.

- [ ] **Bước 1: Viết test đọc mã nguồn** cho hai file khung:
  - Mọi `import ... from` (không tính `import type` và phần `type X` trong ngoặc) trỏ tới `@/app/features/` hoặc `./` chỉ được nằm trong danh sách cho phép. `ParentShell`: `staff/staffAccess`. `StaffApp`: `story-workflow/storyStudioSession`, `./AdminSidebar`, `./adminTodo`, `./staffPageAccess`, `./staffAccess`, `./leaveGuard`, `./ui`, `./roadmapReviewNotification`.
  - Mọi định danh viết hoa đứng sau `view:` trong `PAGES`, sau `:` trong `VIEWS`, và mọi thẻ `<XxxWorkspace`, `<BadgeManagement`, `<KidMode` đều được khai báo bằng `const X = dynamic(`.
  - Số lần gọi `dynamic(` bằng số lần có `loading:`.
- [ ] **Bước 2:** `npx vitest run tests/unit/components/screenSplitting.test.ts`. Kỳ vọng: fail, liệt kê các import tĩnh hiện có.
- [ ] **Bước 3: Sửa hai khung.** Mẫu:

```tsx
const RubricWorkspace = dynamic(() => import("./RubricWorkspace"), { loading: ScreenLoading });
const AdminPlans = dynamic(() => import("./AdminSystem").then((m) => m.AdminPlans), { loading: ScreenLoading });
```

  - `KidMode` dùng `loading` riêng, trả đúng khối `<div className="kid" role="dialog" aria-modal="true" aria-label="Chế độ của bé">` đang dùng cho `kidPending`.
  - Bọc `<View>` bằng `<ScreenBoundary key={workspace}>` ở `ParentShell` và `<ScreenBoundary key={page.id}>` ở `StaffApp`. Bọc `KidMode` bằng `<ScreenBoundary onExit={closeKid}>` nằm trong lớp phủ `.kid` khi lỗi, để khu phụ huynh phía sau không lộ ra.
  - Không đổi `key` đang có của `View`, vì nó giữ bộ lọc của "Truyện đã tạo".
- [ ] **Bước 4:** Chạy lại test mới, cùng `staffNavCoverage`, `staffPageAccess`, `adminSidebar`, `staffLayout`, `moderationWorkspaces`, `moderationPhase2Workspaces`, `moderationPhase3Workspaces`. Kỳ vọng: pass, không sửa test cũ.
- [ ] **Bước 5: So ảnh.** Build, `next start`, `SMOKE_SCREENS=after`. So từng cặp ảnh `before` và `after`; xem tận mắt mọi cặp khác nhau. Màn thiếu CSS thì thêm `import` vào chính màn đó, build và chụp lại. Lệch do thứ tự nạp CSS mà import không sửa được: dừng và báo.
- [ ] **Bước 6: Chuỗi A → B → A** bằng menu, so ảnh lần đầu và lần cuối của A, cho các cặp: Thư viện và Truyện đã tạo; Hồ sơ bé và Học tập; Duyệt truyện và Báo cáo nội dung; Thư viện cộng đồng và Truyện của tôi (Creator).
- [ ] **Bước 7: Thử lỗi và thông báo** trong trình duyệt:
  - Chặn request của một chunk: hiện thông báo của `ScreenBoundary`; bấm sang màn khác thì mở được.
  - Chặn chunk của `KidMode`: khu phụ huynh không lộ ra; bấm "Thoát" thì quay lại.
  - Moderator đang ở Tổng quan, bấm thông báo lộ trình chờ duyệt: vào đúng tab duyệt.
- [ ] **Bước 8: Đo lại** JS theo route bằng cách ở mục 1 của spec và số KB trong `screens.json`. Vượt 200 KB thì ghi chunk nào lớn và vì sao, không tự tách thêm.
- [ ] **Bước 9:** Cập nhật mục "Thêm một màn" trong `src/AGENTS.md`.

### Task 4: Ảnh trong danh sách (Frontend)

**Files:**
- Modify: 9 file ở R7 của spec
- Test: `tests/unit/components/safeImageUsage.test.ts`

- [ ] **Bước 1: Thêm test** `it.each` 9 file: trong file có `<SafeImage loading="lazy"` và `loading` đứng trước `src`. Với `BadgeManagement.tsx`, kiểm tra đúng dòng có `src={b.iconUrl}`; ảnh xem trước (`iconPreview`) không có `loading`.
- [ ] **Bước 2:** Chạy test, kỳ vọng 9 trường hợp fail.
- [ ] **Bước 3:** Thêm thuộc tính. Không sửa `SafeImage.tsx`.
- [ ] **Bước 4:** Chạy lại, kỳ vọng pass.

### Task 5: Khu phụ huynh dùng số đếm (Frontend)

**Files:**
- Modify: `app/lib/storyView.ts`, `app/types/story.ts`, `app/services/storyService.ts`, `app/context/WorkspaceDataContext.tsx`, `app/components/shell/AppShell.tsx`, `app/features/report/ReportWorkspace.tsx`, `docs/core-api-coverage.json` (chạy script), `AGENTS.md`
- Create: `app/features/report/useRecentStories.ts`
- Test: `tests/unit/lib/storyCounts.test.ts`, `tests/unit/context/workspaceData.test.tsx`, `tests/unit/features/report/reportWorkspace.test.tsx`

**Interfaces:**
- Consumes: `GET /Story/summary` từ Task 1.
- Produces:

```ts
// types/story.ts
export interface StoryStatusGroup { status: string; isPublished: boolean; source: string; count: number }
export interface StorySummary { groups: StoryStatusGroup[] }
// services/storyService.ts
getStorySummary(): Promise<ApiResponse<StorySummary>>
// lib/storyView.ts
export type StoryCounts = { total: number; ai: number; ok: number; wait: number; draft: number; review: number };
export const EMPTY_STORY_COUNTS: StoryCounts;
export function countStories(groups: readonly StoryStatusGroup[]): StoryCounts;
// WorkspaceDataContext: bỏ stories, storiesLoading, reviewQueue; thêm storyCounts: StoryCounts
// features/report/useRecentStories.ts
export function useRecentStories(): { items: StoryCard[]; loading: boolean; error: string | null };
```

- [ ] **Bước 1: Test `countStories`:**

```ts
const g = (status: string, count: number, extra = {}) => ({ status, isPublished: false, source: "Ai", count, ...extra });
it("cộng theo tông màu của thẻ truyện", () => {
  expect(countStories([g("Ready", 3), g("ContentReview", 2), g("Generating", 1), g("Rejected", 1, { source: "Manual" }), g("Blocked", 4), g("LaLung", 1)]))
    .toEqual({ total: 12, ai: 11, ok: 3, wait: 3, draft: 2, review: 2 });
});
it("đã công khai thắng trạng thái", () => {
  expect(countStories([g("ContentReview", 2, { isPublished: true })])).toMatchObject({ ok: 2, wait: 0, review: 0 });
});
it("không có truyện", () => { expect(countStories([])).toEqual(EMPTY_STORY_COUNTS); });
```

  Thêm một test chạy mọi trạng thái trong enum `StoryStatus` của Backend (chép tên vào test) qua `toCard` và `countStories`, kết quả tông màu phải khớp.
- [ ] **Bước 2: Test `WorkspaceDataProvider`** theo mẫu `TestNode` trong `tests/unit/features/kid/childReaderConnection.test.tsx`, mock `storyService`, `childProfileService`, `useAuth`, `useAccessLookup`:
  - Mở: `getStorySummary` gọi 1 lần, `getStories` không được gọi, `storyCounts.review` đúng.
  - `reload()` lỗi: `storyCounts` giữ số cũ, `error` là message của API.
  - Hai lần `reload()`, lần trước trả về sau: giữ kết quả lần sau.
- [ ] **Bước 3: Test `ReportWorkspace`** bằng `renderToStaticMarkup`, mock `useWorkspaceData` và `useRecentStories`:
  - `loading: true`, chưa có dòng nào: không có "Chưa có dữ liệu.".
  - `loading: false`, rỗng, không lỗi: có "Chưa có dữ liệu.".
  - `error: "Lỗi bảng"`: có "Lỗi bảng" và các con số vẫn hiện, không có "Chưa có dữ liệu.".
- [ ] **Bước 4:** Chạy ba file test. Kỳ vọng: fail vì chưa có hàm.
- [ ] **Bước 5: Viết code.** `toCard` và `countStories` dùng chung một hàm nội bộ tra `STATUS[statusKey(...)]` và một hàm nhận biết nguồn AI. `useRecentStories` gọi `getStories({ pageIndex: 1, pageSize: 12, isDescending: true })` một lần khi mở và bỏ kết quả nếu màn đã đóng.
- [ ] **Bước 6:** Chạy lại ba file test, thêm `authoringWorkspaceNoPrompt` và `libraryUi`. Kỳ vọng: pass.
- [ ] **Bước 7:** Thêm `/Story/summary` vào `api()` của `core-flows.mjs`, tính từ `[story, waiting]`. Chạy `node scripts/audit-core-api.mjs --write`. Cập nhật mục "Dữ liệu" trong `AGENTS.md`.

### Task 6: Sảnh của bé gọi `/me` một lần (Frontend)

**Files:**
- Modify: `app/features/kid/useChildStatus.ts`, `app/features/kid/ConnectedKidHome.tsx`
- Test: `tests/unit/features/kid/useChildStatus.test.tsx`

**Interfaces:**
- Produces: `ChildStatus` thêm `nickname: string; disabledFeatures: ReadonlySet<string>; ready: boolean; error: string | null`.

- [ ] **Bước 1: Viết test** theo mẫu `TestNode`, đồng hồ giả, mock `childAccessService`:
  - Mở: gọi `getSessionProfile` 1 lần; có `nickname`, `disabledFeatures`, `ready: true`.
  - Lần đầu lỗi: `ready: true`, `error` là message của API, `disabledFeatures` rỗng. Sau 60 giây thành công: `error: null`, có `nickname`.
  - Lần đầu trả `childProfileId` khác: `error: "Phiên của bé đã thay đổi."`, không nhận tên, giờ đọc hay chức năng của phản hồi đó.
  - Đã có dữ liệu rồi lần sau lỗi: giữ mọi giá trị, `error: null`.
  - `refresh()` khi lần đầu chưa trả về: `ready` vẫn `false` cho đến khi lần mới trả về; lần cũ về sau bị bỏ.
  - Lần sau có chức năng mới bị tắt: `disabledFeatures` cập nhật. Danh sách giống hệt: giữ đúng object `Set` cũ (`toBe`).
  - Đổi `childId`: `ready` về `false`, tên và chức năng về mặc định.
- [ ] **Bước 2:** `npx vitest run tests/unit/features/kid/useChildStatus.test.tsx`. Kỳ vọng: fail.
- [ ] **Bước 3: Viết code.** `ConnectedKidHome` bỏ lời gọi `getSessionProfile`, ba state `nickname`, `disabledFeatures`, `featuresReady`; lỗi của `useChildStatus` hiện trước các lỗi trong `errors`. Không đổi điều kiện `!route.read` của việc đưa bé về sảnh.
- [ ] **Bước 4:** Chạy lại test mới, `kidFeatures` và `manualReadingTarget`. Kỳ vọng: pass.
- [ ] **Bước 5: Thử trong trình duyệt** bằng fixture: mở sảnh thấy đúng một request `/me`; đang đọc truyện mà chức năng giọng nói bị tắt thì truyện không đóng.

### Task 7: Kiểm chứng cuối (Claude)

- [ ] Backend: `dotnet build StoryPlatform.sln`, toàn bộ unit test và integration test. Ghi rõ test Postgres nào bị bỏ qua.
- [ ] Frontend: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run test:smoke`. So smoke với mốc ở Task 2: không có trường hợp mới bị hỏng.
- [ ] Đối chiếu `git diff` của hai repo với danh sách file ở mục 5 của spec, cộng `core-flows.mjs`, `ScreenLoading.tsx`, `useRecentStories.ts` và các file test của plan. Không có file lạ; thư mục `out/` không được đưa vào git.
- [ ] Rà lại từng quy tắc R1–R7. Báo cáo KB trước và sau, các màn không so được ảnh, và các cặp ảnh có khác biệt.
