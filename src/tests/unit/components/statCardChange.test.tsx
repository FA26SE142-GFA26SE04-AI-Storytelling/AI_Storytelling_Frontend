import { Wallet } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import StatCard from '@/app/components/stats/StatCard';

describe('StatCard change', () => {
  it('announces zero change without an arrow', () => {
    const html = renderToStaticMarkup(
      <StatCard icon={Wallet} label="Doanh thu" value="5" change={{ changePercent: 0, previous: 5 }} />,
    );

    expect(html).toContain('<span class="stat-change flat" aria-label="Không đổi so với kỳ trước">0,0 %</span>');
    expect(html).not.toMatch(/[▲▼]/);
  });

  it.each([
    [12.5, 80, 'up', '▲', '12,5', 'Tăng 12,5% so với kỳ trước'],
    [-3, 10, 'down', '▼', '3,0', 'Giảm 3,0% so với kỳ trước'],
    [null, 0, 'new', 'mới', 'mới', 'Mới so với kỳ trước'],
  ])('renders change %s from %s', (changePercent, previous, direction, symbol, number, label) => {
    const html = renderToStaticMarkup(
      <StatCard icon={Wallet} label="Doanh thu" value="90" change={{ changePercent, previous }} />,
    );

    expect(html).toContain(`class="stat-change ${direction}"`);
    expect(html).toContain(symbol);
    expect(html).toContain(number);
    expect(html).toContain(`aria-label="${label}"`);
  });

  it('omits change for a snapshot metric', () => {
    const html = renderToStaticMarkup(
      <StatCard icon={Wallet} label="Doanh thu" value="90" change={{ changePercent: null, previous: null }} />,
    );

    expect(html).not.toContain('stat-change');
  });
});
