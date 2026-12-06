# Thiết kế lại màn "Hướng dẫn sáng tác" của Moderator (dễ nhìn, dễ dùng)

Written against: `3423f88`

## Evidence chain
- **Ảnh chụp thực tế** (localhost:3000/staff/authoring-guides, tài khoản Moderator): một trang cuộn dọc rất dài, khối "Đang phát hành (chỉ đọc): parent-vi-1" liệt kê 30 dòng chữ liền nhau; kéo xuống là "Bản nháp", "Xem thử", "Lịch sử phiên bản".
- **Mã hiện tại**:
  - `src/app/features/staff/AuthoringGuideManagement.tsx` (251 dòng): xếp dọc 4 khối `st-card` (đang phát hành → bản nháp → xem thử → lịch sử); mỗi mục ở bản nháp chỉ là một nút tiêu đề + nút "Xóa khỏi bản nháp"; sửa mở `Dialog`.
  - `src/app/features/staff/GuideItemEditor.tsx` (115 dòng): một form phẳng 10+ ô (Mã hướng dẫn, Tiêu đề, Lời hướng dẫn, 4 ô tích mục đích, Nhóm, Loại, Thứ tự, Ví dụ, Mẫu điền, bảng biến).
  - `GuidePreviewSection.tsx` (121 dòng), `GuideHistorySection.tsx`; hook `src/app/features/story-workflow/useGuideManagement.ts`; service `src/app/services/authoringGuideManagementService.ts`.
  - Dữ liệu mỗi mục (`AuthoringGuide`): `id`, `purposes[]` (4 giá trị), `supportGroup` (7 nhóm), `itemType` (`question` | `template`), `title`, `instruction`, `example`, `templateText`, `placeholderDefinitions[]`, `order`.
- **API không đổi**: `GET /moderation/authoring-guides`, `GET .../versions[/id]`, `POST .../draft`, `PUT/DELETE .../draft/items/{guideId}`, `DELETE .../draft`, `POST .../draft/preview`, `POST .../draft/publish` (quyền `Review.GuideManage`).
- **Quy tắc thiết kế**: `src/AGENTS.md` §3–§4, `src/DESIGN.md` (`Split editorial review workbench`, `Manual authoring companion rail`, `Do's and Don'ts`), `src/design-plans/manual-authoring-border-reduction.md`.

## Vấn đề (nhìn từ ảnh và mã)
1. **Khó nhìn**: 30 mục xếp một cột phẳng, không nhóm, không đếm. Mẫu diễn đạt 1/2/3 lặp lại nhiều lần nên không phân biệt được mục nào thuộc nhóm nào. Chỉ thấy tiêu đề và một câu hướng dẫn, không thấy loại, mục đích hay nhóm.
2. **Khó biết dùng thế nào**: không có chỉ dẫn quy trình. Muốn sửa phải biết trước là phải bấm "Tạo bản nháp" rồi mới sửa được. Bản đang dùng, bản nháp, xem thử và lịch sử nằm xa nhau trên một trang cuộn, nút "Phát hành" nằm tận cuối khối xem thử.
3. **Không biết bản nháp khác gì bản đang dùng**: chưa thấy mục nào mới, đã sửa hay bị xóa. Phát hành là "cả bộ" nhưng hộp xác nhận không nói gì sẽ đổi.
4. **Form sửa nặng**: người dùng phải tự gõ "Mã hướng dẫn" kỹ thuật, tự nhập "Thứ tự" bằng số không có giải thích, 4 ô tích mục đích và nhóm nằm lẫn với ô nội dung. Mục "Mẫu điền" lộ ra cả khi không dùng.
5. **Xem thử tách khỏi chỗ sửa**: phải cuộn xuống khối riêng, chọn mục đích và nhóm rồi mới thấy phụ huynh sẽ thấy gì.

## Design decision
Chuyển từ "trang cuộn xếp khối" sang **bàn làm việc chia đôi (master–detail)**, cùng kiểu `mod-desk-split` mà Moderator đã quen ở màn duyệt nội dung:

```
┌ Thanh trạng thái: [Đang dùng parent-vi-1] [Bản nháp parent-vi-2 · 3 thay đổi]   Tạo bản nháp / Phát hành / Hủy nháp / ⟳ ┐
│ Quy trình:  ① Tạo bản nháp  →  ② Sửa & thêm hướng dẫn  →  ③ Xem thử & phát hành                                         │
├────────────────────────────── Danh sách (trái) ──────────┬──────────── Chi tiết (phải, dính) ────────────────────────┤
│ [Đang dùng | Bản nháp | Lịch sử]   🔍 tìm   [Mục đích▾] [Loại▾]│  Phụ huynh sẽ thấy:                                        │
│ ▾ Bắt đầu (4)                                            │  ┌ thẻ xem trước đúng như phụ huynh ┐                        │
│    ? Có lần nào cả nhà cùng làm …    Mới                 │  └───────────────────────────────────┘                        │
│    ▭ Mẫu diễn đạt 1                  Đã sửa              │  [Sửa]  [Xóa khỏi bản nháp]                                  │
│ ▸ Mở đầu (4) …                                           │  (khi Sửa: form chia 3 phần ngay tại đây)                    │
└──────────────────────────────────────────────────────────┴──────────────────────────────────────────────────────────────┘
```

Nguyên tắc: **một chỗ để xem, một chỗ để sửa, một chỗ để phát hành**; trạng thái luôn thấy ở thanh trên; luôn nói rõ mục này phụ huynh sẽ thấy ra sao.

### 1. Thanh trạng thái + quy trình 3 bước (luôn hiện ở đầu)
- Hai pill: **Đang dùng** (`parent-vi-1`, số mục) và **Bản nháp** (`parent-vi-2`, "Chưa phát hành · N thay đổi" hoặc "Chưa có bản nháp").
- Hàng nút chính chỉ hiện nút hợp lệ theo trạng thái: chưa có nháp → `Tạo bản nháp` (`btn-p`); có nháp → `Phát hành` (`btn-gold`? không: dùng `btn-p`, gold chỉ cho AI), `Hủy bản nháp` (`btn-g` chữ đỏ, qua `confirmDialog`), icon `Đồng bộ` (tooltip "Tải lại bộ hướng dẫn mới nhất").
- Stepper 3 bước dùng lại `.as-stepper`: ① Tạo bản nháp (xong khi có nháp) → ② Sửa & thêm (đang làm khi có thay đổi) → ③ Xem thử & phát hành. Mỗi bước có một câu mô tả ngắn. Giải quyết "dùng như nào".

### 2. Danh sách nhóm theo 7 nhóm (cột trái)
- Ba tab: **Đang dùng** (chỉ đọc), **Bản nháp** (chỉ hiện khi có), **Lịch sử** (thay khối lịch sử hiện tại, mở phiên bản để xem, nút "Tạo nháp từ phiên bản này").
- Thanh công cụ: ô tìm theo tiêu đề; lọc Mục đích (4 giá trị) và Loại (Câu hỏi / Mẫu điền) bằng `.chip`; đếm kết quả.
- Mục xếp theo **nhóm** (Bắt đầu, Mở đầu, Diễn biến, Cảm xúc, Hội thoại, Chuyển đoạn, Kết thúc — `GUIDE_GROUPS` có sẵn), mỗi nhóm là phần gập với số mục; trong nhóm xếp theo `order`.
- Mỗi dòng: icon loại (`HelpCircle` câu hỏi, `FileText` mẫu điền), tiêu đề (1 dòng, cắt `…`), pill mục đích nhỏ (viết tắt: Tự do / Kỷ niệm / Giúp con hiểu / Lời nhắn), số thứ tự mờ ở cuối. Ở tab Bản nháp thêm nhãn **Mới** (mint), **Đã sửa** (gold-nhạt, `warn-ink`), mục bị xóa so với bản đang dùng hiện gạch ngang kèm nút "Khôi phục" (dựa trên so sánh theo `id` ở phía client giữa `published.items` và `draft.items`; không cần API mới).
- Mục trùng tiêu đề (Mẫu diễn đạt 1…) giờ phân biệt được nhờ nằm trong từng nhóm và có pill mục đích.

### 3. Khung chi tiết "Phụ huynh sẽ thấy" (cột phải, sticky)
- Chọn một mục → hiện **thẻ xem trước đúng như phụ huynh thấy** (`AuthoringGuides` ở màn Tự viết): với câu hỏi là câu hỏi + lời hướng dẫn + ví dụ; với mẫu điền là mẫu có các ô trống để điền thử (dùng lại logic `GuidePreviewSection`/`POST draft/preview` với `guideId` + `values`). Thay khối "Xem thử" tách riêng.
- Dưới thẻ: `Sửa` (chỉ ở Bản nháp) và `Xóa khỏi bản nháp`. Ở tab Đang dùng chỉ có dòng "Đang dùng cho phụ huynh — chỉ đọc" và nút `Sửa trong bản nháp` (nếu chưa có nháp thì tạo nháp rồi mở mục này).
- Nút `Thêm hướng dẫn` đặt trên cùng cột trái (tab Bản nháp), mở form trống ở cột phải.

### 4. Form sửa chia 3 phần (thay `Dialog` phẳng)
Hiện ngay trong cột phải (nhỏ hơn: không cần popup), thay `GuideItemEditor`:
1. **Nội dung**: Tiêu đề, Lời hướng dẫn, Ví dụ (tùy chọn).
2. **Hiển thị cho phụ huynh**: Nhóm (`Select`), Loại (hai nút chọn một: Câu hỏi gợi ý | Mẫu điền), Mục đích (4 `.chip` bật/tắt, ít nhất một), **Vị trí trong nhóm** thay cho ô "Thứ tự": mặc định "Cuối nhóm" và hai nút `Lên` / `Xuống` (xem câu hỏi mở 1); không còn ô số trần.
3. **Mẫu điền** (chỉ hiện khi Loại = Mẫu điền): ô mẫu có tô sáng `{{ten_bien}}`, bảng biến (nhãn bắt buộc, gợi ý tùy chọn) như hiện tại, báo lỗi ngay tại ô.
- **Mã hướng dẫn** không bắt gõ khi tạo mới: tự sinh từ nhóm + loại + số (ví dụ `events_template_03`) và gập trong "Nâng cao" để ai cần thì sửa; khi sửa mục có sẵn thì chỉ đọc (đúng như hiện tại).
- Giữ: nút `Lưu` chỉ hiện khi có thay đổi, chặn mất dữ liệu bằng `confirmDialog` khi đóng, toàn bộ kiểm tra hợp lệ hiện có (`validatePlaceholders`, regex mã, bắt buộc tiêu đề/hướng dẫn/mục đích).

### 5. Phát hành an toàn
- Nút `Phát hành` luôn hiện ở thanh trên khi có nháp, kèm số thay đổi. Bấm → hộp xác nhận liệt kê **tóm tắt thay đổi**: "+N mục mới, N mục đã sửa, N mục bị xóa" và danh sách tiêu đề (tối đa 8 dòng, "và N mục khác"). Nếu 0 thay đổi: chặn với thông báo "Bản nháp chưa khác bản đang dùng."
- Trước khi xác nhận có nút "Xem thử toàn bộ" mở danh sách theo mục đích/nhóm đúng như phụ huynh (dùng `POST draft/preview` phân trang như hiện nay).
- Sau khi phát hành: toast thành công, tab chuyển về "Đang dùng", bản vừa xong vào Lịch sử.

### 6. Chỉ-xem và lỗi
- Tài khoản không có quyền ghi (`access.state === 'Blocked'`): ẩn nút ghi thay vì để mờ; dòng trên cùng giữ `AccessNotice`.
- Giữ nguyên xử lý hiện có: `h.blocked` (409/chưa rõ kết quả lưu → "Bấm Đồng bộ trước khi sửa tiếp"), `h.note`, `errorKind`, huỷ request muộn khi đổi phiên bản.
- Hẹp (≤ 960px): một cột; chọn mục thì chi tiết mở thành ngăn trượt từ dưới, có nút "Quay lại danh sách".

## Reuse
- Khung: `Page`, `.pane`/`.st-card`, `.sec-h`, `.pane-tools`; chia đôi theo `mod-desk-split` / `mod-desk-main` / `mod-desk-rail` (DESIGN.md).
- Điều khiển: `.btn` + `.btn-p|s|g|ok|no`, `.chip`, `.pill`, `Select`, `IconButton`, `confirmDialog`, `Dialog` (chỉ còn cho hộp xác nhận phát hành), `Frog` cho trạng thái trống, toast `.notice`.
- Mã sẵn dùng: `GUIDE_GROUPS`, `GUIDE_PURPOSES`, `extractTemplateKeys`, `mergePlaceholders`, `validatePlaceholders`, `toPlaceholderPayload` (trong `GuideItemEditor.tsx`), `useGuideManagement`, `authoringGuideManagementService`, `.as-stepper` (từ `styles/features/authoring`).
- Token: chỉ biến trong `tokens.css`; trạng thái dùng `mint`/`ok-ink` (Mới), `gold`/`warn-ink` (Đã sửa), `danger` (Xóa); ít viền, phân cách bằng nền `surface`/`panel` và đường kẻ mảnh như `manual-authoring-border-reduction.md`. Không dùng `gold` cho nút (giữ cho hành động AI).

## Changes

### 1. Hàm thuần so sánh bản nháp và bản đang dùng
- **File mới**: `src/app/features/staff/guideDiff.ts` — `diffGuides(published, draft)` trả `{ added: AuthoringGuide[], changed: AuthoringGuide[], removed: AuthoringGuide[], byId: Record<id, 'added'|'changed'|'removed'> }`; so sánh theo `id` và theo các trường nội dung (`title`, `instruction`, `example`, `templateText`, `purposes` đã sắp xếp, `supportGroup`, `itemType`, `order`, `placeholderDefinitions`). Không gọi API.

### 2. Tách `AuthoringGuideManagement.tsx` thành các vùng nhỏ
- **Sửa**: `AuthoringGuideManagement.tsx` còn lo trạng thái tổng và nối hook (≤ 200 dòng).
- **File mới** (mỗi file ≤ 250 dòng, theo quy tắc kích thước):
  - `GuideStatusBar.tsx`: pill phiên bản, nút Tạo/Phát hành/Hủy/Đồng bộ, stepper 3 bước.
  - `GuideList.tsx`: tab, tìm kiếm, lọc, danh sách theo nhóm gập, nhãn Mới/Đã sửa/Bị xóa.
  - `GuideDetailPane.tsx`: thẻ xem trước theo phụ huynh, nút Sửa/Xóa, ghép form sửa.
  - `GuideItemForm.tsx`: thay thế `GuideItemEditor.tsx` (3 phần: Nội dung, Hiển thị, Mẫu điền). Giữ export `GUIDE_GROUPS`, `GUIDE_PURPOSES`, các hàm biến mẫu (chuyển sang `guideModel.ts` nếu cần để không import vòng).
  - `GuidePublishDialog.tsx`: tóm tắt thay đổi và xác nhận phát hành.
- **Sửa**: `GuideHistorySection.tsx` đổi thành nội dung của tab "Lịch sử" (không còn là khối cuối trang); `GuidePreviewSection.tsx` giữ phần gọi `preview` nhưng hiển thị trong khung chi tiết và trong hộp phát hành.
- **Không sửa**: `useGuideManagement.ts`, `authoringGuideManagementService.ts`, `types/authoringGuideManagement.ts`.

### 3. CSS
- **Sửa**: `src/app/styles/features/staff/staff.css` (có `.st-guide-form`, `.st-vars`) — thêm khối `guides` riêng hoặc tách `styles/features/staff/guides.css` nếu tệp đã dài. Lớp mới: `.gd-bar`, `.gd-steps`, `.gd-split`, `.gd-list`, `.gd-group`, `.gd-row`, `.gd-tag` (new/changed/removed), `.gd-detail`, `.gd-preview`, `.gd-form-sec`. Đủ cho sáng/tối; không hex, không `rgba()`, không px chữ.

### 4. Nhãn tiếng Việt (đã đổi cho dễ hiểu, cần bạn duyệt)
| Hiện tại | Đề xuất |
| :--- | :--- |
| Đang phát hành (chỉ đọc) | Đang dùng cho phụ huynh |
| Bản nháp | Bản nháp (chưa phát hành) |
| Mã hướng dẫn | Mã (tự sinh, ở mục Nâng cao) |
| Thứ tự | Vị trí trong nhóm |
| Mẫu điền / Câu hỏi gợi ý | giữ nguyên |
| Xóa khỏi bản nháp | giữ nguyên |
| Phát hành cả bộ hướng dẫn này cho phụ huynh? | Phát hành bản nháp này cho phụ huynh? Sẽ có N mục mới, N mục sửa, N mục xóa. |

## Kiểm thử
- Vitest: `guideDiff.test.ts` (mới/sửa/xóa/không đổi, thứ tự `purposes` không làm lệch, `placeholderDefinitions` đổi → "đã sửa"); hàm sinh mã tự động không trùng; kiểm tra form (đã có logic `validatePlaceholders`, thêm ca bắt buộc ≥ 1 mục đích, bắt buộc mẫu khi loại Mẫu điền).
- Test `GuidePublishDialog`/danh sách dùng `renderToStaticMarkup` như các test hiện có trong `tests/unit/features/authoring`.
- Smoke với Backend thật (Moderator): tạo nháp → thêm 1 mục → sửa 1 mục → xóa 1 mục → xem thử → phát hành → kiểm tra phụ huynh thấy bộ mới. Chụp sáng/tối và ≤ 960px.
- Trước khi báo xong: `npm run lint`, `tsc --noEmit`, `npm test` (lưu ý test `coreCompletion` đang lỗi từ trước, không do thay đổi này), không lỗi console.

## Ngoài phạm vi
- Mọi thay đổi API/DB ở Backend; luật nghiệp vụ phát hành (một bản nháp tại một thời điểm, `revisionToken`, 409) giữ nguyên.
- Catalog mẫu dàn ý (`parent-outline-vi-1`): sẽ cần màn quản lý riêng; thiết kế này chừa cấu trúc tab/nhóm để dùng lại sau.
- Kéo-thả sắp xếp (xem câu hỏi mở 1).

## Câu hỏi mở
1. **Sắp xếp thứ tự**: dùng nút `Lên/Xuống` (mỗi lần bấm là một lệnh lưu `PUT draft/items/{id}` đổi `order`, tốn 2 lệnh vì phải hoán đổi với mục kế bên, chạy tuần tự vì `revisionToken` đổi sau mỗi lần), hay giữ ô số nhưng có giải thích và mặc định "cuối nhóm"? Đề xuất: `Lên/Xuống` cho dễ dùng; nếu thấy chậm thì Backend thêm API đổi thứ tự nhiều mục trong một lần.
2. Có muốn hiện nhãn **Mới / Đã sửa / Bị xóa** (so sánh phía client theo `id`) không? Nó phụ thuộc việc `id` ổn định giữa các phiên bản; nếu Backend đổi `id` khi sao chép bản nháp thì phải bỏ.
3. Mục bị xóa trong bản nháp có cần nút **Khôi phục** không? Backend hiện không có API khôi phục từng mục; phải gửi lại mục đó bằng `PUT` với nội dung cũ (làm được ở client, vì đã có dữ liệu từ bản đang dùng).
4. Có muốn gộp 7 nhóm thành tab ngang (một nhóm hiện một lúc) thay cho danh sách gập? Gập dễ thấy toàn bộ hơn; tab ngang gọn hơn khi mỗi nhóm nhiều mục.
