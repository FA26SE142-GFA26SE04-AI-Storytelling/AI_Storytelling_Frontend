import type * as B from '@/app/types/backendContracts';
import { SeverityBadge } from './findingSeverity';
import { findingLocationLabel } from './FindingVerdictsSection';
import FindingMarkChip, { type MarkViewer } from './FindingMarkChip';

type Marks = readonly B.FindingChangeMarkDto[];
const squash = (text: string) => text.replace(/\s+/g, ' ').trim();

export const markTag = (marks: Marks, mark: B.FindingChangeMarkDto): string => `Mục lỗi #${marks.indexOf(mark) + 1}`;

export const marksForScene = (marks: Marks, sceneIndex: number) =>
  marks.filter(m => m.partType.startsWith('scene_') && m.sceneIndex === sceneIndex);

export const marksForQuote = (marks: Marks, text: string | null | undefined) =>
  text ? marks.filter(m => m.quote?.trim() && squash(text).includes(squash(m.quote))) : [];

export const marksForArtifact = (marks: Marks, kind: string, key: string) =>
  marks.filter(m => m.partType === kind && m.key && m.key.trim().toLowerCase() === key.trim().toLowerCase());

/** Nhãn nhỏ "Mục lỗi #n" gắn cạnh chỗ thay đổi tương ứng. */
export const MarkTags = ({ marks, found }: { marks: Marks; found: B.FindingChangeMarkDto[] }) =>
  <>{found.map(m => <span key={m.findingId} className="chip">{markTag(marks, m)}</span>)}</>;

export default function FindingMarksSection({ marks, viewer }: { marks: Marks; viewer: MarkViewer }) {
  if (marks.length === 0) return null;
  return (
    <div className="st-compare-sec">
      <b>Mục lỗi và thay đổi tương ứng</b>
      <p className="sub">Trạng thái cho biết nội dung có thay đổi hay không. Kiểm duyệt viên sẽ đánh giá kết quả sửa.</p>
      {marks.map(mark => (
        <div className="st-finding" key={mark.findingId}>
          <span className="pill flag">{markTag(marks, mark)} · {findingLocationLabel(mark)}</span>
          <SeverityBadge severity={mark.severity} />
          <FindingMarkChip mark={mark} viewer={viewer} />
          <p className="mod-pre"><b>Ghi chú:</b> {mark.note}</p>
          {mark.quote && <blockquote className="mod-pre">“{mark.quote}”</blockquote>}
          {mark.before && <p className="st-diff-before">Bản trước · {mark.before}</p>}
          {mark.after && <p className="st-diff-after">Bản mới · {mark.after}</p>}
          {mark.creatorResponse && <p className="sub">Phản hồi: {mark.creatorResponse === 'Fixed' ? 'Đã sửa' : 'Giải trình'}</p>}
        </div>
      ))}
    </div>
  );
}
