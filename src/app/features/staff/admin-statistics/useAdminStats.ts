import { useEffect, useEffectEvent, useState } from 'react';
import type { StatsFilterValue } from '@/app/components/stats/StatsFilterBar';
import type { StatPreset } from '@/app/lib/statPeriods';
import { showToast } from '@/app/lib/toast';
import type { CommonStatsQuery } from '@/app/types/adminStatistics';
import type { ApiResponse } from '@/app/types/auth';

export function toCommonQuery({ range, groupBy }: StatsFilterValue): CommonStatsQuery {
  const { from, to, preset } = range;
  // Toàn thời gian không có kỳ trước để so.
  const compare = preset !== 'all';
  return groupBy === 'auto' ? { from, to, compare } : { from, to, groupBy, compare };
}

export function useAdminStats<Q, T>(
  load: (q: Q, signal: AbortSignal) => Promise<ApiResponse<T>>,
  query: Q | null,
  preset?: StatPreset,
): { data: T | null; loading: boolean; error: boolean; forbidden: boolean; retry: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(query !== null);
  const [error, setError] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const queryKey = query === null ? null : JSON.stringify([query, preset]);
  const loadLatest = useEffectEvent(load);

  useEffect(() => {
    setError(false);
    setForbidden(false);
    setLoading(queryKey !== null);
    if (queryKey === null) return;

    const controller = new AbortController();
    const { signal } = controller;
    const fallback = 'Không tải được số liệu.';

    function reportError(message: string) {
      if (signal.aborted) return;
      setError(true);
      showToast(message, 'err');
    }

    async function run(request: Q) {
      try {
        const response = await loadLatest(request, signal);
        if (signal.aborted) return;
        if (response.success && response.data !== null) {
          setData(() => response.data);
        } else if (response.status === 403) {
          setForbidden(true); // thiếu quyền: ẩn khối, không báo lỗi
        } else {
          reportError(response.message || fallback);
        }
      } catch {
        reportError(fallback);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    const [request] = JSON.parse(queryKey) as [Q, StatPreset | null];
    void run(request);
    return () => controller.abort();
  }, [queryKey, attempt]);

  return { data, loading, error, forbidden, retry: () => setAttempt((current) => current + 1) };
}
