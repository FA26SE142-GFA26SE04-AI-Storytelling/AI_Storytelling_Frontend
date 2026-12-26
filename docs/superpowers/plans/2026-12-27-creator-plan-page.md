# Trang "Gói và lượt" của Creator theo giao diện Parent — Kế hoạch Frontend

> **Thực thi:** người dùng cho phép Claude tự code riêng task này (2026-12-27) vì Codex hết hạn mức. Làm lần lượt Task 1 → 2 → 3. Không commit.

**Goal:** Trang gói của Creator dùng cùng bộ hình, thẻ và hộp xác nhận với trang của Parent.

**Architecture:** Quy tắc hình, chữ và nguồn lượt nằm trong file hàm thuần `creatorPlanText.ts`. `CreatorPlans` dựng trang từ các mảnh có sẵn của Parent. `PlanConfirm` lấy hình và quyền lợi Creator từ cùng file hàm đó.

**Tech Stack:** Next.js 16, React 19, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-27-creator-plan-page-design.md`

Đường dẫn tính từ `AI_Storytelling_Frontend/src/`. Nhánh: `feat/creator-plan-page`, tạo từ `origin/main`.

## Khác với spec do `main` vừa đổi

`main` đã bỏ loại gói bổ sung `submits` (hình, chọn số lượng, câu "Tranh và giọng đọc…") vì phụ huynh không còn gửi duyệt. Creator vẫn bán gói này nên khôi phục loại `submits` cho Creator, **không** khôi phục câu của phụ huynh; `addOnKind` giữ nguyên vì test của Parent chốt gói gửi duyệt là `'other'`; Creator dùng hàm riêng và truyền loại vào `AddOnCard`. `ParentPlans` vẫn lọc bỏ gói có `submitCredits`.

## Global Constraints

- Không đổi Backend, API, DTO, giá, quy tắc mua. Trang Parent giữ nguyên chữ và giao diện; không sửa kỳ vọng test của Parent.
- Màu và cỡ chữ dùng biến trong `styles/tokens.css`; chỉ hình minh hoạ được viết màu trực tiếp.
- Trang Creator không có chữ "bé", "lần đọc", "cả nhà", "Tranh và giọng đọc".

## Review Focus

1. Hai gói tháng cùng loại, Backend cũ thiếu `changeType`: chỉ gói trùng tên có nhãn "Đang dùng" (Task 1).
2. Hạn mức miễn phí bằng 0: không có thanh tiến độ, không ghi "0/0" (Task 1).
3. Tải lượt lỗi: gói vẫn hiện và mua được, không hứa ngày bắt đầu (Task 2).
4. Hết lượt AI nhưng chỉ có gói thêm lượt gửi duyệt: không mời "Mua thêm" ở ô Truyện AI (Task 2).
5. Mua gói bổ sung nhiều đơn vị: gửi đúng số lượng khi trả tiền (Task 3).

## Task 1: Quy tắc và hình

**Files:** Create `app/features/account/creatorPlanText.ts`; Modify `PlanArt.tsx`, `AddOnCard.tsx`; Test `tests/unit/account/creatorPlanText.test.ts`, `planArt.test.tsx`

**Produces:**
- `isCreatorPlan(plan): boolean`
- `creatorLook(plan): { kind: 'create' | 'submit'; suits: string }`
- `creatorFeatures(plan): { key: string; count?: string; text: string; none?: boolean }[]`
- `creditLines(balance: CreatorCreditBalanceDto): string[]`
- `isCurrentCreatorPlan(plan, current: QuotaPlanDto | null | undefined): boolean`
- `creatorAddOnKind(plan): 'ai' | 'reads' | 'submits' | 'other'`
- `PlanArtKind` thêm `'submit'`, `'add-submits'`; `AddOnCard` thêm prop tùy chọn `kind`

- [x] Viết test cho từng hàm, chạy thấy fail
- [x] Code, chạy thấy pass

## Task 2: Trang

**Files:** Create `CreatorPlans.tsx`; Modify `CurrentPlanBand.tsx` (export `Pond`, `Credit`), `PaymentSection.tsx`, `children.css`; Delete `CreatorQuotaPanel.tsx`, `CreatorQuotaPanel.css` và hai dòng import; Test `paymentSectionCreator.test.tsx`

- [x] Sửa và thêm test theo mục 7 của spec, chạy thấy fail
- [x] Code, chạy thấy pass

## Task 3: Hộp xác nhận

**Files:** Modify `PlanConfirm.tsx`, `planAction.ts`, `PaymentSection.tsx`, `children.css`; Test `paymentSectionCreator.test.tsx`

- [x] Test: đăng ký, gia hạn, nâng cấp, chuyển gói, gói bổ sung, `CreatorPack`; trả tiền gọi `create(id, số lượng)`; đóng thì không gọi
- [x] Code, chạy thấy pass

## Kiểm cuối

Trong `src`: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`. Xem thật ở 1280px và 375px, sáng và tối, ba trạng thái trong spec.
