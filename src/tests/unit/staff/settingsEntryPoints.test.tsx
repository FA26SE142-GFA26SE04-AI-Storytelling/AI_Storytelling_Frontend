import { isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GoTo } from '@/app/features/staff/adminTodo';
import type { StaffRole } from '@/app/types/auth';

/**
 * Hai cách dựng: render tĩnh (React thật) để xem nút có hiện theo quyền; và gọi màn như hàm
 * (hook giả trong `host`) để bấm nút rồi xem `go` được gọi tới nhóm nào của trang Cấu hình hệ thống.
 */
const host = vi.hoisted(() => {
  const state: unknown[] = [];
  let cursor = 0;
  return {
    active: false,
    access: null as unknown,
    begin() { cursor = 0; },
    reset() { state.length = 0; cursor = 0; },
    useState<T>(initial: T) {
      const index = cursor++;
      if (index === state.length) state.push(initial);
      return [state[index] as T, (value: T | ((previous: T) => T)) => {
        state[index] = typeof value === 'function' ? (value as (previous: T) => T)(state[index] as T) : value;
      }] as const;
    },
  };
});

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  type Fn = (...args: unknown[]) => unknown;
  function pick(real: unknown, fake: Fn): Fn {
    return (...args) => (host.active ? fake : (real as Fn))(...args);
  }
  return {
    ...actual,
    useState: pick(actual.useState, host.useState as Fn),
    useEffect: pick(actual.useEffect, () => undefined),
    useRef: pick(actual.useRef, (current) => ({ current })),
    useCallback: pick(actual.useCallback, (fn) => fn),
    useReducer: pick(actual.useReducer, () => [0, () => undefined]),
    useContext: pick(actual.useContext, () => host.access),
  };
});
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/services/adminCreatorService', () => ({
  adminCreatorService: { applications: vi.fn(() => new Promise(() => {})) },
}));
const guide = vi.hoisted(() => ({ overview: null as unknown }));
vi.mock('@/app/features/story-workflow/useGuideManagement', () => ({
  useGuideManagement: () => ({ ...guide, busy: false, blocked: false, errorKind: null, note: '', setNote: vi.fn(), load: vi.fn(), write: vi.fn() }),
}));
const confirm = vi.hoisted(() => vi.fn());
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: confirm }));

const { StaffAccessProvider, toAccessMap } = await import('@/app/features/staff/staffAccess');
const { AdminCreators } = await import('@/app/features/staff/AdminCreators');
const { default: AuthoringGuideManagement } = await import('@/app/features/staff/AuthoringGuideManagement');
const { AdminPlans } = await import('@/app/features/staff/AdminSystem');
const { default: GuideItemEditor } = await import('@/app/features/staff/GuideItemEditor');
const { default: GuideList } = await import('@/app/features/staff/GuideList');

const map = (entries: Record<string, 'Allowed' | 'Limited' | 'Blocked'>) =>
  toAccessMap(Object.entries(entries).map(([code, state]) => ({ code, state, reason: null })));
const render = (node: ReactNode, access: ReturnType<typeof map>) =>
  renderToStaticMarkup(<StaffAccessProvider value={access}>{node}</StaffAccessProvider>);

const CREATOR_BUTTON = 'aria-label="Cài đặt nhà sáng tạo"';
const STORY_AI_BUTTON = 'aria-label="Cài đặt tạo truyện AI"';
const WITH_PAYMENT = { 'creator.account.manage': 'Allowed', 'guide.manage': 'Allowed', 'payment.manage': 'Allowed' } as const;
const WITHOUT_PAYMENT = { 'creator.account.manage': 'Allowed', 'guide.manage': 'Allowed' } as const;

type Props = Record<string, unknown> & { children?: ReactNode; onClick?: () => void };
function find(tree: unknown, match: (type: unknown, props: Props) => boolean): Props | undefined {
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const found = find(child, match);
      if (found) return found;
    }
    return undefined;
  }
  if (!isValidElement<Props>(tree)) return undefined;
  if (match(tree.type, tree.props)) return tree.props;
  for (const value of Object.values(tree.props)) {
    if (value !== tree.props.children && !isValidElement(value) && !Array.isArray(value)) continue;
    const found = find(value, match);
    if (found) return found;
  }
  return undefined;
}

const press = (tree: unknown, label: string) => find(tree, (_, props) => props.label === label)?.onClick?.();

describe('nút cài đặt ở các trang dẫn tới trang Cấu hình hệ thống', () => {
  afterEach(() => {
    host.active = false;
    host.reset();
    guide.overview = null;
    confirm.mockReset();
  });

  it('màn Nhà sáng tạo: chỉ có nút khi có payment.manage', () => {
    expect(render(<AdminCreators />, map(WITH_PAYMENT))).toContain(CREATOR_BUTTON);
    expect(render(<AdminCreators />, map(WITHOUT_PAYMENT))).not.toContain(CREATOR_BUTTON);
  });

  it('màn Hướng dẫn sáng tác: chỉ Administrator có payment.manage mới có nút', () => {
    const show = (role: StaffRole, access: ReturnType<typeof map>) => render(<AuthoringGuideManagement role={role} />, access);
    expect(show('Administrator', map(WITH_PAYMENT))).toContain(STORY_AI_BUTTON);
    expect(show('Administrator', map(WITHOUT_PAYMENT))).not.toContain(STORY_AI_BUTTON);
    expect(show('Moderator', map(WITH_PAYMENT))).not.toContain(STORY_AI_BUTTON);
  });

  it.each([
    ['Cài đặt nhà sáng tạo', 'author-income', (go: GoTo) => AdminCreators({ go })],
    ['Cài đặt gói', 'free-benefits', (go: GoTo) => AdminPlans({ go })],
    ['Cài đặt tạo truyện AI', 'regeneration', (go: GoTo) => AuthoringGuideManagement({ go, role: 'Administrator' })],
  ])('nút %s dẫn tới nhóm %s', async (label, group, view) => {
    const go = vi.fn();
    host.active = true;
    host.access = map(WITH_PAYMENT);
    host.begin();
    press(view(go), label);
    // Màn Hướng dẫn sáng tác hỏi bỏ bản nháp trước nên gọi `go` trễ vài nhịp.
    await vi.waitFor(() => expect(go).toHaveBeenCalledWith('system-settings', null, { group }));
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each([[false, 0], [true, 1]])('hướng dẫn đang sửa dở, đồng ý bỏ = %s thì rời trang %i lần', async (accept, times) => {
    const go = vi.fn();
    guide.overview = { locale: 'vi', audienceRole: 'Parent', revisionToken: 't', published: null, draft: { version: { catalogVersion: '2' }, items: [] } };
    host.active = true;
    host.access = map(WITH_PAYMENT);
    const view = () => { host.begin(); return AuthoringGuideManagement({ go, role: 'Administrator' }); };
    (find(view(), (type) => type === GuideList)?.onAdd as (key: string) => void)('Idea');
    await vi.waitFor(() => expect(find(view(), (type) => type === GuideItemEditor)).toBeDefined());
    (find(view(), (type) => type === GuideItemEditor)?.onDirty as () => void)();
    confirm.mockResolvedValue(accept);
    press(view(), 'Cài đặt tạo truyện AI');
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledTimes(times);
  });
});
