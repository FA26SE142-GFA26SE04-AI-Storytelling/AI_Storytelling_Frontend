import { apiRequest } from './apiClient';
import type * as D from '@/app/types/childReading';
import type * as R from '@/app/types/kidReflection';
const message = 'Không thực hiện được thao tác đọc truyện.';
export const childReadingService = {
  stories: (token:string, query:{search?:string; source?:string; pageIndex:number}, signal?:AbortSignal) => apiRequest<D.ChildStoryPage>(`/child/reading/stories?${new URLSearchParams({search:query.search ?? '',source:query.source ?? '',pageIndex:String(query.pageIndex),pageSize:'20'})}`,message,{token,session:'child',signal}),
  start: (token:string, body:D.ReadingStart, signal?:AbortSignal) => apiRequest<D.ReadingStarted>('/child/reading/sessions',message,{method:'POST',body,token,session:'child',signal}),
  /** Backend ký sẵn mọi link media trong nội dung (link https có hạn), Frontend dùng thẳng. */
  content: async (token:string, id:number, signal?:AbortSignal) => { const r=await apiRequest<D.ReadingContent>(`/child/reading/sessions/${id}/content`,message,{token,session:'child',signal}); return r; },
  progress: (token:string, id:number, body:{page:number; readingMode:D.ReadingMode; addedSeconds:number}) => apiRequest<D.ReadingProgress>(`/child/reading/sessions/${id}/progress`,message,{method:'PUT',body,token,session:'child'}),
  complete: (token:string, id:number) => apiRequest<D.ReadingCompleted>(`/child/reading/sessions/${id}/complete`,message,{method:'POST',token,session:'child'}),
  bookmark: (token:string, id:number, value:boolean) => apiRequest<D.ReadingFlags>(`/child/reading/sessions/${id}/bookmark`,message,{method:'PUT',body:{value},token,session:'child'}),
  favorite: (token:string, id:number, value:boolean) => apiRequest<D.ReadingFlags>(`/child/reading/sessions/${id}/favorite`,message,{method:'PUT',body:{value},token,session:'child'}),
  signal: (token:string, id:number, signal?:AbortSignal) => apiRequest<D.ReadingSignal>(`/child/reading/sessions/${id}/signal`,message,{token,session:'child',signal}),
  event: (token:string, id:number, eventType:D.ReadingEvent, payload?:string) => apiRequest<null>(`/child/reading/sessions/${id}/events`,message,{method:'POST',body:{eventType,payload},token,session:'child'}),
  definition: (token:string, id:number, vocabularyId:number) => apiRequest<D.VocabularyDefinition>(`/child/reading/sessions/${id}/vocabulary/${vocabularyId}`,message,{token,session:'child'}),
  vocabularyAudio: (token:string, id:number, vocabularyId:number) => apiRequest<D.VocabularyAudio>(`/child/reading/sessions/${id}/vocabulary/${vocabularyId}/audio`,'Chưa phát được giọng đọc của từ này.',{method:'POST',token,session:'child'}),
  /** Bật/tắt "chỉ nghe truyện": bật thì app không dừng lại để hỏi tương tác. */
  listenOnly: (token:string, id:number, value:boolean) => apiRequest<D.ReadingFlags>(`/child/reading/sessions/${id}/listen-only`,message,{method:'PUT',body:{value},token,session:'child'}),
  /** Gửi câu trả lời cho một tương tác khi nghe. Backend không báo "sai", không cộng EXP. */
  attempt: (token:string, id:number, interactionId:number, body:D.ListeningAttemptRequest) => apiRequest<D.ListeningAttemptResult>(`/child/reading/sessions/${id}/interactions/${interactionId}/attempts`,'Chưa gửi được câu trả lời của bé.',{method:'POST',body,token,session:'child'}),
  /** Bé nghe lại cảnh và muốn làm lại tương tác: backend mở vòng mới (giữ lịch sử, không tính điểm). */
  replayInteraction: (token:string, id:number, interactionId:number) => apiRequest<null>(`/child/reading/sessions/${id}/listening/${interactionId}/replay`,'Chưa mở lại được tương tác cho bé.',{method:'POST',token,session:'child'}),
  /** Ghi âm tóm tắt gửi bố mẹ (tối đa 3 MB, mỗi phiên một bản). */
  summaryRecording: (token:string, id:number, audio:Blob) => { const form=new FormData(); form.append('audio',audio,audio.type==='audio/wav'?'summary.wav':'summary'); return apiRequest<D.StorySummarySent>(`/child/reading/sessions/${id}/summary/recording`,'Chưa gửi được bản ghi âm.',{method:'POST',form,token,session:'child'}); },
  /** Bé đọc to một đoạn truyện để nhận dạng và chấm điểm từng chữ (F-13). */
  readAloud: (token:string, sessionId:number, segmentId:number, audio:Blob) => { const form=new FormData(); form.append('Audio',audio,audio.type==='audio/wav'?'read-aloud.wav':'read-aloud'); return apiRequest<D.ReadAloudResult>(`/child/reading/sessions/${sessionId}/segments/${segmentId}/read-aloud`,'Chưa chấm được giọng đọc của bé.',{method:'POST',form,token,session:'child'}); },
  /** Hỏi bố mẹ về một tranh (beatOrder) của cảnh; cảnh không có tranh riêng thì beatOrder = null. Chữ/ghi âm không bắt buộc, tối đa 5 câu mỗi phiên. */
  summaryQuestion: (token:string, id:number, q:{sceneId:number; beatOrder:number|null; text?:string; audio?:Blob|null}) => { const form=new FormData(); form.append('SceneId',String(q.sceneId)); if(q.beatOrder!=null)form.append('BeatOrder',String(q.beatOrder)); if(q.text?.trim())form.append('Text',q.text.trim()); if(q.audio)form.append('Audio',q.audio,q.audio.type==='audio/wav'?'question.wav':'question'); return apiRequest<D.StorySummaryQuestionSent>(`/child/reading/sessions/${id}/summary/questions`,'Chưa gửi được câu hỏi của bé.',{method:'POST',form,token,session:'child'}); },
  /** Chỉ sau khi phiên đọc đã hoàn thành. */
  feeling: (token:string, id:number, feeling:D.ReadingFeeling) => apiRequest<D.ReadingFeelingResult>(`/child/reading/sessions/${id}/feeling`,'Chưa lưu được cảm nhận của bé.',{method:'PUT',body:{feeling},token,session:'child'}),
  /** Bé đọc to câu luyện sau truyện (readAloudPractice) hoặc câu của tương tác có mic (RolePlay, CharacterLetter, SentenceBuilder; AlternateReading gửi kèm lineId). Chấm mềm như đọc to theo đoạn. */
  readAloudPractice: (token:string, sessionId:number, interactionId:number, audio:Blob, lineId?:number) => { const form=new FormData(); form.append('Audio',audio,audio.type==='audio/wav'?'practice.wav':'practice'); if(lineId!=null)form.append('LineId',String(lineId)); return apiRequest<D.ReadAloudResult>(`/child/reading/sessions/${sessionId}/read-aloud-practice/${interactionId}`,'Chưa chấm được giọng đọc của bé.',{method:'POST',form,token,session:'child'}); },
  /** CharacterLetter: ghi bước đọc âm và vẽ chữ là "đã thử" hay "bỏ qua" (sau khi đã chọn chữ). */
  listeningSteps: (token:string, sessionId:number, interactionId:number, body:D.ListeningStepsRequest) => apiRequest<Record<string,never>>(`/child/reading/sessions/${sessionId}/listening/${interactionId}/steps`,'Chưa lưu được bước bé vừa làm.',{method:'PATCH',body,token,session:'child'}),
  /** CharacterTrial, WhatIf: lưu ghi âm câu trả lời riêng của bé (tối đa 1 MB) rồi gửi attempt với freeVoice = true. */
  freeAnswer: (token:string, sessionId:number, interactionId:number, audio:Blob) => { const form=new FormData(); form.append('Audio',audio,audio.type==='audio/wav'?'free-answer.wav':'free-answer'); return apiRequest<{saved:boolean}>(`/child/reading/sessions/${sessionId}/free-answer/${interactionId}`,'Chưa lưu được lời em nói.',{method:'POST',form,token,session:'child'}); },
  /** EP-07: lưu tốc độ kể và trạng thái tắt hội thoại bé chọn. */
  storytellingPreferences: (token:string, sessionId:number, body:D.StorytellingPreferencesUpdate) => apiRequest<D.StorytellingPreferences>(`/child/reading/sessions/${sessionId}/storytelling/preferences`,'Chưa lưu được lựa chọn của em.',{method:'PATCH',body,token,session:'child'}),
  /** Hội thoại ngữ nghĩa trong lúc kể (nút/ý định có sẵn). */
  storytellingInteract: (token:string, sessionId:number, body:D.StorytellingInteractRequest, signal?:AbortSignal) => apiRequest<D.StorytellingInteractResponse>(`/child/reading/sessions/${sessionId}/storytelling/interact`,'Mình quay lại nghe tiếp câu chuyện nhé.',{method:'POST',body,token,session:'child',signal}),
  /** Rảnh tay: đoạn vừa nghe có gọi "Tale ơi" không. Máy chủ không lưu đoạn ghi và không trả chữ nghe được. */
  storytellingWakeCheck: (token:string, sessionId:number, audio:Blob, afterReplay:boolean, signal?:AbortSignal) => { const form=new FormData(); form.append('Audio',audio,'call.wav'); form.append('AfterReplay',String(afterReplay)); return apiRequest<D.StorytellingWakeCheck>(`/child/reading/sessions/${sessionId}/storytelling/wake-check`,'Chưa nghe được em gọi.',{method:'POST',form,token,session:'child',signal}); },
  /** Bé kể lại truyện vừa đọc xong cho Tale nghe; toldSceneIds = các cảnh đã kể ở lần ghi trước. Máy chủ không lưu đoạn ghi. */
  storytellingRetell: (token:string, sessionId:number, audio:Blob, toldSceneIds:number[], signal?:AbortSignal) => { const form=new FormData(); form.append('Audio',audio,audio.type==='audio/wav'?'retell.wav':'retell'); toldSceneIds.forEach(id=>form.append('ToldSceneIds',String(id))); return apiRequest<D.StorytellingRetellResult>(`/child/reading/sessions/${sessionId}/storytelling/retell`,'Mình chưa nghe được. Em thử lại nhé.',{method:'POST',form,token,session:'child',signal}); },
  /** Hội thoại ngữ nghĩa bằng giọng nói của trẻ (khi bật quyền Voice). */
  storytellingInteractVoice: (token:string, sessionId:number, payload:{audio:Blob; clientEventId:string; turnId:string; initiator:D.StorytellingInitiator; cueId?:string|null; packageRevision?:number|null; sceneId:number; segmentId:number; playbackTimeMs:number; heardTextRatio?:number|null; currentPlaybackRate?:number; calledByName?:boolean; pagesPerScene?:number[]; currentPage?:number}, signal?:AbortSignal) => {
    const form=new FormData();
    form.append('Audio',payload.audio,payload.audio.type==='audio/wav'?'turn.wav':'turn');
    form.append('ClientEventId',payload.clientEventId);
    form.append('TurnId',payload.turnId);
    form.append('Initiator',payload.initiator);
    if(payload.cueId)form.append('CueId',payload.cueId);
    if(payload.packageRevision!=null)form.append('PackageRevision',String(payload.packageRevision));
    form.append('SceneId',String(payload.sceneId));
    form.append('SegmentId',String(payload.segmentId));
    form.append('PlaybackTimeMs',String(Math.max(0,Math.round(payload.playbackTimeMs))));
    if(payload.heardTextRatio!=null)form.append('HeardTextRatio',String(payload.heardTextRatio));
    if(payload.currentPlaybackRate!=null)form.append('CurrentPlaybackRate',String(payload.currentPlaybackRate));
    if(payload.calledByName)form.append('CalledByName','true');
    payload.pagesPerScene?.forEach(count=>form.append('PagesPerScene',String(count)));
    if(payload.currentPage!=null)form.append('CurrentPage',String(payload.currentPage));
    return apiRequest<D.StorytellingInteractResponse>(`/child/reading/sessions/${sessionId}/storytelling/interact-voice`,'Mình quay lại nghe tiếp câu chuyện nhé.',{method:'POST',form,token,session:'child',signal});
  },
};
/** Cảm nhận sau khi đọc (cảm xúc, cảnh thích nhất, lời bé); chỉ khi phiên đã đọc xong. */
export const childReflectionService = {
  get: (token:string, id:number, signal?:AbortSignal) => apiRequest<R.ChildStoryReflection>(`/child/reading/sessions/${id}/reflection`,'Chưa tải được cảm nhận của bé.',{token,session:'child',signal}),
  emotions: (token:string, id:number, emotions:string[]) => apiRequest<R.ChildStoryReflection>(`/child/reading/sessions/${id}/reflection/emotions`,'Chưa lưu được cảm xúc của bé.',{method:'PUT',body:{emotions},token,session:'child'}),
  favoriteScene: (token:string, id:number, sceneId:number) => apiRequest<R.ChildStoryReflection>(`/child/reading/sessions/${id}/reflection/favorite-scene`,'Chưa lưu được cảnh bé thích.',{method:'PUT',body:{sceneId},token,session:'child'}),
  /** Chữ và/hoặc ghi âm, cần ít nhất một. */
  note: (token:string, id:number, n:{text?:string; audio?:Blob|null}) => { const form=new FormData(); if(n.text?.trim())form.append('Text',n.text.trim()); if(n.audio)form.append('Audio',n.audio,n.audio.type==='audio/wav'?'reflection.wav':'reflection'); return apiRequest<R.ChildStoryReflection>(`/child/reading/sessions/${id}/reflection/note`,'Chưa gửi được lời của bé.',{method:'POST',form,token,session:'child'}); },
};
/** Quiz sau khi đọc; chỉ mở được khi phiên đọc đã hoàn thành. Bỏ qua câu = không gửi câu đó. */
export const childQuizService = {
  get: (token:string, sessionId:number, signal?:AbortSignal) => apiRequest<D.ChildQuiz>(`/child/quiz/sessions/${sessionId}`,'Chưa mở được câu đố.',{token,session:'child',signal}),
  /** isRetry: thử lại sau khi xem gợi ý, Backend chỉ chấm để khen, không tính phần trăm hay EXP. */
  answer: (token:string, sessionId:number, quizItemId:number, answer:string, isRetry=false) => apiRequest<D.QuizAnswerResult>(`/child/quiz/sessions/${sessionId}/answers`,'Chưa gửi được câu trả lời.',{method:'POST',body:{quizItemId,answer,...(isRetry?{isRetry}:{})},token,session:'child'}),
  /** Bé nói thay vì gõ ở câu tự luận: Backend trả lời bé nói dạng chữ (không lưu âm thanh, không chấm) để bé xem lại rồi gửi. */
  transcribe: (token:string, sessionId:number, audio:Blob) => { const form=new FormData(); form.append('Audio',audio,audio.type==='audio/wav'?'quiz-answer.wav':'quiz-answer'); return apiRequest<{text:string}>(`/child/quiz/sessions/${sessionId}/transcribe`,'Mình chưa nghe được, bé thử lại nhé.',{method:'POST',form,token,session:'child'}); },
  result: (token:string, sessionId:number, signal?:AbortSignal) => apiRequest<D.ChildQuizResult>(`/child/quiz/sessions/${sessionId}/result`,'Chưa xem được kết quả.',{token,session:'child',signal}),
};
export const childRewardsService = {
  get: (token:string, signal?:AbortSignal) => apiRequest<D.ChildRewards>('/child/rewards','Chưa tải được phần thưởng.',{token,session:'child',signal}),
  /** Dùng hết EXP chưa tưới để nuôi cây tri thức. */
  water: (token:string) => apiRequest<D.WaterTreeResult>('/child/rewards/knowledge-tree/water','Chưa tưới được cây.',{method:'POST',token,session:'child'}),
};
/** Phụ huynh xem truyện con đã đọc xong, cảm nhận và điểm quiz tốt nhất. */
export const parentReadingFeedbackService = {
  list: (childProfileId:number, pageIndex=1, pageSize=20, query:{status?:'Completed'|'Unfinished'; from?:string|null; to?:string|null; storyId?:number|null}={}, signal?:AbortSignal) => { const p=new URLSearchParams({pageIndex:String(pageIndex),pageSize:String(pageSize)}); if(query.status!=null)p.set('status',query.status); if(query.from!=null)p.set('from',query.from); if(query.to!=null)p.set('to',query.to); if(query.storyId!=null)p.set('storyId',String(query.storyId)); return apiRequest<D.PagedReadingFeedback>(`/ParentReadingFeedback/${childProfileId}?${p}`,'Không tải được truyện bé đã đọc.',{signal}); },
  /** Huy hiệu của con (đã nhận và chưa nhận), cùng danh sách bé thấy. Chỉ chủ hồ sơ. */
  badges: (childId:number, signal?:AbortSignal) => apiRequest<D.ChildBadge[]>(`/ParentReadingFeedback/${childId}/badges`,'Không tải được huy hiệu của bé.',{signal}),
  quiz: (childId:number, sessionId:number, signal?:AbortSignal) => apiRequest<D.ParentQuizDetail>(`/ParentReadingFeedback/${childId}/sessions/${sessionId}/quiz`,'Không tải được chi tiết câu đố.',{signal}),
  overview: (childId:number, from:string|null, to:string|null, signal?:AbortSignal) => { const p=new URLSearchParams(); if(from!=null)p.set('from',from); if(to!=null)p.set('to',to); const qs=p.toString(); return apiRequest<D.ParentReadingOverview>(`/ParentReadingFeedback/${childId}/overview${qs?`?${qs}`:''}`,'Không tải được tổng quan việc đọc.',{signal}); },
  /** Bản ghi đọc to của phiên (link nghe hết hạn sau 15 phút, hết hạn thì gọi lại). */
  readAloud: (childId:number, sessionId:number, signal?:AbortSignal) => apiRequest<D.ParentReadAloudRecordings>(`/ParentReadingFeedback/${childId}/sessions/${sessionId}/read-aloud`,'Không tải được bản ghi bé đọc.',{signal}),
  removeReadAloud: (childId:number, sessionId:number, recordingId:number) => apiRequest<null>(`/ParentReadingFeedback/${childId}/sessions/${sessionId}/read-aloud/${recordingId}`,'Không xoá được bản ghi bé đọc.',{method:'DELETE'}),
  /** Cảm xúc, cảnh yêu thích và lời bé gửi sau khi đọc. */
  reflection: (childId:number, sessionId:number, signal?:AbortSignal) => apiRequest<D.ParentStoryReflection>(`/ParentReadingFeedback/${childId}/sessions/${sessionId}/reflection`,'Không tải được cảm nhận của bé.',{signal}),
  /** Xoá lời bé (chữ + ghi âm); cảm xúc và cảnh yêu thích giữ nguyên. */
  removeReflectionNote: (childId:number, sessionId:number) => apiRequest<null>(`/ParentReadingFeedback/${childId}/sessions/${sessionId}/reflection/note`,'Không xoá được lời của bé.',{method:'DELETE'}),
};
export const childNotebookService = {
  list: (token:string, signal?:AbortSignal) => apiRequest<D.NotebookEntry[]>('/child/notebook','Không tải được sổ tay.',{token,session:'child',signal}),
  collect: (token:string, id:number, vocabularyId:number) => apiRequest<D.NotebookEntry>(`/child/notebook/sessions/${id}/words`,'Không lưu được từ.',{method:'POST',body:{vocabularyId},token,session:'child'}),
  remove: (token:string, id:number) => apiRequest<null>(`/child/notebook/${id}`,'Không xóa được từ.',{method:'DELETE',token,session:'child'}),
};

/** Phụ huynh nghe lại bản ghi âm tóm tắt và xem những chỗ con còn thắc mắc. */
export const parentStorySummaryService = {
  list: (childProfileId:number, pageIndex=1, pageSize=20, signal?:AbortSignal) => apiRequest<D.PagedParentSummaries>(`/ParentStorySummary/${childProfileId}?pageIndex=${pageIndex}&pageSize=${pageSize}`,'Không tải được phần con kể lại.',{signal}),
  /** Đánh dấu / bỏ đánh dấu đã trả lời một câu con hỏi. */
  answered: (childProfileId:number, summaryId:number, questionId:number, answered:boolean) => apiRequest<D.StorySummaryAnswered>(`/ParentStorySummary/${childProfileId}/${summaryId}/questions/${questionId}/answered`,'Không cập nhật được câu hỏi.',{method:'PUT',body:{answered}}),
  remove: (childProfileId:number, summaryId:number) => apiRequest<null>(`/ParentStorySummary/${childProfileId}/${summaryId}`,'Không xoá được bản tóm tắt.',{method:'DELETE'}),
};
