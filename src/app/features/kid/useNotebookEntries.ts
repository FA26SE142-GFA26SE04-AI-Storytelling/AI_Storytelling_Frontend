'use client';

import { useEffect, useState } from 'react';
import { childNotebookService } from '@/app/services/childReadingService';
import { showToast } from '@/app/lib/toast';
import type { NotebookEntry } from '@/app/types/childReading';

const NONE: NotebookEntry[] = [];

/** Sổ từ vựng của bé, chỉ tải khi `enabled`. Mỗi lần bật lại hoặc đổi `revision` đều lấy bản mới, không hiện lại bản cũ. */
export function useNotebookEntries(token: string, enabled: boolean, revision: number): { entries: NotebookEntry[]; loading: boolean } {
  const [loaded, setLoaded] = useState<{ token: string; revision: number; entries: NotebookEntry[] } | null>(null);
  const active = enabled && !!token;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    void childNotebookService.list(token, controller.signal).then((r) => {
      if (controller.signal.aborted) return;
      setLoaded({ token, revision, entries: r.success ? r.data ?? NONE : NONE });
      if (!r.success) showToast(r.message, 'err');
    });
    return () => {
      controller.abort();
      setLoaded(null);
    };
  }, [active, token, revision]);

  // Tính lúc vẽ: lần vẽ đầu sau khi bật đã là "đang tải", không nháy câu "chưa lưu từ nào".
  const ready = active && loaded?.token === token && loaded.revision === revision;
  return { entries: ready ? loaded.entries : NONE, loading: active && !ready };
}
