import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const mocks = vi.hoisted(() => ({ get: vi.fn(), topUp: vi.fn(), approveOutline: vi.fn() }));
vi.mock('@/app/services/storyAiBudgetService', () => ({ storyAiBudgetService: { get: mocks.get, topUp: mocks.topUp } }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: vi.fn(async () => true) }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { approveOutline: mocks.approveOutline } }));
vi.mock('@/app/features/story-workflow/approveSlot', () => ({ useRegisterApprove: () => false }));
vi.mock('@/app/features/studio/OutlineHistory', () => ({ default: () => null }));
vi.mock('next/link', () => ({ default: (props: Record<string, unknown>) => ({ type: 'a', props, key: null }) }));
import OutlinePanel from '@/app/features/studio/OutlinePanel';

const EXHAUSTED = 'Truyện này đã dùng hết lượt AI cho lần tạo này.';
const budget = { hasBudget: true, budgetTokens: 10000, usedTokens: 0, usedPercent: 0, exhausted: false, refundOnAbandon: false };
const version = {
  id: 10, versionNo: 1, editType: 'Initial', title: 'Chú Rùa Nhỏ', opening: 'Mở đầu', development: 'Diễn biến', ending: 'Kết thúc',
  isCurrent: true, editorUserId: null, outlineApprovedByUserId: null, outlineApprovedAt: null, createdAt: '2026-12-29T00:00:00Z',
};

describe('OutlinePanel: dùng thêm lượt khi hết ngân sách', () => {
  let host: ReturnType<typeof createHost>;
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ success: true, data: { ...budget, exhausted: true } });
    mocks.approveOutline.mockResolvedValue({ success: false, message: EXHAUSTED, data: null });
    host = createHost(() => <OutlinePanel storyId={1} version={version} regeneration={{ used: 0, limit: 3, remaining: 3 }}
      editable visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />);
    await host.settle();
    host.button('Duyệt dàn ý và viết truyện')!.onClick();
    await host.settle(); await host.settle();
    expect(host.text()).toContain(EXHAUSTED);
  });
  afterEach(() => host.unmount());

  it('thành công thì bỏ câu báo hết lượt và hiện lại Viết lại', async () => {
    mocks.topUp.mockResolvedValue({ success: true, data: budget });
    mocks.get.mockResolvedValue({ success: true, data: budget });
    host.button('Dùng thêm 1 lượt')!.onClick();
    await host.settle(); await host.settle();
    expect(host.button('Viết lại (còn 3)')).toBeDefined();
    expect(host.text()).not.toContain(EXHAUSTED);
  });

  it('không dùng thêm được thì vẫn giữ câu báo', async () => {
    mocks.topUp.mockResolvedValue({ success: false, data: null, message: 'Bạn đã hết lượt.' });
    host.button('Dùng thêm 1 lượt')!.onClick();
    await host.settle(); await host.settle();
    expect(host.text()).toContain('Bạn đã hết lượt.');
    expect(host.text()).toContain(EXHAUSTED);
  });
});

it('OutlinePanel: tài khoản hết lượt thì mời mua thêm lượt', async () => {
  mocks.get.mockResolvedValue({ success: true, data: { ...budget, exhausted: true, outOfCredits: true } });
  const host = createHost(() => <OutlinePanel storyId={1} version={version} regeneration={{ used: 0, limit: 3, remaining: 3 }}
    editable visible onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />);
  await host.settle();
  expect(host.find((type, props) => type === 'a' && props.href === '/app/account-payment')?.children).toBe('Mua thêm lượt');
  expect(host.button('Dùng thêm 1 lượt')).toBeUndefined();
  expect(host.button('Viết lại (còn 3)')).toBeUndefined();
  host.unmount();
});
