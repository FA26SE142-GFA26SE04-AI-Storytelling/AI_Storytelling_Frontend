import type { ReactElement, ReactNode } from 'react';

/**
 * Chạy state/effect của component trong Node (repo không cài jsdom). Dùng cùng `vi.mock('react', …)` với `hooks`.
 * Component con cũng được dựng; trạng thái giữ theo vị trí trong cây, component rời cây thì chạy cleanup.
 */
type Slot = { value?: unknown; set?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
type Element = ReactElement<Record<string, unknown> & { children?: ReactNode }>;

const instances = new Map<string, Slot[]>();
let slots: Slot[] = [];
let cursor = 0;
let effects: (() => void)[] = [];
let dirty = false;

const changed = (a?: readonly unknown[], b?: readonly unknown[]) => !a || !b || b.some((value, i) => !Object.is(value, a[i]));

export const hooks = {
  useState<T>(initial: T | (() => T)) {
    const own = slots, index = cursor++;
    own[index] ??= { value: typeof initial === 'function' ? (initial as () => T)() : initial };
    // Hàm đặt state giữ nguyên tham chiếu qua các lần dựng, như React.
    const set = (own[index].set ??= (next: T | ((current: T) => T)) => {
      const value = typeof next === 'function' ? (next as (current: T) => T)(own[index].value as T) : next;
      if (!Object.is(value, own[index].value)) { own[index].value = value; dirty = true; }
    }) as (next: T | ((current: T) => T)) => void;
    return [own[index].value as T, set] as const;
  },
  useRef<T>(initial: T) {
    const slot = (slots[cursor++] ??= { value: { current: initial } });
    return slot.value as { current: T };
  },
  useCallback<T>(fn: T, deps: readonly unknown[]) {
    const index = cursor++;
    if (changed(slots[index]?.deps, deps)) slots[index] = { value: fn, deps };
    return slots[index].value as T;
  },
  useMemo<T>(make: () => T, deps: readonly unknown[]) {
    const index = cursor++;
    if (changed(slots[index]?.deps, deps)) slots[index] = { value: make(), deps };
    return slots[index].value as T;
  },
  useEffect(effect: () => void | (() => void), deps?: readonly unknown[]) {
    const own = slots, index = cursor++;
    const previous = own[index];
    if (!changed(previous?.deps, deps)) return;
    own[index] = { deps, cleanup: previous?.cleanup };
    effects.push(() => { own[index].cleanup?.(); own[index].cleanup = effect() || undefined; });
  },
};

export function createHost(root: () => ReactNode) {
  let nodes: Element[] = [];
  const cleanup = (keep: Set<string>) => {
    for (const [path, own] of instances) if (!keep.has(path)) {
      own.forEach((slot) => slot.cleanup?.());
      instances.delete(path);
    }
  };
  const walk = (node: ReactNode, path: string, seen: Set<string>): void => {
    if (Array.isArray(node)) { node.forEach((child, i) => walk(child, `${path}.${i}`, seen)); return; }
    if (!node || typeof node !== 'object' || !('props' in node)) return;
    const element = node as Element;
    const here = `${path}/${String(element.key ?? '')}`;
    if (typeof element.type === 'function') {
      const id = `${here}:${element.type.name}`;
      seen.add(id);
      const own = instances.get(id) ?? [];
      instances.set(id, own);
      slots = own; cursor = 0;
      walk((element.type as (props: unknown) => ReactNode)(element.props), id, seen);
      return;
    }
    nodes.push(element);
    walk(element.props.children, here, seen);
  };
  const render = () => {
    for (let pass = 0; pass < 20; pass++) {
      dirty = false; effects = []; nodes = [];
      const seen = new Set<string>();
      walk(root(), '', seen);
      cleanup(seen);
      effects.forEach((effect) => effect());
      if (!dirty) return;
    }
    throw new Error('Component render lặp vô hạn');
  };
  const textOf = (node: ReactNode): string => Array.isArray(node) ? node.map(textOf).join('')
    : typeof node === 'string' || typeof node === 'number' ? String(node)
      : node && typeof node === 'object' && 'props' in node ? textOf((node as Element).props.children) : '';
  render();
  return {
    render,
    /** Mọi thẻ HTML đang hiện, theo thứ tự trong cây. */
    nodes: () => nodes,
    /** Chờ các promise đang dở rồi dựng lại. */
    async settle() { for (let i = 0; i < 10; i++) await Promise.resolve(); render(); },
    /** Chữ nằm trực tiếp trong các thẻ HTML, kể cả chữ do component con hiện ra. */
    text: () => nodes.map((n) => [n.props.children].flat(9).filter((c) => typeof c === 'string' || typeof c === 'number').join('')).join(' '),
    button: (name: string) => nodes.find((n) => n.type === 'button' && (n.props['aria-label'] === name || textOf(n.props.children) === name))
      ?.props as { disabled?: boolean; onClick: () => void } | undefined,
    input: (label: string) => nodes.find((n) => n.type === 'input' && n.props['aria-label'] === label)
      ?.props as { onChange: (e: { target: { value: string } }) => void } | undefined,
    /** Phần tử HTML đầu tiên khớp điều kiện (ô nhiều dòng, ô không có aria-label…). */
    find: (match: (type: unknown, props: Record<string, unknown>) => boolean) => nodes.find((n) => match(n.type, n.props))?.props,
    unmount: () => cleanup(new Set()),
  };
}
