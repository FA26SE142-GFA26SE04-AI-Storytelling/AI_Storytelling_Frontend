import { describe, expect, it } from 'vitest';
import { roadmapCopyResult, roadmapWarningText } from '@/app/services/roadmapAdapters';

describe('cảnh báo khi thêm lộ trình mẫu', () => {
  // Các mã RoadmapLibraryService.Copy của Backend gửi về.
  it.each(['target_age_mismatch', 'reading_level_outside_range'])('dịch mã %s sang câu tiếng Việt', (code) => {
    expect(roadmapWarningText(code)).not.toBe(code);
    expect(roadmapWarningText(code)).toMatch(/của bé/);
  });

  it('giữ nguyên cảnh báo đã là câu tiếng Việt', () => {
    expect(roadmapWarningText('Truyện dành cho nhóm 6-8 tuổi.')).toBe('Truyện dành cho nhóm 6-8 tuổi.');
  });

  it('kết quả chép bộ không để lộ mã cảnh báo', () => {
    const result = roadmapCopyResult({
      roadmapId: 14, roadmapName: 'Bộ 10 tuổi',
      children: [{ childProfileId: 2, outcome: 'Copied', skipCode: null, message: null, steps: [], warnings: ['target_age_mismatch'] }],
    }, []);
    expect(result.warnings?.[0].text).not.toContain('target_age_mismatch');
  });
});
