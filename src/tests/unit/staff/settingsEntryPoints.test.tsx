import { isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Hai cách dựng: render tĩnh (React thật) để xem nút có hiện theo quyền; và gọi màn như hàm
 * (hook giả trong `host`) để bấm nút rồi đọc prop `open` của hộp cài đặt.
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
    useCallback: pick(actual.useCallback, (fn) => fn),
    useReducer: pick(actual.useReducer, () => [0, () => undefined]),
    useContext: pick(actual.useContext, () => host.access),
  };
});
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/services/adminCreatorService', () => ({
  adminCreatorService: { applications: vi.fn(() => new Promise(() => {})) },
}));
vi.mock('@/app/features/staff/CreatorSettingsDialog', () => ({
  default: ({ open }: { open: boolean }) => <i data-dialog="creator-settings" data-open={String(open)} />,
}));
vi.mock('@/app/features/staff/StoryAiSettingsDialog', () => ({
  default: ({ open }: { open: boolean }) => <i data-dialog="story-ai-settings" data-open={String(open)} />,
}));

const { StaffAccessProvider, toAccessMap } = await import('@/app/features/staff/staffAccess');
const { AdminCreators } = await import('@/app/features/staff/AdminCreators');
const { default: AuthoringGuideManagement } = await import('@/app/features/staff/AuthoringGuideManagement');
const { default: CreatorSettingsDialog } = await import('@/app/features/staff/CreatorSettingsDialog');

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

describe('nút mở hộp cài đặt theo ngữ cảnh', () => {
  afterEach(() => {
    host.active = false;
    host.reset();
  });

  it('có payment.manage thì màn Nhà sáng tạo có nút Cài đặt nhà sáng tạo', () => {
    expect(render(<AdminCreators />, map(WITH_PAYMENT))).toContain(CREATOR_BUTTON);
  });

  it('có payment.manage thì màn Hướng dẫn sáng tác có nút Cài đặt tạo truyện AI', () => {
    expect(render(<AuthoringGuideManagement />, map(WITH_PAYMENT))).toContain(STORY_AI_BUTTON);
  });

  it('không có payment.manage thì không có nút ở cả hai màn (E2)', () => {
    expect(render(<AdminCreators />, map(WITHOUT_PAYMENT))).not.toContain(CREATOR_BUTTON);
    expect(render(<AuthoringGuideManagement />, map(WITHOUT_PAYMENT))).not.toContain(STORY_AI_BUTTON);
  });

  it('bấm nút Cài đặt nhà sáng tạo thì mở hộp', () => {
    host.active = true;
    host.access = map(WITH_PAYMENT);
    host.begin();
    let tree: unknown = AdminCreators();
    expect(find(tree, (type) => type === CreatorSettingsDialog)?.open).toBe(false);
    const button = find(tree, (_, props) => props.label === 'Cài đặt nhà sáng tạo');
    expect(button?.onClick).toBeDefined();
    button?.onClick?.();
    host.begin();
    tree = AdminCreators();
    expect(find(tree, (type) => type === CreatorSettingsDialog)?.open).toBe(true);
  });
});
