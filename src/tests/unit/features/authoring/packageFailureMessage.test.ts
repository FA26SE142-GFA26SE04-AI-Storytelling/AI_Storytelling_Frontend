import { describe, expect, it } from 'vitest';
import { packageFailureMessage } from '@/app/features/authoring/packageAssessment';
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
});
