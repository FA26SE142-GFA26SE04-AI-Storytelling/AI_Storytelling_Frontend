import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StoryShelves from '@/app/features/created/StoryShelves';

type PagerProps = { page: number; totalPages: number; hasPrev: boolean; hasNext: boolean; onPage: (page: number) => void };
const pager = vi.hoisted(() => ({ last: null as unknown }));
vi.mock('@/app/components/Pager', async (importOriginal) => {
  const { default: RealPager } = await importOriginal<typeof import('@/app/components/Pager')>();
  return { default: (props: PagerProps) => { pager.last = props; return <RealPager {...props} />; } };
});

const stories = (n: number) => Array.from({ length: n }, (_, i) => ({ key: i + 1 }));
function render(count: number, openId: string | null, page = 1, onPage: (page: number) => void = () => {}) {
  const html = renderToStaticMarkup(
    <StoryShelves
      shelves={[{ id: 'done', title: 'Đã xong', items: stories(count) }]}
      openId={openId} onOpen={() => {}} page={page} onPage={onPage}
      idOf={(s) => s.key} card={(s) => <i key={s.key} className="card">{`#${s.key}.`}</i>}
    />,
  );
  return { html, cards: html.match(/class="card"/g)?.length ?? 0 };
}

beforeEach(() => { pager.last = null; });
afterEach(() => vi.unstubAllGlobals());

describe('StoryShelves', () => {
  it('shows 24 stories per page of the open shelf and keeps the total', () => {
    const first = render(25, 'done');
    expect(first.cards).toBe(24);
    expect(first.html).toContain('25 truyện');
    expect(first.html).toContain('1/2');
    const second = render(25, 'done', 2);
    expect(second.cards).toBe(1);
    expect(second.html).toContain('#25.');
  });

  it('hides the pager when one page is enough and clamps a page that no longer exists', () => {
    expect(render(24, 'done').html).not.toContain('class="pager"');
    expect(render(25, 'done', 5).html).toContain('2/2');
  });

  it('only draws the first 12 stories in a collapsed row but still reports the total', () => {
    const row = render(25, null);
    expect(row.cards).toBe(12);
    expect(row.html).toContain('25 truyện');
    expect(row.html).toContain('Xem tất cả');
    expect(row.html).not.toContain('class="pager"');
  });

  it('moves to the requested page and focuses the shelf', () => {
    const onPage = vi.fn();
    const target = { focus: vi.fn(), scrollIntoView: vi.fn() };
    const getElementById = vi.fn(() => target);
    vi.stubGlobal('document', { getElementById });
    const { html } = render(25, 'done', 1, onPage);
    (pager.last as PagerProps).onPage(2);
    expect(onPage).toHaveBeenCalledWith(2);
    const id = (getElementById.mock.calls as unknown as string[][])[0][0];
    expect(html).toContain(`id="${id}" tabindex="-1"`);
    expect(target.focus).toHaveBeenCalled();
  });
});
