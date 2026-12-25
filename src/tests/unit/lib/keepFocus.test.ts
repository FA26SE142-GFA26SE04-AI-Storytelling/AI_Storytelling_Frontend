import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepFocus } from '@/app/lib/keepFocus';

/** DOM tối thiểu: vài nút, một hộp, và `document` nhớ nút đang được chọn. */
function setup() {
  let onKey: ((event: KeyboardEvent) => void) | undefined;
  const doc = {
    activeElement: null as unknown,
    addEventListener: (_: string, handler: (event: KeyboardEvent) => void) => { onKey = handler; },
    removeEventListener: (_: string, handler: unknown) => { if (onKey === handler) onKey = undefined; },
  };
  const node = (visible = true) => {
    const el = { focus: vi.fn(() => { doc.activeElement = el; }), getClientRects: () => (visible ? [{}] : []) };
    return el as unknown as HTMLElement & { focus: ReturnType<typeof vi.fn> };
  };
  const opener = node(), later = node(), hidden = node(false), pay = node(), behind = node();
  const inside = [later, hidden, pay];
  const box = { querySelectorAll: () => inside, contains: (el: unknown) => inside.includes(el as never) } as unknown as HTMLElement;
  vi.stubGlobal('document', doc);
  opener.focus();
  const press = (key: string, shiftKey = false) => {
    const event = { key, shiftKey, preventDefault: vi.fn() };
    onKey?.(event as unknown as KeyboardEvent);
    return event.preventDefault.mock.calls.length > 0;
  };
  return { doc, opener, later, pay, behind, box, press };
}

describe('keepFocus', () => {
  let page: ReturnType<typeof setup>;
  beforeEach(() => { page = setup(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('mở hộp thì chọn nút chính mà không cuộn trang', () => {
    keepFocus(page.box, page.pay);
    expect(page.pay.focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  });

  it('Tab ở nút cuối về nút đầu, Shift+Tab ở nút đầu về nút cuối', () => {
    keepFocus(page.box, page.pay);
    expect(page.press('Tab')).toBe(true);
    expect(page.doc.activeElement).toBe(page.later);
    expect(page.press('Tab', true)).toBe(true);
    expect(page.doc.activeElement).toBe(page.pay);
  });

  it('không chặn Tab giữa các nút trong hộp và các phím khác', () => {
    keepFocus(page.box, page.pay);
    expect(page.press('Tab', true)).toBe(false);
    expect(page.press('Escape')).toBe(false);
  });

  it('con trỏ đã ra ngoài hộp thì Tab đưa vào lại', () => {
    keepFocus(page.box, page.pay);
    page.behind.focus();
    expect(page.press('Tab')).toBe(true);
    expect(page.doc.activeElement).toBe(page.later);
  });

  it('đóng hộp thì trả con trỏ về nút đã mở và thôi giữ phím', () => {
    const release = keepFocus(page.box, page.pay);
    release();
    expect(page.doc.activeElement).toBe(page.opener);
    page.behind.focus();
    expect(page.press('Tab')).toBe(false);
  });

  it('chuyển sang hộp khác vẫn nhớ nút mở đầu tiên', () => {
    keepFocus(page.box, page.pay)();
    keepFocus(page.box, page.later)();
    expect(page.doc.activeElement).toBe(page.opener);
  });
});
