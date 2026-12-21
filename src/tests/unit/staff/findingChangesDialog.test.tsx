import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import FindingChangesDialog, { pickCompareTargets } from '@/app/features/staff/FindingChangesDialog';

describe('So sánh trước khi gửi lại', () => {
  const findings = [{ storyVersionId: 15 }];
  const versions = [{ id: 16, isCurrent: true }, { id: 15, isCurrent: false }];
  it('dùng phiên bản bị yêu cầu sửa và bản hiện hành', () => {
    expect(pickCompareTargets(findings, versions)).toEqual({ from: 15, to: 16 });
  });
  it('bỏ qua khi chưa có bản khác hoặc chưa có mục lỗi', () => {
    expect(pickCompareTargets(findings, versions.slice(1))).toBeNull();
    expect(pickCompareTargets(findings, [{ id: 15, isCurrent: true }])).toBeNull();
    expect(pickCompareTargets([], versions)).toBeNull();
  });
  it('ban đầu chỉ hiển thị nút mở', () => {
    const html = renderToStaticMarkup(<FindingChangesDialog storyId={13} findings={findings} />);
    expect(html).toContain('Xem thay đổi so với bản bị yêu cầu sửa');
    expect(html).not.toContain('role="dialog"');
  });
});
