import { useEffect, useEffectEvent, useState } from 'react';
import type { StatsFilterValue } from '@/app/components/stats/StatsFilterBar';
import { showToast } from '@/app/lib/toast';
import type { CommonStatsQuery } from '@/app/types/adminStatistics';
import type { ApiResponse } from '@/app/types/auth';

export function toCommonQuery({ range, groupBy, compare }: StatsFilterValue): CommonStatsQuery {
  const { from, to } = range;
  return groupBy === 'auto' ? { from, to, compare } : { from, to, groupBy, compare };
}

export function useAdminStats<Q, T>(
  load: (q: Q, signal: AbortSignal) => Promise<ApiResponse<T>>,
  query: Q | null,
): { data: T | null; loading: boolean; error: boolean; retry: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(query !== null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const queryKey = query === null ? null : JSON.stringify(query);
  const loadLatest = useEffectEvent(load);

  useEffect(() => {
    setError(false);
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
        } else {
          reportError(response.message || fallback);
        }
      } catch {
        reportError(fallback);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void run(JSON.parse(queryKey) as Q);
    return () => controller.abort();
  }, [queryKey, attempt]);

  return { data, loading, error, retry: () => setAttempt((current) => current + 1) };
}
