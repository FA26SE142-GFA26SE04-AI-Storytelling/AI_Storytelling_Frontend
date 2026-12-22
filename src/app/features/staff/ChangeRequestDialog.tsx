'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import Select from '@/app/components/Select';
import type * as B from '@/app/types/backendContracts';
import ChangePartsEditor from './ChangePartsEditor';
import {
  MAX_GENERAL_NOTE,
  buildChangeRequestPayload,
  buildPublicChangeRequest,
  changeDialogReducer,
  changePartConfigs,
  changeTargetOptions,
  createChangeDialogState,
  submitChangeRequest,
  type ChangePartDraft,
  type ChangeReviewItem,
  type ValidChangeRequestPayload,
} from './changeRequestOptions';

export interface ChangeRequestDialogProps {
  open: boolean;
  item: ChangeReviewItem;
  initialNote: string;
  initialPartType?: string;
  initialTargetId?: string;
  busy: boolean;
  errorMessage?: string;
  /** Duyệt truyện gửi lại: kết luận từng mục lỗi vòng trước (gửi kèm yêu cầu). */
  findingVerdicts?: B.FindingVerdictDto[];
  /** Số mục Chưa đạt của vòng trước tự chuyển sang vòng này. */
  carriedCount?: number;
  /** Các vị trí đã đánh dấu ngay trên thẻ cảnh. */
  initialParts?: ChangePartDraft[];
  /** Đóng mà chưa gửi: trả lại các dòng đang soạn để không mất. */
  onKeepParts?: (parts: ChangePartDraft[]) => void;
  onClose: () => void;
  onSubmit: (payload: ValidChangeRequestPayload) => Promise<boolean>;
}

/**
 * Hộp thoại Yêu cầu chỉnh sửa. Duyệt truyện: ghi chú chung và nhiều vị trí cần sửa (cảnh, tranh, giọng đọc, bìa, học liệu…) chọn từ gói duyệt.
 * Lộ trình: một phần cần sửa như trước.
 */
export default function ChangeRequestDialog({
  open,
  item,
  initialNote,
  initialPartType,
  initialTargetId,
  busy,
  errorMessage,
  findingVerdicts,
  carriedCount = 0,
  initialParts,
  onKeepParts,
  onClose,
  onSubmit,
}: ChangeRequestDialogProps) {
  const [state, dispatch] = useReducer(
    changeDialogReducer,
    undefined,
    () => createChangeDialogState(item, initialNote, initialPartType, initialTargetId, carriedCount, initialParts),
  );
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const itemKey = `${item.kind}:${item.data.itemId}`;
  const prevOpenKey = useRef('');

  useEffect(() => {
    if (!open) {
      prevOpenKey.current = '';
      return;
    }
    if (prevOpenKey.current !== itemKey) {
      prevOpenKey.current = itemKey;
      dispatch({ type: 'reset', item, initialNote, initialPartType, initialTargetId, carriedCount, initialParts });
    }
  }, [open, itemKey, item, initialNote, initialPartType, initialTargetId, carriedCount, initialParts]);

  if (!open) return null;

  const locked = busy || submitting;
  const isPublic = item.kind === 'PublicStoryReview';
  const readingMediaOnly = isPublic && item.data.readingMediaOnly === true;
  const partConfigs = changePartConfigs(item.kind, readingMediaOnly);
  const activePart = partConfigs.find(c => c.value === state.partType) ?? partConfigs[0];
  const targetOptions = !isPublic && activePart.requiresTarget ? changeTargetOptions(item, activePart.value) : [];
  const selectedOption = !isPublic && activePart.requiresTarget
    ? targetOptions.find(o => o.value === state.targetId) ?? null
    : null;
  const missingTargets = activePart.requiresTarget && targetOptions.length === 0;
  const verified = !readingMediaOnly || state.readingMediaOnlyVerified;
  const publicReady = !!state.generalNote.trim() && state.parts.length + carriedCount > 0 && verified
    && state.parts.every(row => {
      const cfg = partConfigs.find(c => c.value === row.partType);
      return !!cfg && !!row.note.trim() && (!cfg.requiresTarget || !!row.targetId);
    });
  const roadmapReady = !!state.note.trim() && (!activePart.requiresTarget || !!selectedOption);
  const canSubmit = isPublic ? publicReady : roadmapReady;
  const displayError = state.localError || errorMessage || '';

  const cancel = () => {
    if (locked) return;
    onKeepParts?.(state.parts.filter(row => row.targetId || row.note.trim()));
    onClose();
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const built = item.kind === 'PublicStoryReview'
      ? buildPublicChangeRequest(item.data, {
          generalNote: state.generalNote,
          parts: state.parts,
          targetVersionId: state.targetVersionId,
          readingMediaOnlyVerified: state.readingMediaOnlyVerified,
          findingVerdicts,
          carriedCount,
        })
      : buildChangeRequestPayload(item, activePart.value, state.targetId, state.note);
    if (!built.ok) {
      if (!isPublic && (built.error.includes('không còn') || built.error.includes('Vui lòng chọn'))) {
        dispatch({ type: 'setTargetId', targetId: '' });
      }
      dispatch({ type: 'setError', error: built.error });
      return;
    }
    await submitChangeRequest(
      () => onSubmit(built),
      () => inFlight.current || busy,
      (v) => { inFlight.current = v; setSubmitting(v); },
      onClose,
    );
  };

  return (
    <Dialog
      title="Yêu cầu chỉnh sửa"
      className="st-dlg st-change-dlg"
      onClose={cancel}
    >
      <div className="st-form">
        {item.kind === 'PublicStoryReview' ? (
          <>
            <div className="field">
              <span className="lbl">Phiên bản áp dụng</span>
              <div><span className="pill draft">Phiên bản V{item.data.versionNo}</span></div>
            </div>
            <label className="field">
              <span className="lbl">
                Ghi chú chung cho nhà sáng tạo <span className="st-review-meta">({state.generalNote.length}/{MAX_GENERAL_NOTE})</span>
              </span>
              <textarea
                className="inp"
                rows={3}
                maxLength={MAX_GENERAL_NOTE}
                disabled={locked}
                value={state.generalNote}
                onChange={(e) => dispatch({ type: 'setGeneralNote', note: e.target.value })}
              />
            </label>
            <ChangePartsEditor
              rows={state.parts}
              onChange={(parts) => dispatch({ type: 'setParts', parts })}
              configs={partConfigs}
              targetsFor={(partType) => changeTargetOptions(item, partType)}
              carriedCount={carriedCount}
              disabled={locked}
            />
            {readingMediaOnly && (
              <div className="notice warn" data-inline-notice>
                <p>Truyện Chỉ đọc/nghe được kiểm duyệt theo nội dung, tranh và giọng đọc. Từ vựng, câu hỏi đọc hiểu và tương tác khi nghe là học liệu tùy chế độ.</p>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={state.readingMediaOnlyVerified}
                    disabled={locked}
                    onChange={(e) => dispatch({ type: 'verifyReadingMediaOnly', verified: e.target.checked })}
                  />
                  Tôi xác nhận lý do xử lý liên quan đến phần đã chọn và không dựa vào việc thiếu học liệu.
                </label>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="field">
              <span className="lbl">Phần cần sửa</span>
              <Select<string>
                portal
                disabled={locked}
                ariaLabel="Phần cần sửa"
                value={activePart.value}
                options={partConfigs.map(p => ({ value: p.value, label: p.label }))}
                onChange={(v) => dispatch({ type: 'setPartType', partType: v })}
              />
            </div>

            {activePart.requiresTarget && (
              <div className="field">
                <span className="lbl">Chọn nội dung cần sửa</span>
                {missingTargets ? (
                  <p className="notice warn" role="status">{activePart.emptyMessage}</p>
                ) : (
                  <>
                    <Select<string>
                      portal
                      disabled={locked}
                      ariaLabel="Chọn nội dung cần sửa"
                      placeholder="Chọn…"
                      value={state.targetId}
                      options={targetOptions.map(o => ({ value: o.value, label: o.label }))}
                      onChange={(v) => dispatch({ type: 'setTargetId', targetId: v })}
                    />
                    {selectedOption && (
                      <div className="st-quote st-change-preview" role="region" aria-label="Xem trước nội dung đã chọn">
                        <small>{selectedOption.previewTitle}</small>
                        <p style={{ whiteSpace: 'pre-line' }}>{selectedOption.previewBody}</p>
                        {selectedOption.previewMeta && <span className="st-review-meta">{selectedOption.previewMeta}</span>}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <label className="field">
              <span className="lbl">
                Nội dung cần sửa <span className="st-review-meta">({state.note.length}/1000)</span>
              </span>
              <textarea
                className="inp"
                rows={4}
                maxLength={1000}
                disabled={locked}
                value={state.note}
                onChange={(e) => dispatch({ type: 'setNote', note: e.target.value })}
              />
            </label>
          </>
        )}

        {displayError && <div className="notice err" role="alert">{displayError}</div>}

        <div className="row st-wrap" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-g" disabled={locked} onClick={cancel}>Huỷ</button>
          <button type="button" className="btn btn-p" disabled={locked || !canSubmit} onClick={() => void handleSubmit()}>
            <Check className="ic" />{locked ? 'Đang gửi…' : 'Gửi yêu cầu'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
