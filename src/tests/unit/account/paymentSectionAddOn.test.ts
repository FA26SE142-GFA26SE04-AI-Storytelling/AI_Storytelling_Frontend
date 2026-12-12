import { describe, expect, it } from 'vitest';
import { addOnBenefitLines, addOnConfirm } from '@/app/features/account/addOnText';
import type { SubscriptionPlanDto } from '@/app/types/backendContracts';

const base: SubscriptionPlanDto = {
  id: 4, name: 'Gói bổ sung', planType: 'AddOn', priceVnd: 29000, aiCredits: 2, isPurchasable: true, lockedReason: null,
};
const withProfile: SubscriptionPlanDto = {
  ...base,
  addOnBenefits: { childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 },
  addOnExpiresAt: '2027-01-05T00:00:00Z',
};

describe('addOnBenefitLines', () => {
  it('liệt kê mọi phần cộng thêm > 0 và ngày hết hạn', () => {
    const lines = addOnBenefitLines(withProfile);
    expect(lines).toContain('Thêm 1 hồ sơ trẻ');
    expect(lines).toContain('Thêm 2 lượt tạo truyện AI');
    expect(lines.some((l) => l.includes('lượt đọc thư viện'))).toBe(false);
    expect(lines.some((l) => l.includes('trợ lý viết'))).toBe(false);
    expect(lines.some((l) => l.includes('05/01/2027'))).toBe(true);
  });
  it('có lượt đọc và trợ lý viết thì có dòng riêng', () => {
    const lines = addOnBenefitLines({ ...base, aiCredits: 0, addOnBenefits: { childProfiles: 0, libraryStories: 20, writingAssistPerDay: 5 } });
    expect(lines).toContain('Thêm 20 lượt đọc thư viện trong chu kỳ');
    expect(lines).toContain('Thêm 5 lượt trợ lý viết mỗi ngày');
    expect(lines.some((l) => l.includes('tạo truyện AI'))).toBe(false);
  });
  it('Gói bổ sung chỉ có lượt AI giữ nguyên câu chữ cũ', () => {
    const zero = { ...base, addOnBenefits: { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 } };
    const old = ['Thêm 2 lượt tạo truyện AI', 'Chỉ mua khi đang có gói', 'Hết hạn cùng chu kỳ gói hiện tại'];
    expect(addOnBenefitLines(zero)).toEqual(old);
    expect(addOnBenefitLines(base)).toEqual(old);
  });
});

describe('addOnConfirm', () => {
  it('câu xác nhận nêu phần cộng thêm và ngày hết hạn từ addOnExpiresAt', () => {
    const text = addOnConfirm(withProfile, null);
    expect(text).toContain('1 hồ sơ trẻ');
    expect(text).toContain('2 lượt tạo truyện AI');
    expect(text).toContain('05/01/2027');
  });
  it('chỉ có lượt AI thì câu giống hiện nay', () => {
    const endAt = '2027-02-01T00:00:00Z';
    const day = new Date(endAt).toLocaleDateString('vi-VN');
    expect(addOnConfirm(base, endAt)).toBe(`Mua Gói bổ sung (29.000 đ): thêm 2 lượt tạo truyện AI, hết hạn cùng gói ngày ${day}.`);
    expect(addOnConfirm(base, null)).toBe('Mua Gói bổ sung (29.000 đ): thêm 2 lượt tạo truyện AI.');
  });
});
