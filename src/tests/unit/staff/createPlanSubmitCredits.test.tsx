import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CreatePlanDialog from '@/app/features/staff/CreatePlanDialog';
import { createHost } from '../helpers/hookHost';

const api = vi.hoisted(() => ({ createPlan: vi.fn(), pick: {} as Record<string, (value: string) => void> }));
vi.mock('react', async (original) => {
  const { hooks } = await import('../helpers/hookHost');
  return { ...(await original<typeof import('react')>()), ...hooks };
});
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock('@/app/components/Select', () => ({
  default: ({ ariaLabel, onChange }: { ariaLabel: string; onChange: (value: string) => void }) => { api.pick[ariaLabel] = onChange; return null; },
}));
vi.mock('@/app/services/paymentService', () => ({ adminPaymentService: { createPlan: api.createPlan } }));
vi.mock('@/app/lib/toast', () => ({ showToast: vi.fn() }));

let host: ReturnType<typeof createHost>;
beforeEach(() => {
  api.createPlan.mockReset().mockResolvedValue({ success: true, data: null, message: '' });
  host = createHost(() => <CreatePlanDialog open onClose={() => {}} onCreated={() => {}} />);
});
afterEach(() => host.unmount());

const pick = (label: string, value: string) => { api.pick[label](value); host.render(); };
/** Ô số theo thứ tự trong form: giá, lượt AI, rồi lượt gửi duyệt nếu có. */
const type = (index: number, value: string) => {
  const input = host.nodes().filter((n) => n.type === 'input' && n.props.type === 'number')[index];
  (input.props.onChange as (e: unknown) => void)({ target: { value } });
  host.render();
};
const submit = async () => {
  const name = host.find((t, p) => t === 'input' && p.type === 'text');
  (name?.onChange as (e: unknown) => void)({ target: { value: 'Gói thử' } });
  host.render();
  (host.find((t) => t === 'form')?.onSubmit as (e: unknown) => void)({ preventDefault() {} });
  await host.settle();
};

it('gói bổ sung của phụ huynh không có ô lượt gửi duyệt và gửi submitCredits 0', async () => {
  pick('Loại gói', 'AddOn');
  expect(host.text()).not.toContain('Lượt gửi duyệt');
  type(1, '3');
  await submit();
  expect(api.createPlan).toHaveBeenCalledWith(expect.objectContaining({ audience: 'User', planType: 'AddOn', aiCredits: 3, submitCredits: 0 }));
});

it('gói bổ sung của nhà sáng tạo vẫn có ô lượt gửi duyệt', async () => {
  pick('Đối tượng áp dụng', 'Creator');
  pick('Loại gói', 'AddOn');
  expect(host.text()).toContain('Lượt gửi duyệt');
  type(2, '5');
  await submit();
  expect(api.createPlan).toHaveBeenCalledWith(expect.objectContaining({ audience: 'Creator', planType: 'AddOn', submitCredits: 5 }));
});
