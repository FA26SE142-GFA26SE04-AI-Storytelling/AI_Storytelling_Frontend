import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
import ConfirmHost from '@/app/components/ConfirmHost';
import { confirmDialog } from '@/app/lib/confirm';

type Key = { key: string; defaultPrevented: boolean; preventDefault: () => void; stopPropagation: () => void; stopImmediatePropagation: () => void };
type Entry = { node: 'window' | 'document'; capture: boolean; fn: (e: Key) => void };
let entries: Entry[] = [];
const target = (node: Entry['node']) => ({
  addEventListener: (_: string, fn: Entry['fn'], capture?: boolean) => { entries.push({ node, fn, capture: !!capture }); },
  removeEventListener: (_: string, fn: Entry['fn'], capture?: boolean) => { entries = entries.filter((e) => !(e.node === node && e.fn === fn && e.capture === !!capture)); },
});

/** Một lần bấm Escape đi qua cây sự kiện như trình duyệt: listener thêm giữa chừng vẫn chạy ở các chặng sau. */
const pressEscape = () => {
  let stopped = false;
  const stop = () => { stopped = true; };
  const e: Key = { key: 'Escape', defaultPrevented: false, preventDefault() { e.defaultPrevented = true; }, stopPropagation: stop, stopImmediatePropagation: stop };
  for (const [node, capture] of [['window', true], ['document', true], ['document', false], ['window', false]] as const) {
    if (stopped) return;
    entries.filter((l) => l.node === node && l.capture === capture).forEach((l) => l.fn(e));
  }
};

let host: ReturnType<typeof createHost>;
beforeEach(() => {
  entries = [];
  vi.stubGlobal('window', target('window'));
  vi.stubGlobal('document', target('document'));
  host = createHost(() => <ConfirmHost />);
});
afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

it('Escape ở hộp thoại bên dưới mở câu hỏi; Escape lần nữa chỉ đóng câu hỏi', async () => {
  const answers: boolean[] = [];
  let closes = 0;
  // Hộp thoại nhập liệu (Dialog) nghe Escape ở document và hỏi trước khi đóng.
  document.addEventListener('keydown', () => {
    closes++;
    void confirmDialog('Bỏ bản nháp chưa tạo? Thông tin sẽ mất.').then((ok) => answers.push(ok));
    host.render(); // React dựng hộp hỏi ngay, trước khi phím nổi lên window.
  });

  pressEscape();
  await host.settle();
  expect(host.text()).toContain('Bỏ bản nháp chưa tạo?');
  expect(answers).toEqual([]);

  pressEscape();
  await host.settle();
  expect(host.text()).not.toContain('Bỏ bản nháp chưa tạo?');
  expect(answers).toEqual([false]);
  expect(closes).toBe(1);
});
