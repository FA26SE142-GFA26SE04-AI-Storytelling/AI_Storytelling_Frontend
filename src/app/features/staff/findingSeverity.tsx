import { AlertTriangle, CalendarClock, Info } from 'lucide-react';
import { REJECTION_REASON_OPTIONS } from '@/app/features/staff/ModerationStoryOutcomeFields';

export type FindingSeverity = 'Minor' | 'Safety';

/** 10 mã lý do an toàn của mục lỗi (idea_deviation / education_message chỉ dành cho mức Nhẹ). */
export const FINDING_SAFETY_CODES = [
  'severe_violence', 'sexual_content', 'dangerous_behavior', 'self_harm', 'discrimination_hate',
  'bullying_abuse', 'psychological_impact', 'misinformation', 'social_vices', 'privacy_child_exploitation',
] as const;

export const FINDING_SAFETY_OPTIONS = REJECTION_REASON_OPTIONS.filter((o) =>
  (FINDING_SAFETY_CODES as readonly string[]).includes(o.value));

export const severityOf = (f: { severity?: string | null }): FindingSeverity =>
  f.severity === 'Safety' ? 'Safety' : 'Minor';

/** Sắp mục An toàn lên đầu, giữ nguyên thứ tự gốc trong mỗi nhóm. */
export function sortSafetyFirst<T extends { severity?: string | null }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => Number(severityOf(b) === 'Safety') - Number(severityOf(a) === 'Safety'));
}

export const safetyReasonLabels = (codes?: readonly string[] | null): string[] =>
  (codes ?? []).map((c) => FINDING_SAFETY_OPTIONS.find((o) => o.value === c)?.label ?? c);

export function SeverityBadge({ severity, reasons }: { severity?: string | null; reasons?: readonly string[] | null }) {
  const safety = severityOf({ severity }) === 'Safety';
  const labels = safety ? safetyReasonLabels(reasons) : [];
  return (
    <span className={`pill ${safety ? 'flag' : 'draft'}`} style={{ whiteSpace: 'normal' }}>
      {safety ? <AlertTriangle className="ic" aria-hidden="true" /> : <Info className="ic" aria-hidden="true" />}
      {safety ? 'An toàn' : 'Nhẹ'}
      {labels.length > 0 ? ` · ${labels.join(', ')}` : ''}
    </span>
  );
}

export const START_REVISION_WARNING = 'Bắt đầu sửa? Truyện sẽ được gỡ khỏi thư viện ngay và chỉ công khai lại sau khi được duyệt.';

const pad = (n: number) => String(n).padStart(2, '0');
/** Ngày theo múi giờ của người xem (khớp lib/notifications.ts và hộp chi tiết báo cáo). */
export const formatDueDate = (iso: string | Date): string => {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const DAY_MS = 24 * 60 * 60 * 1000;
export const daysLeft = (iso: string, now: Date = new Date()): number =>
  Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY_MS));

/** Dòng báo hệ quả dưới form quyết định (null = không cần dòng thêm, truyện đang không công khai). */
export function dueSummaryLine(o: { hasSafety: boolean; storyPublished: boolean; deadlineDays: number; now: Date }): string | null {
  if (!o.storyPublished) return null;
  if (o.hasSafety) return 'Truyện sẽ bị gỡ khỏi thư viện ngay';
  return `Truyện vẫn công khai, hạn sửa đến ${formatDueDate(new Date(o.now.getTime() + o.deadlineDays * DAY_MS))}`;
}

/** Thông báo cho điều phối viên sau khi yêu cầu nhà sáng tạo chỉnh sửa & gửi lại. */
export function changesRequestedBannerText(info: { keptPublic?: boolean; revisionDueAt?: string | null }): string {
  if (info.keptPublic) {
    const due = info.revisionDueAt ? `, hạn sửa đến ${formatDueDate(info.revisionDueAt)}` : '';
    return `Truyện vẫn công khai${due}. Đã yêu cầu nhà sáng tạo chỉnh sửa & gửi lại.`;
  }
  return 'Đã tạm gỡ công khai (nếu có) và yêu cầu nhà sáng tạo chỉnh sửa & gửi lại.';
}

export function RevisionDueBanner({ revisionDueAt, isPublished, expired, now = new Date() }:
  { revisionDueAt?: string | null; isPublished: boolean; expired?: boolean; now?: Date }) {
  if (!revisionDueAt) return null;
  if (isPublished) {
    return (
      <p className="creator-report-callout wait" role="status">
        <CalendarClock className="ic" aria-hidden="true" />
        Truyện vẫn đang công khai, cần gửi lại trước {formatDueDate(revisionDueAt)} (còn {daysLeft(revisionDueAt, now)} ngày). Khi bạn bắt đầu sửa, truyện sẽ tạm ẩn đến khi được duyệt lại.
      </p>
    );
  }
  if (expired ?? new Date(revisionDueAt).getTime() <= now.getTime()) {
    return (
      <p className="creator-report-callout flag" role="status">
        <AlertTriangle className="ic" aria-hidden="true" />
        Truyện đã bị gỡ vì quá hạn sửa ({formatDueDate(revisionDueAt)}) mà chưa gửi lại. Hãy sửa theo góp ý rồi gửi duyệt lại.
      </p>
    );
  }
  return null;
}
