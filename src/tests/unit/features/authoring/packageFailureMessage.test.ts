import { describe, expect, it } from 'vitest';
import { packageFailureMessage, warningReasonVi } from '@/app/features/authoring/packageAssessment';
import type { ParentPackage } from '@/app/services/parentPackageService';

const failed = (lastErrorCode: string | null) => ({ lastErrorCode }) as ParentPackage;

describe('packageFailureMessage', () => {
  it('explains exhausted image retries without exposing the provider code', () => {
    const message = packageFailureMessage(failed('ILLUSTRATION_RETRY_EXHAUSTED'));
    expect(message).toContain('tranh');
    expect(message).toContain('Thử lại');
    expect(message).not.toContain('ILLUSTRATION_RETRY_EXHAUSTED');
  });

  it('keeps unknown codes out of the parent-facing message', () => {
    expect(packageFailureMessage(failed('UNEXPECTED_INTERNAL_CODE'))).not.toContain('UNEXPECTED_INTERNAL_CODE');
  });

  it.each(['GRAY_ZONE_SERVICE_FAILED', 'MODERATION_UNAVAILABLE', 'CONTENT_SAFETY_SCORE_INVALID', 'FAMILY_PACKAGE_ASSESSMENT_UNAVAILABLE'])(
    'says the safety check did not run instead of blaming learning content (%s)', (code) => {
      const message = packageFailureMessage(failed(code));
      expect(message).toContain('kiểm tra an toàn');
      expect(message).toContain('Thử lại');
      expect(message).not.toContain('học liệu');
      expect(message).not.toContain(code);
    });
});

describe('warningReasonVi', () => {
  const warning = (source: string, code: string, reason: string) => warningReasonVi({ source, code, reason, evidence: [], occurredAtUtc: '' });

  it.each(['CONTENT_SAFETY_LOW_RISK', 'CONTENT_SAFETY_MODERATE_RISK'])('shows the finding when the AI answered (%s)', (code) => {
    const text = warning('ContentSafety', code, 'AI thấy truyện có chi tiết cần lưu ý ở mức thấp: Sợ hãi.');
    expect(text).toContain('Sợ hãi');
    expect(text).not.toContain('không khả dụng');
  });

  it('tells the parent to edit the story when it is blocked', () => {
    const text = warning('GrayZone', 'MODERATION_HARD_BLOCK', 'Có cảnh bạo lực');
    expect(text).toContain('Có cảnh bạo lực');
    expect(text).toContain('sửa');
    expect(text).not.toContain('không khả dụng');
  });
});
