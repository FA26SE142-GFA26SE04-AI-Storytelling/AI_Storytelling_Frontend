# Huy hiệu tác giả đối tác — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Phụ huynh và người đọc thấy huy hiệu "Đối tác" cạnh tên tác giả là nhà sáng tạo đối tác ở thư viện.

**Architecture:** Backend thêm `AuthorIsPartner` (bool) vào `StoryDto`, tính trong `StoryService.Fill` từ `story.Author.CreatorTier` (Author đã được include). Frontend đọc `raw.authorIsPartner` và hiện component `PartnerBadge` ở thẻ truyện, popup chi tiết và khung "Tác giả nổi bật".

**Tech Stack:** .NET 10 / xUnit (backend); Next.js + React + Vitest, lucide-react (frontend).

**Spec:** `D:\University\Term9\SEP490\AI_Storytelling_Frontend\src\docs\superpowers\specs\2026-12-11-partner-author-badge-design.md`

## Global Constraints

- Backend: không đổi schema, route, migration. Chỉ thêm một thuộc tính vào `StoryDto`.
- `AuthorIsPartner == true` chỉ khi `story.Author?.CreatorTier == CreatorTier.Partner`; Author null → `false`.
- Frontend: trường là tuỳ chọn (`authorIsPartner?: boolean`); thiếu hoặc `false` → giao diện như cũ.
- Chữ huy hiệu: `Đối tác`; `title="Nhà sáng tạo đối tác"`; icon `Award` (lucide-react).
- Màu chỉ dùng token: nền `color-mix(in srgb, var(--gold) 22%, transparent)`, chữ `var(--warn-ink)`, viền ô chữ cái `2px solid var(--gold-deep)`; cỡ chữ `var(--fs-xs)`.
- Import theo alias `@/app/...`; CSS đặt trong `app/styles/...`.
- Thứ tự deploy: backend trước, frontend sau.

## Review Focus

- Tác giả bị thu hồi cấp → lần tải sau `AuthorIsPartner == false` (test ở Task 1).
- Tên tác giả dài trên thẻ hẹp: tên cắt `…`, huy hiệu không bị cắt (CSS `flex: none` cho huy hiệu, kiểm tra bằng mắt ở Task 3).
- Backend cũ chưa trả trường → không huy hiệu, không lỗi (test "thiếu trường" ở Task 2 và 3).
- Tác giả có nhiều truyện, chỉ một truyện mang cờ (dữ liệu cũ trong cache) → "Tác giả nổi bật" vẫn hiện đối tác (test ở Task 3).
- Theme tối: chữ huy hiệu vẫn đọc được (`--warn-ink` đổi theo theme; kiểm tra bằng mắt ở Task 3).

---

### Task 1: Backend — `AuthorIsPartner` trong `StoryDto`

**Việc này làm gì (nói dễ hiểu):** Khi app hỏi danh sách hoặc chi tiết truyện, backend trả thêm một cờ cho biết tác giả hiện có phải nhà sáng tạo đối tác không. Cờ tính theo cấp hiện tại, nên admin thu hồi cấp là cờ tắt ngay ở lần tải sau.

**Cần thêm / còn thiếu:**
- Đã có: `StoryDto.AuthorName`; `StoryService.Fill` map mọi DTO truyện (kể cả `CommunityStoryDto` của thư viện cộng đồng); các truy vấn đã `includeProperties: "Author"`; `UserAccount.CreatorTier` (mặc định `Standard`).
- Cần thêm: thuộc tính `AuthorIsPartner` và một dòng gán trong `Fill`.
- Còn thiếu / ngoài phạm vi: hiển thị ở frontend (Task 2–3); các DTO khác có `AuthorName` (báo cáo nội dung, hàng đợi kiểm duyệt) không cần.

**Repo:** `D:\University\Term9\SEP490\AI_Storytelling_Backend`

**Files:**
- Modify: `src/Core/StoryPlatform.Application/Features/Stories/DTOs/StoryDtos.cs` (sau `AuthorName`)
- Modify: `src/Core/StoryPlatform.Application/Features/Stories/Services/StoryService.cs` (`Fill<T>`, sau dòng gán `AuthorName`)
- Test: `tests/StoryPlatform.UnitTests/Features/Stories/StoryAuthorPartnerTests.cs` (mới; dựng `StoryService` theo cách `ExistingStoryServiceTests` / `StoryScopeBoundaryTests` đang làm)

**Interfaces:**
- Produces: JSON `authorIsPartner: boolean` trên mọi phản hồi `StoryDto` / `CommunityStoryDto`.

- [ ] **Step 1: Viết test fail**
  - `GetPublishedCreatorStories_marks_partner_author`: truyện đã xuất bản của tác giả `CreatorTier.Partner` → item có `AuthorIsPartner == true`.
  - `GetPublishedCreatorStories_standard_author_is_not_partner`: tác giả `Standard` → `false`.
  - `GetPublishedCreatorStories_follows_current_tier`: cùng tác giả, đổi `CreatorTier` từ `Partner` về `Standard` rồi gọi lại → `false`.
  - `Map_without_author_is_not_partner`: truyện có `Author == null` (qua `GetStoryByIdAsync` truyện scope Parent) → `false`.
- [ ] **Step 2: Chạy, thấy fail**
  Run: `dotnet test tests/StoryPlatform.UnitTests --filter "FullyQualifiedName~StoryAuthorPartnerTests"`
  Expected: build lỗi `StoryDto does not contain a definition for 'AuthorIsPartner'`.
- [ ] **Step 3: Thêm `public bool AuthorIsPartner { get; set; }` vào `StoryDto`; trong `Fill` gán `dto.AuthorIsPartner = story.Author?.CreatorTier == CreatorTier.Partner;`** (thêm `using StoryPlatform.Domain.Enums;` nếu thiếu).
- [ ] **Step 4: Chạy lại test mới → PASS; rồi chạy `dotnet build` và `dotnet test tests/StoryPlatform.UnitTests` → tất cả pass.**

---

### Task 2: Frontend — kiểu dữ liệu và `PartnerBadge`

**Việc này làm gì (nói dễ hiểu):** Tạo một nhãn nhỏ màu vàng ghi "Đối tác" dùng chung cho mọi chỗ hiện tên tác giả, và cho frontend biết trường mới backend trả về.

**Cần thêm / còn thiếu:**
- Đã có: `StoryDto` frontend (`app/types/story.ts`, có `authorName?`); `StoryCard.raw: StoryDto`; token `--gold`, `--gold-deep`, `--warn-ink`, `--fs-xs`.
- Cần thêm: `authorIsPartner?: boolean` ở `app/types/story.ts` và `'authorIsPartner'?: boolean` ở `StoryDto` trong `app/types/backendContracts.ts`; component `PartnerBadge`.
- Còn thiếu / ngoài phạm vi: gắn vào các màn (Task 3).

**Repo:** `D:\University\Term9\SEP490\AI_Storytelling_Frontend` (lệnh chạy trong `src/`)

**Files:**
- Modify: `src/app/types/story.ts` (cạnh `authorName`), `src/app/types/backendContracts.ts` (`interface StoryDto`, cạnh `'authorName'`)
- Create: `src/app/components/PartnerBadge.tsx`, `src/app/styles/components/PartnerBadge.css`
- Test: `src/tests/unit/library/partnerBadge.test.tsx`

**Interfaces:**
- Produces: `export default function PartnerBadge(): JSX.Element` — `<span className="partner-badge" title="Nhà sáng tạo đối tác"><Award className="ic" aria-hidden />Đối tác</span>`.

- [ ] **Step 1: Viết test fail** — `renderToStaticMarkup(<PartnerBadge />)` chứa `Đối tác`, `title="Nhà sáng tạo đối tác"`, `class="partner-badge"`.
- [ ] **Step 2: Chạy** `npx vitest run tests/unit/library/partnerBadge.test.tsx` → FAIL (không tìm thấy module).
- [ ] **Step 3: Thêm hai trường kiểu; tạo component và CSS** (`.partner-badge`: inline-flex, gap nhỏ, `flex: none`, `white-space: nowrap`, bo tròn, màu/cỡ chữ theo Global Constraints).
- [ ] **Step 4: Chạy lại → PASS.**

---

### Task 3: Frontend — huy hiệu ở thẻ, popup và "Tác giả nổi bật"

**Việc này làm gì (nói dễ hiểu):** Phụ huynh lướt thư viện sẽ thấy nhãn "Đối tác" ngay sau tên tác giả trên thẻ truyện và trong popup chi tiết; ở khung "Tác giả nổi bật", ô chữ cái của tác giả đối tác có viền vàng và nhãn "Đối tác".

**Cần thêm / còn thiếu:**
- Đã có: dòng tác giả ở `LibraryCards.tsx:193`, `LibraryDetailDialog.tsx:160`; `collectLibraryAuthors` + `LibraryAuthor` ở `libraryFilters.ts:162`; `LibraryTopAuthors` ở `LibraryExtraFilters.tsx:53`.
- Cần thêm: điều kiện hiện `PartnerBadge`; `LibraryAuthor.isPartner`; class `is-partner` cho `.lib-author-initial`.
- Còn thiếu / ngoài phạm vi: khung avatar của chính creator, màn Kid.

**Files:**
- Modify: `src/app/features/library/LibraryCards.tsx`, `src/app/features/library/LibraryDetailDialog.tsx`, `src/app/features/library/libraryFilters.ts`, `src/app/features/library/LibraryExtraFilters.tsx`, `src/app/styles/features/library/library.css`
- Test: `src/tests/unit/library/libraryFilters.test.ts` (thêm), `src/tests/unit/library/libraryPartnerBadge.test.tsx` (mới)

**Interfaces:**
- Consumes: `PartnerBadge` (Task 2); `story.raw.authorIsPartner?: boolean`.
- Produces: `type LibraryAuthor = { key: string; label: string; count: number; isPartner: boolean }`.

- [ ] **Step 1: Viết test fail**
  - `collectLibraryAuthors`: tác giả có 2 truyện, chỉ một truyện `authorIsPartner: true` → `isPartner === true`; tác giả không truyện nào có cờ → `false`.
  - Thẻ truyện (render như `libraryUi.test.tsx`): `authorIsPartner: true` → có `partner-badge`; `false` và thiếu trường → không có.
  - Popup chi tiết: `authorIsPartner: true` → dòng "Người tạo" có `partner-badge`; thiếu → không có.
  - `LibraryTopAuthors` với `{ key: '7', label: 'Tuấn', count: 3, isPartner: true }` → có `lib-author-initial is-partner` và `partner-badge`; `isPartner: false` → không có.
- [ ] **Step 2: Chạy** `npx vitest run tests/unit/library` → các test mới FAIL.
- [ ] **Step 3: Cài đặt** — `collectLibraryAuthors` gán `author.isPartner ||= !!story.raw.authorIsPartner` (khởi tạo `false`); ba chỗ hiển thị render `{flag && <PartnerBadge />}` sau tên; dòng tác giả trên thẻ bọc tên trong span cắt `…` để huy hiệu không bị cắt; CSS `.lib-author-initial.is-partner { box-shadow: 0 0 0 2px var(--gold-deep); }`.
- [ ] **Step 4: Chạy lại** `npx vitest run tests/unit/library` → PASS.
- [ ] **Step 5: Kiểm tra toàn bộ** — `npm run lint`, `npx tsc --noEmit -p .`, `npx vitest run` → pass (riêng `coreCompletion.test.ts` có thể fail trên máy có repo backend bên cạnh; CI bỏ qua).
- [ ] **Step 6: Xem bằng mắt** ở theme sáng và tối: tên dài trên thẻ hẹp, huy hiệu đọc được.
