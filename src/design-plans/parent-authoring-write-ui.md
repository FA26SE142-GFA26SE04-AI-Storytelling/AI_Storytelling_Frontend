# Thiết kế lại màn Soạn nội dung của phụ huynh (Bước 1)

Màn: `app/features/authoring/ParentAuthoringWorkspace.tsx` (bàn viết 2 cột `.pa-write-split`).

## 1. Vấn đề hiện tại

1. **Cột phải là một chồng 7 khối** nằm dọc: Mục đích và cách đọc, Câu hỏi gợi ý, Dàn ý, AI viết đoạn, AI gợi ý, Lịch sử. Phụ huynh phải cuộn và không biết khối nào dành cho việc gì.
2. **"Mục đích và cách đọc" khó hiểu**: hai ô chọn trống, không giải thích. Phụ huynh không biết "Tự do" khác "Giúp bé hiểu một điều" thế nào, "Đọc" khác "Nghe" ra sao, chọn xong thì được gì.
3. **Mục đích hiện không có tác dụng với gợi ý** (lỗi): backend lọc câu hỏi gợi ý theo mục đích, nhưng `AuthoringGuides.tsx` gọi `service.get(page, undefined, undefined, ...)` nên không truyền mục đích đi. Chọn "Kỷ niệm gia đình" vẫn ra bộ gợi ý chung.
4. Thiết lập (mục đích, cách đọc) nằm lẫn với công cụ ở bên phải trong khi nó là thông tin của **cả bài**, phải chọn trước khi viết.

## 2. Hướng thiết kế

Tách làm hai: **thiết lập bài** (một dải ngay trên khung viết) và **công cụ hỗ trợ** (một khối bên phải, mỗi lần chỉ hiện một công cụ qua tab).

### 2.1 Dải "Thiết lập bài" (trên khung viết, thay `ParentSetupPanel` ở cột phải)

Mặc định **thu gọn thành một dòng tóm tắt**: `Tự do · Bé đọc · Tiếng Việt` kèm nút **Đổi**. Bấm Đổi mới mở ra hai nhóm lựa chọn dạng thẻ có chú thích (không còn ô chọn trống):

**Truyện này để làm gì?** (4 thẻ chọn một, lưu qua `PATCH .../setup` như cũ)

| Giá trị | Tên thẻ | Chú thích dưới thẻ |
|---|---|---|
| `free` | Tự do | Viết điều bạn muốn, không theo khuôn |
| `family_memory` | Kỷ niệm gia đình | Kể lại một chuyện có thật của cả nhà |
| `understanding` | Giúp bé hiểu một điều | Giải thích một bài học, ví dụ chia sẻ hay đánh răng |
| `message` | Gửi một lời nhắn | Lời yêu thương hay dặn dò riêng cho bé |

Dòng giải thích chung: "Chọn mục đích để gợi ý câu hỏi phù hợp và để AI viết đúng giọng."

**Bé sẽ tiếp nhận truyện thế nào?** (3 thẻ chọn một)

| Giá trị | Tên thẻ | Chú thích |
|---|---|---|
| `reading` | Bé đọc | Bé tự đọc chữ trên màn hình |
| `listening` | Bé nghe | Bé nghe đọc truyện |
| `combined` | Vừa đọc vừa nghe | Chữ hiện cùng giọng đọc |

Ngôn ngữ chỉ hiện dạng nhãn nhỏ: "Tiếng Việt, theo hồ sơ của bé" (không sửa được, như cũ).

Hành vi giữ nguyên: khoá khi `!canWrite || dirty`, nút **Lưu thiết lập** chỉ hiện khi có thay đổi.

### 2.2 Khối công cụ bên phải: một thẻ, 4 tab

Thay chồng 7 khối bằng **một thẻ có 4 tab**, mỗi lần một tab:

| Tab | Nội dung (giữ nguyên component hiện có) |
|---|---|
| **Gợi ý soạn** | `AuthoringGuides` (câu hỏi và mẫu điền, giờ lọc theo mục đích) |
| **Dàn ý** | Tóm tắt dàn ý + nút Lập dàn ý/Sửa dàn ý, bên dưới là `OutlineExpansionPanel` (AI viết đoạn từ dàn ý) |
| **AI gợi ý** | `AssistancePanel`, hoặc thông báo "Hỗ trợ AI chưa khả dụng: lý do" như hiện nay |
| **Phiên bản** | Lịch sử phiên bản (số lượng hiện trên tab) |

- Tab mặc định: **Gợi ý soạn**.
- Mở tab AI mà chưa chọn hồ sơ bé thì hiện nhắc "Hãy chọn hồ sơ bé trước" ngay trong tab.
- Tab Dàn ý có chấm nhỏ khi đang có bản nháp AI chờ chèn; không đổi logic sẵn có của hook.
- Màn hẹp (dưới 900px): thẻ công cụ xuống dưới khung viết, tab cuộn ngang.

### 2.3 Sửa lỗi đi kèm

`AuthoringGuides` nhận prop `purpose` và truyền vào `service.get(page, purpose, ...)`; đổi mục đích thì về trang 1.

## 3. File dự kiến

| Việc | File |
|---|---|
| Sửa | `app/features/authoring/ParentSetupPanel.tsx` (viết lại thành dải thu gọn + thẻ chọn) |
| Sửa | `app/features/authoring/ParentAuthoringWorkspace.tsx` (đặt dải thiết lập trên khung viết; gom cột phải vào tab) |
| Sửa | `app/features/authoring/AuthoringGuides.tsx` (truyền `purpose`) |
| Sửa | `app/styles/features/authoring/authoring.css` (lớp `.pa-setup-*`, `.pa-tools-*`) |
| Mới | `app/features/authoring/WriteToolTabs.tsx` (khối 4 tab, tách ra để `ParentAuthoringWorkspace.tsx` không phình thêm) |
| Mới | `tests/unit/features/authoring/...` (kiểm tab và lọc theo mục đích) |

Không đổi backend, không đổi API, không đổi hook.

## 4. Điểm cần chốt

1. **Chế độ Nghe / Vừa đọc vừa nghe:** backend hiện báo `MANUAL_AUDIO_PREPARATION_NOT_AVAILABLE` khi bài tự soạn không ở chế độ đọc, tức chưa tự chuẩn bị được âm thanh. Mặc định đề xuất: **vẫn hiện hai thẻ này** nhưng kèm dòng "Cần chuẩn bị giọng đọc ở bước sau".
2. **Tab công cụ:** mặc định đề xuất 4 tab như trên; Lịch sử nằm cùng khối công cụ.
3. **Thiết lập:** mặc định đề xuất thu gọn một dòng, bấm Đổi mới mở.
