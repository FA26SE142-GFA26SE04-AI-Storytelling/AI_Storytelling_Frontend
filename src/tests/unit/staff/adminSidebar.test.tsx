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
  it.each([true, false])("gates both report menu entries (report permission: %s)", (hasPermission) => {
    const source = readFileSync("app/features/staff/StaffApp.tsx", "utf8");
    const adminPages = source.split("const PAGES")[1].split("  Moderator:")[0];
    const adminNav = source.split("const NAV")[1].split("  Moderator:")[0];
    const finance = adminNav.match(/label: "Tài chính"[^\n]+items: (\[[^\]]+\])/);
    const ids: string[] = JSON.parse(finance![1]);
    expect(ids).toEqual(["business", "saved-reports", "payments", "plans", "quota"]);
    const granted = new Set(["payment.manage", ...(hasPermission ? ["report.business.view"] : [])]);
    const nav = visibleNav([{ label: "Tài chính", items: ids }], (id) => canOpenPage("Administrator", id, granted));
    const pages = new Map([...adminPages.matchAll(/id: "([^"]+)", label: "([^"]+)"/g)].map(([, id, label]) => [id, label]));
    const groups = nav.flatMap((group) => typeof group === "string" ? [] : [{
      label: group.label,
      items: group.items.map((id) => ({ id, label: pages.get(id)!, icon: Receipt })),
    }]);
    const html = renderToStaticMarkup(<AdminSidebar groups={groups} pageId="overview" onPage={vi.fn()} label="Trang quản trị" />);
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
