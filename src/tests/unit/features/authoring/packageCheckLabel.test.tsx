import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PackageAssessmentWarning, PackageCheck, ParentPackage } from '@/app/services/parentPackageService';

vi.mock('@/app/services/parentPackageService', () => ({ parentPackageService: {} }));

import { headline, LearningFolds } from '@/app/features/authoring/FamilyPackages';

const warning = { source: 'GrayZone', code: 'MODERATION_UNAVAILABLE', reason: '', evidence: [] } as unknown as PackageAssessmentWarning;
const makePkg = (warnings: PackageAssessmentWarning[], vocabulary = 'NotStarted') => ({
  packageId: 1, storyId: 10, childProfileId: 1, revision: 1, packageToken: 't', status: 'Review', lastErrorCode: null,
  components: { vocabulary: true, quiz: false, listening: false, images: false, narration: false },
  componentStatus: { check: 'Completed', vocabulary }, vocabularyCount: 0, quizCount: 0, listeningCount: 0,
  check: {
    passed: true, backendPassed: true, errors: [], safetyStatus: 'Passed', warnings,
    grayZoneStatus: warnings.length ? 'Unavailable' : 'Passed', requiresParentAcknowledgement: warnings.length > 0,
  } as unknown as PackageCheck,
}) as unknown as ParentPackage;
const checkRow = (p: ParentPackage) =>
  renderToStaticMarkup(<LearningFolds storyId={10} pkg={p} assessment={<i>chi tiết</i>} />).split('</details>')[0];

describe('Nhãn kiểm tra của gói ở bước Tạo học liệu', () => {
  it('AI chưa kiểm tra được: thẻ báo có cảnh báo, không ghi "Đạt kiểm tra"', () => {
    expect(headline(makePkg([warning]))).toEqual(['wait', 'Có cảnh báo, chờ tạo học liệu']);
  });

  it('không có cảnh báo: giữ nhãn "Đạt kiểm tra"', () => {
    expect(headline(makePkg([]))).toEqual(['wait', 'Đạt kiểm tra, chờ tạo học liệu']);
  });

  it('tạo học liệu xong: vẫn nhắc cần xác nhận cảnh báo', () => {
    expect(headline(makePkg([warning], 'Completed'))).toEqual(['wait', 'Có cảnh báo, cần xác nhận']);
  });

  it('dòng Kiểm tra an toàn có cảnh báo: không có dấu ✓ xanh, mở sẵn chi tiết', () => {
    const row = checkRow(makePkg([warning]));
    expect(row).toContain('có cảnh báo');
    expect(row).toContain('class="st warn"');
    expect(row).toMatch(/<details[^>]* open=""/);
  });

  it('dòng Kiểm tra an toàn đạt: ghi "xong" và thu gọn', () => {
    const row = checkRow(makePkg([]));
    expect(row).toContain('xong');
    expect(row).toContain('class="st ok"');
    expect(row).not.toMatch(/<details[^>]* open=""/);
  });
});
