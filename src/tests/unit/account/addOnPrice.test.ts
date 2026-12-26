import { describe, expect, it } from 'vitest';
import { planLabel, quote, suggestedQuantities, withQuantity } from '@/app/features/account/addOnPrice';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';

const ai: SubscriptionPlanDto = {
  id: 4, name: 'Thêm truyện AI', planType: 'AddOn', priceVnd: 45000, aiCredits: 1, isPurchasable: true, lockedReason: null,
  addOnBenefits: { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 }, maxQuantity: 20,
  quantityDiscounts: [{ minQuantity: 3, discountPercent: 5 }, { minQuantity: 5, discountPercent: 8 }, { minQuantity: 10, discountPercent: 10 }],
};
const reads: SubscriptionPlanDto = {
  ...ai, id: 9, name: 'Thêm lượt đọc', priceVnd: 19000, aiCredits: 0, maxQuantity: 10,
  addOnBenefits: { childProfiles: 0, libraryStories: 20, writingAssistPerDay: 0 },
  quantityDiscounts: [{ minQuantity: 3, discountPercent: 5 }, { minQuantity: 5, discountPercent: 10 }],
};

const submits: SubscriptionPlanDto = {
  ...reads, id: 12, name: 'Thêm lượt gửi duyệt truyện', submitCredits: 5, maxQuantity: 5,
  addOnBenefits: { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 },
};

describe('giá Gói bổ sung theo số lượng', () => {
  // Cùng các dòng với PlanRulesTests của Backend.
  it.each([[1, 0, 45_000], [2, 0, 90_000], [3, 5, 128_000], [4, 5, 171_000], [5, 8, 207_000], [9, 8, 372_000], [10, 10, 405_000], [20, 10, 810_000]])(
    '%i truyện AI giảm %i%% còn %i đ', (quantity, percent, total) => {
      expect(quote(ai, quantity)).toEqual({ quantity, percent, total, full: 45_000 * quantity });
    });
  it.each([[1, 0, 19_000], [3, 5, 54_000], [5, 10, 85_000], [10, 10, 171_000]])(
    '%i phần lượt đọc giảm %i%% còn %i đ', (quantity, percent, total) => {
      expect(quote(reads, quantity)).toEqual({ quantity, percent, total, full: 19_000 * quantity });
    });

  it.each([[1, 0, 19_000], [2, 0, 38_000], [3, 5, 54_000], [4, 5, 72_000], [5, 10, 85_000]])(
    '%i phần lượt gửi duyệt giảm %i%% còn %i đ', (quantity, percent, total) => {
      expect(quote(submits, quantity)).toEqual({ quantity, percent, total, full: 19_000 * quantity });
    });

  it('không giảm giá thì không làm tròn, kể cả khi Backend cũ không trả bậc giảm', () => {
    expect(quote({ ...ai, priceVnd: 39_500, quantityDiscounts: undefined }, 1).total).toBe(39_500);
  });

  it('gợi ý các bậc giảm, thiếu thì thêm mức 1 ở đầu', () => {
    expect(suggestedQuantities(ai)).toEqual([3, 5, 10]);
    expect(suggestedQuantities(reads)).toEqual([1, 3, 5]);
    expect(suggestedQuantities(submits)).toEqual([1, 3, 5]);
    expect(suggestedQuantities({ ...ai, quantityDiscounts: [] })).toEqual([1]);
  });

  it('nhân số lượng ra gói để hiển thị mà không sửa gói gốc', () => {
    const scaled = withQuantity(reads, 3);
    expect([scaled.priceVnd, scaled.addOnBenefits?.libraryStories]).toEqual([54_000, 60]);
    expect([reads.priceVnd, reads.addOnBenefits?.libraryStories]).toEqual([19_000, 20]);
    expect([withQuantity(ai, 5).aiCredits, withQuantity(ai, 5).priceVnd]).toEqual([5, 207_000]);
    expect(withQuantity(ai, 1)).toBe(ai);
    expect([withQuantity(submits, 3).submitCredits, withQuantity(submits, 3).priceVnd, submits.submitCredits]).toEqual([15, 54_000, 5]);
    expect(withQuantity(ai, 5).submitCredits).toBeUndefined();
  });

  it('tên trong lịch sử chỉ ghi số lượng khi mua nhiều', () => {
    expect(planLabel({ planName: 'Thêm truyện AI', quantity: 5 })).toBe('Thêm truyện AI × 5');
    expect(planLabel({ planName: 'Thêm truyện AI', quantity: 1 })).toBe('Thêm truyện AI');
    expect(planLabel({ planName: 'Thêm truyện AI' })).toBe('Thêm truyện AI');
  });
});
