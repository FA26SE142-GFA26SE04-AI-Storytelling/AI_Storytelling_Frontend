# Báo rõ ô nào sai khi gửi ý tưởng truyện

Ngày: 2026-12-15. Trạng thái: đã duyệt.

## 1. Lý do
Ở `/staff/create-ai`, bấm "Viết dàn ý" chỉ hiện toast "Dữ liệu đầu vào không hợp lệ.", không nói ô nào sai.

Nguyên nhân:
1. Backend (`Program.cs`, `InvalidModelStateResponseFactory`) trả `message` chung và để câu cụ thể trong `errors`, ví dụ `"Bài học từ 2 đến 500 ký tự."`. `apiClient.ts` và `aiStoryCreationService.ts` giữ `errors` nhưng `message` vẫn là câu chung; `useCreatorGeneration` chỉ hiện `message`.
2. `CreatorBrief.tsx` không kiểm tra độ dài trước khi gửi. Form phụ huynh (`BriefForm.tsx`) đã có, qua `briefFieldErrors` / `BRIEF_LIMITS`.
3. `CreatorGeneration.creative()` gửi `topic` và `lesson` chưa bỏ khoảng trắng hai đầu, trong khi backend đếm cả khoảng trắng.

## 2. Mục tiêu / Không làm / Phản mục tiêu
**Mục tiêu**
- Creator thấy ô nào sai, giới hạn bao nhiêu và đang có bao nhiêu ký tự, trước khi gửi.
- Nếu backend vẫn từ chối, toast hiện lý do cụ thể. Áp dụng cho mọi màn dùng hai service trên.

**Không làm**
- Không đổi backend, API, DTO hay giới hạn ký tự.
- Không đổi hành vi form phụ huynh, không đổi ô Bài học thành ô nhiều dòng.
- Không dịch tên trường kỹ thuật backend còn trả về (ví dụ `VocabularyLevel: không đúng định dạng.`); các trường này chọn từ danh sách nên hiếm khi sai.

**Phản mục tiêu**
- Không tự cắt nội dung người dùng dán vào.
- Không đưa mã lỗi (`IDEA_REUSE_NOT_PERMITTED`...) ra giao diện.

## 3. Quy tắc

### 3.1 Thông báo từ backend
Thêm vào `lib/backendMessages.ts`:

`detailedBackendMessage(message, errors)`
- Chỉ xử lý khi `message` (đã trim) đúng bằng `"Dữ liệu đầu vào không hợp lệ."`. Message khác trả về `viBackendMessage(message)` như hiện nay.
- Lấy các phần tử của `errors` là chuỗi không rỗng, bỏ câu chung, bỏ mã lỗi (khớp `/^[A-Z][A-Z0-9_]+$/`), bỏ trùng, đưa từng câu qua `viBackendMessage`, nối bằng một dấu cách.
- Không còn câu nào thì trả câu chung.

Dùng hàm này ở chỗ đang gọi `viBackendMessage` cho response có `success` là boolean, trong `apiClient.ts` và `aiStoryCreationService.ts`. Giữ nguyên `errors`, thông báo giới hạn 2 truyện cùng lúc và các câu dự phòng. Không sửa `creatorService.ts` (đã nối `errors`).

### 3.2 Form creator
- Dùng lại `briefFieldErrors`, không viết lại giới hạn: Bài học 500, Bối cảnh 300, Thể loại 50; Ý tưởng không giới hạn.
- **Quá dài:** hiện ngay lỗi đỏ dưới đúng ô, ví dụ `Tối đa 500 ký tự (đang có 742).`, kể cả nội dung điền sẵn khi dùng lại ý tưởng. Ô có `aria-invalid` và `aria-describedby`.
- **Không** đặt `maxLength` cho ô, vì trình duyệt sẽ âm thầm cắt nội dung dán.
- Còn lỗi thì khoá nút "Viết dàn ý" và ghi lý do cạnh nút, theo thứ tự ưu tiên:
  1. Đang tải cấu hình: giữ câu hiện có.
  2. Thiếu ô bắt buộc: giữ câu hiện có.
  3. Lỗi ô (`briefFieldErrors(values, true)`): liệt kê mọi ô sai theo thứ tự trên form, dạng `<Nhãn>: <lỗi>`, nối bằng dấu cách. Nhãn: `Ý tưởng câu chuyện`, `Bài học`, `Thể loại`, `Bối cảnh`. Ví dụ: `Bài học: Tối đa 500 ký tự (đang có 742).`
  4. Lỗi nhân vật: hiện chính câu của `characterError` (hiện nay nút bị khoá mà không có lý do).
- Ô chỉ có 1 ký tự: không hiện đỏ dưới ô, nhưng có lý do cạnh nút.
- Nút "Vẫn viết dàn ý" trong `InputWarningsNotice` cũng không được gửi khi còn lỗi ô.

### 3.3 Dữ liệu gửi đi
`creative()` trong `CreatorGeneration.tsx` trim `topic`, `lesson`, `genre`; `genre` rỗng sau khi trim thì gửi `null`.

## 4. File cần sửa
Đường dẫn tính từ `src/`.
- `app/lib/backendMessages.ts`
- `app/services/apiClient.ts`
- `app/services/aiStoryCreationService.ts`
- `app/features/studio/BriefForm.tsx`: chỉ export `FieldError` và `invalidProps`, thêm tham số tiền tố id, mặc định `brief`; creator dùng `cbrief`.
- `app/features/staff/CreatorBrief.tsx`
- `app/features/staff/CreatorGeneration.tsx`
- Test: `tests/unit/lib/backendMessages.test.ts` (đã có, thêm ca), `tests/unit/services/aiStoryCreationService.test.ts`, `tests/unit/services/backendIntegration.test.ts` (cho `apiRequest`), `tests/unit/staff/creatorBriefValidation.test.tsx` (mới)

## 5. Test cần viết
1. Câu chung + `["Bài học từ 2 đến 500 ký tự."]` → chỉ hiện câu về bài học.
2. Nhiều lỗi có trùng → nối các câu, không lặp.
3. `errors` là null, rỗng, chỉ có câu chung hoặc chỉ có mã lỗi → giữ câu chung.
4. Message khác câu chung kèm `errors` → không đổi.
5. `apiRequest` và `aiStoryCreationService` nhận 400 như trường hợp 1 → `message` cụ thể, `errors` giữ nguyên.
6. `CreatorBrief`, bài học 501 ký tự → lỗi dưới ô Bài học, `aria-invalid`, nút bị khoá, lý do cạnh nút có `Bài học: Tối đa 500 ký tự (đang có 501).`
7. Bối cảnh 301 ký tự → tương tự ở ô Bối cảnh. Cả hai cùng sai → lý do nêu cả hai.
8. Đúng 500 và 300 ký tự, hoặc 500 ký tự kèm khoảng trắng hai đầu → không lỗi, nút bật.
9. Bài học 1 ký tự → nút khoá, lý do `Bài học: Cần ít nhất 2 ký tự.`
10. Nhân vật quá 500 ký tự → nút khoá và có lý do.
11. Ô Bài học và Bối cảnh không có thuộc tính `maxLength`.

## 6. Tài liệu cần cập nhật
Không có.

## 7. Ràng buộc
- Theo `src/AGENTS.md`: import bằng `@/app/...`, chữ tiếng Việt, màu lấy từ token, dùng lại class `field-err`.
- Chạy từ `src/`: `npx vitest run tests/unit/lib tests/unit/services tests/unit/staff tests/unit/studio tests/unit/story-workflow`, `npx tsc --noEmit`, `npm run build`.
- Không sửa kỳ vọng của test cũ. Không commit.
