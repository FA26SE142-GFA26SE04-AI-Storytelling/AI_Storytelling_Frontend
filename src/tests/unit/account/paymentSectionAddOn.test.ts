import { describe, expect, it } from 'vitest';
import { addOnBenefitLines, addOnConfirm, addOnKind, addOnTitle, addOnValidity } from '@/app/features/account/addOnText';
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
  it('lượt AI có hạn riêng thì ghi số ngày, không ghi hạn của gói', () => {
    expect(addOnConfirm({ ...base, aiCreditsValidDays: 90, addOnExpiresAt: '2027-01-05T00:00:00Z' }, null))
      .toBe('Mua Gói bổ sung (29.000 đ): thêm 2 lượt tạo truyện AI, dùng trong 90 ngày từ lúc thanh toán.');
  });
  it('gói gộp thì tách hạn của lượt AI và phần còn lại', () => {
    const mixed = { ...withProfile, aiCreditsValidDays: 90 };
    const text = 'Mua Gói bổ sung (29.000 đ): thêm 1 hồ sơ trẻ, 2 lượt tạo truyện AI. Lượt truyện AI dùng trong 90 ngày từ lúc thanh toán; phần còn lại hết hạn cùng gói';
    expect(addOnConfirm(mixed, null)).toBe(`${text} ngày 05/01/2027.`);
    expect(addOnConfirm({ ...mixed, addOnExpiresAt: null }, null)).toBe(`${text}.`);
  });
});

describe('addOnValidity', () => {
  it('ghi hạn dùng cho ô ngày trong hộp xác nhận', () => {
    expect(addOnValidity({ ...base, aiCreditsValidDays: 90 }, null)).toEqual({ title: 'Dùng trong 90 ngày từ lúc thanh toán' });
    expect(addOnValidity({ ...withProfile, aiCreditsValidDays: 90 }, null))
      .toEqual({ title: 'Lượt truyện AI dùng trong 90 ngày từ lúc thanh toán', note: 'Phần còn lại hết hạn cùng gói ngày 05/01/2027' });
    expect(addOnValidity(withProfile, null)).toEqual({ title: 'Hết hạn cùng gói ngày 05/01/2027' });
    expect(addOnValidity(base, null)).toEqual({ title: 'Hết hạn cùng gói hiện tại' });
  });
});

describe('gói bổ sung có lượt gửi duyệt (của nhà sáng tạo)', () => {
  const zero = { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 };
  const submits: SubscriptionPlanDto = {
    ...base, id: 12, name: 'Thêm lượt gửi duyệt truyện', priceVnd: 19000, aiCredits: 0, submitCredits: 5, submitCreditsValidDays: 90,
    addOnBenefits: zero, addOnExpiresAt: '2027-01-05T00:00:00Z',
  };
  const withAi = { ...submits, aiCredits: 2, aiCreditsValidDays: 90 };
  const oneProfile = { ...zero, childProfiles: 1 };
  const rest = 'hần còn lại hết hạn cùng gói ngày 05/01/2027';

  it('tên suy từ quyền lợi; lượt gửi duyệt không còn là một loại thẻ của phụ huynh', () => {
    expect([addOnKind(submits), addOnTitle(submits)]).toEqual(['other', 'Thêm 5 lượt gửi duyệt']);
    expect(addOnKind(withAi)).toBe('ai');
    expect(addOnKind({ ...submits, addOnBenefits: { ...zero, libraryStories: 20 } })).toBe('reads');
    expect(addOnKind({ ...submits, addOnBenefits: oneProfile })).toBe('other');
    expect(addOnKind({ ...submits, addOnBenefits: { ...zero, writingAssistPerDay: 1 } })).toBe('other');
    expect(addOnTitle(withAi)).toBe('Thêm 2 truyện AI, 5 lượt gửi duyệt');
  });

  it('chỉ có lượt gửi duyệt thì ghi hạn 90 ngày', () => {
    expect(addOnConfirm(submits, null)).toBe('Mua Thêm lượt gửi duyệt truyện (19.000 đ): thêm 5 lượt gửi duyệt, dùng trong 90 ngày từ lúc thanh toán.');
    expect(addOnValidity(submits, null)).toEqual({ title: 'Dùng trong 90 ngày từ lúc thanh toán' });
  });

  it('kèm lượt AI cùng hạn thì gộp một câu', () => {
    expect(addOnValidity(withAi, null)).toEqual({ title: 'Dùng trong 90 ngày từ lúc thanh toán' });
    expect(addOnConfirm(withAi, null)).toMatch(/thêm 2 lượt tạo truyện AI, 5 lượt gửi duyệt, dùng trong 90 ngày từ lúc thanh toán\.$/);
  });

  it('kèm phần hết hạn cùng gói thì tách hai câu', () => {
    const own = 'dùng trong 90 ngày từ lúc thanh toán';
    const profile = { ...submits, addOnBenefits: oneProfile };
    expect(addOnValidity(profile, null)).toEqual({ title: `Lượt gửi duyệt ${own}`, note: `P${rest}` });
    expect(addOnConfirm(profile, null)).toContain(`5 lượt gửi duyệt. Lượt gửi duyệt ${own}; p${rest}.`);
    expect(addOnValidity({ ...withAi, addOnBenefits: oneProfile }, null)).toEqual({ title: `Lượt truyện AI và lượt gửi duyệt ${own}`, note: `P${rest}` });
  });

  it('hai phần khác số ngày thì ghi riêng từng phần', () => {
    expect(addOnValidity({ ...withAi, aiCreditsValidDays: 60 }, null))
      .toEqual({ title: 'Lượt truyện AI dùng trong 60 ngày từ lúc thanh toán; lượt gửi duyệt dùng trong 90 ngày từ lúc thanh toán' });
  });

  it('Backend cũ không trả số ngày thì ghi hết hạn cùng gói', () => {
    expect(addOnValidity({ ...submits, submitCreditsValidDays: undefined }, null)).toEqual({ title: 'Hết hạn cùng gói ngày 05/01/2027' });
    expect(addOnValidity({ ...withAi, submitCreditsValidDays: undefined }, null))
      .toEqual({ title: 'Lượt truyện AI dùng trong 90 ngày từ lúc thanh toán', note: `P${rest}` });
  });
});
