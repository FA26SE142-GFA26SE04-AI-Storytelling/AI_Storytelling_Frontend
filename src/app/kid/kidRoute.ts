import type { LibraryPane } from "@/app/features/kid/ChildReadingLibrary";

export type KidRoute = { pane: LibraryPane; read: { storyId: number; family: boolean } | null };

const PANES = ["library", "journey", "notebook", "rewards"] as const;
const RETURN_KEY = "kid-return-path";
const DEFAULT_RETURN = "/app/library";

export const kidPaneHref = (pane: LibraryPane) => (pane === "lobby" ? "/kid" : `/kid/${pane}`);
export const kidReadHref = (storyId: number, family = false) => `/kid/read/${storyId}${family ? "?family=1" : ""}`;

/** null = đường dẫn lạ (trang cha đưa bé về /kid). */
export function parseKidRoute(pathname: string, family: boolean): KidRoute | null {
  const path = pathname.replace(/^\/kid(?=\/|$)/, "");
  const seg = path.split("/").filter(Boolean);
  if (seg.length === 0) return { pane: "lobby", read: null };
  if (seg.length === 1 && (PANES as readonly string[]).includes(seg[0])) return { pane: seg[0] as LibraryPane, read: null };
  if (seg.length === 2 && seg[0] === "read" && /^\d+$/.test(seg[1]) && Number(seg[1]) > 0) {
    return { pane: "lobby", read: { storyId: Number(seg[1]), family } };
  }
  return null;
}

const isLocalPath = (p: string) => p.startsWith("/") && !p.startsWith("//");

/** Nơi phụ huynh đang đứng lúc bấm "Cho bé đọc", để thoát chế độ của bé thì về đúng chỗ đó. */
export const saveKidReturn = (path: string) => {
  try { if (isLocalPath(path)) sessionStorage.setItem(RETURN_KEY, path); } catch { /* sessionStorage bị chặn: dùng mặc định */ }
};

export const takeKidReturn = (): string => {
  try {
    const path = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    if (path && isLocalPath(path)) return path;
  } catch { /* như trên */ }
  return DEFAULT_RETURN;
};
