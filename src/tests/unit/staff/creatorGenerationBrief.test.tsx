import { Children, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CreatorBrief from '@/app/features/staff/CreatorBrief';
import CreatorGeneration from '@/app/features/staff/CreatorGeneration';
import StudioControls from '@/app/features/studio/StudioControls';
import OutlinePanel from '@/app/features/studio/OutlinePanel';

/** Chạy component như một hàm: giữ state và ref giữa các lần render, chạy effect khi deps đổi. */
const host = vi.hoisted(() => {
  const state: unknown[] = [];
  const refs: { current: unknown }[] = [];
  const deps: (unknown[] | undefined)[] = [];
  const cleanups: (void | (() => void))[] = [];
  let s = 0; let r = 0; let e = 0;
  return {
    context: vi.fn(),
    capacity: { current: null as null | { canStartNewStory: boolean; activeCount: number; limit: number; activeStories: [] } },
    /** Truyện đang mở; để trống là form ý tưởng. */
    flow: { current: {} as Record<string, unknown> },
    begin() { s = 0; r = 0; e = 0; },
    reset() { state.length = 0; refs.length = 0; deps.length = 0; cleanups.length = 0; },
    useState<T>(initial: T | (() => T)) {
      const i = s++;
      if (i === state.length) state.push(typeof initial === 'function' ? (initial as () => T)() : initial);
      return [state[i] as T, (v: T | ((old: T) => T)) => { state[i] = typeof v === 'function' ? (v as (old: T) => T)(state[i] as T) : v; }] as const;
    },
    useRef<T>(initial: T) {
      const i = r++;
      if (i === refs.length) refs.push({ current: initial });
      return refs[i] as { current: T };
    },
    useEffect(effect: () => void | (() => void), next?: unknown[]) {
      const i = e++;
      const old = deps[i];
      if (old && next && old.every((v, k) => Object.is(v, next[k]))) return;
      cleanups[i]?.();
      deps[i] = next;
      cleanups[i] = effect();
    },
  };
});

vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: host.useState, useEffect: host.useEffect, useRef: host.useRef, useCallback: (f: unknown) => f,
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorInputService: { context: host.context }, creatorPublicationService: {} }));
vi.mock('@/app/features/story-workflow/useCreatorGeneration', () => ({
  useCreatorGeneration: () => ({ id: null, stage: 'brief', busy: false, concurrencyLimitReached: false, failure: null, snapshot: null, input: null, message: '', error: '', timedOut: false, refresh: vi.fn(), submit: vi.fn(), command: vi.fn(), ...host.flow.current }),
}));
vi.mock('@/app/features/story-workflow/useAiGenerationCapacity', () => ({
  useAiGenerationCapacity: () => ({ capacity: host.capacity.current, loading: false, error: null, refresh: vi.fn() }),
}));
vi.mock('@/app/features/story-workflow/useStoryProgressPolling', () => ({ useStoryProgressPolling: () => ({ data: null, refresh: vi.fn() }) }));
vi.mock('@/app/features/studio/useSteppedProgress', () => ({ useSteppedProgress: (p: unknown) => p }));

type AnyProps = { children?: ReactNode };
type RunProps = { seed: Record<string, unknown> | null; onReset: (seed: Record<string, unknown> | null) => void };
type Run = (props: RunProps) => ReactNode;

function findElement(tree: ReactNode, type: unknown): ReactElement | undefined {
  for (const child of Children.toArray(tree)) {
    if (!isValidElement<AnyProps>(child)) continue;
    if (child.type === type) return child;
    const inner = findElement(child.props.children, type);
    if (inner) return inner;
  }
}
const find = <P,>(tree: ReactNode, type: unknown) => findElement(tree, type)?.props as P | undefined;

function mount(seed: RunProps['seed'] = null) {
  host.reset(); host.begin();
  const outer = CreatorGeneration({ onBack: vi.fn() } as never) as ReactElement<RunProps>;
  const Component = outer.type as unknown as Run;
  const onReset = vi.fn();
  const props = { ...outer.props, seed, onReset };
  host.reset();
  const render = () => { host.begin(); return Component(props); };
  const settle = async () => { render(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); render(); };
  const brief = () => find<ComponentProps<typeof CreatorBrief>>(render(), CreatorBrief)!;
  const controls = () => find<ComponentProps<typeof StudioControls>>(render(), StudioControls)!;
  return { settle, brief, controls, onReset, outline: () => findElement(render(), OutlinePanel) };
}

const loaded = (ageBand: string, readingLevel: number) => ({
  success: true, message: '',
  data: {
    ageBand, readingLevel, availableOutputModes: ['learning'], availableVocabularyLevels: ['level_1', 'level_2', 'level_3', 'level_4', 'level_5'],
    maximumLength: 1800, recommendedTargetLength: readingLevel >= 4 || ageBand === '9-10' ? 1500 : 900,
  },
});

beforeEach(() => {
  host.capacity.current = null;
  host.flow.current = {};
  host.context.mockReset().mockImplementation(async (ageBand: string, level: number) => loaded(ageBand, level));
});

describe('Form Viết bằng AI của Creator', () => {
  it('dàn ý có bản mới thì khung dàn ý không bị dựng lại, để còn câu lỗi và lời dặn', async () => {
    const show = (id: number, versionNo: number) => {
      host.flow.current = { id: 5, stage: 'outline', applyOutlineProgress: vi.fn(), snapshot: { outline: { currentVersion: { id, versionNo } } } };
    };
    show(10, 4);
    const page = mount();
    await page.settle();
    const before = page.outline()!;
    show(11, 5);
    const after = page.outline()!;
    expect((after.props as ComponentProps<typeof OutlinePanel>).version?.versionNo).toBe(5);
    expect(after.key).toBe(before.key);
  });

  it('tuổi, mức đọc và từ vựng mặc định khớp nhau; đổi tuổi thì cả hai đổi theo', async () => {
    const page = mount();
    await page.settle();
    expect(page.brief()).toMatchObject({ age: 6, readingLevel: 1, values: { vocabularyLevel: 'level_1' } });

    page.brief().onAge(10);
    await page.settle();
    expect(page.brief()).toMatchObject({ age: 10, ageBand: '9-10', readingLevel: 5, values: { vocabularyLevel: 'level_5', targetLength: 1500 } });

    // Creator vẫn chọn lại được mức đọc khác mà tuổi giữ nguyên.
    page.brief().onAudience('9-10', 3);
    await page.settle();
    expect(page.brief()).toMatchObject({ age: 10, readingLevel: 3, values: { vocabularyLevel: 'level_3' } });
  });

  it('quay lại sửa ý tưởng giữ tuổi, mức đọc, độ dài và từ vựng đã chọn', async () => {
    const first = mount();
    await first.settle();
    first.brief().onAge(9);
    await first.settle();
    first.brief().onAudience('9-10', 3);
    await first.settle();
    first.brief().onChange({ topic: 'Bé Na nhận lỗi', targetLength: 1230, vocabularyLevel: 'level_2' });
    first.controls().onEditIdea();
    const seed = first.onReset.mock.calls[0][0];

    const again = mount(seed);
    await again.settle();
    expect(again.brief()).toMatchObject({
      age: 9, ageBand: '9-10', readingLevel: 3,
      values: { topic: 'Bé Na nhận lỗi', targetLength: 1230, vocabularyLevel: 'level_2' },
    });

    // Đổi tuổi sau đó thì dùng giá trị khớp tuổi mới, không giữ lựa chọn cũ.
    again.brief().onAge(7);
    await again.settle();
    expect(again.brief()).toMatchObject({ age: 7, readingLevel: 2, values: { targetLength: 900, vocabularyLevel: 'level_2' } });
  });

  it('tải cấu hình lỗi: có cách thử lại, tải được thì hết lỗi', async () => {
    host.context.mockResolvedValueOnce({ success: false, message: 'Không tải được bối cảnh sáng tác.', data: null });
    const page = mount();
    await page.settle();
    expect(page.brief().contextError).toBe('Không tải được bối cảnh sáng tác.');

    page.brief().onRetryContext?.();
    await page.settle();
    expect(host.context).toHaveBeenCalledTimes(2);
    expect(page.brief().contextError).toBe('');
    expect(page.brief().context).not.toBeNull();
  });

  it('báo cho form biết khi đã đủ số truyện đang tạo', async () => {
    const page = mount();
    await page.settle();
    expect(page.brief().atLimit).toBe(false);
    host.capacity.current = { canStartNewStory: false, activeCount: 2, limit: 2, activeStories: [] };
    expect(page.brief().atLimit).toBe(true);
  });
});
