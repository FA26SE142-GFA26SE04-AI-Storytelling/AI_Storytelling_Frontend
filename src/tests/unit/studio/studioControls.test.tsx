import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const get = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/storyAiBudgetService', () => ({ storyAiBudgetService: { get, topUp: vi.fn() } }));
vi.mock('@/app/lib/motion', () => ({ usePop: () => null }));
import StudioControls from '@/app/features/studio/StudioControls';

const budget = { hasBudget: true, budgetTokens: 1, usedTokens: 0, usedPercent: 0, exhausted: false, refundOnAbandon: true };

describe('StudioControls: câu về lượt trong hộp xác nhận', () => {
  let host: ReturnType<typeof createHost>;
  const onRestart = vi.fn(async () => null);
  const open = async (button: string, localOnly = false) => {
    host = createHost(() => <StudioControls storyId={7} stage="outline" valuesKnown onEditIdea={() => {}} onRestart={onRestart}
      onLeave={() => {}} onStartNew={() => {}} approve={null} localOnly={localOnly} />);
    expect(get).not.toHaveBeenCalled();
    host.button(button)!.onClick();
    host.render();
    await host.settle();
  };
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => host.unmount());

  it('nói trước là được trả lượt', async () => {
    get.mockResolvedValue({ success: true, data: budget });
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).toContain('Bạn sẽ được trả lại 1 lượt.');
  });

  it('API lỗi thì dùng câu dự phòng và vẫn huỷ được', async () => {
    get.mockResolvedValue({ success: false, data: null });
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).toContain('Lượt này có thể không được hoàn lại.');
    expect(host.button('Huỷ truyện')?.disabled).toBe(false);
  });

  it('API chưa trả lời thì vẫn bấm được', async () => {
    get.mockReturnValue(new Promise(() => {}));
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).not.toMatch(/hoàn lại|trả lại/);
    host.button('Huỷ truyện')!.onClick();
    expect(onRestart).toHaveBeenCalledWith(false);
  });

  it('truyện không còn giữ lượt thì không nói về lượt', async () => {
    get.mockResolvedValue({ success: true, data: { ...budget, hasBudget: false } });
    await open('Huỷ truyện và bắt đầu lại');
    expect(host.text()).not.toMatch(/hoàn lại|trả lại/);
  });

  it('nhà sáng tạo quay lại ý tưởng không bỏ truyện nên không nói về lượt', async () => {
    await open('Quay lại ý tưởng', true);
    expect(get).not.toHaveBeenCalled();
    expect(host.text()).not.toMatch(/hoàn lại|trả lại/);
  });
});
