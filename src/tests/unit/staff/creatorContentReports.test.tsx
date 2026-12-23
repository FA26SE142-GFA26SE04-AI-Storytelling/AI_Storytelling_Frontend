import { Children, isValidElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreatorContentReports } from '@/app/features/staff/CreatorContentReports';
import type { CreatorContentReportDto } from '@/app/types/backendContracts';

/** Chạy component như một hàm: giữ state giữa các lần render và chạy effect khi deps đổi. */
const host = vi.hoisted(() => {
  const state: unknown[] = [];
  const deps: (unknown[] | undefined)[] = [];
  let cursor = 0;
  let effectCursor = 0;
  return {
    contentReports: vi.fn(),
    begin() { cursor = 0; effectCursor = 0; },
    reset() { state.length = 0; deps.length = 0; },
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      if (index === state.length) state.push(typeof initial === 'function' ? (initial as () => T)() : initial);
      return [state[index] as T, (value: T) => { state[index] = value; }] as const;
    },
    useEffect(effect: () => void, next?: unknown[]) {
      const index = effectCursor++;
      const previous = deps[index];
      if (previous && next && previous.every((value, i) => Object.is(value, next[i]))) return;
      deps[index] = next;
      effect();
    },
  };
});

const stableLoad = vi.hoisted(() => ({ callback: undefined as unknown }));

vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: host.useState,
  useEffect: host.useEffect,
  useMemo: (factory: () => unknown) => factory(),
  useCallback: (callback: unknown) => (stableLoad.callback ??= callback),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 7 } }) }));
vi.mock('@/app/lib/motion', () => ({ useRiseIn: () => ({ current: null }) }));
vi.mock('@/app/services/creatorPublicationService', () => ({
  creatorPublicationService: { contentReports: host.contentReports, status: vi.fn() },
}));
vi.mock('@/app/services/creatorService', () => ({
  creatorService: { list: vi.fn().mockResolvedValue({ ok: false, data: null }) },
}));

type Props = { children?: ReactNode; className?: string; role?: string; onClick?: () => void; 'data-inline-notice'?: boolean };

function find(tree: ReactNode, match: (type: unknown, props: Props) => boolean): Props | undefined {
  for (const child of Children.toArray(tree)) {
    if (!isValidElement<Props>(child)) continue;
    if (match(child.type, child.props)) return child.props;
    const result = find(child.props.children, match);
    if (result) return result;
  }
}

function text(tree: ReactNode): string {
  return Children.toArray(tree).map((child) =>
    isValidElement<Props>(child) ? text(child.props.children) : String(child)).join('');
}

const message = 'Không tải được báo cáo nội dung.';
const failure = { success: false, message, data: null };
const report: CreatorContentReportDto = {
  reportId: 12, storyId: 42, storyTitle: 'Chiếc giỏ tôm', versionId: 34, versionNo: 1, reason: 'SafetyConcern',
  isInternalReview: false, state: 'UnderReview', reportedAt: '2026-12-12T08:39:28Z', decidedAt: null, decisionReason: null,
  violatedParts: [], archivedReason: null, storyLocked: false,
};

const render = () => {
  host.begin();
  return CreatorContentReports({ go: vi.fn() });
};
const settle = async () => {
  await new Promise<void>((resolve) => setImmediate(resolve));
  return render();
};
const button = (tree: ReactNode, label: string) =>
  find(tree, (type, props) => type === 'button' && text(props.children) === label);
const alert = (tree: ReactNode) => find(tree, (_, props) => props.role === 'alert');
const card = (tree: ReactNode) => find(tree, (_, props) => !!props.className?.includes('creator-report-card '))
  ?? find(tree, (_, props) => props.className === 'bk creator-report-card');

describe('creator content reports load errors', () => {
  beforeEach(() => {
    host.reset();
    host.contentReports.mockReset();
    stableLoad.callback = undefined;
    vi.stubGlobal('window', { location: { search: '' } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('says there are no reports only after a successful load', async () => {
    host.contentReports.mockResolvedValue({ success: true, data: [] });
    render();
    const tree = await settle();
    expect(text(tree)).toContain('Truyện của bạn chưa bị báo cáo lần nào.');
    expect(alert(tree)).toBeUndefined();
  });

  it('offers a retry instead of claiming there are no reports when the first load fails', async () => {
    host.contentReports.mockResolvedValue(failure);
    render();
    const failed = await settle();
    expect(text(failed)).not.toContain('Chưa có báo cáo nào');
    expect(text(alert(failed)?.children)).toContain(message);
    // Không có thuộc tính này thì ToastHost chuyển thông báo thành toast và ẩn nó khỏi trang.
    expect(alert(failed)?.['data-inline-notice']).toBe(true);

    host.contentReports.mockResolvedValue({ success: true, data: [report] });
    button(failed, 'Thử lại')?.onClick?.();
    const recovered = await settle();
    expect(alert(recovered)).toBeUndefined();
    expect(card(recovered)).toBeDefined();
  });

  it('keeps the loaded reports when a reload fails', async () => {
    host.contentReports.mockResolvedValue({ success: true, data: [report] });
    render();
    const loaded = await settle();
    expect(card(loaded)).toBeDefined();

    host.contentReports.mockResolvedValue(failure);
    button(loaded, 'Tải lại')?.onClick?.();
    const failed = await settle();
    expect(card(failed)).toBeDefined();
    expect(text(alert(failed)?.children)).toContain('Danh sách bên dưới có thể chưa phải mới nhất.');
    expect(button(failed, 'Thử lại')).toBeDefined();
  });
});
