'use client';

import { useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldAlert } from 'lucide-react';
import { showToast } from '@/app/lib/toast';
import { moderationService } from '@/app/services/moderationService';
import type * as B from '@/app/types/backendContracts';
import { violatedPartLabel } from './ModerationStoryOutcomeFields';
import { fmt } from './ui';

export function hasInputViolation(violatedParts?: readonly string[] | null): boolean {
  return Boolean(violatedParts?.includes('input'));
}

export function canEnableIdeaReuse(
  detail: Pick<B.SavedInputReviewDetailDto, 'hasSavedInput' | 'violatedParts'> | null | undefined,
  noCopyrightInfringement: boolean,
  noBlockedSensitiveContent: boolean,
): boolean {
  return Boolean(
    detail?.hasSavedInput &&
    noCopyrightInfringement &&
    noBlockedSensitiveContent &&
    !hasInputViolation(detail.violatedParts),
  );
}

export function validateSavedInputReview(input: {
  detail: Pick<B.SavedInputReviewDetailDto, 'hasSavedInput' | 'violatedParts'> | null | undefined;
  noCopyrightInfringement: boolean;
  noBlockedSensitiveContent: boolean;
  allowReuse: boolean;
  reason: string;
}): string | null {
  if (!input.detail?.hasSavedInput) return 'Truyện này không có đầu vào AI đã lưu.';
  if (input.allowReuse) {
    if (hasInputViolation(input.detail.violatedParts)) {
      return 'Không thể cho phép dùng lại ý tưởng vì phần Đầu vào / ý tưởng đã bị đánh dấu vi phạm.';
    }
    if (!input.noCopyrightInfringement || !input.noBlockedSensitiveContent) {
      return 'Cần xác nhận không vi phạm bản quyền và không chứa nội dung nhạy cảm bị chặn trước khi mở quyền dùng lại ý tưởng.';
    }
  }
  const trimmed = input.reason.trim();
  if (!trimmed) return 'Vui lòng nhập lý do đánh giá đầu vào.';
  if (trimmed.length > 1000) return 'Lý do đánh giá tối đa 1.000 ký tự.';
  return null;
}

export default function SavedInputReviewCard({
  storyId,
  storyTitle,
  initialDetail,
  onUpdated,
}: {
  storyId: number;
  storyTitle?: string | null;
  initialDetail?: B.SavedInputReviewDetailDto | null;
  onUpdated?: (review: B.IdeaReuseReviewDto) => void;
}) {
  const [detail, setDetail] = useState<B.SavedInputReviewDetailDto | null>(initialDetail ?? null);
  const [loading, setLoading] = useState(!initialDetail);
  const [loadError, setLoadError] = useState('');
  const [notLocked, setNotLocked] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [noCopyright, setNoCopyright] = useState(initialDetail?.currentReview?.noCopyrightInfringement ?? false);
  const [noSensitive, setNoSensitive] = useState(initialDetail?.currentReview?.noBlockedSensitiveContent ?? false);
  const [allowReuse, setAllowReuse] = useState(initialDetail?.currentReview?.isAllowed ?? false);
  const [reason, setReason] = useState(initialDetail?.currentReview?.reason ?? '');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (initialDetail) {
      setDetail(initialDetail);
      setLoading(false);
      setLoadError('');
      setNoCopyright(initialDetail.currentReview?.noCopyrightInfringement ?? false);
      setNoSensitive(initialDetail.currentReview?.noBlockedSensitiveContent ?? false);
      setAllowReuse(initialDetail.currentReview?.isAllowed ?? false);
      setReason(initialDetail.currentReview?.reason ?? '');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    setNotLocked(false);
    void moderationService.getSavedInputReview(storyId, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setLoading(false);
      if (!r.success || !r.data) {
        // Truyện chưa bị gỡ và khóa là tình huống bình thường, không phải lỗi.
        if (r.errors?.includes('IDEA_REUSE_STORY_NOT_LOCKED')) {
          setNotLocked(true);
          return;
        }
        setLoadError(r.message || 'Không tải được hồ sơ đầu vào AI.');
        return;
      }
      setDetail(r.data);
      setNoCopyright(r.data.currentReview?.noCopyrightInfringement ?? false);
      setNoSensitive(r.data.currentReview?.noBlockedSensitiveContent ?? false);
      setAllowReuse(r.data.currentReview?.isAllowed ?? false);
      setReason(r.data.currentReview?.reason ?? '');
    });
    return () => controller.abort();
  }, [storyId, reloadTick, initialDetail]);

  if (loading) {
    return (
      <div className="st-card">
        <p className="sub" role="status">Đang tải đầu vào AI đã lưu…</p>
      </div>
    );
  }

  if (notLocked) {
    return (
      <div className="st-card">
        <div className="notice" role="status" data-inline-notice>
          <b>Chưa cần đánh giá lúc này</b>
          <p>
            Truyện này chưa bị gỡ và khóa. Mục này dùng được sau khi truyện có quyết định “Gỡ truyện vi phạm &amp; khóa”.
          </p>
          <p>
            Khi đó, bạn mở Thư viện → Hồ sơ gỡ truyện để xem ý tưởng gốc và quyết định có cho Creator dùng lại không.
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !detail) {
    return (
      <div className="st-card">
        <p className="notice err" role="alert" data-inline-notice>{loadError || 'Không có dữ liệu đầu vào.'}</p>
        <button type="button" className="btn btn-s" onClick={() => setReloadTick((n) => n + 1)}>
          <RefreshCw className="ic" />Tải lại
        </button>
      </div>
    );
  }

  const inputViolated = hasInputViolation(detail.violatedParts);
  const reuseEligible = canEnableIdeaReuse(detail, noCopyright, noSensitive);
  const effectiveAllowReuse = reuseEligible && allowReuse;
  const saved = detail.savedInput;

  const submit = async () => {
    const err = validateSavedInputReview({
      detail,
      noCopyrightInfringement: noCopyright,
      noBlockedSensitiveContent: noSensitive,
      allowReuse: effectiveAllowReuse,
      reason,
    });
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    setBusy(true);
    const r = await moderationService.updateSavedInputReview(storyId, {
      noCopyrightInfringement: noCopyright,
      noBlockedSensitiveContent: noSensitive,
      allowReuse: effectiveAllowReuse,
      reason: reason.trim(),
    });
    setBusy(false);
    if (!r.success || !r.data) {
      setFormError(r.message || 'Không lưu được đánh giá đầu vào.');
      return;
    }
    const savedReview = r.data;
    setDetail((prev) => prev ? {
      ...prev,
      currentReview: savedReview,
      history: [savedReview, ...(prev.history ?? [])],
    } : prev);
    showToast(
      savedReview.isAllowed
        ? 'Đã lưu đánh giá và mở quyền Creator dùng lại ý tưởng (truyện gốc vẫn khóa).'
        : 'Đã lưu đánh giá đầu vào (không mở quyền dùng lại ý tưởng).',
      'ok',
    );
    onUpdated?.(savedReview);
  };

  return (
    <div className="st-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="row st-wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <b>Đánh giá đầu vào AI</b>
        <div className="row st-wrap" style={{ gap: 6 }}>
          {detail.storyLocked && <span className="pill flag">Truyện gốc đã gỡ &amp; khóa</span>}
          {detail.currentReview && (
            <span className={`pill ${detail.currentReview.isAllowed ? 'ok' : 'wait'}`}>
              {detail.currentReview.isAllowed ? 'Cho phép dùng lại ý tưởng' : 'Chưa cho phép dùng lại'}
            </span>
          )}
        </div>
      </div>

      {storyTitle && <small className="sub">Truyện: <b>{storyTitle}</b> (#{storyId})</small>}

      {(detail.violatedParts?.length ?? 0) > 0 && (
        <div className="row st-wrap" style={{ alignItems: 'center', gap: 6 }}>
          <small className="sub">Phần vi phạm đã ghi nhận:</small>
          {detail.violatedParts!.map((part) => (
            <span key={part} className="pill flag">{violatedPartLabel(part)}</span>
          ))}
        </div>
      )}

      {!detail.hasSavedInput || !saved ? (
        <div className="notice warn" role="status" data-inline-notice>
          <span>
            Truyện này không có đầu vào AI đã lưu nên không thể mở quyền dùng lại ý tưởng.
          </span>
        </div>
      ) : (
        <>
          <div className="st-quote" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <small>Đầu vào AI đã lưu</small>
            <div><small>Ý tưởng câu chuyện:</small><p className="mod-pre">{saved.topic || '—'}</p></div>
            <div><small>Bài học:</small><p className="mod-pre">{saved.lesson || '—'}</p></div>
            <div className="st-facts">
              <div><small>Thể loại</small><b>{saved.genre || '—'}</b></div>
              <div><small>Nhân vật</small><b>{saved.characters.length ? saved.characters.join(', ') : '—'}</b></div>
              <div><small>Bối cảnh</small><b>{saved.setting || '—'}</b></div>
            </div>
          </div>

          {inputViolated && (
            <div className="notice err" role="alert" data-inline-notice>
              <ShieldAlert className="ic" />
              <span>Phần vi phạm có bao gồm Đầu vào / ý tưởng nên không được phép mở quyền dùng lại ý tưởng.</span>
            </div>
          )}

          <div className="field" role="group" aria-label="Điều kiện kiểm tra đầu vào">
            <span className="lbl">Kiểm tra bắt buộc</span>
            <label className="row" style={{ gap: 8, cursor: busy ? 'not-allowed' : 'pointer' }}>
              <input
                type="checkbox"
                checked={noCopyright}
                disabled={busy}
                onChange={(e) => {
                  const next = e.target.checked;
                  setNoCopyright(next);
                  if (!next) setAllowReuse(false);
                  setFormError('');
                }}
              />
              <span>Không vi phạm bản quyền</span>
            </label>
            <label className="row" style={{ gap: 8, cursor: busy ? 'not-allowed' : 'pointer' }}>
              <input
                type="checkbox"
                checked={noSensitive}
                disabled={busy}
                onChange={(e) => {
                  const next = e.target.checked;
                  setNoSensitive(next);
                  if (!next) setAllowReuse(false);
                  setFormError('');
                }}
              />
              <span>Không chứa nội dung nhạy cảm bị chặn</span>
            </label>
          </div>

          <label className="row" style={{ gap: 8, cursor: busy || !reuseEligible ? 'not-allowed' : 'pointer' }}>
            <input
              type="checkbox"
              checked={effectiveAllowReuse}
              disabled={busy || !reuseEligible}
              onChange={(e) => {
                setAllowReuse(e.target.checked);
                setFormError('');
              }}
            />
            <b>Cho phép Creator dùng lại ý tưởng</b>
          </label>

          <label className="field">
            <span className="lbl">Lý do đánh giá đầu vào ({reason.length}/1000)</span>
            <textarea
              className="inp"
              rows={3}
              maxLength={1000}
              disabled={busy}
              value={reason}
              onChange={(e) => { setReason(e.target.value); setFormError(''); }}
            />
          </label>

          {formError && <div className="notice err" role="alert" data-inline-notice>{formError}</div>}

          <div className="row st-wrap">
            <button type="button" className="btn btn-p" disabled={busy || !reason.trim()} onClick={() => void submit()}>
              <Check className="ic" />{busy ? 'Đang lưu…' : 'Lưu đánh giá đầu vào'}
            </button>
          </div>

          {(detail.history?.length ?? 0) > 0 && (
            <div className="field">
              <span className="lbl">Lịch sử đánh giá đầu vào</span>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {detail.history!.map((entry) => (
                  <li key={entry.reviewId}>
                    <b>{entry.isAllowed ? 'Cho phép dùng lại ý tưởng' : 'Chưa cho phép dùng lại'}</b>
                    {entry.reviewerName ? ` · ${entry.reviewerName}` : ''}
                    <div><span>{entry.reason}</span></div>
                    <small style={{ opacity: 0.8 }}>{fmt(entry.reviewedAt)}</small>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
