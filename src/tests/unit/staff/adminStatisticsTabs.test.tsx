import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AI_OPERATION_LABEL, BUDGET_USAGE_LABEL, formatMetric, SUMMARY_LABEL } from '@/app/features/staff/admin-statistics/statLabels';

describe('AdminStatistics tabs', () => {
  it.each([
    ['repeatRate', 1.9, '1,9%'],
    ['approvalRate', 95.5, '95,5%'],
    ['quizAccuracy', 0, '0,0%'],
  ])('formats %s with one decimal', (key, value, formatted) => {
    expect(formatMetric(key, value)).toBe(formatted);
  });

  it.each([
    ['costToRevenueRate', 0.0009, '0,09%'],
    ['failedTokenShare', 0.472, '47,2%'],
    ['uncostedTokenShare', 0, '0,0%'],
    ['totalCostVnd', 143, '143 đ'],
    ['costPerCompletedStoryVnd', 1200, '1.200 đ'],
    ['costVnd', 1200, '1.200 đ'],
    ['totalTokens', 6250, '6.250'],
  ])('formats AI cost key %s', (key, value, formatted) => {
    expect(formatMetric(key, value)).toBe(formatted);
  });

  it('has labels for every AI cost summary key and breakdown key', () => {
    for (const key of ['totalTokens', 'failedTokenShare', 'totalCostVnd', 'uncostedTokenShare', 'costToRevenueRate',
      'completedStories', 'costPerCompletedStoryVnd', 'medianTokensPerStory', 'p90TokensPerStory', 'budgetExhausted',
      'toppedUp', 'abandonedCharged', 'abandonedRefunded']) {
      expect(SUMMARY_LABEL[key], key).toBeTruthy();
    }
    expect(Object.keys(BUDGET_USAGE_LABEL)).toEqual(['lt10', '10to30', '30to50', '50to100', 'exhausted']);
    expect(Object.keys(AI_OPERATION_LABEL)).toEqual(['outline', 'content', 'vocabulary', 'quiz', 'listening', 'grayZone', 'other']);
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
