# Trả, giữ, trừ lượt AI theo nguồn lỗi (Web) — Implementation Plan

> **Cách thực thi:** theo `D:\University\Term9\SEP490\CLAUDE.md`, Codex làm từng Task, Claude review diff và tự chạy test sau mỗi Task. Steps dùng checkbox (`- [ ]`). Không có bước commit: người dùng tự commit.

**Goal:** Người dùng biết trước khi nào mất lượt, biết lỗi do ai, và dùng thêm được lượt khi hết ngân sách. Admin không còn thấy ngưỡng 30%.

**Architecture:** Một service gọi API `ai-budget` và một hook dùng chung cho phụ huynh và nhà sáng tạo. Hộp xác nhận, thông báo lỗi và nút thử lại hiện có đọc dữ liệu từ hook này.

**Tech Stack:** Next.js (bản trong repo, đọc `AGENTS.md`), React, TypeScript, Vitest.

**Spec:** `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-15-credit-settlement-by-failure-source-design.md`, mục 5.3 và 5.4.

## Global Constraints

- Chạy lệnh trong `AI_Storytelling_Frontend/src`. Chỉ sửa frontend.
- Import dùng `@/app/...` hoặc `./`. Màu dùng token, cỡ chữ dùng `--fs-*`. Chữ hiển thị bằng tiếng Việt.
- Trường mới của API là tuỳ chọn (`?`) trong type: backend cũ chưa trả thì giao diện vẫn chạy, không hiện câu về lượt.
- Không hiện số token cho phụ huynh và nhà sáng tạo.
- Các câu chữ dưới đây dùng đúng nguyên văn.
- Chỉ đổi kỳ vọng test cũ trong danh sách ở spec mục 7, và các test trong Task 1 đang khẳng định `cancelWith: "archive"` ở bước AI lỗi. Test khác hỏng thì dừng và báo.
- Không commit, push hay tạo branch.

## Review Focus

1. **API `ai-budget` lỗi hoặc chậm:** hộp xác nhận vẫn mở và vẫn bấm được.
2. **Truyện không còn giữ lượt** (đã viết xong, truyện cũ): không hiện câu nào về trả hay mất lượt.
3. **Hết giờ khoá khi màn hình đang mở:** nút Thử lại tự bật, không cần tải lại trang.
4. **Bấm "Dùng thêm 1 lượt" hai lần:** nút bị khoá trong lúc gửi nên chỉ gọi API một lần.
5. **Phụ huynh huỷ truyện khi AI lỗi:** huỷ được, không còn lỗi 409.

Cả năm điểm có test ở Task 1.

## Thứ tự

Làm sau khi plan backend xong. Task 1 và Task 2 không đụng chung file nên chạy song song được.

---

### Task 1: Luồng tạo truyện

**Việc này làm gì (nói dễ hiểu):**
Trước khi tạo hoặc bỏ truyện, người dùng được báo rõ lượt có được hoàn hay không. Khi có lỗi, màn hình nói lỗi do hệ thống hay do yêu cầu chưa phù hợp. Khi hết ngân sách, có nút để dùng thêm 1 lượt thay vì chỉ có một câu thông báo.

**Cần thêm / còn thiếu:**
- Đã có: hộp xác nhận trong `StudioControls` dùng chung cho phụ huynh và nhà sáng tạo; `generationFailureMessage`; nút Thử lại ở `StageProgress` và `CreatorGeneration`; API `ai-budget` và `ai-budget/top-up`.
- Cần thêm: service và hook ngân sách; câu về lượt trong hộp xác nhận; câu theo nguồn lỗi; khoá nút có giờ mở lại; nút dùng thêm lượt; huỷ bằng thùng rác khi AI lỗi.
- Còn thiếu / ngoài phạm vi: ứng dụng mobile.

**Files:**
- Create: `app/services/storyAiBudgetService.ts`, `app/features/story-workflow/useStoryAiBudget.ts`, `app/features/story-workflow/CreditFailureActions.tsx`
- Modify: `app/types/aiStory.ts`, `app/features/story-workflow/storyGenerationFlow.ts`, `app/features/story-workflow/generationSnapshot.ts`
- Modify: `app/features/studio/studioProgress.ts`, `useStoryPipeline.ts`, `StudioControls.tsx`, `StudioWorkspace.tsx`, `StudioPlan.tsx`, `StageProgress.tsx`, `OutlinePanel.tsx`, `BriefForm.tsx`
- Modify: `app/features/staff/CreatorGeneration.tsx`, `app/features/staff/CreatorMyStories.tsx`
- Test: tạo `tests/unit/story-workflow/useStoryAiBudget.test.tsx`, `tests/unit/story-workflow/creditFailureActions.test.tsx`, `tests/unit/studio/studioControls.test.tsx`; sửa `storyGenerationFlow.test.ts`, `pipelineStatus.test.ts`, `studioProgress.test.ts`, `outlinePanel.test.tsx`, `providerFailureUi.test.tsx`

**Interfaces:**
- Consumes: `GET /stories/{id}/ai-budget`, `POST /stories/{id}/ai-budget/top-up`, `lastErrorSource`.
- Produces:
  - `export type ErrorSource = 'system' | 'user' | 'unknown'`; `lastErrorSource?: ErrorSource | null` trên `OutlineProgressDto` và `ContentGenerationProgressDto`
  - `export interface StoryAiBudgetDto { hasBudget: boolean; budgetTokens: number; usedTokens: number; usedPercent: number; exhausted: boolean; refundOnAbandon: boolean; retryAvailableAt?: string | null }`
  - `storyAiBudgetService = { get(storyId, signal?), topUp(storyId) }`, trả `Promise<ApiResponse<StoryAiBudgetDto>>`
  - `useStoryAiBudget(storyId: number | null, enabled: boolean): { budget: StoryAiBudgetDto | null; failed: boolean; refresh(): void }`
  - `creditNote(budget: StoryAiBudgetDto | null, failed: boolean): string | null`
  - `generationFailureMessage(code?: string | null, source?: ErrorSource | null): string`
  - `pipelineFailure(...)` trả thêm `source: ErrorSource | null`
  - `CreditFailureActions({ storyId, source, retrying, onRetry, onToppedUp })`

**Quyết định:**
- `creditNote`: `failed` cho "Lượt này có thể không được hoàn lại."; `hasBudget === false` hoặc chưa tải xong cho `null`; `refundOnAbandon` cho "Bạn sẽ được trả lại 1 lượt."; còn lại "Lượt này sẽ không được hoàn lại."
- `StudioControls` nhận `storyId: number | null`, tải ngân sách khi mở hộp xác nhận. Nhà sáng tạo chọn "Quay lại ý tưởng" không bỏ truyện, nên không hiện câu về lượt.
- `CreatorMyStories.moveToTrash` tải ngân sách trước khi gọi `confirmDialog` rồi ghép câu vào cuối.
- Câu theo nguồn, hiện dưới thông báo lỗi. `system` và `unknown`: "Đây là sự cố của hệ thống. Lượt của bạn vẫn được giữ, thử lại không mất thêm lượt.", chỉ hiện khi `budget.hasBudget`. `user`: "Yêu cầu có nội dung chưa phù hợp với trẻ. Hãy sửa chủ đề, nhân vật hoặc bối cảnh." Không có `source` thì không hiện.
- `MODERATION_HARD_BLOCK` và `CONTENT_SAFETY_BLOCKED` với nguồn `system` hoặc `unknown`: "AI viết ra nội dung chưa phù hợp với trẻ nên đã bị chặn. Bạn bấm Thử lại để AI viết lại an toàn hơn." Nguồn `user` hoặc không có: giữ câu hiện tại.
- Dàn ý đầu tiên bị `MODERATION_HARD_BLOCK` do `user`: ẩn nút Thử lại, vì backend không cho thử lại.
- Bị khoá (`retryAvailableAt` ở tương lai): tắt nút, hiện "Hệ thống đang gặp sự cố. Bạn có thể thử lại lúc HH:mm." theo giờ máy người dùng. Dùng một `setTimeout` tới đúng giờ đó, dọn trong cleanup.
- Hết ngân sách (`exhausted`): thay nút Thử lại bằng "Dùng thêm 1 lượt". Hộp xác nhận: "Truyện này đã dùng hết lượt AI. Dùng thêm 1 lượt để tiếp tục?" Thành công thì tải lại ngân sách và gọi `onToppedUp`; không tự chạy thử lại. Lỗi thì hiện message của API.
- `OutlinePanel` dùng cùng cách khoá và nút dùng thêm lượt cho "Viết lại".
- `studioActions(..., failed = true)` trả `cancelWith: "trash"` cho `checking`, `outline_wait`, `generating`. `useStoryPipeline.cancel` với `"trash"` gọi `storyTrashService.move('parent', storyId)`. Các bước khác giữ nguyên.
- `BriefForm`, cạnh nút "Viết dàn ý": "Khi AI đã tạo dàn ý, lượt sẽ không được hoàn lại. Nếu hệ thống lỗi, bạn được thử lại miễn phí." Không hiện khi `quota.isUnlimited`.

- [ ] **Step 1: Viết test fail**
  - `creditNote`: `failed`, chưa tải, `hasBudget: false`, trả lượt, không trả lượt.
  - `generationFailureMessage('MODERATION_HARD_BLOCK', s)`: `system` và `unknown` chứa "bấm Thử lại"; `user` và `undefined` giữ câu cũ.
  - `pipelineFailure` trả đúng `source`; backend cũ thiếu trường thì `null`.
  - `CreditFailureActions`: khoá tới 10 phút sau thì nút tắt và có giờ, dùng fake timer chạy qua 10 phút thì nút bật; `exhausted` thì có "Dùng thêm 1 lượt"; xác nhận và bấm hai lần chỉ gọi `topUp` một lần; `topUp` lỗi thì hiện message.
  - `StudioControls`: mở hộp "Huỷ" thấy câu trả lượt; API lỗi thì thấy câu dự phòng; API chưa trả lời thì nút xác nhận vẫn bấm được; `hasBudget: false` không có câu về lượt; `localOnly` + "Quay lại" không có câu về lượt.
  - `studioActions('outline_wait', true).cancelWith` và `('generating', true)` là `"trash"`; `('review')` vẫn là `"archive"`.
- [ ] **Step 2: Chạy để thấy fail.** Run: `npx vitest run tests/unit/story-workflow tests/unit/studio`. Expected: FAIL.
- [ ] **Step 3: Viết type, service, hook, `creditNote` và `CreditFailureActions`.** `creditNote` nằm trong `useStoryAiBudget.ts`.
- [ ] **Step 4: Nối vào luồng phụ huynh.** Các file trong `features/studio`.
- [ ] **Step 5: Nối vào luồng nhà sáng tạo.** `CreatorGeneration.tsx`, `CreatorMyStories.tsx`. Sau khi dùng thêm lượt hoặc bỏ truyện thì gọi `notifyCreatorQuotaChanged()`.
- [ ] **Step 6: Chạy lại lệnh Step 2.** Expected: PASS.
- [ ] **Step 7: Chạy `npm test`, `npm run lint`, `npm run build`, `npm run audit:api`.** Expected: pass; lint không có lỗi mới.

---

### Task 2: Màn Admin

**Việc này làm gì (nói dễ hiểu):**
Bỏ ô "Trả lượt khi bỏ truyện mà dùng dưới" vì quy tắc này không còn. Tab Chi phí AI nói đúng quy tắc mới và cho biết lỗi đến từ đâu nhiều nhất.

**Cần thêm / còn thiếu:**
- Đã có: 4 ô ngân sách và đơn giá; tab Chi phí AI với các khối `RankedBars`.
- Cần thêm: khối "Lỗi theo nguồn".
- Còn thiếu / ngoài phạm vi: không đổi ô ngân sách và đơn giá.

**Files:**
- Modify: `app/types/planSettings.ts`, `app/types/adminStatistics.ts`
- Modify: `app/features/staff/plan-settings/PlanAiBudgetSection.tsx`, `planSettingsDraft.ts`, `app/features/staff/StoryAiSettingsDialog.tsx`
- Modify: `app/features/staff/admin-statistics/AiCostBudgetPanel.tsx`, `AiCostStatsTab.tsx`, `statLabels.ts`
- Test: `planSettingsDraft.test.ts`, `planSettingsTabs.test.tsx`, `creatorSettingsDialog.test.tsx`, `adminPlansLibraryLimit.test.tsx`, `aiCostStatsTab.test.tsx` trong `tests/unit/staff`

**Interfaces:**
- Consumes: `failuresBySource` (3 dòng `system`, `user`, `unknown`) từ backend Task 3.
- Produces: `AiCostStats.failuresBySource?: StatBreakdownRow[]`; `FAILURE_SOURCE_LABEL: Record<string, string>` với "Hệ thống", "Người dùng", "Chưa rõ".
- Xoá: `aiCreditRefundMaxUsedPercent` khỏi type, bản nháp, giá trị mặc định, khoảng hợp lệ và dữ liệu gửi đi; `refundMaxUsedPercent` khỏi `AiCostBudgetSettings`.

- [ ] **Step 1: Viết test fail**
  - Dữ liệu gửi lên khi lưu cài đặt không có khoá `aiCreditRefundMaxUsedPercent`, kể cả khi backend cũ còn trả về.
  - Hộp cài đặt không có nhãn "Trả lượt khi bỏ truyện mà dùng dưới".
  - Dòng "Trả lượt" trong tab ghi "chỉ khi hệ thống lỗi hoặc AI chưa tạo gì".
  - Khối "Lỗi theo nguồn" hiện 3 dòng với số `2, 1, 1`; thiếu `failuresBySource` hoặc cả ba bằng 0 thì không hiện khối.
- [ ] **Step 2: Chạy để thấy fail.** Run: `npx vitest run tests/unit/staff`. Expected: FAIL.
- [ ] **Step 3: Sửa type, bản nháp, hộp cài đặt và tab.** Khối mới dùng `RankedBars` như khối "Chi phí theo phạm vi".
- [ ] **Step 4: Tìm phần còn sót.** Run: `git grep -n "efundMaxUsedPercent" -- app`. Expected: không có kết quả.
- [ ] **Step 5: Chạy lại lệnh Step 2.** Expected: PASS.
- [ ] **Step 6: Chạy `npm test`, `npm run lint`, `npm run build`.** Expected: pass; lint không có lỗi mới.

---

## Sau khi code xong (Claude làm)

- Review diff, tự chạy lại test.
- Xem trên ứng dụng: hộp xác nhận, màn lỗi, nút bị khoá và tab Chi phí AI, ở màn rộng, màn 375px và theme tối.
