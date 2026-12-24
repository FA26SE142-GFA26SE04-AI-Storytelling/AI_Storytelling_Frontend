import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup as render } from 'react-dom/server';
import type * as B from '@/app/types/backendContracts';
import FindingMarkChip, { MARK_STATUS_LABEL } from '@/app/features/staff/FindingMarkChip';
import FindingMarksSection, { markTag, marksForArtifact, marksForQuote, marksForScene } from '@/app/features/staff/FindingMarksSection';
import VersionComparison from '@/app/features/staff/VersionComparison';
import FindingVerdictsSection from '@/app/features/staff/FindingVerdictsSection';

const mark: B.FindingChangeMarkDto = {
  findingId: 7, partType: 'scene_text', sceneIndex: 2, quote: 'Mưa rơi', key: null,
  severity: 'Minor', note: 'Sửa cảnh mưa', creatorResponse: 'Fixed', status: 'Unchanged',
  fixedButUnchanged: true, before: 'Mưa rơi', after: 'Mưa rơi', partId: 1,
};
const quiz = { ...mark, findingId: 8, partType: 'quiz', key: 'Vì sao?', quote: null };
const marks = [mark, quiz];

describe('Dấu thay đổi theo mục lỗi', () => {
  it('hiện đủ các nhãn tiếng Việt', () => {
    expect(MARK_STATUS_LABEL).toEqual({ Changed: 'Đã thay đổi', Unchanged: 'Chưa đổi gì', Removed: 'Đã bỏ', NotComparable: 'Không so sánh tự động được', NotPrepared: 'Chưa chuẩn bị ở bản mới' });
  });
  it('nhắc đúng người xem khi đánh dấu Đã sửa', () => {
    expect(render(<FindingMarkChip mark={mark} viewer="creator" />)).toContain('Bạn chọn');
    expect(render(<FindingMarkChip mark={mark} viewer="moderator" />)).toContain('Người sáng tác chọn');
    expect(render(<FindingMarkChip mark={{ ...mark, fixedButUnchanged: false }} viewer="creator" />)).not.toContain('Bạn chọn');
    expect(render(<FindingMarkChip viewer="moderator" />)).toBe('');
  });
  it('ghép đúng cảnh, câu trích và khóa học liệu', () => {
    expect(marksForScene(marks, 2)).toEqual([mark]);
    expect(marksForScene(marks, 0)).toEqual([]);
    expect(marksForQuote(marks, 'Mưa    rơi rồi')).toEqual([mark]);
    expect(marksForArtifact(marks, 'quiz', ' VÌ SAO? ')).toEqual([quiz]);
    expect(marksForArtifact(marks, 'vocabulary', 'Vì sao?')).toEqual([]);
    expect(markTag(marks, quiz)).toBe('Mục lỗi #2');
  });
  it('đánh dấu đúng dòng và vẫn nhắc khi hai bản giống hệt', () => {
    const metrics: B.PublicVersionMetricsDto = { wordCount: 2, sentenceCount: 1, averageSentenceLength: 2, readabilityFkgl: null, readabilityFre: null };
    const data: B.PublicVersionComparisonDto = {
      against: 'saved', baseVersionId: 1, baseVersionNo: 1, currentVersionId: 2, currentVersionNo: 2, isIdentical: false, findingMarks: marks,
      baseMetrics: metrics, currentMetrics: metrics, changedFields: [], textDiff: [{ type: 'modified', before: 'Mưa rơi', after: 'Mưa to' }],
      sceneChanges: [{ sceneIndex: 2, change: 'modified', textChanged: true, imageChanged: false, audioChanged: false }],
      artifactChanges: [{ kind: 'quiz', key: 'Vì sao?', change: 'modified' }],
    };
    const html = render(<VersionComparison data={data} viewer="creator" />);
    expect(html).toContain('aria-label="Mục lỗi và thay đổi tương ứng"');
    expect(html).toContain('Sửa cảnh mưa');
    // Nhãn "Mục lỗi #n" gắn ở câu, cảnh và học liệu tương ứng; hàng trong danh sách chỉ ghi số.
    expect(html.match(/Mục lỗi #1/g)).toHaveLength(2);
    expect(html.match(/Mục lỗi #2/g)).toHaveLength(1);
    const labels = render(<VersionComparison data={{ ...data, changedFields: ['labels'], fieldChanges: [{ type: 'labels', before: 'Tình bạn', after: 'Lòng tốt' }] }} />);
    expect(labels).toContain('Nhãn nội dung');
    expect(render(<VersionComparison data={{ ...data, isIdentical: true }} />)).toContain('Chưa đổi gì');
    expect(render(<VersionComparison data={{ ...data, findingMarks: [] }} />)).not.toContain('Mục lỗi và thay đổi tương ứng');
  });
});

describe('Danh sách mục lỗi gọn', () => {
  const html = (item: B.FindingChangeMarkDto) => render(<FindingMarksSection marks={[item]} viewer="creator" />);
  it('mỗi mục là một hàng: vị trí, ghi chú, trạng thái; không còn khung lồng', () => {
    const row = html({ ...mark, partType: 'scene_image', sceneIndex: 17, note: 'Tạo lại ảnh mới cho đẹp', quote: null, before: null, after: null, status: 'NotPrepared' });
    expect(row).toContain('Cảnh 18 · Tranh của cảnh');
    expect(row).toContain('Tạo lại ảnh mới cho đẹp');
    expect(row).toContain('Chưa chuẩn bị ở bản mới');
    expect(row).not.toContain('st-finding');
  });
  it('chỉ nêu mức độ khi là lỗi An toàn', () => {
    expect(html(mark)).not.toContain('Nhẹ');
    expect(html({ ...mark, severity: 'Safety' })).toContain('An toàn');
  });
  it('chỉ hiện chữ trước và sau khi chỗ đó đã đổi', () => {
    expect(html({ ...mark, before: 'Câu cũ', after: 'Câu cũ' })).not.toContain('Câu cũ');
    const changed = html({ ...mark, status: 'Changed', before: 'Câu cũ', after: 'Câu mới' });
    expect(changed).toContain('Câu cũ');
    expect(changed).toContain('Câu mới');
  });
});

describe('Bản mới chưa chuẩn bị tranh và giọng đọc', () => {
  const metrics: B.PublicVersionMetricsDto = { wordCount: 2, sentenceCount: 1, averageSentenceLength: 2, readabilityFkgl: null, readabilityFre: null };
  const data: B.PublicVersionComparisonDto = {
    against: 'saved', baseVersionId: 1, baseVersionNo: 1, currentVersionId: 2, currentVersionNo: 2, isIdentical: false,
    findingMarks: [{ ...mark, partType: 'scene_image', quote: null, status: 'NotPrepared', fixedButUnchanged: false, before: null, after: null }],
    baseMetrics: metrics, currentMetrics: metrics, changedFields: [], textDiff: [], sceneChanges: [], artifactChanges: [], currentScenesNotPrepared: true,
  };
  it('nói rõ chưa chuẩn bị, không ghi Đã bỏ', () => {
    const html = render(<VersionComparison data={data} viewer="creator" />);
    expect(html).toContain('Bản 2 chưa chuẩn bị tranh và giọng đọc');
    expect(html).toContain('Tranh và giọng đọc của bản 1 vẫn còn');
    expect(html).toContain('Chưa chuẩn bị ở bản mới');
    expect(html).not.toContain('Đã bỏ');
  });
  it('không hiện câu này khi bản mới đã có cảnh', () => {
    expect(render(<VersionComparison data={{ ...data, currentScenesNotPrepared: false }} viewer="creator" />)).not.toContain('chưa chuẩn bị tranh và giọng đọc');
  });
});

describe('Kết luận từng mục lỗi', () => {
  const finding: B.ModerationFindingDto = {
    ...mark, id: 7, storyVersionId: 10, snapshot: {}, creatorResponseText: null,
    respondedAt: null, verdict: null, verdictAt: null, previousFindingId: null,
  };
  const html = (items?: B.FindingChangeMarkDto[]) => render(
    <FindingVerdictsSection marks={items} findings={[finding]} value={{}} onChange={vi.fn()} />,
  );
  it('nhắc kiểm duyệt viên và vẫn cho chọn kết luận', () => {
    expect(html([mark])).toContain('Chưa đổi gì');
    expect(html([mark])).toContain('Người sáng tác chọn');
    expect(html([mark])).toContain('Chưa đạt');
  });
  it('không ghép nhầm mục và hỗ trợ phản hồi cũ không có dấu', () => {
    expect(html([quiz])).not.toContain('Chưa đổi gì');
    expect(html()).not.toContain('Chưa đổi gì');
  });
});
