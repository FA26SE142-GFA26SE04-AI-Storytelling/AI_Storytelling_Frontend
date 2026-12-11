import { describe, expect, it } from "vitest";
import { kidPaneHref, kidReadHref, parseKidRoute } from "@/app/kid/kidRoute";

describe("kidRoute", () => {
  it("giải đường dẫn thành khu và truyện đang đọc", () => {
    expect(parseKidRoute("/kid", false)).toEqual({ pane: "lobby", read: null });
    expect(parseKidRoute("/kid/rewards", false)).toEqual({ pane: "rewards", read: null });
    expect(parseKidRoute("/kid/read/12", true)).toEqual({ pane: "lobby", read: { storyId: 12, family: true } });
  });
  it("đường dẫn lạ trả null", () => {
    for (const p of ["/kid/abc", "/kid/read", "/kid/read/0", "/kid/read/x", "/kid/library/1", "/kidx"]) expect(parseKidRoute(p, false)).toBeNull();
  });
  it("tạo đường dẫn khớp với parse", () => {
    expect(kidPaneHref("lobby")).toBe("/kid");
    expect(parseKidRoute(kidPaneHref("notebook"), false)?.pane).toBe("notebook");
    expect(kidReadHref(5, true)).toBe("/kid/read/5?family=1");
  });
});
