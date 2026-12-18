'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type * as B from '@/app/types/backendContracts';
import type { ApiResponse } from '@/app/types/auth';
import { parentOutlineExpansionService as api } from '@/app/services/parentOutlineExpansionService';

/** Backend ghi lại các lỗi AI này trên dòng expansion (Failed) rồi mới trả 502/504, nên kết quả đã rõ, không phải "chưa biết". */
const RECORDED_AI_FAILURES = ['AI_TIMEOUT', 'AI_OUTPUT_INVALID', 'AI_OUTPUT_REJECTED', 'AI_SERVICE_UNAVAILABLE'];
export const isRecordedAiFailure = (errors?: string[] | null) => !!errors?.some(code => RECORDED_AI_FAILURES.includes(code));
/** Chỉ mất kết nối hoặc lỗi máy chủ không kèm mã lỗi AI đã biết mới là "không rõ kết quả" (được gửi lại cùng operationId). */
export const isUncertainFailure = (status: number | undefined, errors?: string[] | null) =>
  status === 0 || ((status ?? 0) >= 500 && !isRecordedAiFailure(errors));

export function useOutlineExpansion(storyId: number) {
  const [expansion, setExpansion] = useState<B.OutlineExpansionDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef<(() => Promise<ApiResponse<B.OutlineExpansionDto>>) | null>(null);
  const running = useRef(false);
  const epoch = useRef(0);
  const latest = useRef<B.OutlineExpansionDto | null>(null);
  /** Lệnh draft đang treo (backend giữ kết nối tới khi AI viết xong). Polling hỏi tiếp trong lúc này, không đợi phản hồi của lệnh. */
  const [drafting, setDrafting] = useState<{ id: number; revision: number } | null>(null);
  const draftingRef = useRef<{ id: number; revision: number } | null>(null);
  const watchDraft = (value: { id: number; revision: number } | null) => { draftingRef.current = value; setDrafting(value); };
  const update = (value: B.OutlineExpansionDto) => { latest.current = value; setExpansion(value); };
  useEffect(() => { const epochRef = epoch; const token = ++epochRef.current; running.current = false; latest.current = null; pending.current = null; draftingRef.current = null; setDrafting(null); setExpansion(null); setMessage(''); setUncertain(false); setTimedOut(false); return () => {
    const current = latest.current;
    if (current?.isRunning) void api.cancel(storyId, current.expansionId, { operationId: crypto.randomUUID(), expectedTaskRevision: current.taskRevision });
    if (epochRef.current === token) ++epochRef.current;
  }; }, [storyId]);

  const execute = useCallback(async (call: () => Promise<ApiResponse<B.OutlineExpansionDto>>) => {
    if (running.current) return null;
    running.current = true; setBusy(true); setMessage('');
    const token = epoch.current;
    const response = await call();
    if (token !== epoch.current) return null;
    running.current = false; setBusy(false);
    if (response.success && response.data) update(response.data);
    else setMessage(response.errors?.[0] ?? response.message);
    const unknown = !response.success && isUncertainFailure(response.status, response.errors);
    pending.current = unknown ? call : null; setUncertain(unknown);
    return response;
  }, []);
  const refresh = useCallback(async () => {
    const id = latest.current?.expansionId;
    if (!id) return;
    const response = await execute(() => api.get(storyId, id));
    if (response?.success) setTimedOut(false);
  }, [execute, storyId]);
  useEffect(() => {
    const id = expansion?.expansionId;
    const watching = drafting && drafting.id === id ? drafting : null;
    if (id === undefined || (!expansion?.isRunning && !watching) || (uncertain && !watching)) return;
    let attempts = 0; let alive = true;
    const timer = setInterval(async () => {
      // Đang có lệnh khác (huỷ, đóng, tải lại) thì đợi; lệnh draft đang treo thì vẫn hỏi tiếp.
      if (!alive || (running.current && !watching)) return;
      if (++attempts > 40) { setTimedOut(true); clearInterval(timer); return; }
      const response = await api.get(storyId, id);
      if (!alive) return;
      const done = !!response.success && !!response.data && !response.data.isRunning && response.data.taskRevision > (watching?.revision ?? -1) &&
        ['Ready', 'Failed', 'Closed'].includes(response.data.status);
      if (watching && done) {
        // GET đã thấy lệnh xong: nhả khoá theo GET, phản hồi trễ của lệnh draft bị bỏ qua (đổi epoch).
        ++epoch.current; running.current = false; pending.current = null; watchDraft(null);
        setBusy(false); setUncertain(false); setMessage('');
      }
      if (response.success && response.data) { update(response.data); if (!response.data.isRunning && (!watching || done)) clearInterval(timer); }
      else if (isUncertainFailure(response.status, response.errors)) { setUncertain(true); setMessage(response.message); clearInterval(timer); }
      else { setMessage(response.errors?.[0] ?? response.message); clearInterval(timer); }
    }, 2500);
    return () => { alive = false; clearInterval(timer); };
    // Chỉ dựng lại vòng hỏi khi đổi dòng, đổi trạng thái chạy hoặc lệnh draft treo, để giữ bộ đếm 40 lượt.
  }, [expansion?.expansionId, expansion?.isRunning, drafting, storyId, uncertain]);

  const start = async (body: B.CreateOutlineExpansionRequest) => {
    if (running.current || uncertain) return;
    setTimedOut(false);
    const created = await execute(() => api.create(storyId, body));
    if (!created?.success || !created.data) return;
    const id = created.data.expansionId;
    const command = { operationId: crypto.randomUUID(), expectedTaskRevision: created.data.taskRevision };
    watchDraft({ id, revision: created.data.taskRevision });
    const drafted = await execute(() => api.draft(storyId, id, command));
    if (drafted && !isUncertainFailure(drafted.status, drafted.errors)) watchDraft(null);
    // Lần viết đã thất bại ở backend: lấy dòng Failed về để hiện đúng lỗi và cho "Viết lại" bằng một lần tạo mới.
    if (drafted && !drafted.success && isRecordedAiFailure(drafted.errors) && latest.current?.expansionId === id) {
      const synced = await api.get(storyId, id);
      if (synced.success && synced.data && latest.current?.expansionId === id) update(synced.data);
    }
    return drafted;
  };
  const command = async (kind: 'cancel' | 'close') => {
    const current = latest.current;
    if (!current || running.current || uncertain) return;
    const payload = { operationId: crypto.randomUUID(), expectedTaskRevision: current.taskRevision };
    if (kind === 'cancel') setCancelBusy(true);
    const response = await execute(() => api[kind](storyId, current.expansionId, payload));
    if (kind === 'cancel') setCancelBusy(false);
    return response;
  };
  const retry = async () => {
    const call = pending.current;
    if (!call) return;
    const response = await execute(call);
    if (response?.success && response.data?.status === 'Open') {
      const command = { operationId: crypto.randomUUID(), expectedTaskRevision: response.data.taskRevision };
      await execute(() => api.draft(storyId, response.data!.expansionId, command));
    }
  };
  return { expansion, busy, uncertain, timedOut, cancelBusy, message, start, refresh,
    retry, cancel: () => command('cancel'), close: () => command('close') };
}
