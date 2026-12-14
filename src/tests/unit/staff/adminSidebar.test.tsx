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
  // Thống kê và Báo cáo đã lưu có số liệu của nhiều mảng, nên nằm ở nhóm riêng thay vì Tài chính
  // (spec docs/superpowers/specs/2026-12-14-admin-nav-reports-group-design.md).
  const adminNavSource = () => {
    const source = readFileSync("app/features/staff/StaffApp.tsx", "utf8");
    return { pages: source.split("const PAGES")[1].split("  Moderator:")[0], nav: source.split("const NAV")[1].split("  Moderator:")[0] };
  };
  const adminGroups = (nav: string) =>
    [...nav.matchAll(/label: "([^"]+)"[^\n]+items: (\[[^\]]+\])/g)].map(([, label, items]) => ({ label, items: JSON.parse(items) as string[] }));

  it("puts statistics and saved reports in their own group, finance keeps payments and plans", () => {
    const groups = adminGroups(adminNavSource().nav);
    expect(groups.map((g) => g.label)).toEqual(["Người dùng", "Báo cáo & thống kê", "Tài chính", "Nội dung & kiểm duyệt"]);
    expect(groups.find((g) => g.label === "Báo cáo & thống kê")!.items).toEqual(["business", "saved-reports"]);
    expect(groups.find((g) => g.label === "Tài chính")!.items).toEqual(["payments", "plans"]);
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
