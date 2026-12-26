import { describe, expect, it } from 'vitest';
import { creatorAddOnKind, creatorFeatures, creatorLook, creditLines, isCreatorPlan, isCurrentCreatorPlan } from '@/app/features/account/creatorPlanText';
import type { CreatorCreditBalanceDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

const creator: SubscriptionPlanDto = {
  id: 7, name: 'Gói Creator', planType: 'CreatorMonthly', priceVnd: 129000, aiCredits: 3, submitCredits: 10,
  audience: 'Creator', isPurchasable: true, lockedReason: null,
};
const submit: SubscriptionPlanDto = { ...creator, id: 8, name: 'Gói Gửi duyệt', aiCredits: 0, submitCredits: 20 };
const lines = (plan: SubscriptionPlanDto) => creatorFeatures(plan).map(({ count, text }) => [count, text].filter(Boolean).join(' '));

describe('creatorPlanText', () => {
  it('hình và câu ngắn theo quyền lợi, không theo tên gói', () => {
    expect(creatorLook({ ...creator, name: 'Tên khác' })).toEqual({ kind: 'create', suits: 'Viết truyện cùng AI' });
    expect(creatorLook({ ...submit, name: 'Tên khác' })).toEqual({ kind: 'submit', suits: 'Tự viết, gửi duyệt nhiều' });
  });

  it('chỉ nhận gói của Creator', () => {
    expect(isCreatorPlan(creator)).toBe(true);
    expect(isCreatorPlan({ ...creator, planType: 'CreatorPack' })).toBe(true);
    expect(isCreatorPlan({ ...creator, planType: 'Creative' })).toBe(false);
  });

  it('tính năng của gói tháng và gói mua một lần', () => {
    expect(lines(creator)).toEqual(['3 truyện AI mỗi tháng', '10 lượt gửi duyệt mỗi tháng', 'Lượt chưa dùng hết hạn cùng gói']);
    expect(lines(submit)).toEqual(['Không kèm truyện AI', '20 lượt gửi duyệt mỗi tháng', 'Lượt chưa dùng hết hạn cùng gói']);
    expect(creatorFeatures(submit)[0].none).toBe(true);
    expect(lines({ ...creator, submitCredits: undefined })).toEqual(['3 truyện AI mỗi tháng', 'Lượt chưa dùng hết hạn cùng gói']);
    expect(lines({ ...creator, planType: 'CreatorPack', aiCredits: 6, submitCredits: 20 })).toEqual(['+6 lượt tạo truyện AI', '+20 lượt gửi duyệt']);
  });

  it('nguồn lượt: bỏ phần bằng 0, hạn mức bằng 0 hoặc Backend cũ chưa trả', () => {
    const balance: CreatorCreditBalanceDto = { monthlyAllowance: 5, monthlyRemaining: 0, planRemaining: 3, addOnRemaining: 1, purchasedRemaining: 6, otherRemaining: 2, totalRemaining: 12 };
    expect(creditLines(balance)).toEqual(['Miễn phí tháng này: 0/5', 'Trong gói: 3', 'Mua thêm: 1', 'Đã mua, không hết hạn: 6', 'Khác: 2']);
    expect(creditLines({ monthlyAllowance: 0, monthlyRemaining: 0, purchasedRemaining: 0, otherRemaining: 0, totalRemaining: 0 })).toEqual([]);
  });

  it('gói đang dùng: theo changeType, Backend cũ thì so tên', () => {
    const current = { planType: 'CreatorMonthly' as const, planName: 'Gói Gửi duyệt', startAt: '2026-11-15T12:00:00Z', endAt: '2026-12-15T12:00:00Z' };
    expect(isCurrentCreatorPlan({ ...creator, changeType: 'Renew' }, current)).toBe(true);
    expect(isCurrentCreatorPlan({ ...submit, changeType: 'Switch' }, current)).toBe(false);
    expect([creator, submit].map((plan) => isCurrentCreatorPlan(plan, current))).toEqual([false, true]);
    expect(isCurrentCreatorPlan(submit, null)).toBe(false);
  });

  it('gói thêm lượt gửi duyệt có loại riêng', () => {
    const addOn: SubscriptionPlanDto = { ...submit, planType: 'AddOn' };
    expect(creatorAddOnKind(addOn)).toBe('submits');
    expect(creatorAddOnKind({ ...addOn, aiCredits: 1 })).toBe('ai');
    expect(creatorAddOnKind({ ...addOn, addOnBenefits: { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 2 } })).toBe('other');
  });
});
