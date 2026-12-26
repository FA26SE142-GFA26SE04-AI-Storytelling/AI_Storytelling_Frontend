import {
  BookOpen, Heart, NotebookPen, Route, ShieldCheck, Sprout, Star,
  FileUp, PenLine, WandSparkles, type LucideIcon,
} from "lucide-react";

/** Nội dung trang giới thiệu. Chỉ ghi điều sản phẩm thật sự làm (xem PRODUCT.md), không số liệu hay lời khen bịa. */

export type StepId = "idea" | "approve" | "media" | "read" | "results";

export const STEPS: { id: StepId; title: string; text: string }[] = [
  { id: "idea", title: "Bố mẹ kể một ý tưởng", text: "Chọn chủ đề, nhân vật và bài học muốn gửi tới con rồi để AI viết giúp. Bố mẹ cũng có thể tự viết hoặc nhập truyện có sẵn." },
  { id: "approve", title: "Bố mẹ duyệt từng bước", text: "Ý tưởng được kiểm tra an toàn trước khi viết. Bố mẹ sửa và duyệt dàn ý, rồi đọc và duyệt cả truyện." },
  { id: "media", title: "Truyện có tranh và giọng đọc", text: "Duyệt xong, trang truyện có tranh minh hoạ và giọng kể. Lúc này truyện mới tới góc đọc của con." },
  { id: "read", title: "Con nghe, đọc và chơi", text: "Con nghe kể, hỏi ếch Tale về câu chuyện, giải câu đố và lưu từ mới vào sổ tay." },
  { id: "results", title: "Bố mẹ thấy con tiến bộ", text: "Xem con đã đọc những gì, hiểu truyện tới đâu và nghe lại phần con tự kể." },
];

export const BENEFITS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: ShieldCheck, title: "An toàn cho từng bé", text: "Bố mẹ chọn chủ đề con được đọc. Truyện chưa duyệt không hiện trong góc đọc của con." },
  { icon: Sprout, title: "Học mà vui", text: "Đọc xong con nhận điểm, huy hiệu và tưới cây tri thức lớn dần." },
  { icon: Heart, title: "Thêm giờ bên con", text: "Một câu chuyện trước giờ ngủ, một tiếng cười khi cùng lật trang." },
];

export const KID: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: BookOpen, title: "Đọc và nghe", text: "Nghe giọng đọc, chữ sáng lên theo từng từ." },
  { icon: Star, title: "Câu đố nhỏ", text: "Đúng được sao thưởng, sai thì ếch động viên thử lại." },
  { icon: NotebookPen, title: "Sổ từ vựng", text: "Chạm vào từ mới để xem nghĩa và lưu lại." },
  { icon: Route, title: "Bố mẹ chọn cho bé", text: "Truyện mở lần lượt theo lộ trình bố mẹ sắp sẵn." },
];

export const WAYS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: WandSparkles, title: "Tạo bằng AI", text: "Từ một ý tưởng thành truyện có tranh, giọng đọc và học liệu, qua từng bước bạn duyệt." },
  { icon: FileUp, title: "Nhập truyện có sẵn", text: "Dán hoặc tải truyện bạn có. AI đánh giá độ khó và gợi ý chỉnh cho hợp với con." },
  { icon: PenLine, title: "Tự viết", text: "Viết kỷ niệm gia đình hay lời nhắn gửi con, có AI góp ý khi bạn cần." },
];

export const FAQ: { q: string; a: string }[] = [
  { q: "Taletale khác gì các ứng dụng tạo truyện bằng AI khác?", a: "Bạn đứng ở giữa mọi bước. Ý tưởng được kiểm tra an toàn trước khi viết, dàn ý và nội dung đều chờ bạn duyệt, và bé chỉ thấy truyện ở bước cuối cùng." },
  { q: "Truyện phù hợp với bé mấy tuổi?", a: "Bé từ 6 đến 10 tuổi (hai nhóm: 6–8 và 9–10). Độ dài, từ vựng và câu đố được điều chỉnh theo độ tuổi và mức đọc trong hồ sơ của từng bé." },
  { q: "Bé có trò chuyện với AI không?", a: "Không. Bé chỉ đọc, nghe và trả lời câu đố trong những truyện bạn đã duyệt. Góc đọc của bé không có ô trò chuyện." },
  { q: "Làm sao để bé không tự ra khỏi góc đọc?", a: "Khi bật cổng phụ huynh, muốn rời góc đọc phải nhập lại mật khẩu của người lớn." },
  { q: "Tôi có sửa được truyện AI viết không?", a: "Có. Bạn sửa dàn ý hoặc nhờ viết lại trước khi AI viết truyện, rồi sửa tay hoặc nhờ AI sửa đúng đoạn bạn chọn trong bản thảo." },
  { q: "Có giới hạn số truyện không?", a: "Mỗi tài khoản có số lượt tạo truyện theo kỳ. Mỗi truyện mới dùng một lượt và có 3 lần sửa bằng AI miễn phí." },
  { q: "Tôi dùng Taletale trên thiết bị nào?", a: "Ngay trên trình duyệt của điện thoại, máy tính bảng hoặc máy tính. Có giao diện tối dịu mắt cho buổi đọc trước giờ ngủ." },
];
