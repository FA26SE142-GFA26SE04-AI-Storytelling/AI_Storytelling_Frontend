"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { aiStoryCreationService as api } from "@/app/services/aiStoryCreationService";
import { storyTrashService } from "@/app/services/storyTrashService";
import type { MediaProgressDto, OutlineProgressDto } from "@/app/types/aiStory";
import type { ApiResponse } from "@/app/types/auth";
import { readStorySession, writeFamilyAiStory, writeStorySession } from "@/app/features/story-workflow/storyStudioSession";
import { useAIStoryInputFlow } from "@/app/features/story-workflow/useAIStoryInputFlow";
import type { AIStoryInputFormValues } from "@/app/features/story-workflow/aiStoryInputFlowUtils";
import { studioActions } from "./studioProgress";
import { useStoryProgressPolling } from "@/app/features/story-workflow/useStoryProgressPolling";
import { mediaKeepPolling } from "@/app/features/story-workflow/mediaPackage";
import { providerFailureMessage } from '@/app/features/story-workflow/storyGenerationFlow';

import { loadSnapshot, snapshotStage, keepSnapshotPolling, needsOutlineEdit, pipelineFailure, retryRefused, type Stage, type StatusSnapshot } from '@/app/features/story-workflow/generationSnapshot';
import { loadResumeSnapshot } from '@/app/features/story-workflow/resumeStory';
export { snapshotStage, type Stage, type StatusSnapshot } from '@/app/features/story-workflow/generationSnapshot';

export function useStoryPipeline(userId: number, childId: number | null, approvedLocally: boolean, initialValues?: AIStoryInputFormValues | null, resumeStoryId?:number | null, familyChildIds?: number[]) {
  // Freeze the initial target: writing a newly submitted session must not restart its input flow.
  const [resumed] = useState(() => {
    if (initialValues) return null;
    const cached = childId !== null ? readStorySession(userId,childId) : null;
    return resumeStoryId ? cached?.storyId === resumeStoryId ? cached : {storyId:resumeStoryId,requestId:null} : cached;
  });
  const inputFlow = useAIStoryInputFlow(resumed ? null : childId, undefined, undefined, initialValues, resumed ? undefined : familyChildIds);
  const storyId = resumed?.storyId ?? inputFlow.progress?.storyId ?? null;
  const accepted = !!resumed || inputFlow.phase === "input_accepted" && storyId !== null;

  useEffect(() => {
    if (childId !== null && resumed) writeStorySession(userId,childId,resumed);
    else if (inputFlow.progress && childId !== null) writeStorySession(userId, childId, { storyId: inputFlow.progress.storyId, requestId: inputFlow.progress.requestId });
  }, [inputFlow.progress, resumed, userId, childId]);
  const familyStoryId = familyChildIds?.length ? storyId : null;
  useEffect(() => { if (familyStoryId !== null) writeFamilyAiStory(userId, familyStoryId); }, [userId, familyStoryId]);

  const shouldContinue = useCallback((snap: StatusSnapshot) => keepSnapshotPolling(snap, approvedLocally), [approvedLocally]);
  const loadResumed = useCallback((id:number,signal:AbortSignal) => loadResumeSnapshot(id,resumed?.requestId ?? null,signal),[resumed]);
  const status = useStoryProgressPolling<StatusSnapshot>(accepted ? storyId : null, resumed ? loadResumed : loadSnapshot, shouldContinue, Infinity);
  const [receipt,setReceipt]=useState<{storyId:number;previous:StatusSnapshot|null;snapshot:StatusSnapshot}|null>(null);
  const retryKey=useRef<{storyId:number;kind:string;key:string}|null>(null);
  const retryBusy=useRef(false);
  // Render the queued response immediately instead of the failed snapshot retained during refresh.
  const snapshot=receipt?.storyId===storyId && receipt.previous===status.data ? receipt.snapshot : status.data;
  const flow = resumed ? {...inputFlow,progress:status.data?.input ?? null,errorMessage:status.data?.input?.fallbackMessage ?? status.error} : inputFlow;

  let stage: Stage = "brief";
  if (resumed) stage = snapshotStage(snapshot,approvedLocally);
  else if (flow.phase === "submitting" || flow.phase === "checking_input") stage = "checking";
  else if (flow.phase === "input_blocked" || flow.phase === "input_check_failed") stage = "blocked";
  else if (accepted) stage = snapshotStage(snapshot, approvedLocally);

  const failure = pipelineFailure(snapshot,stage);
  const errorCode = failure?.code ?? null;
  const outlineReopened = needsOutlineEdit(snapshot, failure);
  /** Huỷ truyện hiện tại trên backend (từ chối dàn ý, lưu trữ hoặc đưa vào thùng rác) trước khi làm lại. */
  const cancel = async (): Promise<ApiResponse<unknown>> => {
    const how = studioActions(stage, failure !== null).cancelWith;
    if (storyId === null || !how) return { success: false, data: null, message: "Chưa thể huỷ ở bước này." };
    if (how === "reject_outline") {
      const version = status.data?.outline?.currentVersion?.versionNo;
      if (!version) return { success: false, data: null, message: "Chưa tải được dàn ý để huỷ." };
      return api.rejectOutline(storyId, version, { reason: "Phụ huynh huỷ để làm lại từ ý tưởng" });
    }
    if (how === "trash") return storyTrashService.move("parent", storyId);
    const r = await api.archiveStory(storyId, { reason: "supervisor_preference" });
    // 409: backend chỉ cho huỷ khi truyện đang ở bước duyệt nội dung.
    // Truyện chung đang giao cho bé thì giữ câu của backend: phụ huynh cần thu hồi quyền đọc trước.
    if (!r.success && r.status === 409 && !r.errors?.includes("FAMILY_STORY_DELIVERED")) return { ...r, message: "Truyện chưa huỷ được ở bước này. Bấm Thử lại để AI làm tiếp, hoặc huỷ khi truyện tới bước Duyệt." };
    return r;
  };

  /**
   * Thử lại bước AI vừa lỗi: viết truyện / học liệu (`generation/retry`) hoặc tạo dàn ý lần đầu (`outline/retry`).
   * Lỗi khi viết lại dàn ý đã có thì không có ở đây: phụ huynh bấm "Viết lại" trong tab Dàn ý.
   */
  const generationFailed = failure?.kind === 'generation' && !outlineReopened;
  const outlineFailed = failure?.kind === 'outline' && !snapshot?.outline?.currentVersion && !retryRefused(failure);
  const retryFailed = storyId !== null && !providerFailureMessage(errorCode) && (generationFailed || outlineFailed) ? async () => {
    if(retryBusy.current)return {success:false,data:null,message:'Đang gửi yêu cầu thử lại.'};
    retryBusy.current=true;
    const kind=generationFailed?'generation':'outline';
    if(retryKey.current?.storyId!==storyId||retryKey.current.kind!==kind)
      retryKey.current={storyId,kind,key:`retry-${storyId}-${crypto.randomUUID()}`};
    const key=retryKey.current.key;
    try {
      const base={outline:snapshot?.outline??null,generation:snapshot?.generation??null};
      if(generationFailed){
        const r=await api.retryGeneration(storyId,{retryKey:key});
        if(r.success&&r.data)setReceipt({storyId,previous:status.data,snapshot:{...base,generation:r.data}});
        if(r.status!==0&&(r.status??0)<500)retryKey.current=null;
        status.refresh();return r;
      }
      const r=await api.retryOutline(storyId,{operationKey:key});
      if(r.success&&r.data)setReceipt({storyId,previous:status.data,snapshot:{...base,outline:r.data}});
      if(r.status!==0&&(r.status??0)<500)retryKey.current=null;
      status.refresh();return r;
    } finally {retryBusy.current=false;}
  } : undefined;

  const statusRefresh = status.refresh;
  const statusData = status.data;
  const applyOutlineProgress = useCallback((outline: OutlineProgressDto) => {
    setReceipt({
      storyId: outline.storyId,
      previous: statusData,
      snapshot: { outline, generation: statusData?.generation ?? null },
    });
    statusRefresh();
  }, [statusData, statusRefresh]);

  return { cancel, flow, storyId, stage, snapshot, resumed:!!resumed, statusError: status.error, timedOut: status.timedOut, errorCode, errorSource: failure?.source ?? null, refused: outlineReopened || failure !== null && retryRefused(failure), outlineReopened, retryFailed, applyOutlineProgress, refresh: status.refresh };
}

const mediaContinue = mediaKeepPolling;
export function useMediaProgress(storyId: number | null) {
  return useStoryProgressPolling<MediaProgressDto>(storyId, api.getMediaProgress, mediaContinue, 600_000, 15_000);
}
