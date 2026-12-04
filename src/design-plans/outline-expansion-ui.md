# Giao diện "Lập dàn ý → AI viết từng đoạn" cho phụ huynh (Parent Outline Expansion)

Written against: `3423f88`

## Evidence chain
- **Backend đã xong (nhánh `feat/interactions`, chưa commit)**: 5 route `api/v1/parent/stories/{storyId}/outline-expansions` (`POST /`, `POST /{id}/draft`, `GET /{id}`, `POST /{id}/cancel`, `POST /{id}/close`). Thiết kế: `AI_Storytelling_Backend/docs/superpowers/specs/2026-12-03-parent-outline-expansion-design.md`. Kế hoạch BE: `.../plans/2026-12-03-parent-outline-expansion.md`. Trang test API: `docs/api/outline-expansion-api-test-guide.html`.
- **Nơi gắn giao diện**: `src/app/features/authoring/ParentAuthoringWorkspace.tsx` — vùng viết `.pa-write-main` (dòng ~855–960, `StoryFields`, `onSelect`) và cột phải `.pa-write-rail` (dòng ~965–1075: `ParentSetupPanel`, `AuthoringGuides`, `AssistancePanel`, lịch sử phiên bản). Mảng `references` (`setReferences`) đã có sẵn để gửi `assistanceReferences` khi lưu.
- **Mẫu để bám**: `src/app/features/authoring/AssistancePanel.tsx` (stepper, `useAssistance`, trạng thái `stale`, `applyAssistancePatch`, nút Huỷ khi đang chạy, "Gợi ý trước đó"), `src/app/services/parentAssistanceService.ts`.
- **Quy tắc thiết kế**: `src/AGENTS.md` §2–§4, `src/DESIGN.md` (mục `Manual authoring companion rail`, `Do's and Don'ts`), `src/design-plans/manual-authoring-border-reduction.md` (ít viền, cột phải một bề mặt, `.pa-guide-chip`).

## Design decision
Phụ huynh hiện chỉ có "AI gợi ý theo bản nháp" (viết tiếp / sửa đoạn chọn / nhận xét) và tự gõ cả truyện. Backend mới cho phép đi theo cách khác: **lập dàn ý có cấu trúc trước, rồi nhờ AI viết từng đoạn theo dàn ý**. Giao diện chia hai phần, cùng nằm trong bước 1 "Soạn nội dung", không thêm bước mới và không đổi 4 bước hiện có:

1. **Dàn ý của bạn** — thẻ gọn ở cột phải (tóm tắt 7 nhóm, đã điền bao nhiêu ý) và một popup `Dialog` rộng để lập/sửa dàn ý. Dàn ý gồm 7 nhóm cố định theo BE: `starting_point`, `opening`, `events`, `emotion`, `dialogue`, `transition`, `ending`; mỗi nhóm có nhiều dòng "nhãn + giá trị".
2. **AI viết đoạn từ dàn ý** — khối trong cột phải (đặt ngay dưới thẻ dàn ý, trên "AI gợi ý theo bản nháp"): chọn nhóm → "Viết đoạn này" → xem bản nháp → "Chèn vào bài" / "Viết lại" / "Bỏ". Chèn xong thì thêm tham chiếu `SectionDraftUsed` vào `references` để lưu cùng nội dung (BE ghi nguồn gốc AI).

Nguyên tắc: AI chỉ **đề xuất**; bài của phụ huynh chỉ đổi khi họ bấm "Chèn vào bài" rồi tự bấm Lưu (giữ đúng quy tắc người duyệt trước khi tới bé). Bản nháp AI hiển thị như trích dẫn trên nền `paper`, chữ `Andika`, để dễ phân biệt với chữ của chính phụ huynh.

**Quyết định về phạm vi (cần bạn xác nhận ở mục "Câu hỏi mở")**: catalog template dàn ý (20 mẫu tuổi 6–10) là dự án con riêng, BE chưa có API. Vì request tạo expansion **tự mang theo toàn bộ dàn ý**, v1 không cần catalog: phụ huynh nhập tay 7 nhóm, mỗi ô có gợi ý (placeholder) theo nhóm. Chỗ chọn mẫu để sẵn một vị trí (slot) trong popup, bật sau khi BE có catalog. Không dựng dữ liệu mẫu giả trong `app/` (quy tắc "Dữ liệu thật").

## Reuse
- `Dialog` (popup lập dàn ý), `confirmDialog` (đóng/bỏ bản nháp), `Select`, `InfoTip`, toast `.notice`, `lucide-react` (`ListTree`, `Sparkles`, `Loader2`, `Check`, `RefreshCw`, `X`, `Plus`).
- Lớp có sẵn: `.pa-card.pa-rail-card`, `.pa-fold`, `.btn` + `.btn-p|s|g|ok|gold`, `.pill`, `.as-stepper`, `.as-running`, `.as-quote`, `.as-block`, `.pa-guide-chip`, `.field`, `.inp`, `.empty-line`.
- Hook mẫu: `useAssistance` (polling, `uncertain`, `timedOut`, `cancelBusy`) — viết hook mới cùng cách, không sửa hook cũ.
- Token: chỉ biến trong `tokens.css`; tông nhạt dùng `color-mix(...)`; cỡ chữ `--fs-*`; `btn-gold` chỉ cho nút "Viết đoạn này" (hành động tạo bằng AI hiếm gặp, đúng "Gold discipline").

## Changes

### 1. Kiểu dữ liệu và service
- **File mới**: `src/app/services/parentOutlineExpansionService.ts` — 5 hàm `create`, `draft`, `get`, `cancel`, `close`, theo đúng mẫu `parentAssistanceService.ts` (`apiRequest`, `signal`, thông báo lỗi mặc định tiếng Việt). `draft` có thể trả 200 hoặc 202 + `pollUrl`; poll bằng `get`.
- **Sửa**: `src/app/types/backendContracts.ts` — thêm `OutlineLine {key,label,value}`, `OutlineSection {supportGroup,title,lines}`, `OutlineInput {templateId?,catalogVersion?,sections}`, `CreateOutlineExpansionRequest {operationId,revisionToken,baseVersionId,outline,sectionKey,editorSnapshot,cursorIndex,goal,constraints,targetChildProfileId}`, `OutlineExpansionCommand {operationId,expectedTaskRevision}`, `OutlineExpansionDto {expansionId,sectionKey,status,taskRevision,isRunning,result,errorCode,pollUrl}`, `OutlineExpansionAiResult {text,coveredLineKeys,warnings,assumptions,provider,model,promptVersion}`. Tên trường lấy đúng JSON camelCase của BE (đối chiếu lại với `OutlineExpansionDtos.cs` lúc code).

### 2. Hook trạng thái
- **File mới**: `src/app/features/story-workflow/useOutlineExpansion.ts` (không có JSX). Giữ: `expansion` hiện tại, `busy`, `uncertain`, `timedOut`, `cancelBusy`; hàm `start(sectionKey, outline, snapshot, cursorIndex, goal)` = `create` rồi `draft` với `operationId` mới (`crypto.randomUUID()`), `refresh`, `cancel`, `close`. Khi `draft` trả 202 thì poll `get` theo nhịp của `useAssistance`; mất kết nối giữa chừng → `uncertain` + nút "Thử lại" (gửi lại **cùng** `operationId` để BE trả kết quả cũ, không tính thêm lượt).

### 3. Lập dàn ý
- **File mới**: `src/app/features/authoring/OutlineBuilder.tsx` (popup `Dialog wide`, ≤ 250 dòng; tách `OutlineGroupEditor.tsx` nếu dài).
  - Mỗi nhóm là một khối gập: tiêu đề tiếng Việt (bảng dưới), danh sách dòng, nút "Thêm ý". Mỗi dòng: ô nhãn (≤ 200) + ô giá trị (≤ 500, đếm ký tự khi gần ngưỡng).
  - Kiểm tra phía client giống BE để báo sớm: ≤ 8 nhóm, ≤ 30 dòng, tổng ≤ 6000 ký tự, khóa dòng `^[a-z_]+$` (sinh tự động từ nhóm + số thứ tự, người dùng không thấy), bỏ dòng rỗng khi gửi. BE vẫn là nguồn quyết định (mã `OUTLINE_INVALID`).
  - Chân popup: "Hủy" (`btn-g`), "Xong" (`btn-p`). Có thay đổi thì mới hiện "Lưu dàn ý" (quy tắc nút Lưu).
- **Lưu dàn ý giữa các lần mở**: dàn ý chỉ tồn tại ở client (BE chỉ lưu bản sao trong từng lần nhờ AI). Giữ trong state của `ParentAuthoringWorkspace` và lưu `sessionStorage` theo `taleTale.outline.<storyId>`: còn sau khi tải lại trang, tự mất khi đăng xuất (`authService.clearAccountSession` gọi `sessionStorage.clear()`) hoặc đóng tab, nên không để lại nội dung của tài khoản trước trên máy dùng chung. (Đã chốt thay cho `localStorage` ở lần review.)

### 4. Khối "AI viết đoạn từ dàn ý"
- **File mới**: `src/app/features/authoring/OutlineExpansionPanel.tsx` (≤ 250 dòng; tách `OutlineDraftCard.tsx` cho phần xem bản nháp).
- Bố cục theo trạng thái (stepper `.as-stepper` 3 bước: "Chọn đoạn" → "AI viết" → "Xem và chèn"):
  1. **Chọn đoạn**: hàng chip 7 nhóm (`.pa-guide-chip` kiểu chọn một), mỗi chip có chấm trạng thái: chưa điền (mờ, không chọn được), đã điền, đã chèn (dấu ✓). Dưới là ô "Bạn muốn AI chú ý gì?" (tùy chọn, ≤ 2000, truyền `goal`) và nút `btn-gold` "Viết đoạn này".
  2. **Đang viết** (`Running`): dùng `.as-running` + `Loader2`, nút "Hủy" (gọi `cancel`), thông báo "AI đang viết, thường mất vài chục giây".
  3. **Có bản nháp** (`Ready`): thẻ `paper` + `Andika` hiện `result.text`; hàng chip "Đã bao quát n/n ý của bạn"; `warnings` hiện dạng `.notice warn`, `assumptions` gập trong "AI đã giả định gì?". Nút: `btn-ok` "Chèn vào bài", `btn-s` "Viết lại", `btn-g` "Bỏ bản này".
  4. **Lỗi** (`Failed`): thông báo theo bảng mã lỗi bên dưới + nút "Thử lại" khi hợp lý.
- **Chèn vào bài**: chèn tại vị trí con trỏ (`selection.start` nếu có, không thì cuối bài), thêm hai dòng trống trước/sau. Chỉ cho chèn khi `snapshot` hiện tại còn khớp lúc tạo (như `stale` của `AssistancePanel`); nếu bài đã đổi → hiện cảnh báo vàng "Nội dung bài đã đổi, bấm Viết lại để AI đọc bản hiện tại". Chèn xong gọi `onApply` (cùng chữ ký với `AssistancePanel`) và đẩy `{ taskId: expansionId, stepId: 0, usage: 'SectionDraftUsed' }` vào `references` (không trùng). Đánh dấu chip nhóm là "đã chèn".
- **Viết lại** = tạo expansion mới cho cùng nhóm (BE: mỗi lần sinh là một dòng riêng; tối đa 3 lần/đoạn/dàn ý/ngày).
- **Đóng**: bỏ bản nháp → `close` sau `confirmDialog` nếu bản nháp chưa chèn.
- Chỉ hiện khối này khi `h.draft?.canUseAiAssistance`; ngược lại dùng chung thẻ "Hỗ trợ AI chưa khả dụng" đang có.

### 5. Gắn vào màn Tự viết
- **Sửa**: `ParentAuthoringWorkspace.tsx` — trong `.pa-write-rail`, thêm (a) `section.pa-card.pa-rail-card` "Dàn ý của bạn" (tóm tắt + nút "Lập dàn ý" mở `OutlineBuilder`), (b) `OutlineExpansionPanel` bọc trong `<details className="pa-fold pa-rail-card">`, đặt giữa `AuthoringGuides` và `AssistancePanel`. Truyền `story`, `snapshot`, `selection`, `disabled={!canWrite}`, `onApply` dùng chung logic `setForm` + `setReferences` của `AssistancePanel` (rút hàm dùng chung nếu cần, không sao chép).
- Không đổi nhãn, `aria-label`, anchor hay logic hiện có của các khối khác.

### 6. CSS
- **File mới**: `src/app/styles/features/authoring/outline.css` (import cùng chỗ với `authoring.css`). Lớp mới: `.ol-summary`, `.ol-group`, `.ol-line`, `.ol-chips`, `.ol-draft`, `.ol-covered`. Quy tắc: bề mặt nền `--surface`/`--paper`, **không viền 4 cạnh**, phân cách bằng đường kẻ mảnh `border-top: 1px solid var(--line)` như kế hoạch giảm viền; focus mới hiện viền; cỡ chữ `--fs-*`; kiểm tra sáng và tối.

## Bảng nhãn nhóm (tiếng Việt, cần bạn duyệt)
| `supportGroup` | Nhãn hiển thị | Gợi ý ô nhập |
| :--- | :--- | :--- |
| `starting_point` | Điểm xuất phát | Ai là nhân vật chính? Bé/bạn nhỏ đang ở đâu? |
| `opening` | Mở đầu | Câu chuyện bắt đầu thế nào? |
| `events` | Diễn biến | Chuyện gì xảy ra? Rồi sao nữa? |
| `emotion` | Cảm xúc | Nhân vật cảm thấy thế nào? |
| `dialogue` | Lời thoại | Ai nói gì với ai? |
| `transition` | Chuyển cảnh | Từ nơi này sang nơi khác ra sao? |
| `ending` | Kết thúc | Câu chuyện khép lại thế nào? Bài học nhẹ nhàng? |

## Bảng mã lỗi → câu hiển thị
| Mã BE | HTTP | Câu cho phụ huynh |
| :--- | :--- | :--- |
| `OUTLINE_INVALID` | 400 | Dàn ý chưa hợp lệ. Kiểm tra độ dài từng ý và số ý, rồi thử lại. |
| `OUTLINE_SECTION_NOT_FOUND` / `OUTLINE_SECTION_EMPTY` | 404 / 400 | Đoạn này chưa có ý nào. Hãy điền ít nhất một ý rồi nhờ AI. |
| `STORY_LENGTH_LIMIT_REACHED` | 409 | Truyện đã đạt độ dài tối đa theo cài đặt an toàn của bé. |
| `EDITOR_CONTEXT_STALE` / `STORY_REVISION_CONFLICT` | 409 | Bài đã đổi so với lúc tạo. Bấm Viết lại để AI đọc bản hiện tại. |
| `ASSISTANCE_RATE_LIMIT` | 429 | Bạn thao tác hơi nhanh. Đợi một chút rồi thử lại. |
| `ASSISTANCE_DAILY_LIMIT` | 429 | Hôm nay bạn đã dùng hết lượt AI hỗ trợ viết của gói hiện tại. |
| `OUTLINE_SECTION_DRAFT_LIMIT` | 429 | Đoạn này đã viết lại 3 lần hôm nay. Mai thử lại hoặc tự chỉnh bản gần nhất. |
| `AI_TIMEOUT` | 504 | AI trả lời quá lâu. Bấm Thử lại. |
| `AI_OUTPUT_INVALID` / `AI_OUTPUT_REJECTED` / `AI_SERVICE_UNAVAILABLE` | 502 | AI chưa viết được đoạn phù hợp. Bạn thử lại hoặc chỉnh dàn ý. |
| `TASK_BUSY` / `TASK_REVISION_CONFLICT` | 409 | Đang có một lần viết khác chạy. Bấm Tải lại. |
| `PARENT_STORY_FINALIZED` / `PARENT_CONTENT_REOPEN_REQUIRED` / `MEDIA_JOB_ACTIVE` | 409 | Truyện đang bị khóa. Mở lại để sửa rồi thử lại. |
| `CONSENT_REQUIRED` / `CONSENT_OUTDATED` / `ASSISTANCE_ACCESS_REVOKED` | 403 | Cần xác nhận lại đồng ý dùng AI trong Cài đặt an toàn. |
Nhãn trạng thái: `Open` "Mới tạo", `Running` "AI đang viết", `Ready` "Có bản nháp", `Failed` "Chưa thành công", `Closed` "Đã đóng". Thêm các mã này vào nơi dịch lỗi chung (`issueText.ts` hoặc `docs/backend-error-messages.md`) khi code; chưa liệt kê hết mã BE nên rà lại với `ExceptionHandling` thật.

## Trạng thái và trường hợp biên cần có
- Chưa có hồ sơ bé / truyện chưa gắn bé: hiện `ensureChild` giống các màn khác, không mở popup.
- `canUseAiAssistance = false`: không hiện nút viết, hiện lý do dùng bảng `AI_REASON` sẵn có.
- Bài có thay đổi chưa lưu (`dirty`): vẫn cho nhờ AI (BE nhận `editorSnapshot`), nhưng khi gửi dùng `revisionToken`/`baseVersionId` hiện tại; chèn xong yêu cầu Lưu như `AssistancePanel`.
- Đang chạy mà người dùng rời bước/đóng bản nháp: gọi `cancel` rồi mới đổi, tránh lease treo.
- Tải lại trang giữa lúc đang chạy: không tự khôi phục (BE không có API liệt kê expansion); chỉ còn `Gợi ý trước đó` của luồng cũ. Ghi rõ là giới hạn v1.
- Không hiển thị `provider`, `model`, `promptVersion`, hash cho phụ huynh.
- Chuyển động: `useRiseIn` cho thẻ bản nháp, tôn trọng `prefersReducedMotion()`.
- Trợ năng: chip nhóm là `role="radio"` trong `radiogroup`; bản nháp có `aria-live="polite"` khi xong; mọi nút có chữ hoặc `aria-label`; chữ đếm ký tự gắn `aria-describedby`.

## Kiểm thử
- Vitest (`tests/unit/`, cấu trúc giống `app/`): `useOutlineExpansion` (create→draft→poll 202→Ready, `uncertain` gửi lại cùng `operationId`, hủy), hàm kiểm tra dàn ý client (giới hạn, bỏ dòng rỗng), logic chèn tại con trỏ + `stale`, thêm tham chiếu không trùng. Network double nằm trong `tests/`, không import vào `app/`.
- Smoke giao diện (theo kiểu `ParentLibraryHero`): đăng nhập phụ huynh demo → Tự viết → lập dàn ý → viết một đoạn → chèn → Lưu → kiểm `assistanceReferences` đã gửi. Cần BE chạy thật; chụp màn ở sáng và tối, rộng và hẹp (≤ 960px, cột phải xuống dưới vùng viết).
- Trước khi báo xong: `npm run lint`, `npm run build`, không lỗi console, không màu hex/`rgba()`/px chữ cứng.

## Ngoài phạm vi
- Catalog/chọn mẫu dàn ý (dự án con 1) — chỉ chừa slot.
- Sinh hình minh hoạ từ dàn ý (giai đoạn 2 ở BE tự chạy khi tạo gói media; không có giao diện riêng).
- Bản Mobile (Flutter) — làm sau khi web chốt.
- Hiển thị "còn bao nhiêu lượt" — BE chưa trả số lượt còn lại; nếu cần thì BE thêm trường (đề xuất cho vòng sau), không tự đếm phía client.

## Câu hỏi mở
1. ~~Lưu dàn ý ở `localStorage`?~~ Đã chốt: `sessionStorage` theo `storyId` (xem §3).
2. Tên 7 nhóm tiếng Việt ở bảng trên đã hợp lý chưa (đặc biệt "Điểm xuất phát")?
3. Có muốn thêm API BE trả danh sách expansion của truyện (để khôi phục sau khi tải lại) và `attemptsLeft` (số lượt viết lại còn) không? Cả hai đều là thay đổi BE nhỏ, additive.
