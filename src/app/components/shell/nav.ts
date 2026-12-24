import { Activity, BookOpen, FolderOpen, ChartColumn, CreditCard, GraduationCap, PencilLine, Share2, UserRound, Users, WandSparkles, type LucideIcon } from "lucide-react";

export type WorkspaceId = "children" | "studio" | "authoring" | "created" | "community-share" | "library" | "roadmap" | "events" | "report" | "account" | "account-payment" | "account-activity";

export type WorkspaceEntry = {
  id: WorkspaceId;
  label: string;
  icon: LucideIcon;
  sep?: boolean;
  /** Mở từ menu avatar thay vì thanh điều hướng: "kids" là nhóm hồ sơ bé, "account" là nhóm tài khoản. */
  inMenu?: "kids" | "account";
  /** Nằm trong menu xổ xuống của một nút khác trên thanh điều hướng (ví dụ hai cách tạo truyện dưới Studio). */
  under?: WorkspaceId;
  /** Chữ ngắn hiện cạnh biểu tượng trên thanh điều hướng (mặc định là label). */
  short?: string;
  /** Tên và mô tả ngắn khi hiện trong menu xổ xuống. */
  menuLabel?: string;
  hint?: string;
  /** Quyền cần để mở trang; thiếu thì ẩn khỏi menu. Trang không khai báo thì ai cũng mở được. */
  needs?: string;
};

export const WORKSPACES: WorkspaceEntry[] = [
  { id: "library", label: "Thư viện truyện", short: "Thư viện", icon: BookOpen },
  // Hai cách tạo truyện là hai nút riêng trên thanh điều hướng (giống Creator).
  { id: "studio", label: "Viết truyện bằng AI", short: "Viết bằng AI", icon: WandSparkles, hint: "AI viết truyện từ ý tưởng của bạn, bạn duyệt từng bước", needs: "parent.story.author" },
  { id: "authoring", label: "Tự viết truyện", short: "Tự viết", icon: PencilLine, hint: "Bạn tự viết truyện (có thể tải tệp lên), tự kiểm tra rồi giao cho bé", needs: "parent.story.author" },
  { id: "created", label: "Truyện của tôi", icon: FolderOpen, hint: "Mọi truyện bạn đã tạo, kể cả bản nháp đang soạn dở", needs: "parent.story.author" },
  { id: "community-share", label: "Chia sẻ cộng đồng", short: "Chia sẻ", icon: Share2, hint: "Truyện bạn đưa lên thư viện cộng đồng, chỉ hiện sau khi được duyệt", needs: "parent.community.publish" },
  { id: "roadmap", label: "Học tập của bé", short: "Học tập", icon: GraduationCap, needs: "child.profile.manage" },
  // Sự kiện tạm ẩn với phụ huynh: bỏ khỏi danh sách nên menu không có và /app/events về trang mặc định.
  // Mở từ menu avatar: nhóm của bé (ít dùng hằng ngày), rồi nhóm tài khoản.
  { id: "children", label: "Hồ sơ bé", icon: Users, inMenu: "kids", needs: "child.profile.manage" },
  { id: "report", label: "Báo cáo", icon: ChartColumn, inMenu: "kids" },
  { id: "account", label: "Thông tin cá nhân", icon: UserRound, inMenu: "account" },
  { id: "account-payment", label: "Nâng cấp gói", icon: CreditCard, inMenu: "account" },
  { id: "account-activity", label: "Lịch sử hoạt động", icon: Activity, inMenu: "account" },
];

/** Trang phụ huynh mở được với quyền đang có; chỉ để ẩn menu, API vẫn tự kiểm quyền. */
export const visibleWorkspaces = (can: (permission: string) => boolean) => WORKSPACES.filter((w) => !w.needs || can(w.needs));

/** Props chung mà mọi không gian làm việc nhận được từ page.tsx. */
export type WorkspaceProps = {
  go: (id: WorkspaceId, target?: { storyId: number | null }) => void;
  resumeStoryId?: number | null;
  /** Vào chế độ của bé; có storyId thì mở thẳng truyện đó ("Cho bé đọc truyện này"). */
  /** familyStoryId: truyện tự viết đã giao cho bé, mở thẳng truyện đó trong chế độ của bé. */
  onKid?: (childId: number, storyId?: number | null, onReturn?: () => void, familyStoryId?: number | null) => void;
};
