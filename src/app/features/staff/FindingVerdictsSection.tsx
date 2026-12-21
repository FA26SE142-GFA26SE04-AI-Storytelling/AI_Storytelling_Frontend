'use client';

import { SeverityBadge, sortSafetyFirst } from './findingSeverity';
import SafeImage from '@/app/components/SafeImage';
import FindingMarkChip from './FindingMarkChip';
import type * as B from '@/app/types/backendContracts';
import { parseChoices } from './changeRequestOptions';

export const FINDING_PART_LABELS: Record<string, string> = {
  scene_text: 'Chữ của cảnh',
  scene_image: 'Tranh của cảnh',
  scene_audio: 'Giọng đọc của cảnh',
  cover: 'Ảnh bìa',
  metadata: 'Thông tin chung',
  quiz: 'Câu đố',
  vocabulary: 'Từ vựng',
  listening: 'Tương tác khi nghe',
};

export function findingPartLabel(partType: string): string {
  return FINDING_PART_LABELS[partType] ?? partType;
}

/** "Cảnh 3 · Chữ của cảnh" khi mục lỗi gắn với một cảnh, ngược lại chỉ tên loại phần. */
export function findingLocationLabel(finding: Pick<B.ModerationFindingDto, 'partType' | 'sceneIndex'>): string {
  const label = findingPartLabel(finding.partType);
  return finding.sceneIndex != null ? `Cảnh ${finding.sceneIndex + 1} · ${label}` : label;
}

const text = (snapshot: Record<string, unknown>, key: string): string | null => {
  const value = snapshot[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
};

/** Chỉ phát / hiện link http(s) hoặc đường dẫn gốc của backend; bỏ qua mọi dạng khác (javascript:, data:…). */
const mediaUrl = (snapshot: Record<string, unknown>, key: string): string | null => {
  const value = text(snapshot, key);
  return value && /^(https?:\/\/|\/)/i.test(value) ? value : null;
};

const Line = ({ label, value }: { label: string; value: string | null }) =>
  value ? <p><b>{label}:</b> <span className="mod-pre">{value}</span></p> : null;

/** Phần xem trước nội dung đã bị đánh dấu, dựng từ snapshot server chụp (ảnh, giọng đọc và bìa đã ký link). */
export function FindingPreview({ finding }: { finding: B.ModerationFindingDto }) {
  const snapshot = finding.snapshot ?? {};
  const quote = finding.quote ?? text(snapshot, 'quote');
  const url = mediaUrl(snapshot, 'url');
  const cover = mediaUrl(snapshot, 'coverImageUrl');
  switch (finding.partType) {
    case 'scene_text':
      return (
        <div className="st-quote st-finding-preview">
          {quote && <p className="st-finding-quote">&ldquo;{quote}&rdquo;</p>}
          <p className="mod-pre">{text(snapshot, 'sceneText') ?? 'Không còn nội dung chữ của cảnh này.'}</p>
        </div>
      );
    case 'scene_image':
      return (
        <div className="st-quote st-finding-preview">
          {url ? <SafeImage className="st-finding-img" src={url} alt={findingLocationLabel(finding)} /> : <p>Cảnh này chưa có tranh hoặc không còn xem được tranh.</p>}
        </div>
      );
    case 'scene_audio':
      return (
        <div className="st-quote st-finding-preview">
          {url ? <audio controls preload="none" src={url} aria-label={findingLocationLabel(finding)} /> : <p>Cảnh này chưa có giọng đọc hoặc không còn nghe được.</p>}
        </div>
      );
    case 'cover':
      return (
        <div className="st-quote st-finding-preview">
          {cover ? <SafeImage className="st-finding-img" src={cover} alt="Ảnh bìa" /> : <p>Truyện chưa có ảnh bìa hoặc không còn xem được ảnh bìa.</p>}
        </div>
      );
    case 'metadata':
      return (
        <div className="st-quote st-finding-preview">
          <Line label="Tiêu đề" value={text(snapshot, 'title')} />
          <Line label="Mô tả" value={text(snapshot, 'description')} />
          <Line label="Bài học" value={text(snapshot, 'lesson')} />
        </div>
      );
    case 'vocabulary':
      return (
        <div className="st-quote st-finding-preview">
          <Line label="Từ" value={text(snapshot, 'term')} />
          <Line label="Nghĩa" value={text(snapshot, 'definition')} />
          <Line label="Trích từ truyện" value={text(snapshot, 'sourceQuote')} />
        </div>
      );
    case 'quiz': {
      const choices = parseChoices(text(snapshot, 'choices'));
      return (
        <div className="st-quote st-finding-preview">
          <Line label="Câu hỏi" value={text(snapshot, 'question')} />
          <Line label="Lựa chọn" value={choices.length ? choices.join(' / ') : null} />
          <Line label="Đáp án" value={text(snapshot, 'correctAnswer')} />
        </div>
      );
    }
    case 'listening':
      return (
        <div className="st-quote st-finding-preview">
          <Line label="Tương tác" value={text(snapshot, 'targetLabel') ?? text(snapshot, 'type')} />
        </div>
      );
    default:
      return null;
  }
}

/** Phản hồi của Creator cho một mục lỗi: Đã sửa, Giải trình (kèm lời giải trình) hoặc chưa phản hồi. */
export function FindingResponseSummary({ finding }: { finding: B.ModerationFindingDto }) {
  if (!finding.creatorResponse) return <span className="pill draft">Creator chưa phản hồi</span>;
  const fixed = finding.creatorResponse === 'Fixed';
  return (
    <div className="st-finding-response">
      <span className={`pill ${fixed ? 'ok' : 'wait'}`}>{fixed ? 'Creator báo đã sửa' : 'Creator giải trình'}</span>
      {finding.creatorResponseText && <p className="mod-pre">{finding.creatorResponseText}</p>}
    </div>
  );
}

/** Danh sách chỉ đọc các mục lỗi (vị trí, nội dung đã đánh dấu, ghi chú, phản hồi nếu có). */
export function FindingsReadOnlyList({ findings, title }: { findings: B.ModerationFindingDto[]; title: string }) {
  if (findings.length === 0) return null;
  return (
    <div className="st-group st-findings" id="creator-sec-own-findings">
      <b className="st-group-title">{title} ({findings.length})</b>
      {sortSafetyFirst(findings).map(finding => (
        <div className="st-finding" key={finding.id}>
          <span className="pill flag">{findingLocationLabel(finding)}</span>
          <FindingPreview finding={finding} />
          <SeverityBadge severity={finding.severity} reasons={finding.safetyReasons} />
          <p className="mod-pre"><b>Ghi chú:</b> {finding.note}</p>
          {finding.creatorResponse && <FindingResponseSummary finding={finding} />}
        </div>
      ))}
    </div>
  );
}

export type FindingVerdictChoice = { verdict: B.FindingVerdict | null; noteOverride: string };
/** Kết luận đang chọn theo id mục lỗi vòng trước; mục chưa có khóa nghĩa là chưa chọn. */
export type FindingVerdictState = Record<number, FindingVerdictChoice>;

const choiceOf = (state: FindingVerdictState, id: number): FindingVerdictChoice => state[id] ?? { verdict: null, noteOverride: '' };

export function allVerdictsChosen(findings: B.ModerationFindingDto[], state: FindingVerdictState): boolean {
  return findings.every(f => choiceOf(state, f.id).verdict !== null);
}

export function allVerdictsPassed(findings: B.ModerationFindingDto[], state: FindingVerdictState): boolean {
  return findings.every(f => choiceOf(state, f.id).verdict === 'Passed');
}

/** Số mục Chưa đạt: những mục này tự chuyển sang vòng sau khi yêu cầu sửa tiếp. */
export function notPassedCount(findings: B.ModerationFindingDto[], state: FindingVerdictState): number {
  return findings.filter(f => choiceOf(state, f.id).verdict === 'NotPassed').length;
}

/**
 * Dựng `findingVerdicts` gửi backend: một dòng cho mỗi mục lỗi vòng trước đã chọn.
 * `noteOverride` chỉ đi kèm mục Chưa đạt khi yêu cầu sửa tiếp (`withNotes`) và có nội dung.
 */
export function buildFindingVerdicts(
  findings: B.ModerationFindingDto[],
  state: FindingVerdictState,
  withNotes = false,
): B.FindingVerdictDto[] {
  return findings.flatMap(finding => {
    const choice = choiceOf(state, finding.id);
    if (choice.verdict === null) return [];
    const note = choice.noteOverride.trim();
    return [{
      findingId: finding.id,
      verdict: choice.verdict,
      ...(withNotes && choice.verdict === 'NotPassed' && note ? { noteOverride: note } : {}),
    }];
  });
}

/**
 * Khi duyệt lại một bản gửi lại: Moderator xem từng mục lỗi vòng trước kèm phản hồi của Creator và chọn Đạt / Chưa đạt.
 * Duyệt chỉ được khi mọi mục Đạt; mục Chưa đạt tự chuyển sang vòng sau nếu yêu cầu sửa tiếp.
 */
export default function FindingVerdictsSection({ findings, marks, value, onChange, disabled = false }: {
  marks?: B.FindingChangeMarkDto[];
  findings: B.ModerationFindingDto[];
  value: FindingVerdictState;
  onChange: (next: FindingVerdictState) => void;
  disabled?: boolean;
}) {
  if (findings.length === 0) return null;
  const chosen = findings.filter(f => choiceOf(value, f.id).verdict !== null).length;
  const set = (id: number, change: Partial<FindingVerdictChoice>) => onChange({ ...value, [id]: { ...choiceOf(value, id), ...change } });
  return (
    <div id="creator-sec-findings" className="st-group st-findings mod-anchor-target">
      <b className="st-group-title">Mục lỗi vòng trước ({findings.length})</b>
      <p className="sub">
        Xem Creator đã sửa hay giải trình từng mục rồi chọn Đạt hoặc Chưa đạt. Đã chọn {chosen}/{findings.length} mục.
        Chỉ duyệt được khi mọi mục Đạt; mục Chưa đạt sẽ tự chuyển sang vòng sau nếu bạn yêu cầu sửa tiếp.
      </p>
      {sortSafetyFirst(findings).map(finding => {
        const choice = choiceOf(value, finding.id);
        return (
          <div className="st-finding" key={finding.id}>
            <span className="pill flag">{findingLocationLabel(finding)}</span>
            <FindingPreview finding={finding} />
            <SeverityBadge severity={finding.severity} reasons={finding.safetyReasons} />
            <p className="mod-pre"><b>Ghi chú vòng trước:</b> {finding.note}</p>
            <FindingResponseSummary finding={finding} />
            <FindingMarkChip mark={marks?.find(m => m.findingId === finding.id)} viewer="moderator" />
            <div className="seg" role="radiogroup" aria-label={`Kết luận cho ${findingLocationLabel(finding)}`}>
              {([['Passed', 'Đạt'], ['NotPassed', 'Chưa đạt']] as const).map(([verdict, label]) => (
                <button
                  key={verdict}
                  type="button"
                  role="radio"
                  aria-checked={choice.verdict === verdict}
                  className={choice.verdict === verdict ? 'on' : ''}
                  disabled={disabled}
                  onClick={() => set(finding.id, { verdict })}
                >
                  {label}
                </button>
              ))}
            </div>
            {choice.verdict === 'NotPassed' && (
              <label className="field">
                <span className="lbl">
                  Ghi chú mới cho vòng sau (không bắt buộc) <span className="st-review-meta">({choice.noteOverride.length}/1000)</span>
                </span>
                <textarea
                  className="inp"
                  rows={2}
                  maxLength={1000}
                  disabled={disabled}
                  placeholder="Bỏ trống để giữ nguyên ghi chú vòng trước."
                  value={choice.noteOverride}
                  onChange={event => set(finding.id, { noteOverride: event.target.value })}
                />
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}
