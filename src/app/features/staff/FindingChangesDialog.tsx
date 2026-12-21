"use client";

import { useEffect, useRef, useState } from 'react';
import { GitCompare } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import type * as B from '@/app/types/backendContracts';
import VersionComparison from './VersionComparison';

type Findings = readonly Pick<B.ModerationFindingDto, 'storyVersionId'>[];

export function pickCompareTargets(findings: Findings, versions: readonly Pick<B.SavedStoryVersionDto, 'id' | 'isCurrent'>[]) {
  const from = findings[0]?.storyVersionId;
  const to = versions.find(v => v.isCurrent)?.id;
  return from && to && from !== to ? { from, to } : null;
}

type View = { state: 'loading' } | { state: 'error'; message: string } | { state: 'missing' }
  | { state: 'ready'; comparison: B.PublicVersionComparisonDto };

export default function FindingChangesDialog({ storyId, findings }: { storyId: number; findings: Findings }) {
  const [view, setView] = useState<View | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const load = async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setView({ state: 'loading' });
    const history = await creatorPublicationService.history(storyId, signal);
    if (signal.aborted) return;
    if (!history.success || !history.data) {
      setView({ state: 'error', message: history.message || 'Không tải được lịch sử phiên bản.' });
      return;
    }
    const targets = pickCompareTargets(findings, history.data);
    if (!targets) return setView({ state: 'missing' });
    const result = await creatorPublicationService.compareHistory(storyId, targets.from, targets.to, signal);
    if (signal.aborted) return;
    setView(result.success && result.data
      ? { state: 'ready', comparison: result.data }
      : { state: 'error', message: result.message || 'Không so sánh được phiên bản.' });
  };

  return (
    <>
      <button type="button" className="btn btn-s" onClick={() => void load()}>
        <GitCompare className="ic" />Xem thay đổi so với bản bị yêu cầu sửa
      </button>
      {view && (
        <Dialog title="Thay đổi so với bản bị yêu cầu sửa" wide className="st-dlg"
          onClose={() => { pending.current?.abort(); setView(null); }}>
          {view.state === 'loading' && <p role="status">Đang so sánh hai phiên bản…</p>}
          {view.state === 'missing' && <p role="status">Chưa có bản chỉnh sửa để so sánh. Hãy bấm Tạo bản chỉnh sửa trước.</p>}
          {view.state === 'error' && (
            <div role="alert" className="notice err" data-inline-notice>
              {view.message} <button className="btn btn-s" type="button" onClick={() => void load()}>Tải lại</button>
            </div>
          )}
          {view.state === 'ready' && <VersionComparison data={view.comparison} viewer="creator" />}
        </Dialog>
      )}
    </>
  );
}
