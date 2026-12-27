'use client';

import { SeverityBadge, sortSafetyFirst } from './findingSeverity';
import { CircleCheck, CircleX } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import FindingMarkChip from './FindingMarkChip';
import { SceneImageCompare, sceneImagesOf } from './FindingImageFix';
import { wordDiff } from '@/app/features/review/versionDiff';
import { coverFor, splitCover } from '@/app/lib/storyView';
import '@/app/styles/features/version-history.css';
import { lessonToShow, quizAnswerText, quizTypeLabel } from '@/app/lib/storyRules';
import { LISTENING_TYPE_LABELS, listeningOptionLabels, listeningPromptLabel } from '@/app/types/aiStory';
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

type SnapshotOption = { text: string; isMatch: boolean; role?: string; correctOrder?: number | null };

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
    case 'metadata': {
      const lesson = lessonToShow(text(snapshot, 'lessonMessage'), text(snapshot, 'lesson'));
      return (
        <div className="st-quote st-finding-preview">
          <Line label="Tiêu đề" value={text(snapshot, 'title')} />
          <Line label="Mô tả" value={text(snapshot, 'description')} />
          <Line label={lesson.label} value={lesson.text} />
        </div>
      );
    }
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
          <Line label="Loại câu hỏi" value={quizTypeLabel(text(snapshot, 'type'))} />
          <Line label="Câu hỏi" value={text(snapshot, 'question')} />
          <Line label="Lựa chọn" value={choices.length ? choices.join(' / ') : null} />
          <Line label="Đáp án đúng" value={quizAnswerText(text(snapshot, 'correctAnswer'))} />
        </div>
      );
    }
    case 'listening': {
      const type = text(snapshot, 'type') ?? '';
      const options = (Array.isArray(snapshot.options) ? snapshot.options : []) as SnapshotOption[];
      const labels = listeningOptionLabels(type, options);
      return (
        <div className="st-quote st-finding-preview">
          <Line label="Tương tác" value={LISTENING_TYPE_LABELS[type] ?? type} />
          <Line label="Nhân vật" value={text(snapshot, 'characterName')} />
          <Line label="Trích từ truyện" value={text(snapshot, 'sourceQuote')} />
          <Line label={listeningPromptLabel(type)} value={text(snapshot, 'prompt')} />
          <Line label="Vật cần tìm" value={text(snapshot, 'targetLabel')} />
          <Line label="Từ cần điền" value={text(snapshot, 'hiddenWord')} />
          {options.map((option, i) => <Line key={i} label={labels[i]} value={option.text} />)}
        </div>
      );
    }
    default:
      return null;
  }
}

/** Bản đang duyệt, để đặt cạnh nội dung bị đánh dấu ở vòng trước. */
export type FindingCurrent = Pick<B.PublicReviewPackageDto, 'scenes' | 'story'>;

/** Một đoạn chữ với phần Creator bỏ (gạch ngang) và phần thêm (tô nền). */
function TextChange({ before, after }: { before: string; after: string }) {
  return (
    <div className="st-quote st-finding-preview vh-compare">
      <p className="sub">Creator đã sửa: <del>chữ bỏ đi</del> · <ins>chữ thêm vào</ins></p>
      <p className="mod-pre">
        {wordDiff(before, after).map(({ kind, text: part }, i) =>
          kind === 'remove' ? <del key={i}>{part}</del> : kind === 'add' ? <ins key={i}>{part}</ins> : part)}
      </p>
    </div>
  );
}

/** Cho người viết: chỗ bị đánh dấu nay là gì. Chữ của cảnh chỉ hiện bản mới vì khung phía trên đã có đủ bản cũ. */
export function FindingNow({ mark }: { mark: B.FindingChangeMarkDto }) {
  if (!mark.after || mark.before === mark.after) return null;
  const before = mark.before?.split('\n') ?? [], after = mark.after.split('\n');
  // Thông tin chung: mỗi dòng là "Tên phần · nội dung", hai bên cùng thứ tự. Nội dung có xuống dòng thì không tách được, hiện nguyên khối.
  const split = mark.partType === 'metadata' && before.length === after.length && [...before, ...after].every(line => line.includes(' · '));
  const rows = split ? after.map((line, i) => { const at = line.indexOf(' · '); return { label: line.slice(0, at), from: before[i].slice(at + 3), to: line.slice(at + 3) }; })
    : [{ label: '', from: mark.partType === 'scene_text' ? '' : mark.before ?? '', to: mark.after }];
  return <>
    <small className="st-finding-caption">{mark.partType === 'scene_text' ? 'Nội dung hiện tại' : 'Phần đã đổi'}</small>
    <div className="st-quote st-finding-preview vh-compare">
      {rows.map((row, i) => <p className="mod-pre" key={i}>{row.label && <b>{row.label}: </b>}{row.from && <><del>{row.from}</del> → </>}{row.from ? <ins>{row.to}</ins> : row.to}</p>)}
    </div>
  </>;
}

/** Đổi link đã ký (phần sau dấu "?") không phải là đổi bìa; chỉ so tệp ảnh và vùng cắt. */
const coverKey = (url: string) => {
  const { src, crop } = splitCover(url);
  return `${src.split('?')[0]}|${JSON.stringify(crop)}`;
};

/** Chỗ bị đánh dấu trước và sau khi Creator sửa; chỗ chưa đổi hoặc không so được thì chỉ hiện nội dung đã đánh dấu. */
export function FindingBeforeAfter({ finding, mark, current }: {
  finding: B.ModerationFindingDto;
  mark?: B.FindingChangeMarkDto;
  current?: FindingCurrent;
}) {
  const snapshot = finding.snapshot ?? {};
  const scene = finding.sceneIndex == null ? undefined : current?.scenes.find(s => s.sceneIndex === finding.sceneIndex);
  const marked = <FindingPreview finding={finding} />;
  switch (finding.partType) {
    case 'scene_text': {
      const before = text(snapshot, 'sceneText');
      const after = scene?.sceneText.trim();
      if (!before || !after || before === after) return marked;
      const quote = finding.quote ?? text(snapshot, 'quote');
      return <>{quote && <p className="st-finding-quote">Câu bị đánh dấu: &ldquo;{quote}&rdquo;</p>}<TextChange before={before} after={after} /></>;
    }
    case 'scene_image': {
      const images = (scene?.illustrations ?? []).flatMap(i => (i.url ? [{ assetId: i.assetId, url: i.url, alt: i.visualFocus }] : []));
      const compared = sceneImagesOf(finding, images);
      return compared?.changed ? <SceneImageCompare finding={finding} current={compared} /> : marked;
    }
    case 'cover': {
      const before = mediaUrl(snapshot, 'coverImageUrl');
      const after = current?.story.coverImageUrl;
      if (!before || !after || coverKey(before) === coverKey(after)) return marked;
      return (
        <div className="st-quote st-finding-preview st-finding-pair">
          {[['Bìa bị đánh dấu', before], ['Bìa mới', after]].map(([label, url]) => (
            <figure key={label}><span className="st-finding-cover" role="img" aria-label={label} style={{ background: coverFor(url) }} /><figcaption>{label}</figcaption></figure>
          ))}
        </div>
      );
    }
    default:
      return mark?.status === 'Changed' && mark.before && mark.after
        ? <>{marked}<TextChange before={mark.before} after={mark.after} /></> : marked;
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
export default function FindingVerdictsSection({ findings, marks, current, value, onChange, disabled = false }: {
  marks?: B.FindingChangeMarkDto[];
  /** Bản đang duyệt; thiếu thì chỉ hiện nội dung bị đánh dấu ở vòng trước. */
  current?: FindingCurrent;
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
        const mark = marks?.find(m => m.findingId === finding.id);
        return (
          <div className="st-finding" key={finding.id}>
            <span className="pill flag">{findingLocationLabel(finding)}</span>
            <FindingBeforeAfter finding={finding} mark={mark} current={current} />
            <SeverityBadge severity={finding.severity} reasons={finding.safetyReasons} />
            <p className="mod-pre"><b>Ghi chú vòng trước:</b> {finding.note}</p>
            <FindingResponseSummary finding={finding} />
            <FindingMarkChip mark={mark} viewer="moderator" />
            <div className="st-verdict" role="radiogroup" aria-label={`Kết luận cho ${findingLocationLabel(finding)}`}>
              {([['Passed', 'Đạt', CircleCheck], ['NotPassed', 'Chưa đạt', CircleX]] as const).map(([verdict, label, Icon]) => (
                <button
                  key={verdict}
                  type="button"
                  role="radio"
                  aria-checked={choice.verdict === verdict}
                  className={verdict === 'Passed' ? 'pass' : 'fail'}
                  disabled={disabled}
                  onClick={() => set(finding.id, { verdict })}
                >
                  <Icon className="ic" aria-hidden="true" />{label}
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
