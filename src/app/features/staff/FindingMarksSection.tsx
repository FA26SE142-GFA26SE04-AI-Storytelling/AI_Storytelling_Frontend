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
    <ol className="vh-marks" aria-label="Mục lỗi và thay đổi tương ứng">
      {marks.map((mark, i) => (
        <li key={mark.findingId}>
          <span className="sub">{i + 1}</span>
          <div>
            <b>{findingLocationLabel(mark)}</b>
            <p className="sub mod-pre">{mark.note}</p>
            {mark.quote && <blockquote className="mod-pre">“{mark.quote}”</blockquote>}
            {mark.status !== 'Unchanged' && mark.before && <p className="st-diff-before">Bản trước · {mark.before}</p>}
            {mark.status !== 'Unchanged' && mark.after && <p className="st-diff-after">Bản mới · {mark.after}</p>}
            {mark.creatorResponse && <p className="sub">Phản hồi: {mark.creatorResponse === 'Fixed' ? 'Đã sửa' : 'Giải trình'}</p>}
          </div>
          <div className="vh-mark-state" data-state={mark.status}>
            {mark.severity === 'Safety' && <SeverityBadge severity={mark.severity} />}
            <FindingMarkChip mark={mark} viewer={viewer} />
          </div>
        </li>
      ))}
    </ol>
  );
}
