import { describe, expect, it } from 'vitest';
import { findOverlappingReport } from '@/app/features/staff/AdminSavedReportsTab';

const report = (id: number, periodStart: string, periodEnd: string) => ({ id, periodStart, periodEnd });

describe('findOverlappingReport', () => {
  const items = [
    report(2, '2026-11-01T00:00:00', '2026-11-30T00:00:00'),
    report(1, '2026-10-01T00:00:00', '2026-10-31T00:00:00'),
  ];

  it('returns the report covering the same month', () => {
    expect(findOverlappingReport(items, '2026-11-01', '2026-11-30')?.id).toBe(2);
  });

  it('returns a report that only partly overlaps, including touching on a single day', () => {
    expect(findOverlappingReport(items, '2026-10-15', '2026-11-05')?.id).toBe(2);
    expect(findOverlappingReport(items, '2026-11-30', '2026-12-31')?.id).toBe(2);
    expect(findOverlappingReport(items, '2026-09-01', '2026-10-01')?.id).toBe(1);
  });

  it('returns null when the period does not touch any report', () => {
    expect(findOverlappingReport(items, '2026-12-01', '2026-12-31')).toBeNull();
    expect(findOverlappingReport(items, '2026-09-01', '2026-09-30')).toBeNull();
    expect(findOverlappingReport([], '2026-11-01', '2026-11-30')).toBeNull();
  });
});
