import { afterEach, describe, expect, it, vi } from 'vitest';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import type { CreatorTierOverview } from '@/app/types/creatorAdmin';

const host = vi.hoisted(() => {
  const state: unknown[] = [];
  let cursor = 0;
  let didEffect = false;
  return {
    partnerTier: vi.fn(), reevaluatePartnerTier: vi.fn(), revokePartner: vi.fn(), confirm: vi.fn(),
    showToast: vi.fn(),
    writes: [] as { index: number; value: unknown }[],
    begin() { cursor = 0; }, reset() { state.length = 0; didEffect = false; this.writes.length = 0; },
    useState<T>(initial: T) {
      const index = cursor++;
      if (index === state.length) state.push(initial);
      return [state[index] as T, (next: T | ((previous: T) => T)) => {
        state[index] = typeof next === 'function' ? (next as (previous: T) => T)(state[index] as T) : next;
        host.writes.push({ index, value: state[index] });
      }] as const;
    },
    useCallback: (callback: unknown) => callback,
    useEffect: (effect: () => void) => { if (!didEffect) { didEffect = true; effect(); } },
  };
});

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), useState: host.useState, useCallback: host.useCallback, useEffect: host.useEffect }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: host.confirm }));
vi.mock('@/app/lib/toast', () => ({ showToast: host.showToast }));
vi.mock('@/app/services/creatorAdminService', () => ({ creatorAdminService: {
  partnerTier: host.partnerTier, reevaluatePartnerTier: host.reevaluatePartnerTier, revokePartner: host.revokePartner,
} }));

import { CreatorPartnerTierDialog } from '@/app/features/staff/CreatorPartnerTierDialog';

type Props = { children?: ReactNode; disabled?: boolean; onClick?: () => void | Promise<void> };
function find(tree: ReactNode, match: (type: unknown, props: Props) => boolean): ReactElement<Props> | undefined {
  if (Array.isArray(tree)) { for (const child of tree) { const result = find(child, match); if (result) return result; } }
  if (!isValidElement<Props>(tree)) return undefined;
  return match(tree.type, tree.props) ? tree : find(tree.props.children, match);
}
function text(tree: ReactNode): string {
  if (Array.isArray(tree)) return tree.map(text).join('');
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  return isValidElement<{ children?: ReactNode }>(tree) ? text(tree.props.children) : '';
}
const overview = (tier: string): CreatorTierOverview => ({ creatorUserId: 8, tier, partnerSince: null,
  progress: { windowStart: '2026-12-01', windowEnd: '2026-12-31', windowDays: 30, isEligible: true, criteria: [] },
  evaluations: [{ periodMonth: '2026-12-01', publishedStories: 3, completionRate: 0.8, validReads: 50, violationRemovals: 0, eligible: true, tierBefore: 'Standard', tierAfter: tier, evaluatedAt: '2026-12-09' }],
});
const ok = (data: CreatorTierOverview) => ({ success: true, data, message: '' });
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
function render() { host.begin(); return CreatorPartnerTierDialog({ creator: { id: 8, fullName: 'Linh' }, onClose: vi.fn() }); }
afterEach(() => { host.reset(); vi.resetAllMocks(); });

describe('CreatorPartnerTierDialog reevaluation', () => {
  it('confirms reevaluation and shows the returned tier', async () => {
    host.confirm.mockResolvedValue(true);
    host.partnerTier.mockResolvedValue(ok(overview('Standard')));
    host.reevaluatePartnerTier.mockResolvedValue(ok(overview('Partner')));
    render(); await flush();
    const tree = render();
    const button = find(tree, (type, props) => type === 'button' && text(props.children) === 'Xét lại ngay');
    expect(button).toBeDefined();
    await button!.props.onClick!();
    await flush();
    expect(host.confirm).toHaveBeenCalledWith('Xét lại cấp tháng này theo tiêu chí hiện tại? Kết quả xét trước của tháng này sẽ được thay thế.');
    expect(host.reevaluatePartnerTier).toHaveBeenCalledExactlyOnceWith(8);
    expect(host.writes.map(write => [write.index, (write.value as Partial<CreatorTierOverview>)?.tier])).toContainEqual([0, 'Partner']);
    expect(host.showToast).toHaveBeenCalledWith('Đã xét lại cấp nhà sáng tạo.');
  });

  it('does not call reevaluation when confirmation is cancelled', async () => {
    host.confirm.mockResolvedValue(false);
    host.partnerTier.mockResolvedValue(ok(overview('Standard')));
    render(); await flush();
    await find(render(), (type, props) => type === 'button' && text(props.children) === 'Xét lại ngay')!.props.onClick!();
    await flush();
    expect(host.reevaluatePartnerTier).not.toHaveBeenCalled();
  });

  it('shows the API error message', async () => {
    host.confirm.mockResolvedValue(true);
    host.partnerTier.mockResolvedValue(ok(overview('Standard')));
    host.reevaluatePartnerTier.mockResolvedValue({ success: false, data: null, message: 'Không có quyền xét lại.' });
    render(); await flush();
    await find(render(), (type, props) => type === 'button' && text(props.children) === 'Xét lại ngay')!.props.onClick!();
    await flush();
    expect(host.showToast).toHaveBeenCalledWith('Không có quyền xét lại.', 'err');
  });

  it('lists the numbers behind each evaluation: public stories, completion rate, valid reads, removals', async () => {
    host.partnerTier.mockResolvedValue(ok(overview('Standard')));
    render(); await flush();
    const html = text(render());
    expect(html).toContain('Truyện công khai');
    expect(html).toContain('80%');
    expect(html).toContain('50');
  });
});
