import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReportStatusPill, reportAsOfText, reportState } from "@/app/features/staff/AdminReportDetail";

vi.mock("@/app/lib/motion", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/app/lib/motion")>(),
  useRiseIn: () => null,
}));

const AS_OF = "2026-12-12T02:49:00Z";

describe("trạng thái báo cáo đã lưu", () => {
  it("suy ra Tạm tính / Chưa công bố / Đã công bố từ status và isFinalized", () => {
    expect(reportState({ status: "Compiling", isFinalized: false })).toBe("provisional");
    expect(reportState({ status: "Compiling", isFinalized: true })).toBe("draft");
    expect(reportState({ status: "Published", isFinalized: true })).toBe("published");
  });

  it("kỳ đã hết mà chờ chốt thu nhập tác giả là trạng thái riêng", () => {
    const report = { status: "Compiling", isFinalized: false, awaitingEarningsClose: true };
    expect(reportState(report)).toBe("awaiting");
    expect(renderToStaticMarkup(<ReportStatusPill report={report} />)).toContain("Chờ chốt thu nhập");
  });

  it("nhãn trạng thái dùng đúng tông và chữ", () => {
    const provisional = renderToStaticMarkup(<ReportStatusPill report={{ status: "Compiling", isFinalized: false }} />);
    expect(provisional).toContain("pill wait");
    expect(provisional).toContain("Tạm tính");

    const draft = renderToStaticMarkup(<ReportStatusPill report={{ status: "Compiling", isFinalized: true }} />);
    expect(draft).toContain("pill draft");
    expect(draft).toContain("Chưa công bố");

    const published = renderToStaticMarkup(<ReportStatusPill report={{ status: "Published", isFinalized: true }} />);
    expect(published).toContain("pill ok");
    expect(published).toContain("Đã công bố");
  });

  it("ghi thời điểm của số liệu: tạm tính thì 'tính đến', đã chốt thì 'chốt'", () => {
    expect(reportAsOfText({ isFinalized: false, dataAsOf: AS_OF })).toMatch(/^số liệu tính đến /);
    expect(reportAsOfText({ isFinalized: true, dataAsOf: AS_OF })).toMatch(/^chốt /);
  });
});
