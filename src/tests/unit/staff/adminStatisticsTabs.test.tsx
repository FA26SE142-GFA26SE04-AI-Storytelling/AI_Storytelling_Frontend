import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatMetric } from '@/app/features/staff/admin-statistics/statLabels';

describe('AdminStatistics tabs', () => {
  it.each([
    ['repeatRate', 1.9, '1,9%'],
    ['approvalRate', 95.5, '95,5%'],
    ['quizAccuracy', 0, '0,0%'],
  ])('formats %s with one decimal', (key, value, formatted) => {
    expect(formatMetric(key, value)).toBe(formatted);
  });

  it('keeps chart metric button labels on one line', () => {
    const css = readFileSync(new URL('../../../app/styles/features/staff/admin-statistics/AdminStatistics.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.admin-stats-section\s+\.seg\s*\{[^}]*white-space:\s*nowrap/);
  });
});

it('keeps the statistics tabs in one scrollable row on narrow screens', () => {
  const css = readFileSync(new URL('../../../app/styles/features/staff/admin-statistics/AdminStatistics.css', import.meta.url), 'utf8');
  const mobile = css.split('@media (width < 768px)')[1]?.split('@media')[0] ?? '';
  expect(mobile).toMatch(/\.admin-stats-page \.stat-tabs\s*\{[^}]*flex-wrap:\s*nowrap[^}]*overflow-x:\s*auto/);
  expect(mobile).toMatch(/\.admin-stats-page \.stat-tab\s*\{[^}]*flex-shrink:\s*0/);
});
