import type { SubscriptionPlanDto } from '@/app/types/backendContracts';

export type AddOnQuote = { quantity: number; total: number; full: number; percent: number };

/** Phần của gói cần để tính tiền; trang Admin dùng khi xem trước mức giảm. */
type Priced = Pick<SubscriptionPlanDto, 'priceVnd' | 'quantityDiscounts'>;

/** Tổng tiền để hiển thị, cùng công thức với `PlanRules` của Backend. Số phải trả thật luôn lấy từ giao dịch Backend trả về. */
export function quote({ priceVnd, quantityDiscounts }: Priced, quantity: number): AddOnQuote {
  const percent = (quantityDiscounts ?? []).reduce((best, tier) => (tier.minQuantity <= quantity ? Math.max(best, tier.discountPercent) : best), 0);
  const full = priceVnd * quantity;
  // Có giảm thì làm tròn xuống nghìn đồng. Nhân trước rồi mới chia để không lệch vì số lẻ.
  const total = percent === 0 ? full : Math.floor((full * (100 - percent)) / 100_000) * 1000;
  return { quantity, total, full, percent };
}

/** Tối đa ba mức gợi ý lấy từ bậc giảm giá; ít hơn ba bậc thì thêm mức 1 ở đầu. */
export function suggestedQuantities({ quantityDiscounts }: Pick<SubscriptionPlanDto, 'quantityDiscounts'>): number[] {
  const tiers = (quantityDiscounts ?? []).map((tier) => tier.minQuantity).slice(0, 3);
  return tiers.length < 3 ? [1, ...tiers] : tiers;
}

/** Gói như thể bán sẵn đúng số lượng này, để hộp xác nhận và câu chữ dùng lại như gói thường. */
export function withQuantity(plan: SubscriptionPlanDto, quantity: number): SubscriptionPlanDto {
  if (quantity === 1) return plan;
  const a = plan.addOnBenefits;
  return {
    ...plan,
    priceVnd: quote(plan, quantity).total,
    aiCredits: plan.aiCredits * quantity,
    submitCredits: plan.submitCredits && plan.submitCredits * quantity,
    addOnBenefits: a && {
      childProfiles: a.childProfiles * quantity, libraryStories: a.libraryStories * quantity, writingAssistPerDay: a.writingAssistPerDay * quantity,
    },
  };
}

/** Tên gói trong lịch sử giao dịch; mua nhiều thì ghi thêm số lượng. */
export const planLabel = ({ planName, quantity = 1 }: { planName: string; quantity?: number }) => (quantity > 1 ? `${planName} × ${quantity}` : planName);
