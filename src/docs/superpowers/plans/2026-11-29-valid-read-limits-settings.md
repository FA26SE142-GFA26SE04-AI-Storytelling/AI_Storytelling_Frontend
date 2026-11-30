# Cấu hình giới hạn lượt đọc hợp lệ (Frontend) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin chỉnh được 3 giới hạn lượt đọc hợp lệ trong hộp thoại "Cài đặt gói dịch vụ". Tab Thu nhập của Creator hiển thị đúng luật đang áp dụng.

**Architecture:** Thêm một mục mới `PlanValidReadSection` vào hộp thoại cấu hình, dùng lại `PlanNumberField`. Chuyển ô "Thời gian đọc tối thiểu" sang mục này. Đọc ba con số mới từ `GET /CreatorStatistics/revenue` để hiển thị ở tab Thu nhập.

**Tech Stack:** Next.js (App Router), React, TypeScript, Vitest.

**Spec:** `AI_Storytelling_Backend/docs/superpowers/specs/2026-11-29-valid-read-repeat-and-admin-limits-design.md`, mục 4.4, 4.6, 5 (Frontend), 7.4. Plan Backend: `AI_Storytelling_Backend/docs/superpowers/plans/2026-11-29-valid-read-repeat-and-admin-limits.md`. Plan này chạy **sau** Backend Task 1–2 (API đã có trường mới).

## Global Constraints

- Tuân thủ `src/AGENTS.md`: import `@/app/...`, màu chỉ dùng biến token, cỡ chữ theo thang `--fs-*`, chữ tiếng Việt, không mock trong `app/`.
- Trường JSON: `validReadsPerStoryPerChildPerDay`, `validReadsPerChildPerDay`, `validReadsPerFamilyPerMonth`.
- Khoảng hợp lệ khớp API: 1–10, 1–100, 1–3000. Số nguyên.
- Không đổi backend. Không commit, push, tạo branch.

## File Structure

- `app/types/planSettings.ts` — `PlanSettings` thêm 3 trường.
- `app/types/backendContracts.ts` — `CreatorRevenueStatisticsDto` thêm 3 trường.
- `app/features/staff/plan-settings/PlanValidReadSection.tsx` — **mới**, mục cấu hình lượt hợp lệ. Cần file mới vì `PlanSettingsDialog.tsx` đã 347 dòng.
- `app/features/staff/plan-settings/PlanFreeSections.tsx` — bỏ ô thời gian đọc tối thiểu.
- `app/features/staff/PlanSettingsDialog.tsx` — draft, validate, body, render mục mới.
- `app/features/staff/CreatorIncomeTab.tsx` — câu giải thích.
- Test: `tests/unit/staff/adminPlansLibraryLimit.test.tsx` (hoặc test mới `tests/unit/staff/adminPlanValidReadLimits.test.tsx`), `tests/unit/services/planSettingsContracts.test.ts`, `tests/unit/staff/creatorStatistics.test.tsx`.

---

### Task 1: Mục "Lượt đọc hợp lệ cho nhà sáng tạo" trong hộp thoại cấu hình gói

**Việc này làm gì (nói dễ hiểu):**
Trong hộp thoại "Cài đặt gói dịch vụ", Admin thấy một mục mới gom mọi thứ quyết định một lượt đọc có được tính tiền cho Creator hay không: thời gian đọc tối thiểu, số lượt mỗi truyện của một trẻ mỗi ngày, số lượt mỗi trẻ mỗi ngày, số lượt mỗi gia đình mỗi tháng. Nhập sai khoảng thì nút Lưu không lưu được. Lưu thì gửi đủ ba số mới lên API.

**Cần thêm / còn thiếu:**
- Đã có: `PlanSettingsDialog` (draft `DraftState`, `SETTINGS_KEYS`, `toDraft`, `isValidInteger`, body gửi qua `adminPaymentService.updateSettings`); `PlanNumberField`; ô `minimumReadSeconds` trong mục "Đọc và dùng thử" của `PlanFreeSections`.
- Cần thêm: 3 trường trong type, draft, keys, `toDraft`, validate, body; component `PlanValidReadSection` chứa 4 ô và dòng ghi chú "Chỉ tính lượt đọc hết truyện. Đổi số áp dụng cho kỳ chưa chốt."; đổi tên mục cũ thành "Dùng thử", còn ô "Lượt AI dùng thử".
- Còn thiếu / ngoài phạm vi: tab Thu nhập (Task 2).

**Files:**
- Modify: `app/types/planSettings.ts`
- Create: `app/features/staff/plan-settings/PlanValidReadSection.tsx`
- Modify: `app/features/staff/plan-settings/PlanFreeSections.tsx`
- Modify: `app/features/staff/PlanSettingsDialog.tsx`
- Test: `tests/unit/staff/adminPlansLibraryLimit.test.tsx` (cập nhật fixture) và test hộp thoại cho mục mới; `tests/unit/services/planSettingsContracts.test.ts` (fixture)

**Interfaces:**
- Consumes: API `GET/PUT` cấu hình gói trả và nhận 3 trường mới (Backend Task 1).
- Produces: `PlanValidReadSection` props `{ draft, onChange }` theo đúng kiểu mà `PlanFreeSections` đang nhận.

- [ ] **Step 1: Test fail.** Hộp thoại hiện mục "Lượt đọc hợp lệ cho nhà sáng tạo" với 4 ô và giá trị từ API (ví dụ 60/3/10/60); ô thời gian đọc tối thiểu không còn trong mục "Dùng thử"; nhập `0` hoặc `11` vào ô lượt mỗi truyện thì không gọi `updateSettings`; lưu hợp lệ thì body có `validReadsPerStoryPerChildPerDay`, `validReadsPerChildPerDay`, `validReadsPerFamilyPerMonth` là số nguyên. Thêm 3 trường vào các fixture `PlanSettings` có sẵn.
- [ ] **Step 2: Chạy** `npm test -- tests/unit/staff tests/unit/services/planSettingsContracts.test.ts` (trong thư mục `AI_Storytelling_Frontend/src`), test mới phải FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Chạy lại** Step 2 phải PASS; `npm test` toàn bộ phải PASS; `npm run build` phải thành công.

---

### Task 2: Câu giải thích ở tab Thu nhập theo cấu hình

**Việc này làm gì (nói dễ hiểu):**
Ở tab Thu nhập, dòng giải thích hiện đang ghi cứng "1 lượt mỗi truyện mỗi ngày, 60 lượt mỗi tháng". Sau task này, dòng đó lấy đúng các con số Admin đang cài, và nói rõ chỉ lượt đọc hết truyện mới được tính.

**Cần thêm / còn thiếu:**
- Đã có: `earningsInfo` trong `CreatorIncomeTab.tsx` (khoảng dòng 66) dùng `data.minimumReadSeconds`, `readingFundRate`, `creativeFundRate`.
- Cần thêm: 3 trường trong `CreatorRevenueStatisticsDto`; câu mới đúng như spec mục 4.6.
- Còn thiếu / ngoài phạm vi: không đổi tab Lượt đọc.

**Files:**
- Modify: `app/types/backendContracts.ts`
- Modify: `app/features/staff/CreatorIncomeTab.tsx`
- Test: `tests/unit/staff/creatorStatistics.test.tsx`

- [ ] **Step 1: Test fail.** Fixture revenue có 4/7/50; câu giải thích chứa "tối đa 4 lượt mỗi truyện mỗi ngày", "7 lượt mỗi ngày", "tối đa 50 lượt mỗi tháng" và "đọc hết truyện".
- [ ] **Step 2: Chạy** `npm test -- tests/unit/staff/creatorStatistics.test.tsx`, phải FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Chạy lại** Step 2 phải PASS; `npm test` toàn bộ phải PASS; `npm run build` phải thành công.
