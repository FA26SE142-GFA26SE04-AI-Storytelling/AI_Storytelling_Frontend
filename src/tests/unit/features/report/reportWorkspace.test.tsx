import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const recent = vi.hoisted(() => ({ value: {} as object }));
vi.mock("@/app/context/WorkspaceDataContext", () => ({
  useWorkspaceData: () => ({ storyCounts: { total: 41, ai: 40, ok: 30, wait: 6, draft: 3, review: 2 }, error: null }),
}));
vi.mock("@/app/features/report/useRecentStories", () => ({ useRecentStories: () => recent.value }));
vi.mock("@/app/features/report/useMyReports", async (original) => ({ ...await original<object>(), useMyReports: () => ({ items: [], error: null }) }));
vi.mock("@/app/features/staff/staffAccess", () => ({ useAccessLookup: () => () => ({ state: "Hidden" }) }));

import ReportWorkspace from "@/app/features/report/ReportWorkspace";

const EMPTY = "Chưa có dữ liệu.";
beforeEach(() => { recent.value = { items: [], loading: false, error: null }; });

describe("Báo cáo", () => {
  it("các con số lấy từ số đếm, không phụ thuộc danh sách gần đây", () => {
    const html = renderToStaticMarkup(<ReportWorkspace />);
    for (const n of ["41", "40", "30", "6", "3"]) expect(html).toContain(`>${n}</b>`);
  });

  it("đang tải thì chưa báo trống", () => {
    recent.value = { items: [], loading: true, error: null };
    expect(renderToStaticMarkup(<ReportWorkspace />)).not.toContain(EMPTY);
  });

  it("tải xong mà không có truyện thì báo trống", () => {
    expect(renderToStaticMarkup(<ReportWorkspace />)).toContain(EMPTY);
  });

  it("bảng lỗi thì báo lỗi và vẫn hiện các con số", () => {
    recent.value = { items: [], loading: false, error: "Lỗi bảng" };
    const html = renderToStaticMarkup(<ReportWorkspace />);
    expect(html).toContain("Lỗi bảng");
    expect(html).toContain(">41</b>");
    expect(html).not.toContain(EMPTY);
  });
});
