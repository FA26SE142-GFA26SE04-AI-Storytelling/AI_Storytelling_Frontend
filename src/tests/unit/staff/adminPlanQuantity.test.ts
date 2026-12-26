import { describe, expect, it } from "vitest";
import { ZERO_ADD_ON, canSellMany, planDraft, quantityError, toPlanForm } from "@/app/features/staff/planBenefits";
import type { AdminPlan } from "@/app/types/adminPlan";

const tiers = (...list: [number, number][]) => list.map(([minQuantity, discountPercent]) => ({ minQuantity, discountPercent }));
const aiTiers = tiers([3, 5], [5, 8], [10, 10]);
const reads = (libraryStories: number) => ({ ...ZERO_ADD_ON, libraryStories });
const base = { priceVnd: 45_000, aiCredits: 1, addOn: ZERO_ADD_ON, maxQuantity: 20, discounts: aiTiers };
const plan: AdminPlan = {
  id: 4, name: "Thêm truyện AI", planType: "AddOn", audience: "User", priceVnd: 45_000, aiCredits: 1, isActive: true,
  benefits: null, addOnBenefits: ZERO_ADD_ON, maxQuantity: 20, quantityDiscounts: aiTiers,
};

describe("canSellMany", () => {
  it.each([
    [1, ZERO_ADD_ON, true], [0, reads(20), true], [1, reads(20), false], [0, ZERO_ADD_ON, false],
    [1, { ...ZERO_ADD_ON, childProfiles: 1 }, false], [0, { ...reads(20), writingAssistPerDay: 1 }, false],
  ])("%i lượt AI, %o: %s", (ai, addOn, expected) => expect(canSellMany(ai, addOn)).toBe(expected));
  it.each([
    [0, ZERO_ADD_ON, true], [1, ZERO_ADD_ON, false], [0, reads(20), false], [0, { ...ZERO_ADD_ON, childProfiles: 1 }, false],
  ])("5 lượt gửi duyệt kèm %i lượt AI, %o: %s", (ai, addOn, expected) => expect(canSellMany(ai, addOn, 5)).toBe(expected));
});

describe("quantityError (cùng câu và thứ tự với Backend)", () => {
  it.each([
    [{ maxQuantity: 0, discounts: [] }, "Số lượng tối đa phải từ 1 đến 100."],
    [{ maxQuantity: 101, discounts: [] }, "Số lượng tối đa phải từ 1 đến 100."],
    [{ discounts: tiers([2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [7, 6]) }, "Gói chỉ có tối đa 5 bậc giảm giá."],
    [{ discounts: tiers([1, 5]) }, "Số lượng của bậc giảm phải từ 2 đến số lượng tối đa."],
    [{ discounts: tiers([21, 5]) }, "Số lượng của bậc giảm phải từ 2 đến số lượng tối đa."],
    [{ discounts: tiers([3, 0]) }, "Mức giảm phải từ 1% đến 50%."],
    [{ discounts: tiers([3, 51]) }, "Mức giảm phải từ 1% đến 50%."],
    [{ discounts: tiers([3, 8], [5, 5]) }, "Bậc sau phải có số lượng và mức giảm lớn hơn bậc trước."],
    [{ discounts: tiers([3, 5], [3, 8]) }, "Bậc sau phải có số lượng và mức giảm lớn hơn bậc trước."],
    [{ discounts: tiers([5, 50]) }, "Mức giảm này làm mua 5 rẻ hơn mua 4."],
    [{ discounts: [], priceVnd: 10_000_000 }, "Tổng tiền một lần mua không được vượt quá 100.000.000đ."],
    [{ discounts: [], aiCredits: 6_000 }, "Tổng số lượt một lần mua vượt giới hạn cho phép."],
    [{ discounts: [], aiCredits: 0, addOn: reads(600) }, "Tổng số lượt một lần mua vượt giới hạn cho phép."],
    [{ discounts: [], aiCredits: 0, submitCredits: 30_000, maxQuantity: 5 }, "Tổng số lượt một lần mua vượt giới hạn cho phép."],
  ])("%o", (change, message) => expect(quantityError({ ...base, ...change })).toBe(message));

  it("các gói mặc định đều hợp lệ", () => {
    expect(quantityError({ priceVnd: 19_000, aiCredits: 0, submitCredits: 5, addOn: ZERO_ADD_ON, maxQuantity: 5, discounts: tiers([3, 5], [5, 10]) })).toBeNull();
    expect(quantityError(base)).toBeNull();
    expect(quantityError({ priceVnd: 19_000, aiCredits: 0, addOn: reads(20), maxQuantity: 10, discounts: tiers([3, 5], [5, 10]) })).toBeNull();
  });
});

describe("planDraft với số lượng", () => {
  const form = toPlanForm(plan);

  it("không đổi thì không gửi hai trường mới", () => {
    const draft = planDraft(plan, { ...form, priceVnd: 46_000 });
    expect(draft.valid).toBe(true);
    expect(draft.request).not.toHaveProperty("maxQuantity");
    expect(draft.request).not.toHaveProperty("quantityDiscounts");
    expect(planDraft(plan, form).changed).toBe(false);
  });

  it("đổi một bậc thì gửi cả hai trường", () => {
    const next = tiers([3, 5], [5, 9], [10, 10]);
    const draft = planDraft(plan, { ...form, discounts: next });
    expect([draft.changed, draft.valid, draft.request.maxQuantity, draft.request.quantityDiscounts]).toEqual([true, true, 20, next]);
  });

  it("cấu hình sai thì không cho lưu", () => {
    const draft = planDraft(plan, { ...form, discounts: tiers([5, 50]) });
    expect([draft.valid, draft.quantityProblem, draft.error]).toEqual([false, "Mức giảm này làm mua 5 rẻ hơn mua 4.", null]);
  });

  it("thêm quyền lợi thứ hai thì ẩn phần này và gửi kèm việc xóa bậc giảm", () => {
    const draft = planDraft(plan, { ...form, addOnChildProfiles: 1 });
    expect([draft.quantityEditable, draft.valid, draft.request.maxQuantity, draft.request.quantityDiscounts]).toEqual([false, true, 1, []]);
  });

  it("Backend cũ hoặc gói khác thì không có phần này", () => {
    const old: AdminPlan = { ...plan, maxQuantity: undefined, quantityDiscounts: undefined };
    expect(planDraft(old, { ...toPlanForm(old), priceVnd: 1_000 })).toMatchObject({ quantityEditable: false, valid: true });
    const creator: AdminPlan = { ...plan, audience: "Creator", maxQuantity: 1, quantityDiscounts: [] };
    expect(planDraft(creator, toPlanForm(creator)).quantityEditable).toBe(false);
  });
});

describe("planDraft với gói lượt gửi duyệt của phụ huynh", () => {
  const submits: AdminPlan = {
    ...plan, id: 12, name: "Thêm lượt gửi duyệt truyện", priceVnd: 19_000, aiCredits: 0, submitCredits: 5, maxQuantity: 5, quantityDiscounts: tiers([3, 5], [5, 10]),
  };
  const form = toPlanForm(submits);

  it("sửa được số lượt, phần cộng thêm và phần mua nhiều", () => {
    const draft = planDraft(submits, { ...form, submitCredits: 6 });
    expect(draft).toMatchObject({ submitEditable: true, addOnEditable: true, quantityEditable: true, valid: true, changed: true });
    expect(draft.request.submitCredits).toBe(6);
    expect(draft.request).not.toHaveProperty("addOnBenefits");
    expect(draft.request).not.toHaveProperty("maxQuantity");
  });

  it("đưa về 0 thì gói không còn quyền lợi nào", () => {
    expect(planDraft(submits, { ...form, submitCredits: 0 })).toMatchObject({ valid: false, error: "Gói bổ sung phải cộng thêm ít nhất một quyền lợi." });
  });

  it("thêm lượt AI thì xóa phần mua nhiều", () => {
    const draft = planDraft(submits, { ...form, aiCredits: 1 });
    expect([draft.quantityEditable, draft.valid, draft.request.maxQuantity, draft.request.quantityDiscounts]).toEqual([false, true, 1, []]);
  });
});
