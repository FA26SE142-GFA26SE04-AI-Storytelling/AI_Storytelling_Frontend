import { describe, expect, it } from "vitest";
import {
  addOnError,
  buildAddOnPayload,
  creatorPackError,
  cycleBenefitsError,
  isDuplicateNameError,
  planBenefitItems,
  planDraft,
  toPlanForm,
} from "@/app/features/staff/planBenefits";
import type { AdminPlan } from "@/app/types/adminPlan";

const addOnPlan: AdminPlan = {
  id: 4, name: "Gói bổ sung", planType: "AddOn", audience: "User", priceVnd: 29000, aiCredits: 2, isActive: true,
  benefits: null, addOnBenefits: { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 },
};
const creator: AdminPlan = {
  id: 5, name: "Gói Creator", planType: "CreatorPack", audience: "Creator", priceVnd: 99000, aiCredits: 6, submitCredits: 20, isActive: true, benefits: null,
};

describe("addOnError (R5, R6)", () => {
  it("gói mua thêm của nhà sáng tạo chỉ cần có lượt gửi duyệt", () => {
    const zero = { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 };
    expect(addOnError(0, zero, 5)).toBeNull();
    expect(addOnError(0, zero, 0)).toBe("Gói bổ sung phải cộng thêm ít nhất một quyền lợi.");
  });
  it("tất cả bằng 0 thì báo phải cộng ít nhất một quyền lợi", () => {
    expect(addOnError(0, { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 }))
      .toBe("Gói bổ sung phải cộng thêm ít nhất một quyền lợi.");
  });
  it("chỉ có hồ sơ hoặc chỉ có lượt AI đều hợp lệ", () => {
    expect(addOnError(0, { childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 })).toBeNull();
    expect(addOnError(2, { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 })).toBeNull();
  });
  it("vượt mức trần hoặc âm thì báo lỗi", () => {
    expect(addOnError(0, { childProfiles: 11, libraryStories: 0, writingAssistPerDay: 0 })).toBe("Quyền lợi cộng thêm vượt giới hạn cho phép.");
    expect(addOnError(0, { childProfiles: 0, libraryStories: 10_001, writingAssistPerDay: 0 })).toBe("Quyền lợi cộng thêm vượt giới hạn cho phép.");
    expect(addOnError(0, { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 1_001 })).toBe("Quyền lợi cộng thêm vượt giới hạn cho phép.");
    expect(addOnError(1, { childProfiles: -1, libraryStories: 0, writingAssistPerDay: 0 })).toBe("Số lần trong quyền lợi không được âm.");
    expect(addOnError(0, { childProfiles: 10, libraryStories: 10_000, writingAssistPerDay: 1_000 })).toBeNull();
  });
});

describe("creatorPackError (R7)", () => {
  it("0 lượt AI và 0 lượt gửi duyệt thì báo lỗi", () => {
    expect(creatorPackError(0, 0)).toBe("Gói nhà sáng tạo phải có lượt AI hoặc lượt gửi duyệt.");
    expect(creatorPackError(0, 1)).toBeNull();
  });
  it("gói tháng nhà sáng tạo chỉ có lượt gửi duyệt vẫn hợp lệ, 0/0 thì không", () => {
    const monthly: AdminPlan = { ...creator, planType: "CreatorMonthly", aiCredits: 0, submitCredits: 20 };
    expect(planDraft(monthly, { ...toPlanForm(monthly), name: "Mới" }).valid).toBe(true);
    expect(planDraft(monthly, { ...toPlanForm(monthly), submitCredits: 0 }).error).toBe("Gói nhà sáng tạo phải có lượt AI hoặc lượt gửi duyệt.");
  });
});

describe("cycleBenefitsError (R4)", () => {
  it("chặn số vượt mức trần của gói chu kỳ", () => {
    const ok = { maxChildProfiles: 20, weeklyNewLibraryStories: 10_000, canCopyRoadmapTemplates: true, readAloudPerMonth: 10_000, writingAssistPerDay: 1_000 };
    expect(cycleBenefitsError(ok)).toBeNull();
    expect(cycleBenefitsError({ ...ok, maxChildProfiles: 21 })).toBe("Quyền lợi vượt giới hạn cho phép.");
    expect(cycleBenefitsError({ ...ok, writingAssistPerDay: 1_001 })).toBe("Quyền lợi vượt giới hạn cho phép.");
    expect(cycleBenefitsError({ ...ok, weeklyNewLibraryStories: null, readAloudPerMonth: null })).toBeNull();
  });
});

describe("buildAddOnPayload", () => {
  it("chỉ Gói bổ sung mới gửi addOnBenefits, đủ 3 trường", () => {
    expect(buildAddOnPayload("AddOn", { childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 }))
      .toEqual({ childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 });
    expect(buildAddOnPayload("Reading", { childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 })).toBeUndefined();
    expect(buildAddOnPayload("CreatorPack", { childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 })).toBeUndefined();
  });
});

describe("isDuplicateNameError", () => {
  it("nhận ra lỗi 409 trùng tên", () => {
    expect(isDuplicateNameError("Tên gói đã tồn tại.")).toBe(true);
    expect(isDuplicateNameError("Không tạo được gói.")).toBe(false);
    expect(isDuplicateNameError(undefined)).toBe(false);
  });
});

describe("planBenefitItems với Gói bổ sung", () => {
  it("hiện chip cho từng phần cộng thêm > 0", () => {
    const plan = { ...addOnPlan, addOnBenefits: { childProfiles: 1, libraryStories: 20, writingAssistPerDay: 5 } };
    expect(planBenefitItems(plan).map((i) => i.value)).toEqual(["+1 hồ sơ", "+20 lượt đọc", "+5 trợ lý/ngày"]);
  });
  it("bỏ qua phần bằng 0; chỉ có lượt AI thì không có chip", () => {
    expect(planBenefitItems({ ...addOnPlan, addOnBenefits: { childProfiles: 2, libraryStories: 0, writingAssistPerDay: 0 } }).map((i) => i.value))
      .toEqual(["+2 hồ sơ"]);
    expect(planBenefitItems(addOnPlan)).toEqual([]);
  });
  it("có lượt gửi duyệt thì có chip, 0 lượt thì không", () => {
    expect(planBenefitItems({ ...addOnPlan, submitCredits: 5 }).map((i) => [i.key, i.value])).toEqual([["submit", "5"]]);
    expect(planBenefitItems({ ...addOnPlan, submitCredits: 0 })).toEqual([]);
  });
});

describe("planDraft với Gói bổ sung và Gói Creator", () => {
  it("gói mua thêm của nhà sáng tạo gửi submitCredits, không gửi addOnBenefits", () => {
    const plan: AdminPlan = { ...addOnPlan, audience: "Creator", aiCredits: 0, submitCredits: 5 };
    const d = planDraft(plan, { ...toPlanForm(plan), submitCredits: 6 });
    expect([d.valid, d.addOnEditable, d.request.submitCredits, d.request.addOnBenefits]).toEqual([true, false, 6, undefined]);
    expect(planDraft(plan, { ...toPlanForm(plan), submitCredits: 0 }).valid).toBe(false);
  });
  it("gói mua thêm của phụ huynh: bỏ lượt gửi duyệt cũ khi lưu, vì Backend từ chối gói còn lượt này", () => {
    for (const [submitCredits, sent] of [[undefined, undefined], [0, undefined], [5, 0]]) {
      const plan = { ...addOnPlan, submitCredits };
      const d = planDraft(plan, { ...toPlanForm(plan), submitCredits: 6, aiCredits: 3 });
      expect([d.submitEditable, d.valid, d.request.submitCredits]).toEqual([false, true, sent]);
      expect(planDraft(plan, toPlanForm(plan)).changed).toBe(false);
    }
  });
  it("sửa phần cộng thêm thì gửi addOnBenefits đủ 3 trường", () => {
    const d = planDraft(addOnPlan, { ...toPlanForm(addOnPlan), addOnChildProfiles: 1 });
    expect(d.addOnEditable && d.changed && d.valid).toBe(true);
    expect(d.request.addOnBenefits).toEqual({ childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 });
  });
  it("không đổi phần cộng thêm thì không gửi addOnBenefits", () => {
    expect(planDraft(addOnPlan, { ...toPlanForm(addOnPlan), name: "Mới" }).request.addOnBenefits).toBeUndefined();
  });
  it("đưa lượt AI về 0 khi không có phần cộng thêm thì không hợp lệ", () => {
    const d = planDraft(addOnPlan, { ...toPlanForm(addOnPlan), aiCredits: 0 });
    expect(d.valid).toBe(false);
    expect(d.error).toBe("Gói bổ sung phải cộng thêm ít nhất một quyền lợi.");
  });
  it("Gói Creator về 0/0 thì không hợp lệ", () => {
    const d = planDraft(creator, { ...toPlanForm(creator), aiCredits: 0, submitCredits: 0 });
    expect(d.valid).toBe(false);
    expect(d.error).toBe("Gói nhà sáng tạo phải có lượt AI hoặc lượt gửi duyệt.");
  });
  it("gói khác không gửi addOnBenefits", () => {
    expect(planDraft(creator, { ...toPlanForm(creator), aiCredits: 7 }).request.addOnBenefits).toBeUndefined();
  });
  it("giá vượt 100.000.000 thì không hợp lệ", () => {
    expect(planDraft(creator, { ...toPlanForm(creator), priceVnd: 100_000_001 }).valid).toBe(false);
  });
});
