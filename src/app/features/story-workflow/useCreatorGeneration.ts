'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type * as B from '@/app/types/backendContracts';
import type { OutlineProgressDto } from '@/app/types/aiStory';
import type { ApiResponse } from '@/app/types/auth';
import { creatorInputService } from '@/app/services/creatorPublicationService';
import { isAiConcurrencyLimitResponse } from '@/app/services/aiStoryCreationService';
import { useStoryProgressPolling } from './useStoryProgressPolling';
import { loadSnapshot, snapshotStage, keepSnapshotPolling, pipelineFailure, type StatusSnapshot } from './generationSnapshot';
import { useAuth } from '@/app/context/AuthContext';
const continueInput = (p: B.AIStoryInputProgressDto) => ['pending_input','checking_input'].includes(p.inputStatus);
export function useCreatorGeneration(initialId: number | null) {
  const { user } = useAuth();
  const [id, setId] = useState(initialId);
  const [input, setInput] = useState<B.AIStoryInputProgressDto | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [concurrencyLimitReached, setConcurrencyLimitReached] = useState(false);
  const pending = useRef<B.SubmitCreatorAIStoryInputRequestDto | null>(null);
  const retryPayload = useRef<B.RetryAIStoryInputRequestDto | null>(null);
  const locked = useRef(false);
  const epoch = useRef(Symbol());
  useEffect(() => { epoch.current = Symbol(); return () => { epoch.current = Symbol(); }; }, [user?.id, initialId]);
  const requestId = input?.requestId ?? 0;
  const loadInput = useCallback((_id: number, signal: AbortSignal) => creatorInputService.progress(_id, requestId, signal), [requestId]);
  const check = useStoryProgressPolling(id !== null && input && continueInput(input) ? id : null, loadInput, continueInput);
  useEffect(() => { if (check.data) { setInput(check.data); setMessage(check.data.fallbackMessage ?? ''); } }, [check.data]);
  const activeId = id !== null && (!input || input.inputStatus === 'input_accepted') ? id : null;
  const shouldContinue = useCallback((s: StatusSnapshot) => keepSnapshotPolling(s), []);
  const snapshot = useStoryProgressPolling(activeId, loadSnapshot, shouldContinue, Infinity);
  const [receipt, setReceipt] = useState<{ storyId: number; previous: StatusSnapshot | null; snapshot: StatusSnapshot } | null>(null);
  const currentSnapshot = receipt?.storyId === activeId && receipt.previous === snapshot.data ? receipt.snapshot : snapshot.data;
  const stage = snapshotStage(currentSnapshot, false);
  const submit = async (body: B.SubmitCreatorAIStoryInputRequestDto) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage(''); setConcurrencyLimitReached(false); const run = epoch.current;
    // A changed payload gets a new key; a lost response reuses exactly the captured payload/key.
    if (!pending.current || JSON.stringify({ ...pending.current, idempotencyKey: '' }) !== JSON.stringify({ ...body, idempotencyKey: '' })) pending.current = body;
    const r = await creatorInputService.submit(pending.current);
    if (run !== epoch.current) return;
    locked.current = false; setBusy(false); setMessage(r.message);
    if (r.data) { setId(r.data.storyId); setInput(r.data); pending.current = null; setConcurrencyLimitReached(false); }
    else if (isAiConcurrencyLimitResponse(r)) { pending.current = null; setConcurrencyLimitReached(true); }
    return r;
  };
  const retry = async (creative: B.AIStoryCreativeInputDto) => {
    if (!input?.canRetry || locked.current) return;
    locked.current = true; setBusy(true); const run = epoch.current;
    if (!retryPayload.current) retryPayload.current = { ...creative, retryKey: `retry-${crypto.randomUUID()}` };
    const r = await creatorInputService.retry(input.storyId, input.requestId, retryPayload.current);
    if (r.status !== 0 || r.data) retryPayload.current = null;
    if (run !== epoch.current) return;
    locked.current = false; setBusy(false); setMessage(r.message);
    if (r.data) setInput(r.data);
  };
  const command = async (fn: () => Promise<ApiResponse<unknown>>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage(''); const run = epoch.current;
    const r = await fn(); if (run !== epoch.current) return;
    locked.current = false; setBusy(false); setMessage(r.message);
    if (r.success) snapshot.refresh();
    return r;
  };
  const refreshSnapshot = snapshot.refresh, refreshInput = check.refresh, snapshotData = snapshot.data;
  const applyOutlineProgress = useCallback((outline: OutlineProgressDto) => {
    setReceipt({
      storyId: outline.storyId,
      previous: snapshotData,
      snapshot: { outline, generation: snapshotData?.generation ?? null },
    });
    refreshSnapshot();
  }, [snapshotData, refreshSnapshot]);
  const refresh = useCallback(() => { refreshSnapshot(); refreshInput(); }, [refreshSnapshot, refreshInput]);
  return { id, input, stage, failure:pipelineFailure(currentSnapshot,stage), snapshot: currentSnapshot, error: snapshot.error ?? check.error, message, busy, concurrencyLimitReached, timedOut: snapshot.timedOut || check.timedOut, submit, retry, command, applyOutlineProgress, refresh };
}
