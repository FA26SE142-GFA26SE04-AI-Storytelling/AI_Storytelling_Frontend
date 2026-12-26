"use client";

import { useEffect, useRef, useState } from 'react';
import { storyHistoryService, type SavedVersion } from '@/app/services/storyHistoryService';
import type * as B from '@/app/types/backendContracts';
import VersionComparison, { comparisonTitle } from './VersionComparison';

type Findings = readonly Pick<B.ModerationFindingDto, 'storyVersionId'>[];

export function pickCompareTargets(findings: Findings, versions: readonly Pick<SavedVersion, 'id' | 'isCurrent'>[]) {
  const from = findings[0]?.storyVersionId;
  const to = versions.find(v => v.isCurrent)?.id;
  return from && to && from !== to ? { from, to } : null;
}

type View = { state: 'loading' } | { state: 'error'; message: string } | { state: 'missing' }
  | { state: 'ready'; comparison: B.PublicVersionComparisonDto };

/** So sánh bản hiện tại với bản bị yêu cầu sửa; null = đã huỷ. */
export async function compareWithReviewed(storyId: number, findings: Findings, signal: AbortSignal): Promise<Exclude<View, { state: 'loading' }> | null> {
  const history = await storyHistoryService.list('creator', storyId, signal);
  if (signal.aborted) return null;
  if (!history.success || !history.data) return { state: 'error', message: history.message || 'Không tải được lịch sử phiên bản.' };
  const targets = pickCompareTargets(findings, history.data);
  if (!targets) return { state: 'missing' };
  const result = await storyHistoryService.compare('creator', storyId, targets.from, targets.to, signal);
  if (signal.aborted) return null;
  return result.success && result.data
    ? { state: 'ready', comparison: result.data }
    : { state: 'error', message: result.message || 'Không so sánh được phiên bản.' };
}

/** So sánh bản đang sửa với bản bị yêu cầu sửa. `view` null = chưa mở. */
export function useFindingChanges(storyId: number) {
  const [view, setView] = useState<View | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const open = async (findings: Findings) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setView({ state: 'loading' });
    const next = await compareWithReviewed(storyId, findings, controller.signal);
    if (next) setView(next);
  };

  const close = () => { pending.current?.abort(); setView(null); };
  return { view, open, close };
}

export const changesTitle = (view: View) => view.state === 'ready' ? comparisonTitle(view.comparison) : 'Thay đổi so với bản bị yêu cầu sửa';

export default function FindingChanges({ view, onRetry }: { view: View; onRetry: () => void }) {
  if (view.state === 'loading') return <p role="status">Đang so sánh hai phiên bản…</p>;
  if (view.state === 'missing') return <p role="status">Chưa có bản chỉnh sửa để so sánh. Hãy bấm Tạo bản chỉnh sửa trước.</p>;
  if (view.state === 'error') return (
    <div role="alert" className="notice err" data-inline-notice>
      {view.message} <button className="btn btn-s" type="button" onClick={onRetry}>Tải lại</button>
    </div>
  );
  return <VersionComparison data={view.comparison} viewer="creator" showTitle={false} />;
}
