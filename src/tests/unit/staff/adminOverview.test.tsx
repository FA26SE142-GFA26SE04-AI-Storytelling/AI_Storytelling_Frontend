import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminOverview from "@/app/features/staff/AdminOverview";

const stats = vi.hoisted(() => ({
  revenueStats: vi.fn(async () => ({ success: false, data: null })),
  accountStats: vi.fn(async () => ({ success: false, data: null })),
  creatorStats: vi.fn(async () => ({ success: false, data: null })),
  hasReportPermission: false,
}));

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useEffect: (effect: () => void | (() => void)) => { effect()?.(); },
}));
vi.mock("@/app/services/staffService", () => ({ staffService: stats }));
vi.mock("@/app/services/creatorAdminService", () => ({ creatorAdminService: stats }));
vi.mock("@/app/lib/motion", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/lib/motion")>(),
  useRiseIn: () => null,
}));
vi.mock("@/app/features/staff/AdminSystem", () => ({ Payer: () => null, PayPill: () => null }));
vi.mock("@/app/features/staff/adminTodo", () => ({ TODO_PERMISSION: {}, useAdminTodo: () => null }));
vi.mock("@/app/features/staff/staffAccess", () => ({
  useAccessReady: () => true,
  useAccessLookup: () => (code: string) => ({
    state: code === "report.business.view" && stats.hasReportPermission ? "Allowed" : "Hidden",
  }),
}));

describe("AdminOverview", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([true, false])("does not load statistics (report permission: %s)", (hasPermission) => {
    stats.hasReportPermission = hasPermission;
    renderToStaticMarkup(<AdminOverview go={vi.fn()} target={null} />);
    expect(stats.revenueStats).not.toHaveBeenCalled();
    expect(stats.accountStats).not.toHaveBeenCalled();
    expect(stats.creatorStats).not.toHaveBeenCalled();
  });

  it.each([true, false])("shows the statistics button only with report permission (%s)", (hasPermission) => {
    stats.hasReportPermission = hasPermission;
    const html = renderToStaticMarkup(<AdminOverview go={vi.fn()} target={null} />);
    expect(html.includes("Xem thống kê")).toBe(hasPermission);
  });
});
