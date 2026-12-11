import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserProfile } from '@/app/types/auth';
import AccountMenu from '@/app/components/shell/AccountMenu';
import ProfileSection from '@/app/features/account/ProfileSection';

const auth = vi.hoisted(() => ({ user: null as unknown }));

vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ user: auth.user, logout: vi.fn(), refreshProfile: vi.fn() }),
}));
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccessLookup: () => () => ({ state: 'Enabled' }),
}));

const creator = (isPartner?: boolean): UserProfile => ({
  id: 7, username: 'tuan', email: 'tuan@example.test', fullName: 'Đặng Lê Anh Tuấn',
  role: 'ContentCreator', status: 'Active', avatarUrl: null, isPartner,
});

const menu = () => renderToStaticMarkup(<AccountMenu ws="home" onWs={() => {}} groups={[]} />);

describe('partner avatar frame', () => {
  beforeEach(() => { auth.user = null; });

  it('frames the top-right avatar and adds the partner hint for partners', () => {
    auth.user = creator(true);
    const html = menu();
    expect(html).toContain('class="av me is-partner"');
    expect(html).toContain('title="tuan@example.test · Nhà sáng tạo đối tác"');
  });

  it.each([false, undefined])('keeps the plain avatar when isPartner is %s', (isPartner) => {
    auth.user = creator(isPartner);
    const html = menu();
    expect(html).not.toContain('is-partner');
    expect(html).toContain('title="tuan@example.test"');
  });

  it('shows the gold frame and the partner badge on the profile for partners', () => {
    auth.user = creator(true);
    const html = renderToStaticMarkup(<ProfileSection />);
    expect(html).toContain('partner-badge');
    expect(html).toContain('2px solid var(--gold-deep)');
    expect(html).not.toContain('2px solid var(--line)');
  });

  it('keeps the profile unchanged when the field is missing', () => {
    auth.user = creator(undefined);
    const html = renderToStaticMarkup(<ProfileSection />);
    expect(html).not.toContain('partner-badge');
    expect(html).toContain('2px solid var(--line)');
  });
});
