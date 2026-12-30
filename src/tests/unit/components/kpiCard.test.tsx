import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import KpiCard, { changeState } from '@/app/components/stats/KpiCard';
import { money } from '@/app/components/stats/statFormat';

const props = {
  label: 'Doanh thu',
  metric: { value: 128000, previous: 100000, changePercent: 28 },
  format: money,
  previousLabel: '30 ngày trước đó',
};

describe('changeState', () => {
  it.each([
    [128, 100, 28, 'up', '28,0 %'],
    [80, 100, -20, 'down', '20,0 %'],
    [100, 100, 0, 'flat', '0,0 %'],
    [5, 0, null, 'new', 'Mới'],
    [0, 0, null, 'none', '—'],
    [100, null, null, 'none', '—'],
  ])('formats %s compared with %s (%s)', (value, previous, changePercent, kind, text) => {
    expect(changeState({ value, previous, changePercent })).toEqual({ kind, text });
  });
});

it.each([
  [54.5, 27, 101.9, 'up', '27,5 điểm'],
  [40, 50, -20, 'down', '10,0 điểm'],
  [50, 50, 0, 'flat', '0,0 điểm'],
  [50.04, 50, 0.1, 'flat', '0,0 điểm'],
  [40, 0, null, 'new', 'Mới'],
  [40, null, null, 'none', '—'],
])('tỉ lệ %s so với %s hiện điểm phần trăm', (value, previous, changePercent, kind, text) => {
  expect(changeState({ value, previous, changePercent }, true)).toEqual({ kind, text });
});

it('đọc mức thay đổi của tỉ lệ theo điểm phần trăm', () => {
  const html = renderToStaticMarkup(<KpiCard {...props} points metric={{ value: 54.5, previous: 27, changePercent: 101.9 }} />);
  expect(html).toContain('tăng 27,5 điểm phần trăm so với');
});

describe('KpiCard', () => {
  it.each([
    [28, '▲', 'is-good', 'is-bad'],
    [-28, '▼', 'is-bad', 'is-good'],
  ])('inverts the color of %s without changing the arrow', (changePercent, arrow, normal, inverted) => {
    const metric = { ...props.metric, changePercent };
    const html = renderToStaticMarkup(<KpiCard {...props} metric={metric} />);
    const invertedHtml = renderToStaticMarkup(<KpiCard {...props} metric={metric} invert />);
    expect(html).toContain(normal);
    expect(invertedHtml).toContain(inverted);
    expect(html).toContain(arrow);
    expect(invertedHtml).toContain(arrow);
  });

  it('renders the hero variant and announces the comparison period', () => {
    const html = renderToStaticMarkup(<KpiCard {...props} hero />);
    expect(html).toContain('kpi-card--hero');
    expect(html).toContain('aria-label="Doanh thu 128.000 đồng, tăng 28,0% so với 30 ngày trước đó"');
    expect(html).toContain('so với 30 ngày trước đó');
  });

  it.each([{ series: undefined }, { series: [] }, { series: [4] }])(
    'reserves the sparkline slot for $series',
    ({ series }) => {
      const html = renderToStaticMarkup(<KpiCard {...props} series={series} />);
      const withTrend = renderToStaticMarkup(<KpiCard {...props} series={[4, 5]} />);
      expect(html).toContain('class="kpi-card-trend"');
      expect(withTrend).toContain('class="kpi-card-trend"');
      expect(html).not.toContain('<svg');
      expect(withTrend).toContain('<svg');
    },
  );
});

it('keeps KPI values on one line and hides sparklines on small screens', () => {
  const css = readFileSync(new URL('../../../app/styles/components/stats/KpiCard.css', import.meta.url), 'utf8');
  const mobile = css.split('@media (width < 480px)')[1] ?? '';
  expect(mobile).toMatch(/\.kpi-card-value\s*\{[^}]*white-space:\s*nowrap[^}]*font-size:\s*var\(--fs-xl\)/);
  expect(mobile).toMatch(/\.kpi-card-trend\s*\{[^}]*display:\s*none/);
});

it('hides the change pill and comparison when showChange is false', () => {
  const html = renderToStaticMarkup(<KpiCard {...props} showChange={false} />);
  expect(html).not.toContain('kpi-card-change');
  expect(html).not.toContain('so với');
  expect(html).toContain('aria-label="Doanh thu 128.000 đồng"');
});

it('"Mới" của chỉ số càng tăng càng xấu hiện màu xấu', () => {
  const metric = { value: 1, previous: 0, changePercent: null };
  expect(renderToStaticMarkup(<KpiCard {...props} metric={metric} invert />)).toContain('kpi-card-change--new is-bad');
  expect(renderToStaticMarkup(<KpiCard {...props} metric={metric} />)).not.toContain('is-bad');
  const css = readFileSync(new URL('../../../app/styles/components/stats/KpiCard.css', import.meta.url), 'utf8');
  expect(css).toMatch(/\.kpi-card-change--new\.is-bad\s*\{[^}]*color:\s*var\(--danger\)/);
});

it('tỉ lệ có kỳ trước đúng là 0% thì hiện mức tăng theo điểm, không hiện "Mới"', () => {
  const metric = { value: 75, previous: 0, changePercent: null };
  expect(renderToStaticMarkup(<KpiCard {...props} points realZero metric={metric} />)).toContain('75,0 điểm');
  expect(renderToStaticMarkup(<KpiCard {...props} points metric={metric} />)).toContain('Mới');
});

it('chưa có dữ liệu để tính thì hiện gạch ngang, không hiện 0 và không so sánh', () => {
  const html = renderToStaticMarkup(<KpiCard {...props} noData unit="giờ" series={[0, 0]} metric={{ value: 0, previous: 50, changePercent: -100 }} />);
  expect(html).toContain('aria-label="Doanh thu chưa có dữ liệu"');
  expect(html).toContain('<span aria-hidden="true">—</span>');
  expect(html).not.toMatch(/0 đ|giờ|kpi-card-change|so với|kpi-sparkline/);
});
