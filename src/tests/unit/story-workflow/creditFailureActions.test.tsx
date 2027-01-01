import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { StoryAiBudgetDto } from '@/app/types/aiStory';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const api = vi.hoisted(() => ({ get: vi.fn(), topUp: vi.fn(), confirm: vi.fn() }));
vi.mock('@/app/services/storyAiBudgetService', () => ({ storyAiBudgetService: { get: api.get, topUp: api.topUp } }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: api.confirm }));
vi.mock('next/link', () => ({ default: (props: Record<string, unknown>) => ({ type: 'a', props, key: null }) }));
import { CreditFailureActions } from '@/app/features/story-workflow/CreditFailureActions';

const NOW = new Date(2026, 11, 15, 9, 0, 0);
const budget = (patch: Partial<StoryAiBudgetDto> = {}): StoryAiBudgetDto => ({
  hasBudget: true, budgetTokens: 250000, usedTokens: 0, usedPercent: 0, exhausted: false, refundOnAbandon: true, ...patch,
});
const returns = (value: StoryAiBudgetDto) => api.get.mockResolvedValue({ success: true, data: value });

describe('CreditFailureActions', () => {
  let host: ReturnType<typeof createHost>;
  const onRetry = vi.fn();
  const onToppedUp = vi.fn();
  const mount = async (retryable = true, source: 'system' | 'user' = 'system') => {
    host = createHost(() => <CreditFailureActions storyId={7} source={source} retrying={false} onRetry={retryable ? onRetry : undefined} onToppedUp={onToppedUp} />);
    await host.settle();
  };
  beforeEach(() => { vi.useFakeTimers({ now: NOW }); vi.clearAllMocks(); api.confirm.mockResolvedValue(true); });
  afterEach(() => { host.unmount(); vi.useRealTimers(); });

  it('khoá nút tới giờ mở lại rồi tự bật', async () => {
    returns(budget({ retryAvailableAt: new Date(NOW.getTime() + 600_000).toISOString() }));
    await mount();
    expect(host.button('Thử lại')?.disabled).toBe(true);
    expect(host.text()).toContain('Hệ thống đang gặp sự cố. Bạn có thể thử lại lúc 09:10.');
    vi.advanceTimersByTime(600_000);
    host.render();
    expect(host.button('Thử lại')?.disabled).toBe(false);
    expect(host.text()).not.toContain('Bạn có thể thử lại lúc');
  });

  it('học liệu thử lại quá nhiều: nói đúng lý do, không đổ cho hệ thống', async () => {
    returns(budget({ hasBudget: false, retryAvailableAt: new Date(NOW.getTime() + 600_000).toISOString() }));
    await mount();
    expect(host.button('Thử lại')?.disabled).toBe(true);
    expect(host.text()).toContain('Bạn đã thử lại nhiều lần. Bạn có thể thử lại lúc 09:10.');
    expect(host.text()).not.toContain('Hệ thống đang gặp sự cố');
  });

  it('phần dàn ý người dùng sửa bị chặn: chỉ có nút Sửa dàn ý', async () => {
    const onEditOutline = vi.fn();
    returns(budget());
    host = createHost(() => <CreditFailureActions storyId={7} source="user" retrying={false} onRetry={onRetry} onEditOutline={onEditOutline} />);
    await host.settle();
    expect(host.button('Thử lại')).toBeUndefined();
    expect(host.text()).toContain('Phần dàn ý bạn đã sửa có nội dung chưa phù hợp với trẻ. Hãy sửa lại dàn ý rồi duyệt lại, lượt của bạn vẫn được giữ.');
    expect(host.text()).not.toContain('chủ đề, nhân vật');
    host.button('Sửa dàn ý')!.onClick();
    expect(onEditOutline).toHaveBeenCalledTimes(1);
  });

  it('thử lại được khi còn ngân sách, và nói lỗi do hệ thống', async () => {
    returns(budget());
    await mount();
    expect(host.text()).toContain('thử lại không mất thêm lượt');
    host.button('Thử lại')!.onClick();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('không cho thử lại thì chỉ còn câu giải thích', async () => {
    returns(budget({ hasBudget: false }));
    await mount(false, 'user');
    expect(host.button('Thử lại')).toBeUndefined();
    expect(host.text()).toContain('Hãy sửa chủ đề, nhân vật hoặc bối cảnh.');
  });

  it('hết ngân sách: bấm hai lần chỉ dùng thêm một lượt, rồi hiện lại Thử lại', async () => {
    returns(budget({ exhausted: true }));
    await mount();
    expect(host.button('Thử lại')).toBeUndefined();
    api.topUp.mockResolvedValue({ success: true, data: budget() });
    const button = host.button('Dùng thêm 1 lượt')!;
    returns(budget());
    button.onClick(); button.onClick();
    await host.settle(); await host.settle();
    expect(api.confirm).toHaveBeenCalledWith('Truyện này đã dùng hết lượt AI. Dùng thêm 1 lượt để tiếp tục?');
    expect(api.topUp).toHaveBeenCalledTimes(1);
    expect(onToppedUp).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
    expect(host.button('Thử lại')).toBeDefined();
  });

  it('tài khoản hết lượt: phụ huynh thấy đường dẫn Mua thêm lượt thay cho Dùng thêm 1 lượt', async () => {
    returns(budget({ exhausted: true, outOfCredits: true }));
    await mount();
    expect(host.button('Dùng thêm 1 lượt')).toBeUndefined();
    expect(host.button('Thử lại')).toBeUndefined();
    expect(host.find((type, props) => type === 'a' && props.href === '/app/account-payment')?.children).toBe('Mua thêm lượt');
  });

  it('tài khoản hết lượt: nhà sáng tạo mở trang gói của mình', async () => {
    const onBuyCredits = vi.fn();
    returns(budget({ exhausted: true, outOfCredits: true }));
    host = createHost(() => <CreditFailureActions storyId={7} source="system" retrying={false} onRetry={onRetry} onBuyCredits={onBuyCredits} />);
    await host.settle();
    host.button('Mua thêm lượt')!.onClick();
    expect(onBuyCredits).toHaveBeenCalledTimes(1);
    expect(host.button('Dùng thêm 1 lượt')).toBeUndefined();
  });

  it('dùng thêm lượt lỗi thì hiện thông báo của API; không đồng ý thì không gọi', async () => {
    returns(budget({ exhausted: true }));
    await mount();
    api.confirm.mockResolvedValueOnce(false);
    host.button('Dùng thêm 1 lượt')!.onClick();
    await host.settle();
    expect(api.topUp).not.toHaveBeenCalled();
    api.topUp.mockResolvedValue({ success: false, data: null, message: 'Bạn đã hết lượt.' });
    host.button('Dùng thêm 1 lượt')!.onClick();
    await host.settle();
    expect(host.text()).toContain('Bạn đã hết lượt.');
    expect(onToppedUp).not.toHaveBeenCalled();
  });
});
