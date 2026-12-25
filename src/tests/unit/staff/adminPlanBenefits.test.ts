import { describe, expect, it } from "vitest";
import { transactionExpiry } from "@/app/features/staff/TransactionDetailDialog";
import { planBenefitItems, planDraft, toPlanForm } from "@/app/features/staff/planBenefits";
import { planEffect } from "@/app/features/staff/AdminSystem";
import { CREDIT_SOURCE_LABEL, PLAN_TYPE_LABEL } from "@/app/features/staff/admin-statistics/statLabels";
import type { AdminPlan } from "@/app/types/adminPlan";

const benefits = { maxChildProfiles: 4, weeklyNewLibraryStories: null, canCopyRoadmapTemplates: false, readAloudPerMonth: 8, writingAssistPerDay: 2 };
const reading: AdminPlan = { id: 1, name: "Gói Đọc", planType: "Reading", audience: "User", priceVnd: 50000, aiCredits: 0, isActive: true, benefits };
const creator: AdminPlan = { id: 2, name: "Creator", planType: "CreatorPack", audience: "Creator", priceVnd: 90000, aiCredits: 30, submitCredits: 5, isActive: true, benefits: null };

describe("planBenefitItems", () => {
  it("liệt kê quyền lợi Gói Đọc, null là không giới hạn", () => {
    const items = planBenefitItems(reading);
    expect(items.map((i) => [i.key, i.value])).toEqual([["profiles", "4"], ["library", "∞"], ["copy", "Không"], ["assist", "2/ngày"], ["readAloud", "8/tháng"]]);
    expect(items.every((i) => i.title.length > 8)).toBe(true);
  });
  it("Gói Creator chỉ có lượt gửi duyệt; gói bổ sung không có chip", () => {
    expect(planBenefitItems(creator).map((i) => i.key)).toEqual(["submit"]);
    expect(planBenefitItems({ ...reading, planType: "AddOn", audience: "User", benefits: null })).toEqual([]);
  });
});

describe("planDraft", () => {
  it("không đổi gì thì chưa có thay đổi", () => {
    expect(planDraft(reading, toPlanForm(reading)).changed).toBe(false);
  });
  it("chỉ gửi quyền lợi khi quyền lợi đổi, gửi đủ các trường", () => {
    const f = { ...toPlanForm(reading), maxChildProfiles: 6, canCopy: true, readAloudUnlimited: true };
    const d = planDraft(reading, f);
    expect(d.changed && d.valid).toBe(true);
    expect(d.request.benefits).toEqual({ ...benefits, maxChildProfiles: 6, canCopyRoadmapTemplates: true, readAloudPerMonth: null });
    expect(planDraft(reading, { ...toPlanForm(reading), name: "Mới" }).request.benefits).toBeUndefined();
  });
  it("chặn số hồ sơ bé dưới 1 và số lần âm", () => {
    expect(planDraft(reading, { ...toPlanForm(reading), maxChildProfiles: 0 }).valid).toBe(false);
    expect(planDraft(reading, { ...toPlanForm(reading), writingAssist: -1 }).valid).toBe(false);
    expect(planDraft(reading, { ...toPlanForm(reading), readAloudUnlimited: false, readAloudText: "" }).valid).toBe(false);
  });
  it("Gói Creator sửa được lượt gửi duyệt", () => {
    const d = planDraft(creator, { ...toPlanForm(creator), submitCredits: 9 });
    expect(d.request.submitCredits).toBe(9);
    expect(d.request.benefits).toBeUndefined();
    expect(planDraft(creator, { ...toPlanForm(creator), submitCredits: -1 }).valid).toBe(false);
  });
});

describe("transactionExpiry", () => {
  it("chỉ hiện hạn với giao dịch chưa trả", () => {
    expect(transactionExpiry({ status: "Paid", expiresAt: "2026-10-01T00:00:00Z" })).toBe("—");
    expect(transactionExpiry({ status: "Pending", expiresAt: "2026-10-01T00:00:00Z" })).toContain("2026");
  });
});

describe("nhãn và tác động của gói nhà sáng tạo", () => {
  it("gói tháng thì áp gói, gói mua thêm và gói cũ chỉ cộng lượt", () => {
    expect(planEffect({ planType: "CreatorMonthly", planName: "Gói Creator" }).confirm).toContain("sẽ được áp cho");
    for (const planType of ["AddOn", "CreatorPack"] as const) {
      expect(planEffect({ planType, planName: "X" }).confirm).toContain("chỉ cộng lượt");
    }
  });
  it("phân biệt gói tháng với gói mua một lần", () => {
    expect(PLAN_TYPE_LABEL).toMatchObject({ CreatorMonthly: "Gói tháng nhà sáng tạo", CreatorPack: "Gói nhà sáng tạo (mua một lần)" });
    expect(CREDIT_SOURCE_LABEL).toMatchObject({ Cycle: "Chu kỳ gói tháng", AddOn: "Mua Gói bổ sung" });
  });
});
