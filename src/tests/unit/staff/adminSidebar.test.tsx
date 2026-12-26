import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LayoutDashboard, Users, Receipt } from "lucide-react";
import AdminSidebar, { type SideGroup } from "@/app/features/staff/AdminSidebar";
import { canOpenPage, visibleNav } from "@/app/features/staff/staffPageAccess";

const MOCK_GROUPS: SideGroup[] = [
  {
    items: [{ id: "overview", label: "Tổng quan", icon: LayoutDashboard }],
  },
  {
    label: "Người dùng",
    items: [{ id: "staff", label: "Tài khoản vận hành", icon: Users }],
  },
  {
    label: "Tài chính",
    items: [{ id: "payments", label: "Thanh toán", icon: Receipt }],
  },
];

describe("AdminSidebar", () => {
  // Menu Admin chia theo công việc (spec docs/superpowers/specs/2026-12-14-admin-nav-by-task-design.md);
  // Thống kê và Báo cáo đã lưu ở nhóm riêng (spec 2026-12-14-admin-nav-reports-group-design.md).
  const adminNavSource = () => {
    const source = readFileSync("app/features/staff/StaffApp.tsx", "utf8");
    return { pages: source.split("const PAGES")[1].split("  Moderator:")[0], nav: source.split("const NAV")[1].split("  Moderator:")[0] };
  };
  const adminGroups = (nav: string) =>
    [...nav.matchAll(/label: "([^"]+)"[^\n]+items: (\[[^\]]+\])/g)].map(([, label, items]) => ({ label, items: JSON.parse(items) as string[] }));
  /** Toàn bộ menu Admin theo thứ tự: id trang đơn là chuỗi, nhóm là { label, items }. */
  const adminEntries = (nav: string): (string | { label: string; items: string[] })[] =>
    nav.split("\n").flatMap<string | { label: string; items: string[] }>((line) => {
      const single = line.match(/^\s+"([^"]+)",\s*$/);
      if (single) return [single[1]];
      const group = line.match(/label: "([^"]+)"[^\n]+items: (\[[^\]]+\])/);
      return group ? [{ label: group[1], items: JSON.parse(group[2]) as string[] }] : [];
    });

  it("groups admin pages by task, in order", () => {
    expect(adminGroups(adminNavSource().nav)).toEqual([
      { label: "Kiểm duyệt", items: ["queue", "published", "rubrics"] },
      { label: "Nội dung cho bé", items: ["authoring-guides", "templates", "badges"] },
      { label: "Khách hàng", items: ["parents", "creators"] },
      { label: "Tài chính", items: ["payments", "plans"] },
      { label: "Báo cáo & thống kê", items: ["business", "saved-reports"] },
      { label: "Hệ thống", items: ["staff", "permissions", "system-settings", "audit"] },
    ]);
  });

  it("lists every admin page except the hidden events page exactly once, with 2 to 4 pages per group", () => {
    const { pages, nav } = adminNavSource();
    const pageIds = [...pages.matchAll(/\{ id: "([^"]+)"/g)].map(([, id]) => id);
    const entries = adminEntries(nav);
    const navIds = entries.flatMap((e) => (typeof e === "string" ? [e] : e.items));
    expect(pageIds).toContain("events");
    expect([...navIds].sort()).toEqual(pageIds.filter((id) => id !== "events").sort());
    expect(new Set(navIds).size).toBe(navIds.length);
    for (const e of entries) if (typeof e !== "string") expect(e.items.length, e.label).toBeGreaterThanOrEqual(2);
    for (const e of entries) if (typeof e !== "string") expect(e.items.length, e.label).toBeLessThanOrEqual(4);
  });

  it("shows overview, finance and system settings to an admin with payment permission only", () => {
    const entries = adminEntries(adminNavSource().nav);
    const granted = new Set(["payment.manage"]);
    expect(visibleNav(entries, (id) => canOpenPage("Administrator", id, granted))).toEqual([
      "overview",
      { label: "Tài chính", items: ["payments", "plans"] },
      { label: "Hệ thống", items: ["system-settings"] },
    ]);
  });

  it.each([true, false])("gates the report group by report permission (permission: %s)", (hasPermission) => {
    const { pages: adminPages, nav: adminNav } = adminNavSource();
    const granted = new Set(["payment.manage", ...(hasPermission ? ["report.business.view"] : [])]);
    const nav = visibleNav(adminGroups(adminNav), (id) => canOpenPage("Administrator", id, granted));
    const labels = nav.flatMap((group) => typeof group === "string" ? [] : [group.label]);
    expect(labels.includes("Báo cáo & thống kê")).toBe(hasPermission);
    expect(labels).toContain("Tài chính");
    const pages = new Map([...adminPages.matchAll(/id: "([^"]+)", label: "([^"]+)"/g)].map(([, id, label]) => [id, label]));
    const groups = nav.flatMap((group) => typeof group === "string" ? [] : [{
      label: group.label,
      items: group.items.map((id) => ({ id, label: pages.get(id)!, icon: Receipt })),
    }]);
    const html = renderToStaticMarkup(<AdminSidebar groups={groups} pageId="overview" onPage={vi.fn()} label="Trang quản trị" />);
    expect(html.includes("Báo cáo &amp; thống kê")).toBe(hasPermission);
    expect(html.includes("Thống kê")).toBe(hasPermission);
    expect(html.includes("Báo cáo đã lưu")).toBe(hasPermission);
    expect(html).toContain("Thanh toán");
  });

  it("renders full sidebar with groups, headers and items", () => {
    const html = renderToStaticMarkup(
      <AdminSidebar
        groups={MOCK_GROUPS}
        pageId="overview"
        onPage={vi.fn()}
        label="Trang quản trị"
        onToggleCollapse={vi.fn()}
      />
    );

    expect(html).toContain("Taletale");
    expect(html).toContain("Trang quản trị");
    expect(html).toContain("Tổng quan");
    expect(html).toContain("Người dùng");
    expect(html).toContain("Tài khoản vận hành");
    expect(html).toContain("Tài chính");
    expect(html).toContain("Thanh toán");
    expect(html).toContain("adm-collapse-btn");
  });

  it("renders collapsed sidebar mode without brand text", () => {
    const html = renderToStaticMarkup(
      <AdminSidebar
        groups={MOCK_GROUPS}
        pageId="overview"
        onPage={vi.fn()}
        label="Trang quản trị"
        collapsed={true}
        onToggleCollapse={vi.fn()}
      />
    );

    expect(html).toContain("adm-side collapsed");
    expect(html).not.toContain("adm-brand-txt");
    expect(html).toContain("adm-group-sep");
  });

  it("renders badge counts when badges are present", () => {
    const html = renderToStaticMarkup(
      <AdminSidebar
        groups={MOCK_GROUPS}
        pageId="overview"
        onPage={vi.fn()}
        label="Trang quản trị"
        badges={{ payments: 7 }}
      />
    );

    expect(html).toContain("adm-badge");
    expect(html).toContain("7");
  });
});
