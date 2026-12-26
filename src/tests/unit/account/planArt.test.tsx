import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PlanArt from '@/app/features/account/PlanArt';

const draw = (kind: Parameters<typeof PlanArt>[0]['kind']) => renderToStaticMarkup(<PlanArt kind={kind} />);
const frogs = (html: string) => html.split('frog-body').length - 1;

describe('PlanArt', () => {
  it('mỗi loại một hình khác nhau và ẩn với trình đọc màn hình', () => {
    const all = (['create', 'family', 'read', 'add-ai', 'add-reads', 'add-submits', 'add-other'] as const).map(draw);
    expect(new Set(all).size).toBe(7);
    for (const html of all) expect(html).toMatch(/^<svg[^>]*aria-hidden="true"/);
  });

  it('gói tháng dùng linh vật có sẵn, gói gia đình có ba ếch', () => {
    expect(['create', 'read', 'family'].map((kind) => frogs(draw(kind as 'create')))).toEqual([1, 1, 3]);
  });
});
