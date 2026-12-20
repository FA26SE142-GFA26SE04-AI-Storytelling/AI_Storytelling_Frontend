'use client';

import type { ReactNode } from 'react';
import Select from '@/app/components/Select';
import type { ArchivedReasonName, ModerationStoryOutcome, ViolatedPart } from '@/app/types/backendContracts';
import { Warn } from './PublicReviewEvidence';

export type ModerationStoryDecisionOutcome = Exclude<ModerationStoryOutcome, 'None' | 'Approved'>;

export interface ModerationVersionOption {
  versionId: number;
  versionNo: number;
  label?: string;
}

export const VIOLATED_PART_OPTIONS: ReadonlyArray<{ value: ViolatedPart; label: string }> = [
  { value: 'input', label: 'Đầu vào / ý tưởng' },
  { value: 'content', label: 'Nội dung & học liệu' },
  { value: 'cover', label: 'Ảnh bìa' },
  { value: 'illustration', label: 'Tranh minh họa' },
  { value: 'audio', label: 'Giọng đọc' },
];

export const ARCHIVE_REASON_OPTIONS: ReadonlyArray<{ value: Extract<ArchivedReasonName, 'SafetyConcern' | 'Copyright' | 'Inappropriate'>; label: string }> = [
  { value: 'SafetyConcern', label: 'Không an toàn' },
  { value: 'Copyright', label: 'Vi phạm bản quyền' },
  { value: 'Inappropriate', label: 'Nội dung không phù hợp' },
];

/** Lý do Moderator chọn khi Từ chối & khóa truyện (mã trùng với backend `StoryRejectionReasons`). */
export const REJECTION_REASON_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'idea_deviation', label: 'Lệch lạc về ý tưởng' },
  { value: 'education_message', label: 'Sai lệch thông điệp giáo dục' },
  { value: 'severe_violence', label: 'Bạo lực nghiêm trọng' },
  { value: 'sexual_content', label: 'Nội dung tình dục không phù hợp' },
  { value: 'dangerous_behavior', label: 'Kích động hành vi nguy hiểm' },
  { value: 'self_harm', label: 'Cổ súy tự làm hại bản thân' },
  { value: 'discrimination_hate', label: 'Phân biệt đối xử và thù ghét' },
  { value: 'bullying_abuse', label: 'Cổ súy bắt nạt và xâm hại' },
  { value: 'psychological_impact', label: 'Nội dung gây ảnh hưởng tâm lý' },
  { value: 'misinformation', label: 'Thông tin sai lệch nghiêm trọng' },
  { value: 'social_vices', label: 'Cổ súy tệ nạn xã hội' },
  { value: 'privacy_child_exploitation', label: 'Xâm phạm quyền riêng tư và lợi dụng trẻ em' },
];

const REJECTION_REASON_LABEL_MAP = new Map<string, string>(REJECTION_REASON_OPTIONS.map((opt) => [opt.value, opt.label]));

export function rejectionReasonLabel(code: string): string {
  return REJECTION_REASON_LABEL_MAP.get(code) ?? code;
}

export function validateRejection(input: { reasons: string[]; reason: string }): string | null {
  if (input.reasons.length === 0) return 'Vui lòng chọn ít nhất một lý do từ chối.';
  const trimmed = input.reason.trim();
  if (!trimmed) return 'Vui lòng nhập lý do quyết định.';
  if (trimmed.length > 1000) return 'Lý do quyết định tối đa 1.000 ký tự.';
  return null;
}

const PART_LABEL_MAP = new Map<string, string>(VIOLATED_PART_OPTIONS.map((opt) => [opt.value, opt.label]));

export function violatedPartLabel(part: string): string {
  return PART_LABEL_MAP.get(part) ?? part;
}

export function moderationOutcomeLabel(outcome?: string | null): string {
  switch (outcome) {
    case 'Approved':
      return 'Đã phê duyệt';
    case 'RequestEditAndResubmit':
      return 'Yêu cầu chỉnh sửa & gửi lại';
    case 'RemoveAndLock':
      return 'Gỡ & khóa truyện';
    case 'None':
    default:
      return 'Chưa có quyết định';
  }
}

export function toggleViolatedPart(current: ViolatedPart[], part: ViolatedPart): ViolatedPart[] {
  return current.includes(part) ? current.filter((p) => p !== part) : [...current, part];
}

export function validateModerationStoryOutcome(input: {
  violatedParts: ViolatedPart[];
  reason: string;
}): string | null {
  if (input.violatedParts.length === 0) return 'Vui lòng chọn ít nhất một phần vi phạm.';
  const trimmed = input.reason.trim();
  if (!trimmed) return 'Vui lòng nhập lý do quyết định.';
  if (trimmed.length > 1000) return 'Lý do quyết định tối đa 1.000 ký tự.';
  return null;
}

export interface ModerationStoryOutcomeFieldsProps {
  outcome: ModerationStoryDecisionOutcome;
  onOutcomeChange?: (outcome: ModerationStoryDecisionOutcome) => void;
  hideOutcomeSelector?: boolean;
  violatedParts: ViolatedPart[];
  onViolatedPartsChange: (parts: ViolatedPart[]) => void;
  versionOptions?: ModerationVersionOption[];
  targetVersionId: number | null;
  onTargetVersionIdChange?: (versionId: number | null) => void;
  archiveReason?: Extract<ArchivedReasonName, 'SafetyConcern' | 'Copyright' | 'Inappropriate'>;
  onArchiveReasonChange?: (reason: Extract<ArchivedReasonName, 'SafetyConcern' | 'Copyright' | 'Inappropriate'>) => void;
  showArchiveReason?: boolean;
  reason?: string;
  onReasonChange?: (reason: string) => void;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  hideReason?: boolean;
  readOnlyReason?: boolean;
  disabled?: boolean;
  readingMediaOnlyVerification?: { verified: boolean; onChange: (verified: boolean) => void };
  /**
   * Có giá trị: khi chọn Gỡ &amp; khóa sẽ hiện danh sách lý do giống Từ chối &amp; khóa ở Duyệt truyện
   * (thay cho Phần vi phạm, Phiên bản và Phân loại lý do gỡ).
   */
  rejectionReasons?: { value: string[]; onChange: (reasons: string[]) => void };
  /** Có giá trị: hiện thay cho ô chọn "Phần vi phạm" (Yêu cầu chỉnh sửa theo từng vị trí lỗi, backend tự suy ra phần vi phạm). */
  partsSlot?: ReactNode;
}

/** Khối nhập quyết định kiểm duyệt theo phần vi phạm & phiên bản mục tiêu (dùng chung cho Báo cáo nội dung & Duyệt truyện công khai). */
export default function ModerationStoryOutcomeFields({
  outcome,
  onOutcomeChange,
  hideOutcomeSelector = false,
  violatedParts,
  onViolatedPartsChange,
  versionOptions = [],
  targetVersionId,
  onTargetVersionIdChange,
  archiveReason = 'SafetyConcern',
  onArchiveReasonChange,
  showArchiveReason = false,
  reason = '',
  onReasonChange,
  reasonLabel = 'Ghi chú / căn cứ quyết định',
  reasonPlaceholder = 'Ghi rõ phần vi phạm, căn cứ xử lý hoặc hướng dẫn chỉnh sửa (tối đa 1.000 ký tự).',
  hideReason = false,
  readOnlyReason = false,
  disabled = false,
  readingMediaOnlyVerification,
  rejectionReasons,
  partsSlot,
}: ModerationStoryOutcomeFieldsProps) {
  const useRejectionList = outcome === 'RemoveAndLock' && !!rejectionReasons && !!onReasonChange;
  const selectedVersion = versionOptions.find((v) => v.versionId === targetVersionId) ?? versionOptions[0] ?? null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {!hideOutcomeSelector && onOutcomeChange && (
        <div className="field">
          <span className="lbl">Hướng xử lý truyện</span>
          <div className="seg" role="radiogroup" aria-label="Hướng xử lý truyện">
            <button
              type="button"
              role="radio"
              aria-checked={outcome === 'RequestEditAndResubmit'}
              className={outcome === 'RequestEditAndResubmit' ? 'on' : ''}
              disabled={disabled}
              onClick={() => onOutcomeChange('RequestEditAndResubmit')}
            >
              Yêu cầu chỉnh sửa &amp; gửi lại
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={outcome === 'RemoveAndLock'}
              className={outcome === 'RemoveAndLock' ? 'on' : ''}
              disabled={disabled}
              onClick={() => onOutcomeChange('RemoveAndLock')}
            >
              Gỡ &amp; khóa truyện
            </button>
          </div>
          <small className="sub">
            {outcome === 'RequestEditAndResubmit'
              ? 'Tạm gỡ truyện khỏi thư viện công khai (nếu đang đăng) và yêu cầu nhà sáng tạo tạo bản chỉnh sửa gửi duyệt lại.'
              : 'Gỡ truyện khỏi thư viện công khai và khóa chỉnh sửa vĩnh viễn.'}
          </small>
        </div>
      )}

      {useRejectionList ? (
        <RejectionReasonFields
          reasons={rejectionReasons.value}
          onReasonsChange={rejectionReasons.onChange}
          reason={reason}
          onReasonChange={onReasonChange}
          disabled={disabled}
          readingMediaOnlyVerification={readingMediaOnlyVerification}
        />
      ) : (<>
      {partsSlot ?? <div className="field" role="group" aria-label="Phần vi phạm">
        <span className="lbl">
          Phần vi phạm (chọn ít nhất 1)
          {violatedParts.length === 0 && <Warn why="Bắt buộc chọn ít nhất một phần vi phạm" />}
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {VIOLATED_PART_OPTIONS.map((opt) => {
            const checked = violatedParts.includes(opt.value);
            return (
              <label
                key={opt.value}
                className={`pill ${checked ? 'flag' : 'draft'}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: disabled ? 'not-allowed' : 'pointer', padding: '6px 10px' }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onViolatedPartsChange(toggleViolatedPart(violatedParts, opt.value))}
                />
                <span>{readingMediaOnlyVerification && opt.value === 'content' ? 'Nội dung truyện' : opt.label}</span>
              </label>
            );
          })}
        </div>
      </div>}

      <div className="field">
        <span className="lbl">Phiên bản áp dụng</span>
        {versionOptions.length > 1 && onTargetVersionIdChange ? (
          <Select<string>
            portal
            ariaLabel="Phiên bản áp dụng"
            disabled={disabled}
            value={targetVersionId != null ? String(targetVersionId) : String(versionOptions[0].versionId)}
            options={versionOptions.map((v) => ({
              value: String(v.versionId),
              label: v.label ?? `Phiên bản V${v.versionNo}`,
            }))}
            onChange={(val) => onTargetVersionIdChange(Number(val))}
          />
        ) : (
          <div>
            <span className="pill draft">
              {selectedVersion
                ? (selectedVersion.label ?? `Phiên bản V${selectedVersion.versionNo}`)
                : 'Phiên bản hiện tại'}
            </span>
          </div>
        )}
      </div>

      {showArchiveReason && outcome === 'RemoveAndLock' && onArchiveReasonChange && (
        <div className="field">
          <span className="lbl">Phân loại lý do gỡ &amp; khóa</span>
          <Select<Extract<ArchivedReasonName, 'SafetyConcern' | 'Copyright' | 'Inappropriate'>>
            portal
            ariaLabel="Phân loại lý do gỡ & khóa"
            disabled={disabled}
            value={archiveReason}
            options={[...ARCHIVE_REASON_OPTIONS]}
            onChange={onArchiveReasonChange}
          />
        </div>
      )}

      {!hideReason && onReasonChange && (
        <label className="field">
          <span className="lbl">
            {reasonLabel} <span className="st-review-meta">({reason.length}/1000)</span>
            {!reason.trim() && !readOnlyReason && <Warn why="Bắt buộc nhập lý do trước khi gửi" />}
          </span>
          <textarea
            className="inp"
            rows={4}
            maxLength={1000}
            readOnly={readOnlyReason}
            disabled={disabled && !readOnlyReason}
            placeholder={reasonPlaceholder}
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
          />
        </label>
      )}
      {readingMediaOnlyVerification && (
        <div className="notice warn" data-inline-notice>
          <p>Truyện Chỉ đọc/nghe được kiểm duyệt theo nội dung, tranh và giọng đọc. Từ vựng, câu hỏi đọc hiểu và tương tác khi nghe là học liệu tùy chế độ.</p>
          <label className="row">
            <input type="checkbox" checked={readingMediaOnlyVerification.verified} disabled={disabled}
              onChange={event => readingMediaOnlyVerification.onChange(event.target.checked)} />
            Tôi xác nhận lý do xử lý liên quan đến phần đã chọn và không dựa vào việc thiếu học liệu.
          </label>
        </div>
      )}
      </>)}
    </div>
  );
}

export interface RejectionReasonFieldsProps {
  reasons: string[];
  onReasonsChange: (reasons: string[]) => void;
  reason: string;
  onReasonChange: (reason: string) => void;
  disabled?: boolean;
  readingMediaOnlyVerification?: { verified: boolean; onChange: (verified: boolean) => void };
}

/** Form Từ chối & khóa truyện: chọn lý do từ chối (khác với phần cần sửa của Yêu cầu sửa) và ghi chú. */
export function RejectionReasonFields({
  reasons,
  onReasonsChange,
  reason,
  onReasonChange,
  disabled = false,
  readingMediaOnlyVerification,
}: RejectionReasonFieldsProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="field" role="group" aria-label="Lý do từ chối">
        <span className="lbl">
          Lý do từ chối (chọn ít nhất 1)
          {reasons.length === 0 && <Warn why="Bắt buộc chọn ít nhất một lý do từ chối" />}
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {REJECTION_REASON_OPTIONS.map((opt) => {
            const checked = reasons.includes(opt.value);
            return (
              <label
                key={opt.value}
                className={`pill ${checked ? 'flag' : 'draft'}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: disabled ? 'not-allowed' : 'pointer', padding: '6px 10px' }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onReasonsChange(checked ? reasons.filter((r) => r !== opt.value) : [...reasons, opt.value])}
                />
                <span>{opt.label}</span>
              </label>
            );
          })}
        </div>
      </div>
      <label className="field">
        <span className="lbl">
          Lý do từ chối &amp; khóa <span className="st-review-meta">({reason.length}/1000)</span>
          {!reason.trim() && <Warn why="Bắt buộc nhập lý do trước khi gửi" />}
        </span>
        <textarea
          className="inp"
          rows={4}
          maxLength={1000}
          disabled={disabled}
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
        />
      </label>
      {readingMediaOnlyVerification && (
        <div className="notice warn" data-inline-notice>
          <p>Truyện Chỉ đọc/nghe được kiểm duyệt theo nội dung, tranh và giọng đọc. Từ vựng, câu hỏi đọc hiểu và tương tác khi nghe là học liệu tùy chế độ.</p>
          <label className="row">
            <input type="checkbox" checked={readingMediaOnlyVerification.verified} disabled={disabled}
              onChange={event => readingMediaOnlyVerification.onChange(event.target.checked)} />
            Tôi xác nhận lý do xử lý liên quan đến phần đã chọn và không dựa vào việc thiếu học liệu.
          </label>
        </div>
      )}
    </div>
  );
}
