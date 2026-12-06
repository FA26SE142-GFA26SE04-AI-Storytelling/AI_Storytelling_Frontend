'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Select from '@/app/components/Select';
import { moderationService } from '@/app/services/moderationService';
import type * as B from '@/app/types/backendContracts';
import { violatedPartLabel } from './ModerationStoryOutcomeFields';
import SavedInputReviewCard from './SavedInputReviewCard';
import { fmt, Page } from './ui';

const SAVED_INPUT_FILTER = [
  { value: 'all', label: 'Mọi hồ sơ' },
  { value: 'true', label: 'Có đầu vào AI đã lưu' },
  { value: 'false', label: 'Không có đầu vào AI' },
] as const;

const REUSE_FILTER = [
  { value: 'all', label: 'Mọi trạng thái dùng lại' },
  { value: 'true', label: 'Đã cho phép dùng lại' },
  { value: 'false', label: 'Chưa cho phép dùng lại' },
] as const;

export default function RemovalRecordsReuseView({ onBackToQueue }: { onBackToQueue: () => void }) {
  const [hasSavedInput, setHasSavedInput] = useState<'all' | 'true' | 'false'>('all');
  const [ideaReuseAllowed, setIdeaReuseAllowed] = useState<'all' | 'true' | 'false'>('all');
  const [pageIndex, setPageIndex] = useState(1);
  const [data, setData] = useState<B.PagedResult<B.RemovalRecordSummaryDto> | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  const load = useCallback((signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    void moderationService.listRemovalRecords({
      pageIndex,
      pageSize: 20,
      ...(hasSavedInput !== 'all' ? { hasSavedInput: hasSavedInput === 'true' } : {}),
      ...(ideaReuseAllowed !== 'all' ? { ideaReuseAllowed: ideaReuseAllowed === 'true' } : {}),
    }, signal).then((r) => {
      if (signal?.aborted) return;
      setLoading(false);
      if (!r.success || !r.data) {
        setError(r.message || 'Không tải được danh sách truyện đã gỡ & khóa.');
        return;
      }
      setData(r.data);
      setSelectedId((prev) => (prev != null && r.data!.items.some((x) => x.storyId === prev) ? prev : r.data!.items[0]?.storyId ?? null));
    });
  }, [pageIndex, hasSavedInput, ideaReuseAllowed]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, tick]);

  const items = data?.items ?? [];
  const current = items.find((i) => i.storyId === selectedId) ?? null;

  return (
    <Page
      title="Hồ sơ gỡ truyện & dùng lại ý tưởng"
      actions={(
        <div className="row st-wrap">
          <button type="button" className="btn btn-s" onClick={onBackToQueue}>Theo nguồn hàng đợi</button>
          <button type="button" className="btn btn-g" disabled={loading} onClick={() => setTick((n) => n + 1)}>
            <RefreshCw className="ic" />Tải lại
          </button>
        </div>
      )}
    >
      <div className="mod-filter-row" style={{ marginBottom: 12 }}>
        <Select<'all' | 'true' | 'false'>
          ariaLabel="Lọc theo đầu vào AI"
          value={hasSavedInput}
          options={[...SAVED_INPUT_FILTER]}
          onChange={(v) => { setHasSavedInput(v); setPageIndex(1); }}
        />
        <Select<'all' | 'true' | 'false'>
          ariaLabel="Lọc theo quyền dùng lại ý tưởng"
          value={ideaReuseAllowed}
          options={[...REUSE_FILTER]}
          onChange={(v) => { setIdeaReuseAllowed(v); setPageIndex(1); }}
        />
      </div>

      {error && <p className="notice err" role="alert">{error}</p>}

      <div className="mod-grid">
        <div className="st-list">
          {loading && items.length === 0 && <p className="sub" role="status">Đang tải danh sách…</p>}
          {!loading && items.length === 0 && <p className="sub">Không có truyện đã gỡ &amp; khóa nào khớp bộ lọc.</p>}
          {items.map((item) => (
            <button
              key={item.storyId}
              type="button"
              className={`st-item${selectedId === item.storyId ? ' on' : ''}`}
              onClick={() => setSelectedId(item.storyId)}
            >
              <span className="st-item-top">
                <b className="st-item-title">{item.title || `Truyện #${item.storyId}`}</b>
                <span className={`pill ${item.currentReview?.isAllowed ? 'ok' : item.hasSavedInput ? 'wait' : 'draft'}`}>
                  {item.currentReview?.isAllowed ? 'Cho phép dùng lại' : item.hasSavedInput ? 'Có đầu vào AI' : 'Không có đầu vào'}
                </span>
              </span>
              {item.authorName && <span className="st-item-author">Tác giả: {item.authorName}</span>}
              <small className="st-due">Gỡ lúc: {fmt(item.archivedAt)}</small>
            </button>
          ))}
          {data && data.totalPages > 1 && (
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
              <button type="button" className="btn btn-g" disabled={pageIndex <= 1} onClick={() => setPageIndex((p) => p - 1)}>Trước</button>
              <span className="sub">Trang {data.pageIndex}/{data.totalPages}</span>
              <button type="button" className="btn btn-g" disabled={!data.hasNextPage} onClick={() => setPageIndex((p) => p + 1)}>Sau</button>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {current ? (
            <>
              <div className="st-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="row st-wrap" style={{ justifyContent: 'space-between' }}>
                  <b>{current.title || `Truyện #${current.storyId}`}</b>
                  <span className="pill flag">Đã gỡ &amp; khóa</span>
                </div>
                <div className="st-facts">
                  {current.authorName && <div><small>Tác giả</small><b>{current.authorName}</b></div>}
                  {current.targetVersionNo != null && <div><small>Phiên bản</small><b>V{current.targetVersionNo}</b></div>}
                  <div><small>Thời điểm gỡ</small><b>{fmt(current.archivedAt)}</b></div>
                </div>
                {(current.violatedParts?.length ?? 0) > 0 && (
                  <div className="row st-wrap" style={{ gap: 4 }}>
                    {current.violatedParts!.map((p) => <span key={p} className="pill flag">{violatedPartLabel(p)}</span>)}
                  </div>
                )}
                {current.decisionReason && <p className="mod-pre">Lý do gỡ: {current.decisionReason}</p>}
              </div>
              <SavedInputReviewCard
                key={current.storyId}
                storyId={current.storyId}
                storyTitle={current.title}
                onUpdated={() => setTick((n) => n + 1)}
              />
            </>
          ) : (
            <div className="st-card"><p className="sub">Chọn một truyện đã gỡ để xem và đánh giá lại đầu vào AI.</p></div>
          )}
        </div>
      </div>
    </Page>
  );
}
