# Phụ huynh đăng truyện lên thư viện cộng đồng và nhận thu nhập — Kế hoạch Frontend

> **Đã bị thay thế** (2026-12-26): tính năng này đã bỏ, xem spec Backend `2026-12-26-remove-parent-community-sharing-design.md`. Giữ lại làm lịch sử.

> **Thực thi:** theo `D:\University\Term9\SEP490\CLAUDE.md`, Codex code từng Task; Claude review diff và tự chạy test sau mỗi Task. Chỉ bắt đầu khi Task 1–7 của plan backend đã xong.

**Goal:** Phụ huynh chia sẻ truyện, theo dõi kết quả duyệt và nhận thu nhập trong khu phụ huynh; admin chi trả và cấu hình hạn mức cho họ.

**Architecture:** Thêm màn `community-share` vào khung phụ huynh, tải động như các màn khác. Màn này ghép các component creator đã có qua vài prop mới, có mặc định giữ nguyên hành vi của creator. API mới gọi qua một service riêng.

**Tech Stack:** Next.js 16, React 19, TypeScript, Vitest.

**Spec:** `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-24-parent-community-publishing-design.md`, mục 11. **API:** plan backend cùng tên.

Mọi đường dẫn bên dưới tính từ `AI_Storytelling_Frontend/src/`.

## Global Constraints

- Đọc `AGENTS.md` và tài liệu Next.js liên quan trong `node_modules/next/dist/docs` trước khi code.
- Import bằng `@/app/...`; gọi API chỉ qua `app/services`; màu và chữ dùng token có sẵn; component tối đa khoảng 250 dòng.
- Màn mới tải bằng `dynamic()`; CSS thêm ở **cuối** `app/components/shell/parentStyles.ts`.
- Chữ hiển thị bằng tiếng Việt. Màn của phụ huynh không có chữ "Creator", "Đối tác" hay "nhà sáng tạo".
- Prop mới của component creator là tùy chọn và mặc định giữ hành vi hiện tại.
- Không đổi kỳ vọng của test cũ. Không thêm package.
- Không commit, push, tạo branch hay worktree khi người dùng chưa yêu cầu. Không đụng `wt-community-library`.

## Review Focus

1. Bấm "Gửi duyệt" hai lần liên tiếp: chỉ gửi một yêu cầu (Task 3).
2. Sửa nội dung sau khi đã tích xác nhận tên riêng: phải tích lại cho phiên bản mới (Task 3).
3. Mở `/app/community-share?storyId=` của truyện không thuộc mình hoặc đã xóa: thấy câu báo và nút quay lại danh sách, không màn trắng (Task 2).
4. Tài khoản bị tắt quyền chia sẻ: không thấy nút hay mục menu, mở thẳng đường dẫn thì theo cách chặn quyền sẵn có (Task 2).
5. Phụ huynh hết lượt AI ở bước tạo tranh: thấy lý do, nội dung đã lưu không mất (Task 3).

## File Structure

| Hành động | Đường dẫn | Task |
|---|---|---|
| Create | `app/types/parentCommunity.ts`, `app/services/parentCommunityService.ts` | 1 |
| Create | `app/features/community-share/shareState.ts` | 1 |
| Create | `app/features/community-share/{CommunityShareWorkspace,ShareList,ShareStartDialog}.tsx` | 2 |
| Create | `app/styles/features/community-share/community-share.css` | 2 |
| Create | `app/features/community-share/{ShareEditor,ShareContentStep,ShareSubmitStep}.tsx` | 3 |
| Create | `app/features/community-share/ShareIncomeTab.tsx` | 4 |
| Modify | `app/components/shell/{nav.ts,ParentShell.tsx,parentStyles.ts}`, `app/lib/workspaceLocation.ts`, `app/features/created/CreatedStories.tsx` | 2 |
| Modify | `app/features/staff/{CreatorFindingsPanel,CreatorIncomeTab}.tsx` | 3, 4 |
| Modify | `app/lib/notifications.ts`, `app/features/account/DeleteAccountSection.tsx`, `app/services/accountService.ts`, `app/types/auth.ts`, `app/features/children/ProfileTab.tsx` | 5 |
| Modify | `app/features/staff/AdminCreatorPayouts.tsx`, `app/features/staff/admin-statistics/{CreatorsStatsTab,CreatorStatsTable}.tsx`, `app/features/staff/plan-settings/{PlanQuotaSections.tsx,planSettingsDraft.ts}`, `app/types/{planSettings,creatorAdmin}.ts` | 6 |

---

### Task 1: Service, kiểu dữ liệu và trạng thái

**Việc này làm gì (nói dễ hiểu):** Chuẩn bị phần gọi API và một bảng quy đổi trạng thái. Nhờ đó mọi nơi đều hiện cùng một chữ, ví dụ "Chờ duyệt" hay "Cần sửa".

**Cần thêm / còn thiếu:**
- Đã có: `apiRequest`, `apiQuery`, `creatorPublicationService`, `creatorService`.
- Cần thêm: service và kiểu cho API `/parent/community-stories`, hàm tính nhãn và bước.
- Còn thiếu / ngoài phạm vi: chưa có giao diện.

**Files:** Create ba file Task 1; Test `tests/unit/services/parentCommunityService.test.ts`, `tests/unit/features/community-share/shareState.test.ts`.

**Interfaces — Produces:**

```ts
export interface CommunityShare { storyId: number; sourceStoryId: number | null; title: string; coverImageUrl: string | null;
  status: string; reviewStatus: string; isPublished: boolean; isLocked: boolean; isTrashed: boolean;
  openReviewItemId: number | null; lastDecisionReason: string | null; createdAt: string }
export interface PersonalInfoMatch { field: 'title' | 'description' | 'content'; start: number; length: number; text: string }
export interface PersonalInfoReport { storyVersionId: number; hasContactInfo: boolean; warnings: PersonalInfoMatch[] }
export interface ParentSubmitQuota { monthlyAllowance: number; remaining: number; resetsAt: string }

parentCommunityService.create(input: { sourceStoryId: number; operationId: string; description: string; sourceDeclaration: string; rightsDeclaration: string })
parentCommunityService.list(pageIndex: number, pageSize: number, sourceStoryId?: number)
parentCommunityService.personalInfo(storyId: number)
parentCommunityService.submit(storyId: number, input: { storyVersionId: number; contentCategoryIds: number[]; consentToPublish: boolean; acknowledgePersonalInfo: boolean })
parentCommunityService.quota()

export type ShareState = 'draft' | 'media' | 'ready' | 'pending' | 'changes' | 'rejected' | 'published' | 'locked' | 'trashed';
export function shareState(share: CommunityShare): ShareState;
export const SHARE_LABEL: Record<ShareState, string>;
export function shareStep(status: string): 1 | 2 | 3;   // Draft → 1; MediaProcessing, MediaReview → 2; Ready → 3
```

Nhãn: `draft` "Bản nháp", `media` "Đang làm tranh và giọng đọc", `ready` "Sẵn sàng gửi duyệt", `pending` "Chờ duyệt", `changes` "Cần sửa", `rejected` "Bị từ chối", `published` "Đã đăng", `locked` "Đã bị gỡ và khóa", `trashed` "Trong thùng rác". Thứ tự ưu tiên: locked, trashed, published, pending, changes, rejected, rồi theo `status`.

- [ ] **Step 1: Viết test.** Service: đúng đường dẫn, method, body cho cả năm hàm. `shareState`: mỗi trạng thái một ca; bản vừa `isLocked` vừa `isTrashed` → `locked`; bản đang có yêu cầu duyệt mở → `pending`; `Approved` nhưng `isPublished=false` không trả `published`.
- [ ] **Step 2: Chạy, thấy fail.** `npx vitest run tests/unit/services/parentCommunityService.test.ts tests/unit/features/community-share`
- [ ] **Step 3: Viết ba file.**
- [ ] **Step 4: Chạy lại Step 2.** Tất cả pass.

---

### Task 2: Màn "Chia sẻ cộng đồng" và nút chia sẻ

**Việc này làm gì (nói dễ hiểu):** Phụ huynh thấy nút "Chia sẻ lên cộng đồng" ở truyện của mình. Bấm vào thì khai báo quyền với truyện và tạo bản chia sẻ. Màn mới liệt kê các bản đã tạo cùng trạng thái duyệt.

**Cần thêm / còn thiếu:**
- Đã có: `WORKSPACES`, `VIEWS`, `CreatedStories`, hộp thoại dùng chung.
- Cần thêm: mục menu, màn danh sách, hộp thoại bắt đầu chia sẻ.
- Còn thiếu / ngoài phạm vi: các bước soạn và gửi (Task 3), tab Thu nhập (Task 4).

**Files:** Create và Modify theo bảng; Test `tests/unit/features/community-share/{communityShareWorkspace,shareStartDialog}.test.tsx`, `tests/unit/created/shareButton.test.tsx`.

**Interfaces — Produces:** `WorkspaceId` thêm `"community-share"`; mục `WORKSPACES`: nhãn "Chia sẻ cộng đồng", ngắn "Chia sẻ", `needs: "parent.community.publish"`, đứng ngay sau `created`. `takesStoryId("community-share")` là true.

```ts
export default function CommunityShareWorkspace({ go, resumeStoryId }: Pick<WorkspaceProps, 'go' | 'resumeStoryId'>);
export default function ShareStartDialog({ story, onClose, onCreated }: { story: { id: number; title: string }; onClose: () => void; onCreated: (storyId: number) => void });
```

- [ ] **Step 1: Viết test.**

| Test | Khẳng định |
|---|---|
| `Shows share button only for eligible stories` | Truyện AI đã xong hoặc truyện tự viết có nội dung → có nút; đang tạo, bị chặn, trong thùng rác, thiếu quyền → không có |
| `Existing share opens directly` | Truyện đã có bản chia sẻ → nút ghi nhãn trạng thái, bấm thì `go("community-share", { storyId })` |
| `Start dialog requires declarations` | Thiếu nguồn hoặc quyền → nút tạo bị khóa |
| `Start dialog explains copy and cost` | Có câu `Bản chia sẻ không kèm tranh và giọng đọc cũ. Tạo mới dùng 1 lượt AI của bạn.` |
| `Exists conflict opens the existing share` | API trả 409 `COMMUNITY_SHARE_EXISTS` → gọi `list` với `sourceStoryId` rồi `onCreated` với id đó |
| `Retry reuses operation id` | Mất mạng rồi bấm lại → cùng `operationId`; sửa ô nhập → `operationId` mới |
| `List shows labels, actions and quota` | Có "Còn 2 lượt gửi duyệt tháng này"; `pending` có Rút lại; `changes` có Sửa và lý do; `published` có Xin gỡ; `locked` không có thao tác sửa |
| `Unknown story id shows message and back button` | `status` trả 404 → câu báo và nút về danh sách |

- [ ] **Step 2: Chạy, thấy fail.** `npx vitest run tests/unit/features/community-share tests/unit/created`
- [ ] **Step 3: Thêm mục menu, `VIEWS`, `takesStoryId`, CSS.** Danh sách tải lại khi nhận realtime của moderation và truyện creator, dùng `subscribeActivity` như các màn khác.
- [ ] **Step 4: Viết màn, danh sách, hộp thoại và nút** trong `CreatedStories`. "Rút lại" và "Xin gỡ" dùng `creatorPublicationService.withdraw` và `remove`; "Xin gỡ" bắt buộc lý do. Chuyển vào thùng rác dùng `storyTrashService` sẵn có. `CreatedStories.tsx` đã 372 dòng, nên nút nằm trong component con mới `app/features/community-share/ShareStoryButton.tsx`.
- [ ] **Step 5: Chạy lại Step 2** và `npx vitest run tests/unit/components/screenSplitting.test.ts`. Tất cả pass.

---

### Task 3: Bốn bước soạn và gửi duyệt

**Việc này làm gì (nói dễ hiểu):** Dẫn phụ huynh đi từng bước: xem lại nội dung và tên riêng, làm tranh và giọng, chọn bìa và nhãn, rồi gửi duyệt. Màn nói rõ truyện chỉ lên thư viện sau khi được duyệt.

**Cần thêm / còn thiếu:**
- Đã có: `CreatorContentCheck`, `CreatorManualMedia`, `CreatorFindingsPanel`, `RevisionBaseDialog`, `CreatorPublicationLabels`, `CoverPickerPanel`, `creatorService.save`.
- Cần thêm: khung bốn bước, cảnh báo tên riêng, bước gửi có đồng ý.
- Còn thiếu / ngoài phạm vi: học liệu và gợi ý AI không có trong màn này.

**Files:** Create ba file Task 3; Modify `CreatorFindingsPanel.tsx`; Test `tests/unit/features/community-share/{shareEditor,shareSubmitStep}.test.tsx`.

**Interfaces — Produces:**

```ts
export default function ShareEditor({ storyId, onBack }: { storyId: number; onBack: () => void });
export default function ShareContentStep({ draft, disabled, onSaved, onConfirmed }: { draft: CreatorDraft; disabled: boolean; onSaved: () => void; onConfirmed: (status: string) => void });
export default function ShareSubmitStep({ draft, publication, quota, onSubmitted }: { draft: CreatorDraft; publication: CreatorPublicationStatus; quota: ParentSubmitQuota | null; onSubmitted: () => void });
// CreatorFindingsPanel, CreatorFindingsDialog, CreatorFindingsEntry, CreatorRevisionGuide: thêm allowAiSuggestions?: boolean (mặc định true)
```

- [ ] **Step 1: Viết test.**

| Test | Khẳng định |
|---|---|
| `Opens the step for the story status` | Draft → bước 1; MediaProcessing → bước 2; Ready → bước 3 |
| `Highlights personal names` | Báo có "Bống" → hiện tên và vị trí; có email hoặc số điện thoại → câu báo phải xóa, không chốt được |
| `Media step tells the AI cost` | Trước khi chốt có câu `Tạo tranh và giọng đọc dùng 1 lượt AI của bạn.` |
| `Out of AI credits keeps content` | API trả 409 → hiện `message` của backend; nội dung vẫn còn trong ô |
| `Submit needs label, cover, consent` | Thiếu một trong ba → nút khóa kèm lý do |
| `Names need a separate acknowledgement` | Có cảnh báo → thêm ô xác nhận; không có → không hiện ô |
| `New version clears acknowledgement` | Đổi `selectedVersionId` → hai ô trở về chưa tích |
| `Double click submits once` | Bấm hai lần → `submit` được gọi một lần |
| `Shows approval notice` | Có đúng câu `Truyện chỉ xuất hiện trong thư viện sau khi kiểm duyệt viên duyệt.` |
| `Resubmit after changes is free` | Trạng thái `changes` và hết lượt tháng → vẫn gửi được, ghi "Gửi lại không tốn lượt" |
| `Pending share is read only` | Đang chờ duyệt → không sửa được, có nút Rút lại |
| `Hides creator-only parts` | Không có nút gợi ý AI, học liệu, mua lượt; không có chữ "Creator" |

- [ ] **Step 2: Chạy, thấy fail.** `npx vitest run tests/unit/features/community-share`
- [ ] **Step 3: Thêm prop `allowAiSuggestions`** và truyền xuống mọi nơi vẽ nút gợi ý. Khi false thì không gọi API gợi ý.
- [ ] **Step 4: Viết `ShareEditor` và hai bước.** Bước 1 lưu bằng `creatorService.save`, rồi đọc lại `personalInfo`, rồi `CreatorContentCheck`. Bước 2 dùng `CreatorManualMedia`. `ShareSubmitStep` vẽ cả bước 3 (bìa và nhãn) và bước 4 (đồng ý và gửi). Trạng thái `changes` hoặc `published` muốn sửa thì mở `RevisionBaseDialog`, tạo bản sửa bằng `creatorPublicationService.revision` rồi về bước 1; truyện đang đăng phải xác nhận `Truyện sẽ rời thư viện cho đến khi bản mới được duyệt.` Quyền thao tác lấy từ `publication.allowedActions`, không tự suy lại ở giao diện.
- [ ] **Step 5: Chạy lại Step 2** và `npx vitest run tests/unit/staff`. Tất cả pass.

---

### Task 4: Tab Thu nhập

**Việc này làm gì (nói dễ hiểu):** Phụ huynh xem truyện nào được đọc, được bao nhiêu tiền, và nhập tài khoản ngân hàng để nhận.

**Cần thêm / còn thiếu:**
- Đã có: `CreatorIncomeTab`, `CreatorPayoutsTab`, `creatorSelfService`.
- Cần thêm: tab ghép hai phần và chữ dành cho phụ huynh.
- Còn thiếu / ngoài phạm vi: không có cấp Đối tác, không có thống kê nội dung.

**Files:** Create `ShareIncomeTab.tsx`; Modify `CreatorIncomeTab.tsx`; Test `tests/unit/features/community-share/shareIncomeTab.test.tsx`.

**Interfaces — Produces:** `CreatorIncomeTab` thêm `audience?: 'creator' | 'parent'` (mặc định `'creator'`). Với `'parent'`, cụm "Quỹ nhà sáng tạo" thành "Quỹ tác giả" và ẩn mọi phần gắn với cấp Đối tác. Cách chọn kỳ và `months` lấy giống `CreatorStatistics.tsx`.

- [ ] **Step 1: Viết test.** Tab hiện thu nhập và phần nhận tiền; không có "Creator", "Đối tác", "nhà sáng tạo"; chưa nhập ngân hàng thì có nút "Nhập thông tin"; `CreatorStatistics/content` không được gọi; chưa có lượt đọc thì hiện 0 đ, không báo lỗi; `CreatorIncomeTab` không truyền `audience` vẫn ghi "Quỹ nhà sáng tạo".
- [ ] **Step 2: Chạy, thấy fail.** `npx vitest run tests/unit/features/community-share/shareIncomeTab.test.tsx`
- [ ] **Step 3: Viết tab và prop.**
- [ ] **Step 4: Chạy lại Step 2** và `npx vitest run tests/unit/staff/creatorStatistics.test.tsx tests/unit/staff/creatorPayoutHold.test.tsx`. Tất cả pass.

---

### Task 5: Thông báo, xóa tài khoản và lưu trữ hồ sơ bé

**Việc này làm gì (nói dễ hiểu):** Bấm thông báo duyệt hoặc tiền thì mở đúng màn. Khi xóa tài khoản, phụ huynh biết truyện nào sẽ rời thư viện và còn bao nhiêu tiền chưa nhận.

**Cần thêm / còn thiếu:**
- Đã có: `notificationTarget`, `DeleteAccountSection`, câu thông báo của creator.
- Cần thêm: dẫn về màn mới, hai trường xem trước và ô xác nhận bỏ số dư.
- Còn thiếu / ngoài phạm vi: không đổi nơi mở thông báo của nhân viên.

**Files:** Modify theo bảng; Test `tests/unit/lib/parentCommunityNotifications.test.ts`, `tests/unit/account/deleteAccountSection.test.tsx`.

**Interfaces — Produces:** `accountService.deleteAccount(currentPassword: string, deleteChildProfiles: boolean, forfeitBalance = false)`; `DeleteAccountPreview` thêm `publishedStoryCount?: number`, `unpaidBalanceVnd?: number`.

- [ ] **Step 1: Viết test.**

| Test | Khẳng định |
|---|---|
| `Community results open the share screen` (Theory) | `content_moderation_result` có `itemType` là `PublicStoryReview`, `PublicStoryRemoval` hoặc `ContentReport`; `creator_content_reported`, `creator_content_flagged`, `content_revision_due_soon`, `content_revision_expired_unpublished`, `story_archived_by_moderation`; mọi `creator_payout_*`; `creator_period_earning_credited` → `community-share` |
| `Family story results keep their target` | `content_moderation_result` có `itemType` `GrayZoneStory` → vẫn `created` |
| `Reports of library stories keep their target` | `content_report_*` mà phụ huynh là người báo cáo → vẫn `library` |
| `Delete warns about shared stories and balance` | 2 truyện, 150.000 đ → hiện cả hai; phải tích ô bỏ số dư mới bấm được; gọi API với `forfeitBalance=true` |
| `Delete without balance is unchanged` | Không có ô mới; test cũ vẫn pass |

- [ ] **Step 2: Chạy, thấy fail.** `npx vitest run tests/unit/lib tests/unit/account`
- [ ] **Step 3: Sửa `notificationTarget`, xóa tài khoản và câu xác nhận lưu trữ hồ sơ.** `DeleteAccountSection.check` hiện chỉ chép `childProfiles`, nên phải chép thêm hai trường mới. Câu lưu trữ trong `ProfileTab` thêm: `Truyện bạn đã chia sẻ lên cộng đồng không bị gỡ; hãy kiểm tra ở mục Chia sẻ cộng đồng.` Chỉ thêm khi người dùng có quyền `parent.community.publish`.
- [ ] **Step 4: Chạy lại Step 2.** Tất cả pass.

---

### Task 6: Màn admin

**Việc này làm gì (nói dễ hiểu):** Admin phân biệt được đang chi tiền cho phụ huynh hay nhà sáng tạo, và đổi được số lượt gửi duyệt mỗi tháng của phụ huynh.

**Cần thêm / còn thiếu:**
- Đã có: danh sách chi, thống kê creator, cài đặt gói.
- Cần thêm: nhãn "Phụ huynh", số phụ huynh có truyện chia sẻ, ô cấu hình.
- Còn thiếu / ngoài phạm vi: không thêm cấp Đối tác cho phụ huynh; dòng phụ huynh không có nút cấp.

**Files:** Modify theo bảng; Test `tests/unit/staff/{adminCreatorPayouts,creatorsStatsTab,planSettingsDraft}.test.*`.

**Interfaces — Consumes:** `accountRole: 'ContentCreator' | 'User'` trên dòng chi và dòng thống kê; `parentAuthors: number`; `parentMonthlySubmitCredits: number`. Ba trường khai báo tùy chọn (`?`) để chạy được với backend cũ.

- [ ] **Step 1: Viết test.** Dòng `User` có nhãn "Phụ huynh", dòng `ContentCreator` không có; hộp thoại chi và lịch sử mở được cho `User`; thống kê hiện "Phụ huynh có truyện chia sẻ"; dòng phụ huynh không hiện cấp Tiêu chuẩn/Đối tác; ô "Lượt gửi duyệt mỗi tháng của phụ huynh" đọc 2, lưu 0 được, -1 báo lỗi, body có `parentMonthlySubmitCredits`; backend cũ không trả trường này thì không gửi lên.
- [ ] **Step 2: Chạy, thấy fail.** `npx vitest run tests/unit/staff`
- [ ] **Step 3: Sửa các màn.** Ô mới nằm trong phần hạn mức của **phụ huynh** ở `PlanQuotaSections`. Câu báo chốt kỳ đổi "nhà sáng tạo" thành "tác giả" chỉ khi không có test cũ khóa câu này; có thì giữ nguyên và báo lại.
- [ ] **Step 4: Chạy lại Step 2.** Tất cả pass.

---

## Kiểm tra cuối (Claude)

- [ ] `npm test`, `npm run typecheck:strict`, `npm run lint`, `npm run build`. Tất cả pass; lỗi có sẵn từ trước thì ghi riêng.
- [ ] `npm run audit:api`: API mới khớp danh sách. File `docs/core-api-coverage.json` đổi thì phải nằm trong diff đã review.
- [ ] Chạy trên trình duyệt với backend local và dữ liệu seed: phụ huynh chia sẻ và gửi duyệt; tìm trong thư viện chưa thấy; moderator duyệt; thư viện hiện truyện với tác giả "Phụ huynh"; tạo bản sửa thì truyện biến mất.
- [ ] Kiểm màn ở khổ điện thoại 375 px.
