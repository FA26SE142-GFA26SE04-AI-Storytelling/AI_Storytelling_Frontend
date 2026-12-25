const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Giữ phím Tab trong hộp đang mở và chọn sẵn `first` (không cuộn trang).
 * Trả về hàm gọi khi đóng hộp: thôi giữ phím và đưa con trỏ về nút đã mở hộp.
 */
export function keepFocus(box: HTMLElement, first: HTMLElement): () => void {
  const opener = document.activeElement as HTMLElement | null;
  first.focus({ preventScroll: true });
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const items = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    if (items.length === 0) return;
    const edge = event.shiftKey ? items[0] : items[items.length - 1];
    if (box.contains(document.activeElement) && document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? items[items.length - 1] : items[0]).focus();
  };
  document.addEventListener('keydown', onKey);
  return () => {
    document.removeEventListener('keydown', onKey);
    opener?.focus?.({ preventScroll: true });
  };
}
