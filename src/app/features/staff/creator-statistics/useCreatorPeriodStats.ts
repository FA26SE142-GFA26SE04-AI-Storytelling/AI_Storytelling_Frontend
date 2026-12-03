'use client';

import { useEffect, useState } from 'react';
import type { Period } from '@/app/lib/monthPeriods';
import { showToast } from '@/app/lib/toast';
import type { ApiResponse } from '@/app/types/auth';
import { previousPeriod } from './creatorStatsPeriods';

type LoadStats<T> = (start: string, end: string, signal: AbortSignal) => Promise<ApiResponse<T>>;
type Snapshot<T> = {
  key: string;
  data: T;
  previous: T | null;
  previousLabel: string | null;
};

export function useCreatorPeriodStats<T>(load: LoadStats<T>, period: Period, compare = true) {
  const { preset, start, end } = period;
  const comparison = compare ? previousPeriod(period, new Date()) : null;
  const previousStart = comparison?.start;
  const previousEnd = comparison?.end;
  const previousLabel = comparison?.label ?? null;
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([preset, start, end, previousStart, previousEnd, attempt]);
  const [current, setCurrent] = useState<Snapshot<T> | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let previous: T | null = null;

    function fail(message: string) {
      if (signal.aborted) return;
      setFailure({ key, message });
      showToast(message, 'err');
    }

    load(start, end, signal)
      .then((result) => {
        if (signal.aborted) return;
        if (result.success && result.data != null) {
          setCurrent({ key, data: result.data, previous, previousLabel });
        } else {
          fail(result.message || 'Không tải được thống kê.');
        }
      })
      .catch((error: unknown) => fail(error instanceof Error ? error.message : 'Không tải được thống kê.'));

    if (previousStart && previousEnd) {
      load(previousStart, previousEnd, signal)
        .then((result) => {
          if (signal.aborted || !result.success || result.data == null) return;
          const data = result.data;
          previous = data;
          setCurrent((snapshot) => snapshot?.key === key ? { ...snapshot, previous: data } : snapshot);
        })
        .catch(() => {
          // Số kỳ này vẫn hiển thị khi kỳ trước không tải được.
        });
    }

    return () => controller.abort();
  }, [load, start, end, previousStart, previousEnd, previousLabel, key]);

  const error = failure?.key === key ? failure.message : null;
  return {
    data: current?.data ?? null,
    previous: current?.previous ?? null,
    previousLabel: current?.previousLabel ?? null,
    loading: current?.key !== key && error === null,
    error,
    retry: () => setAttempt((value) => value + 1),
  };
}
