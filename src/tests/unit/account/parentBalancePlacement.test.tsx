import { afterEach, expect, it, vi } from 'vitest';
import AccountWorkspace, { type AccountPage } from '@/app/features/account/AccountWorkspace';
import { createHost } from '../helpers/hookHost';

const auth = vi.hoisted(() => ({ role: 'User' }));
vi.mock('react', async (original) => {
  const { hooks } = await import('../helpers/hookHost');
  return { ...(await original<typeof import('react')>()), ...hooks };
});
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { role: auth.role }, logout: vi.fn() }) }));
vi.mock('@/app/services/accountService', () => ({ accountService: { listSessions: async () => ({ success: true, data: [] }) } }));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccessLookup: () => () => ({ state: 'Enabled' }) }));
vi.mock('@/app/features/account/ProfileSection', () => ({ default: () => null }));
vi.mock('@/app/features/account/DeleteAccountSection', () => ({ default: () => null }));
vi.mock('@/app/features/account/ActivitySection', () => ({ default: () => null }));
vi.mock('@/app/features/account/PaymentSection', () => ({ default: () => null }));
vi.mock('@/app/features/account/ConnectionStatus', () => ({ default: () => null }));
vi.mock('@/app/features/account/ParentBalanceCard', () => ({ default: () => <p>thẻ số dư</p> }));

let host: ReturnType<typeof createHost>;
afterEach(() => host.unmount());
const text = (role: string, page?: AccountPage) => { auth.role = role; host = createHost(() => <AccountWorkspace page={page} />); return host.text(); };

it('phụ huynh thấy thẻ số dư ở Thông tin cá nhân', () => {
  expect(text('User', 'profile')).toContain('thẻ số dư');
});

it('phụ huynh không thấy thẻ ở trang gói và lịch sử', () => {
  expect(text('User', 'payment')).not.toContain('thẻ số dư');
});

// Khu Creator và nhân viên cũng mở trang này với page="profile".
it.each(['ContentCreator', 'Moderator', 'Administrator'])('%s không thấy thẻ của phụ huynh', (role) => {
  expect(text(role, 'profile')).not.toContain('thẻ số dư');
});
