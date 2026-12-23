import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { usePageState } from '@/app/hooks/usePageState';

it('keeps the page while the key is unchanged and returns to page 1 when it changes', () => {
  const seen: string[] = [];
  let step = 0;
  // Đặt state ngay trong lúc render để React dựng lại ngay, không cần DOM.
  function Probe() {
    const key = step >= 2 ? 'b' : 'a';
    const [page, setPage] = usePageState(key);
    seen.push(`${key}${page}`);
    if (step === 0) { step = 1; setPage(3); }
    else if (step === 1) { step = 2; setPage(4); }
    return null;
  }
  renderToStaticMarkup(<Probe />);
  expect(seen).toEqual(['a1', 'a3', 'b1']);
});
