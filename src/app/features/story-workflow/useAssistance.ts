'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type * as B from '@/app/types/backendContracts';
import type { ApiResponse } from '@/app/types/auth';
import { parentAssistanceService } from '@/app/services/parentAssistanceService';
import { creatorAssistanceService } from '@/app/services/creatorAssistanceService';
import { useStoryProgressPolling } from './useStoryProgressPolling';
import { useAuth } from '@/app/context/AuthContext';
export function useAssistance(actor: 'parent' | 'creator', storyId: number) {
  const api = actor === 'parent' ? parentAssistanceService : creatorAssistanceService;
  const { user } = useAuth();
  const [taskId, setTaskId] = useState<number | null>(null);
  const [tasks, setTasks] = useState<B.PagedResult<B.AssistanceTaskSummary> | null>(null);
  const [steps, setSteps] = useState<B.PagedResult<B.AssistanceStepDto> | null>(null);
  const [taskPage, setTaskPage] = useState(1); const [stepPage, setStepPage] = useState(1);
  const [cancelBusy, setCancelBusy] = useState(false);
  const cancelling = useRef(false);
  const cancelPayload = useRef<B.CancelAssistanceRequest | null>(null);
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const [uncertain, setUncertain] = useState(false);
  const pending = useRef<(() => Promise<ApiResponse<unknown>>) | null>(null);
  const scope = useRef(Symbol()); const locked = useRef(false);
  const [revision, setRevision] = useState(0);
  /**
   * Lệnh đang treo chờ backend trả về (gợi ý / viết thử chạy AI và giữ kết nối tới khi xong).
   * Polling đọc ref này để hỏi tiếp trạng thái task, nên panel thấy kết quả ngay cả khi phản hồi của lệnh không về tới trình duyệt.
   */
  const inflight = useRef<{ taskId: number; revision: number } | null>(null);
  useEffect(() => {
    scope.current=Symbol();locked.current=false;pending.current=null;cancelPayload.current=null;cancelling.current=false;inflight.current=null;
    setTaskId(null);setTasks(null);setSteps(null);setBusy(false);setUncertain(false);setCancelBusy(false);setMessage('');
    return()=>{scope.current=Symbol();};
  },[actor,storyId,user?.id]);
  useEffect(() => { let alive=true; const controller = new AbortController();
    void api.list(storyId,taskPage,controller.signal).then(r => { if (alive) { setTasks(r.data); if (!r.success) setMessage(r.message); } });
    return () => { alive=false; controller.abort(); };
  }, [api,storyId,taskPage,user?.id,revision]);
  const load = useCallback((id: number, signal: AbortSignal) => api.get(storyId,id,signal), [api,storyId]);
  const running = useCallback((t: B.AssistanceTaskDto) => !!t.activeOperation || inflight.current?.taskId === t.taskId, []);
  const polling = useStoryProgressPolling(taskId,load,running);
  const task = polling.data;
  // GET cho thấy lệnh đang treo đã xong (không còn activeOperation, revision đã tăng): nhả khoá theo GET, bỏ qua phản hồi trễ của lệnh.
  useEffect(() => {
    const waiting = inflight.current;
    if (!task || !waiting || waiting.taskId !== task.taskId || task.activeOperation || task.taskRevision <= waiting.revision) return;
    inflight.current = null; scope.current = Symbol(); locked.current = false; pending.current = null;
    setBusy(false); setUncertain(false);
  }, [task]);
  useEffect(() => { if (!taskId) return; const controller = new AbortController(); let alive = true;
    void api.steps(storyId,taskId,stepPage,controller.signal).then(r => { if (alive) { setSteps(r.data); if (!r.success) setMessage(r.message); } });
    return () => { alive = false; controller.abort(); };
  }, [api,storyId,taskId,stepPage,task?.taskRevision]);
  /** Mã lỗi thô của AI không có ý nghĩa với người dùng, đổi sang câu tiếng Việt dễ hiểu. */
  const friendlyAiMessage = (m?: string) => {
    const code = (m ?? '').trim();
    if (/^AI_OUTPUT_INVALID$/i.test(code)) return 'AI trả về kết quả chưa dùng được. Bấm Thử lại để AI làm lại.';
    if (/^ASSISTANCE_DAILY_LIMIT$/i.test(code)) return 'Bạn đã dùng hết số lần trợ lý viết của hôm nay. Hãy thử lại vào ngày mai hoặc nâng cấp gói.';
    return m;
  };
  const execute = async <T,>(call: () => Promise<ApiResponse<T>>, watch?: { taskId: number; revision: number }) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setMessage(''); const run = scope.current;
    if (watch) { inflight.current = watch; polling.refresh(); }
    const r = await call(); if (scope.current !== run) return;
    locked.current = false; setBusy(false); setMessage(friendlyAiMessage(r.message) || (r.success ? 'Đã ghi nhận.' : 'Thao tác chưa hoàn tất.'));
    const unknown = r.status === 0 || (r.status ?? 0)>=500;
    // Kết quả chưa rõ: giữ inflight để polling hỏi tiếp; GET thấy lệnh đã xong thì tự bỏ trạng thái chưa rõ.
    if (watch && !unknown) inflight.current = null;
    if (unknown) { pending.current = call; setUncertain(true); } else { pending.current = null; setUncertain(false); }
    if (r.success && r.data && typeof r.data === 'object' && 'taskId' in r.data && typeof r.data.taskId === 'number') { setTaskId(r.data.taskId); polling.refresh(); }
    if (r.status === 409) polling.refresh();
    return r;
  };
  const create = (body: B.CreateAssistanceTaskRequest) => execute(() => api.create(storyId,body));
  const requestSuggestions = async (body:B.CreateAssistanceTaskRequest) => {
    if(locked.current||uncertain)return;
    const run=scope.current;const created=await create(body);
    if(scope.current!==run||!created?.success||!created.data)return;
    const id=created.data.taskId;
    const command={operationId:crypto.randomUUID(),expectedTaskRevision:created.data.taskRevision,answerStepId:created.data.acceptedAnswerStepId};
    return execute(()=>api.suggestions(storyId,id,command),{taskId:id,revision:created.data.taskRevision});
  };
  const command = <T,>(call: (id: number, cmd: B.AssistanceCommand) => Promise<ApiResponse<T>>) => {
    if (!task || uncertain || polling.timedOut) return;
    const cmd = { operationId:crypto.randomUUID(),expectedTaskRevision:task.taskRevision };
    return execute(() => call(task.taskId,cmd),{taskId:task.taskId,revision:task.taskRevision});
  };
  const cancelRunning = async () => {
    if (!task?.activeOperation || cancelling.current || locked.current || uncertain) return;
    cancelling.current = true; locked.current=true; setBusy(true); setCancelBusy(true); const run = scope.current;
    if (!cancelPayload.current) cancelPayload.current = { operationId:crypto.randomUUID(),expectedTaskRevision:task.taskRevision,targetOperationId:task.activeOperation.operationId };
    const r = await api.cancel(storyId,task.taskId,cancelPayload.current);
    if (scope.current !== run) return;
    cancelling.current = false; locked.current=false; setBusy(false); setCancelBusy(false); setMessage(friendlyAiMessage(r.message) || (r.success ? 'Đã yêu cầu hủy thao tác.' : 'Chưa hủy được thao tác.'));
    if (r.status !== 0 && (r.status ?? 0)<500) cancelPayload.current = null;
    if(r.status===0||(r.status??0)>=500){const payload=cancelPayload.current!;pending.current=()=>api.cancel(storyId,task.taskId,payload);setUncertain(true);}
    polling.refresh();
  };
  return { api,task,cancelBusy,cancelRunning,tasks,steps,taskPage,setTaskPage,stepPage,setStepPage,message:polling.error ?? message,busy,uncertain,timedOut:polling.timedOut,create,requestSuggestions,command,select:(id: number) => { if(!locked.current&&!uncertain){setTaskId(id);setStepPage(1);} },refresh:() => { polling.refresh(); setRevision(v => v + 1); },retry:() => pending.current && execute(pending.current, inflight.current ?? undefined) };
}
