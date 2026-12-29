import type { ReadingTimeStatus } from './readingSchedule';
import type { ReadAloudPractice } from './kidReflection';
export interface ChildStory { storyId:number; title:string; coverImageUrl:string|null; description:string|null; source:string; inProgress?: boolean; lastPage?: number | null; totalPages?: number | null; completionPercent?: number | null }
export interface ChildStoryPage { isLocked:boolean; unlockStoryId:number|null; message:string|null; items:ChildStory[]; totalCount:number; pageIndex:number; pageSize:number }
export interface ReadingStart { storyId?:number; communitySubmissionId?:number; familyConfirmationId?:number }
export interface ReadingFlags { isBookmarked:boolean; isFavorited:boolean; listenOnly?:boolean }
export interface ReadingStarted extends ReadingFlags { sessionId:number; storyId:number; resumed:boolean; lastPage:number; lastReadingMode:string|null; /** Chế độ đọc phụ huynh chọn trong hồ sơ của bé; ListenFirst thì tự kể khi mở truyện. */ preferredReadingMode?:ReadingMode|null }
// ---------- Tương tác khi nghe (mỗi tuổi 6–9 một bộ 5 loại, backend chỉ trả bộ đúng tuổi của bé) ----------
export type InteractionType = 'Checkpoint'|'RolePlay'|'FillBlank'|'EventOrdering'|'PicturePrediction'
  | 'CharacterLetter'|'WhoSaidIt'                                                  // tuổi 6 (cùng Checkpoint Literal, RolePlay, PicturePrediction)
  | 'PictureSearch'|'TrueFalse'|'FollowAction'|'SentenceBuilder'                    // tuổi 7 (cùng EventOrdering)
  | 'AlternateReading'|'InferenceQuestion'|'CauseEffect'|'SceneTitle'|'ThoughtBubble' // tuổi 8
  | 'CharacterTrial'|'FindWrongDetail'|'RelationshipMap'|'StoryEditor'|'WhatIf'       // tuổi 9
  | 'LogicPuzzle'|'CompareTable'|'ProblemPlan'|'ConsequenceChain'|'ParallelTracks';    // tuổi 10
export interface InteractionOption { id:number; text:string; imageUrl:string|null; audioUrl:string|null; feedback:string|null; feedbackAudioUrl:string|null }
/** Thẻ chỉ có chữ + tiếng (TrueFalse, SentenceBuilder, CauseEffect, các thẻ tuổi 9). */
export interface InteractionCard { id:number; text:string; audioUrl?:string|null }
export interface InteractionActionItem { id:number; name:string; imageUrl?:string|null; audioUrl?:string|null }
export interface InteractionSpeaker { id:number; name:string; imageUrl?:string|null; nameAudioUrl?:string|null }
export interface InteractionLetterOption { id:number; text:string; soundAudioUrl?:string|null }
/** AlternateReading: một lượt thoại; wordTimings cùng định dạng wordTimingsJson của đoạn truyện. */
export interface InteractionLine { id:number; speaker:string; text:string; audioUrl?:string|null; wordTimings?:string|null }
export interface InteractionMapNode { id:number; name:string; imageUrl?:string|null; audioUrl?:string|null }
/** Đường nối có hướng from → to; bé thả thẻ quan hệ vào ô nhãn của đường. */
export interface InteractionMapEdge { index:number; fromNodeId:number; toNodeId:number }
/** Không kèm đáp án: backend chỉ chấm khi bé gửi câu trả lời. Trường của loại khác có thể vắng hoặc null. */
export interface ReadingInteraction {
  id:number; type:InteractionType|string; kind:string|null; prompt:string|null;
  /** Câu hướng dẫn cố định của RolePlay, FillBlank, EventOrdering (loại không có prompt); audio ở audioUrls.instruction. */
  instruction?:string|null;
  characterName:string|null; modelSentence:string|null; modelAudioUrl:string|null;
  maskedSentence:string|null; hint:string|null; waitFeedback:string|null; revealSceneIndex:number|null;
  /** Khoá: prompt, instruction, wait, match, noMatch, hint, text, name, retryLook, retryArrow, retryLookClose, retryHear, retryTry, unclear, explanation, thanks. */
  audioUrls:Record<string,string>;
  /** Mốc từng chữ theo cùng khoá audioUrls (text, name, prompt) để chữ sáng theo giọng đọc; trống thì sáng cả câu. */
  audioWordTimings?:Record<string,string>;
  options:InteractionOption[];
  targetAge?:number|null;
  /** Số lần được chọn (2 = sai lần đầu cho chọn lại 1 lần). */
  maxChoices?:number;
  /** false: không chấm đúng sai (CharacterTrial, WhatIf, PicturePrediction tuổi 6). */
  graded?:boolean;
  /** Số lần đọc lại tối đa sau lần nói đầu (RolePlay/CharacterLetter tuổi 6, SentenceBuilder tuổi 7, AlternateReading tuổi 8). */
  maxVoiceRetries?:number|null;
  // CharacterLetter
  characterImageUrl?:string|null; maskedName?:string|null; nameUnits?:(string|null)[]|null; letterOptions?:InteractionLetterOption[]|null;
  // WhoSaidIt
  speakerLine?:string|null; speakers?:InteractionSpeaker[]|null;
  // PictureSearch: bé chạm vào tranh, gửi toạ độ x,y (0–1 theo khung tranh)
  searchImageUrl?:string|null; searchTarget?:string|null;
  // TrueFalse: 2 câu, mỗi lần trả lời một câu
  statements?:InteractionCard[]|null;
  // FollowAction: kéo một item vào target
  actionItems?:InteractionActionItem[]|null; actionTarget?:InteractionActionItem|null;
  /** FollowAction: ảnh đích đã có đúng vật, hiện thay ảnh đích khi thả đúng; không có (truyện cũ) thì hiện thẻ vật nhỏ bên dưới. */
  actionResultImageUrl?:string|null;
  // SentenceBuilder
  wordCards?:InteractionCard[]|null; slotCount?:number|null;
  // AlternateReading
  characters?:string[]|null; lines?:InteractionLine[]|null;
  // InferenceQuestion (passage + options), StoryEditor (passage + editSentences)
  passage?:string|null;
  // CauseEffect: nối từng effect với một cause
  effects?:InteractionCard[]|null; causes?:InteractionCard[]|null;
  // SceneTitle, ThoughtBubble
  sceneImageUrl?:string|null;
  // CharacterTrial
  situation?:string|null; verdicts?:{ code:'reasonable'|'notYet'|'couldBeBetter'|string; label:string }[]|null; reasons?:InteractionCard[]|null;
  // FindWrongDetail: bé chạm câu sai (sentenceIndex) rồi chọn chi tiết đúng trong options
  retoldSentences?:{ index:number; text:string }[]|null;
  // RelationshipMap
  nodes?:InteractionMapNode[]|null; edges?:InteractionMapEdge[]|null; cards?:InteractionCard[]|null;
  // StoryEditor: giữ đúng keepLimit câu
  editSentences?:InteractionCard[]|null; keepLimit?:number|null;
  // WhatIf
  question?:string|null; outcomes?:InteractionCard[]|null;
  // ---- Tuổi 10 (mọi loại trừ LogicPuzzle gửi placements với edgeIndex = 0 và slotKey) ----
  /** CompareTable: 2 nhân vật/tình huống (A, B); ParallelTracks: nhân vật đầu mỗi hàng (theo subjectOptionId). */
  subjects?:InteractionMapNode[]|null;
  /** LogicPuzzle: 3–4 dữ kiện; đáp án nằm ở options. */
  facts?:InteractionFact[]|null;
  /** CompareTable: thẻ đặc điểm; slotKey "column:1" = chỉ có ở A, "column:2" = chung, "column:3" = chỉ có ở B; phải xếp đủ mọi thẻ. */
  compareCards?:InteractionCard[]|null;
  /** ProblemPlan: 6 thẻ hành động (có thẻ không khả thi); bé xếp N thẻ vào slotKey "slot:1".."slot:N", N thuộc allowedPlanLengths; planSlots = N lớn nhất. */
  planCards?:InteractionCard[]|null; planSlots?:number|null; allowedPlanLengths?:number[]|null;
  /** ConsequenceChain: sự kiện mở đầu + thẻ (3 đúng + thẻ nhiễu); xếp 3 thẻ vào "slot:1".."slot:3" (slotCount = 3). */
  chainStart?:string|null; chainCards?:InteractionCard[]|null;
  /** ParallelTracks: 2 hàng hành trình; ô trống có slotKey "track:{row}:{position}", ô gặp nhau là meetingSlot ("meet"); thẻ ở `cards`. */
  tracks?:InteractionTrack[]|null; meetingSlot?:string|null;
  // CharacterTrial, WhatIf: bé được gõ (tối đa freeAnswerMaxLength) hoặc nói câu riêng
  allowsFreeAnswer?:boolean; freeAnswerMaxLength?:number|null;
}
export interface InteractionFact { id:number; text:string; audioUrl?:string|null; wordTimings?:string|null }
/** Sự kiện điền sẵn có text/audio; ô trống có slotKey và không có text. */
export interface InteractionTrackEvent { position:number; slotKey?:string|null; text?:string|null; audioUrl?:string|null; wordTimings?:string|null }
export interface InteractionTrack { row:number; subjectOptionId:number; events:InteractionTrackEvent[] }
/** Kết quả từng ô (ConsequenceChain: linkResults, ParallelTracks: slotResults). */
export interface ListeningSlotResult { slotKey:string; cardOptionId:number; matched:boolean; feedback?:string|null; feedbackAudioUrl?:string|null }
export interface ListeningPlacement { edgeIndex:number; cardOptionId:number; slotKey?:string }
/**
 * Chỉ gửi trường của đúng loại:
 * optionId — Checkpoint, PicturePrediction, CharacterLetter, WhoSaidIt, InferenceQuestion, SceneTitle, ThoughtBubble, WhatIf (kết quả soạn sẵn), FindWrongDetail (chi tiết đúng);
 * answer — FillBlank; orderedOptionIds — EventOrdering, SentenceBuilder; x,y — PictureSearch;
 * optionId + truth — TrueFalse (câu đang hỏi); optionId + targetOptionId — FollowAction (item → target), CauseEffect (effect → cause);
 * speaker — AlternateReading (sau khi đọc xong các lượt); verdict + (reasonOptionId | freeText | freeVoice) — CharacterTrial;
 * freeText | freeVoice — WhatIf (câu riêng); sentenceIndex + optionId — FindWrongDetail; keptOptionIds — StoryEditor; placements — RelationshipMap.
 * freeVoice = true chỉ sau khi đã gửi ghi âm qua free-answer.
 * Tuổi 10: optionId — LogicPuzzle; placements {edgeIndex: 0, cardOptionId, slotKey} — CompareTable (đủ mọi thẻ), ProblemPlan, ConsequenceChain, ParallelTracks (đủ mọi ô + "meet").
 * Thử lại lần 2: ô/thẻ đã đúng ở lần 1 phải giữ nguyên, nếu không Backend trả 400.
 */
export interface ListeningAttemptRequest {
  optionId?:number; answer?:string; orderedOptionIds?:number[];
  x?:number; y?:number; truth?:boolean; targetOptionId?:number; speaker?:string;
  verdict?:string; reasonOptionId?:number; freeText?:string; freeVoice?:boolean;
  sentenceIndex?:number; keptOptionIds?:number[]; placements?:ListeningPlacement[];
}
export interface ListeningHotspot { x:number; y:number; w:number; h:number }
export interface ListeningAttemptResult {
  interactionId:number; type:string; matched:boolean|null; feedback:string|null; feedbackAudioUrl:string|null;
  suggestedAnswer:string|null; replaySceneIndexes:number[]; revealed:boolean; correctOrderOptionIds:number[]|null;
  /** true: chưa đúng và còn được thử lại (bé chọn lại); false: đã xong, hiện nút đi tiếp. */
  canRetry?:boolean;
  /** TrueFalse: true khi đã xong cả 2 câu; CauseEffect: xong cả 3 thẻ. */
  completed?:boolean;
  optionId?:number|null; correctOptionId?:number|null;
  /** PictureSearch, TrueFalse: khung vật đúng (0–1 theo tranh) để nhấp nháy khi lộ đáp án; revealImageUrl khi nằm ở tranh khác. */
  revealHotspot?:ListeningHotspot|null; revealImageUrl?:string|null; correctTruth?:boolean|null;
  speaker?:string|null;
  /** InferenceQuestion: vị trí manh mối [start, end) trong passage. */
  clueSpans?:{ start:number; end:number }[]|null;
  explanation?:string|null; explanationAudioUrl?:string|null;
  /** ThoughtBubble: cảm xúc để nhân vật biểu lộ (vui, buồn, sợ, ngạc nhiên, giận, lo lắng, tự hào, háo hức). */
  revealEmotion?:string|null;
  matchedCauseOptionId?:number|null; chainSentences?:{ effectOptionId:number; text:string; audioUrl?:string|null }[]|null;
  /** SentenceBuilder: câu bé ghép (đọc to) kèm mốc từng chữ. */
  sentenceAudioUrl?:string|null; sentenceWordTimings?:string|null;
  /** CharacterTrial: hai mặt của hành động. */
  positive?:string|null; limitation?:string|null; positiveAudioUrl?:string|null; limitationAudioUrl?:string|null;
  /** FindWrongDetail */
  sentenceCorrect?:boolean|null; correctSentenceIndex?:number|null; sourceSpan?:{ start:number; end:number }|null;
  /** StoryEditor */
  tooLong?:boolean|null; missingMainOptionIds?:number[]|null; modelKeptOptionIds?:number[]|null; modelSentenceAudioUrls?:string[]|null;
  explanations?:{ optionId:number; text:string; audioUrl?:string|null }[]|null;
  /** RelationshipMap */
  edgeResults?:{ edgeIndex:number; matched:boolean; explanation?:string|null; explanationAudioUrl?:string|null; acceptedCardOptionId?:number|null }[]|null;
  // ---- Tuổi 10 (Revealed = hết lượt; khi đó modelPlacements là cách xếp mẫu) ----
  /** LogicPuzzle: dữ kiện đã dùng để tô sáng (khi xong), cùng explanation các bước suy ra. */
  usedFactOptionIds?:number[]|null;
  /** CompareTable: kết quả từng thẻ; correctColumn (1/2/3) chỉ có khi lộ đáp án. */
  cardResults?:{ cardOptionId:number; matched:boolean; feedback?:string|null; feedbackAudioUrl?:string|null; correctColumn?:number|null }[]|null;
  /** ProblemPlan: valid = kế hoạch hợp lý; infeasibleOptionIds = thẻ không khả thi bé đã chọn; firstDivergence = chỉ số (0-based) của bước đầu tiên lệch mọi thứ tự chấp nhận. */
  valid?:boolean|null; infeasibleOptionIds?:number[]|null; firstDivergence?:number|null;
  /** ProblemPlan khi xong: ưu điểm/hạn chế từng bước bé xếp; modelPlanOptionIds khi lộ đáp án. */
  planSteps?:{ optionId:number; positive:string; limitation:string; positiveAudioUrl?:string|null; limitationAudioUrl?:string|null }[]|null;
  modelPlanOptionIds?:number[]|null;
  /** ConsequenceChain: linkResults từng ô; khi xong có chainSentences ("vì… nên…") và distractorExplanations (vì sao thẻ nhiễu không thuộc chuỗi). */
  linkResults?:ListeningSlotResult[]|null;
  distractorExplanations?:{ optionId:number; text:string; audioUrl?:string|null }[]|null;
  /** ParallelTracks: slotResults từng ô; khi xong crossExplanation ("Vì A làm… nên B…") + crossLinks (mũi tên nối hai hàng). */
  slotResults?:ListeningSlotResult[]|null;
  crossExplanation?:string|null; crossExplanationAudioUrl?:string|null; crossLinks?:{ fromRow:number; toRow:number }[]|null;
  modelPlacements?:ListeningPlacement[]|null;
}
/** CharacterLetter: gửi sau khi đã chọn chữ (409 LISTENING_STEPS_BEFORE_ANSWER nếu chưa); cả hai trường bắt buộc. */
export interface ListeningStepsRequest { sound:'tried'|'skipped'; trace:'tried'|'skipped' }
/** Một tranh của cảnh, minh hoạ đoạn chữ [startOffset, endOffset) trong text của cảnh. */
export interface SceneIllustration { beatOrder:number; startOffset:number; endOffset:number; url:string|null }
export interface ReadingSegment { segmentId:number; segmentOrder:number; startOffset?:number; endOffset?:number; text:string; audioUrl:string|null; wordTimingsJson:string|null }
export type ReadAloudStatus = 'good'|'retry'|'skipped';
export type ReadAloudHint = 'tone'|'unclear'|'different';
export interface ReadAloudWord { index:number; text:string; status:ReadAloudStatus; hint:ReadAloudHint|null }
export interface ReadAloudResult { sessionId:number; segmentId:number; interactionId?:number; lineId?:number; words:ReadAloudWord[]; goodCount:number; retryCount:number; skippedCount:number; totalCount:number; message:string }
export interface ReadingScene {
  storytellingCue?: {
    cueId: string;
    segmentId: number;
    trigger: string;
    progressRatio: number;
    promptText: string;
    promptAudioUrl: string | null;
    /** Câu trả lời lời mời này chấp nhận (vd AGREE, DECLINE, SKIP). */
    acceptedIntents?: StorytellingIntent[];
    timeoutMs: number;
    /** Bé được bỏ qua lời mời không. */
    skippable?: boolean;
  } | null;
  sceneId:number; sceneIndex:number; text:string; illustrationUrl:string|null;
  /** 1–3 tranh theo thứ tự; Backend cũ không trả trường này thì chỉ có illustrationUrl. */
  illustrations?:SceneIllustration[];
  /** startOffset/endOffset: vị trí đoạn trong text của cảnh (Backend cũ không có). */
  segments:ReadingSegment[];
  /** Hiện khi bé nghe hết cảnh này; null nếu không có. */
  interaction:ReadingInteraction|null;
  /** Bé đã thử tương tác này trong phiên hiện tại nên không hỏi lại. */
  attemptedInSession:boolean;
}
/** readAloudPractice: trang luyện đọc to sau cảnh cuối; null khi truyện không có. */
export interface ReadingContent { sessionId:number; storyId:number; title:string; lesson:string|null; /** Lời nhắn bé nghe ngay sau khi đọc xong; thiếu hoặc null thì bỏ qua trang này. */ lessonMessage?:string|null; /** null: chưa có giọng đọc, dùng giọng máy. */ lessonAudioUrl?:string|null; lessonWordTimingsJson?:string|null; listenOnly:boolean; /** Máy chủ bật hội thoại cùng người kể; thiếu hoặc false thì ẩn nút hỏi và không tự mời. */ storytellingConversationEnabled?:boolean; storytellingPackageRevision?:number|null; /** EP-07: phụ huynh chọn cách bé dùng micro; thiếu = cả hai. */ storytellingVoiceInputMode?:StorytellingVoiceInputMode; /** Tiếng gọi người kể khi rảnh tay; thiếu = "Tale ơi". */ storytellingWakePhrase?:string; /** Trước giờ ngủ: coi như Chỉ nghe, không lời mời. */ storytellingBedtimeMode?:boolean; /** Tốc độ khởi đầu đã tính Bedtime. */ storytellingPlaybackRate?:number; storytellingConversationMuted?:boolean; scenes:ReadingScene[]; vocabulary:{id:number; term:string; audioUrl?:string|null; sourceQuote?:string|null}[]; readAloudPractice?:ReadAloudPractice|null }
export type ReadingMode = 'ReadFirst'|'ListenFirst';
export interface ReadingProgress { sessionId:number; page:number; readingMode:string|null; timeSpentSeconds:number }
/** expGained = 0 khi đọc lại hoặc gọi lần hai; newBadges là mã huy hiệu vừa mở. */
export interface ReadingCompleted { sessionId:number; storyId:number; isRetake:boolean; roadmapStepCompleted:boolean; expGained:number; newBadges:string[] }
export type ReadingFeeling = 'VeryLike'|'Like'|'Neutral'|'Dislike';
export interface ReadingFeelingResult { sessionId:number; feeling:ReadingFeeling|string; label:string }

// ---------- Quiz sau khi đọc (/child/quiz) ----------
export type QuizQuestionType = 'MultipleChoice'|'TrueFalse'|'ShortAnswer';
/** choices rỗng với câu tự luận ngắn; không bao giờ kèm đáp án. */
export interface QuizQuestion { quizItemId:number; type:QuizQuestionType|string; question:string; choices:string[]; /** Giọng kể truyện; thiếu khi chưa tạo xong. */ questionAudioUrl?:string|null; /** index là vị trí trong choices. */ choiceAudios?:{ index:number; audioUrl:string }[] }
export interface ChildQuiz { sessionId:number; totalQuestions:number; bestPercent:number|null; questions:QuizQuestion[] }
export interface QuizAnswerResult { quizItemId:number; isCorrect:boolean; feedback:string; /** Gợi ý đã được người lớn duyệt, chỉ có khi bé trả lời chưa khớp. */ hint?:string|null; hintAudioUrl?:string|null; feedbackAudioUrl?:string|null; expGained:number; newBadges:string[]; runCompleted:boolean; currentPercent:number; bestPercent:number|null }
export interface ChildQuizResult { sessionId:number; totalQuestions:number; answered:number; correct:number; currentPercent:number; bestPercent:number|null; runCompleted:boolean }

// ---------- Phần thưởng (/child/rewards) ----------
export interface ChildBadge { code:string; name:string; description:string; howToEarn?:string; iconUrl?:string|null; earned:boolean; earnedAt:string|null }
/** expToWater: EXP chưa tưới, bé bấm "Tưới cây" để dùng. nextStageAt = null khi cây đã ra hoa. */
export interface KnowledgeTree { stage:string; stageName:string; currentTreeExp:number; nextStageAt:number|null; flowerAt:number; floweredTreeCount:number; expToWater:number }
export interface ChildRewards { expTotal:number; streakDays:number; badges:ChildBadge[]; knowledgeTree:KnowledgeTree }
export interface WaterTreeResult { expPoured:number; newTreePlanted:boolean; previousStage:string; tree:KnowledgeTree }

// ---------- Tóm tắt cuối truyện (ghi âm gửi bố mẹ, hỏi bố mẹ về từng tranh) ----------
/** Giới hạn của backend: ghi âm tối đa 3 MB, tối đa 5 câu hỏi mỗi phiên, câu gõ tối đa 200 ký tự. */
export const SUMMARY_MAX_BYTES = 3_000_000;
export const SUMMARY_MAX_QUESTIONS = 5;
export const SUMMARY_QUESTION_MAX_CHARS = 200;
export interface StorySummarySent { summaryId:number; message:string }
export interface StorySummaryQuestionSent { summaryId:number; questionId:number; message:string }
export interface StorySummaryAnswered { questionId:number; answeredAt:string|null }
/** Một câu con hỏi về một tranh; questionAudioUrl là link nghe có hạn 15 phút. */
export interface ParentSummaryFlag { questionId:number; beatOrder:number|null; pictureText:string|null; questionText:string|null; questionAudioUrl:string|null; askedAt:string; answeredAt:string|null; sceneId:number; sceneIndex:number; sceneText:string; illustrationUrl:string|null }
export interface ParentSummaryItem { summaryId:number; sessionId:number; storyId:number; title:string; createdAt:string; recordingUrl:string|null; recordingSentAt:string|null; flagsSentAt:string|null; unansweredCount:number; flags:ParentSummaryFlag[] }
export interface PagedParentSummaries { items:ParentSummaryItem[]; pageIndex:number; pageSize:number; totalCount:number; totalPages:number; hasNextPage:boolean; hasPreviousPage:boolean }

// ---------- Phụ huynh xem con đã đọc gì (/ParentReadingFeedback) ----------
export interface PagedReadingFeedback { items:ParentReadingFeedbackItem[]; pageIndex:number; pageSize:number; totalCount:number; totalPages:number; hasNextPage:boolean; hasPreviousPage:boolean }
export interface ParentConversationAnswer { question:string; kind:'Emotion'|'Opinion'|string; answerText:string; sceneIndex:number|null; answeredAt:string }
export interface ParentReadingFeedbackItem {
  sessionId:number; storyId:number; title:string; completedAt:string|null; feeling:ReadingFeeling|string|null; feelingLabel:string|null; quizTotalQuestions:number; quizBestPercent:number|null; conversationAnswers?:ParentConversationAnswer[];
  status: ParentFeedbackStatus;
  startedAt: string;
  timeSpentSeconds: number;
  pagesCompleted: number;
  totalPages: number;   // 0 = không rõ
  readCount: number;
  readOrdinal: number | null;
  laterCompleted: boolean;
  quizRunCount: number;
  quizLatestPercent: number | null;
  readAloud: ParentReadAloudSummary | null;
  /** Đoạn luyện đọc to sau truyện; null nếu bé chưa luyện. */
  readAloudPractice: ParentReadAloudPractice | null;
  /** Số bản ghi đọc to phụ huynh nghe được (lần gần nhất mỗi đoạn). */
  readAloudRecordingCount: number;
  /** 0–2 cảm xúc bé chọn sau khi đọc. */
  emotions?: StoryEmotion[];
  /** Cảnh yêu thích + bé có gửi lời hay không; null khi bé chưa chọn cảnh. */
  reflection: ParentReflectionBrief | null;
  expEarned: number;
  wordsCollected?: ParentCollectedWord[];   // optional để an toàn
  readingMode: 'ListenFirst' | 'ReadFirst' | null;
  retell: ParentRetellBrief | null;
  /** Con đã làm gì ở từng tương tác khi nghe trong lần đọc này (Backend cũ không có). */
  listeningInteractions?: ParentListeningFeedback[];
  /** Tương tác bé được hỏi trong truyện nhưng chưa làm ở lần đọc này, theo thứ tự truyện (Backend cũ không có). */
  skippedListeningInteractions?: ParentSkippedListening[];
}
export interface ParentSkippedListening { interactionId:number; type:InteractionType|string; prompt:string|null; graded:boolean; sceneIndex:number }
/** Một lần chọn của con; truth: TrueFalse; actionTargetOptionId: FollowAction/CauseEffect; orderedOptionIds: EventOrdering/SentenceBuilder. */
export interface ParentListeningChoice { selectedOptionId:number|null; answerText:string|null; isMatch:boolean|null; answeredAt:string; truth?:boolean|null; actionTargetOptionId?:number|null; orderedOptionIds?:number[]|null }
export interface ParentListeningTap { x:number; y:number; isMatch:boolean|null; answeredAt:string }
/** Tuổi 10: slotKey ("column:n", "slot:n", "track:r:p", "meet"); ProblemPlan có positive/limitation của bước. */
export interface ParentListeningPlacement { edgeIndex:number; cardOptionId:number; cardText:string|null; matched:boolean|null; slotKey?:string|null; positive?:string|null; limitation?:string|null }
/** AlternateReading: kết quả từng lượt con đọc (chỉ trạng thái từng chữ, không có lời con nói). */
export interface ParentListeningLine { optionId:number; text:string; wordStatuses:string[]; unclearWords:string[]; recordedAt:string }
export interface ParentListeningFeedback {
  interactionId:number; targetAge:number|null; type:InteractionType|string; prompt:string|null; choiceCount:number;
  /** false: loại không chấm đúng sai (đánh giá nhân vật, "nếu… thì…", đoán tranh tuổi 6). */
  graded:boolean;
  choices:ParentListeningChoice[]; taps:ParentListeningTap[];
  /** CharacterTrial: reasonable | notYet | couldBeBetter. */
  verdict:string|null; reasonText:string|null; freeText:string|null; hasFreeVoice:boolean;
  placements:ParentListeningPlacement[]; keptSentences:string[];
  /** CharacterLetter: { sound, trace } = tried | skipped. */
  steps:Record<string,string>;
  wordStatuses:string[]; unclearWords:string[];
  speaker:string|null; lines:ParentListeningLine[];
}
export type ParentFeedbackStatus = 'Completed'|'Started'|'Reading'|'Activity'|'Abandoned'|'ForceExited';
export interface ParentReadAloudSummary { attempts:number; segmentsPracticed:number; goodWords:number; retryWords:number; totalWords:number; goodPercent:number }
export interface ParentReadAloudPractice { attempts:number; totalWords:number; latestGoodWords:number; latestGoodPercent:number; bestGoodPercent:number }
export type StoryEmotionCode = 'Happy'|'Funny'|'Surprised'|'Excited'|'Touched'|'Sad'|'Scared';
export interface StoryEmotion { code:StoryEmotionCode|string; label:string }
export interface ParentReflectionBrief { favoriteSceneId:number; favoriteSceneIndex:number|null; hasNoteText:boolean; hasNoteRecording:boolean }
/** Lần đọc gần nhất của một đoạn; audioUrl là link ký hết hạn sau 15 phút. sceneIndex null khi không còn tìm thấy trang. */
export interface ParentReadAloudRecording { recordingId:number; kind:'Segment'|'Practice'|string; segmentId:number|null; interactionId:number|null; sceneIndex:number|null; segmentOrder:number|null; text:string; goodCount:number; retryCount:number; skippedCount:number; totalCount:number; goodPercent:number; audioUrl:string; recordedAt:string }
export interface ParentReadAloudRecordings { sessionId:number; recordings:ParentReadAloudRecording[] }
/** illustrationUrl: tấm tranh bé đã thấy (link ký 15 phút), null khi cảnh không có tranh. */
export interface ParentFavoriteScene { sceneId:number; sceneIndex:number; sceneText:string; illustrationUrl:string|null }
/** Chưa có cảm nhận: emotions rỗng, các trường khác null. noteAudioUrl là link ký 15 phút. */
export interface ParentStoryReflection { sessionId:number; emotions:StoryEmotion[]; favoriteScene:ParentFavoriteScene|null; noteText:string|null; noteAudioUrl:string|null; noteSentAt:string|null }
export interface ParentCollectedWord { vocabularyId:number; term:string }
export interface ParentRetellBrief { summaryId:number; createdAt:string; hasRecording:boolean; flagCount:number; unansweredCount:number }
export interface ParentQuizRun { runNo:number; answered:number; correct:number; percent:number }
export interface ParentQuizQuestion { quizItemId:number; type:'MultipleChoice'|'TrueFalse'|'ShortAnswer'|string; question:string; choices:string[]; correctAnswer:string|null; explanation:string|null; latestAnswer:string|null; latestIsCorrect:boolean|null; timesAnswered:number; timesCorrect:number }
export interface ParentQuizDetail { sessionId:number; storyId:number; title:string; totalQuestions:number; runs:ParentQuizRun[]; questions:ParentQuizQuestion[] }
export interface ParentReadingOverview { from:string|null; to:string|null; completedSessions:number; distinctStoriesCompleted:number; unfinishedStories:number; totalTimeSpentSeconds:number; quizStoriesTaken:number; averageQuizBestPercent:number|null; feelingCounts:Record<'VeryLike'|'Like'|'Neutral'|'Dislike'|'None', number>; emotionCounts:Record<StoryEmotionCode, number>; expEarned:number; wordsCollected:number; readAloudGoodPercent:number|null; retellCount:number }
export type ReadingFeedbackFilter = { status: 'Completed' | 'Unfinished'; range: '7d' | '30d' | 'all' };
export interface ReadingSignal { shouldExit:boolean; returnTo:string|null; message:string|null; sessionStatus:string; readingTime?:ReadingTimeStatus|null }
export interface VocabularyDefinition { vocabularyId:number; term:string; definition:string; isCollected:boolean; audioUrl?:string|null }
export interface VocabularyAudio { vocabularyId:number; audioUrl:string|null }
export interface NotebookEntry { entryId:number; vocabularyId:number; term:string; definition:string; audioUrl?:string|null; storyId:number; storyTitle:string; sceneIndex:number|null; collectedAt:string }
export type ReadingEvent = 'PageCompleted'|'TtsStarted'|'TtsCompleted'|'LibrarySearched';

export type StorytellingInitiator = 'CHILD'|'STORYTELLER';
export type StorytellingVoiceInputMode = 'Off'|'WindowOnly'|'PushToTalk'|'WindowAndPushToTalk'|'HandsFree';
/** Bé đổi tốc độ hoặc tắt hội thoại thì nhớ cho lần sau; trường bỏ trống = giữ nguyên. */
export interface StorytellingPreferencesUpdate { playbackRate?:number; conversationMuted?:boolean }
export interface StorytellingPreferences { playbackRate:number|null; conversationMuted:boolean }
export type StorytellingIntent =
  | 'REPEAT'|'SLOW_DOWN'|'SPEED_UP'|'PAUSE'|'RESUME'|'STOP'
  | 'EXPLAIN'|'RECAP'|'WORD_MEANING'|'CHARACTER_INFO'
  | 'AGREE'|'DECLINE'|'AFRAID'|'PARTICIPATE'|'SKIP';
export type StorytellingAction =
  | 'PLAY_APPROVED_RESPONSE'|'REPLAY_SEGMENT'|'SET_PLAYBACK_RATE'|'PAUSE'|'RESUME'|'STOP'|'CONTINUE'|'FALLBACK';
export interface StorytellingInteractRequest {
  packageRevision?: number | null;
  clientEventId:string;
  turnId:string;
  initiator:StorytellingInitiator;
  cueId?:string|null;
  intent:StorytellingIntent;
  targetText?:string|null;
  sceneId:number;
  segmentId:number;
  playbackTimeMs:number;
  /** Phần chữ (0–1) của đoạn đang kể bé đã nghe liền mạch từ đầu; null = chưa rõ. */
  heardTextRatio?:number|null;
  currentPlaybackRate?:number;
}
/** Rảnh tay: có gọi "Tale ơi" không; hasQuestion = bé hỏi luôn trong cùng câu; câu nhắc chỉ có khi gói đã duyệt có mục đó. */
export interface StorytellingWakeCheck { addressed:boolean; hasQuestion:boolean; promptText:string|null; promptAudioUrl:string|null; /** Nghe giống tiếng gọi nhưng không chắc: Tale hỏi lại bé. Máy chủ cũ không gửi. */ unsure?:boolean }
/** Bé kể lại truyện cho Tale. Mức chỉ để khen, không phải điểm. */
export type StorytellingRetellLevel = 'GREAT'|'GOOD'|'STARTED'|'LISTENING';
/** level = null: chưa nghe rõ, hoặc bé kể chuyện cần người lớn giúp (replyKey có bản thu sẵn). */
export interface StorytellingRetellResult { level:StorytellingRetellLevel|null; text:string; audioUrl:string|null; replyKey:string|null; toldSceneIds:number[]; sceneCount:number }
/** Nhận dạng giọng nói chỉ nhận dưới 1 phút mỗi lần; bé kể dài thì bấm "Kể tiếp". */
export const RETELL_MAX_SECONDS = 55;
export const RETELL_MAX_BYTES = 1_500_000;
export interface StorytellingInteractResponse {
  turnId:string;
  resolvedIntent:string;
  action:StorytellingAction;
  responseText:string|null;
  responseAudioUrl:string|null;
  playbackRate:number|null;
  isFallback:boolean;
  duplicate:boolean;
  resume:{ sceneId:number; segmentId:number; playbackTimeMs:number };
  /** Mục trong gói kể chuyện đã duyệt mà câu trả lời lấy từ đó; null khi không dùng gói. */
  approvedItemId?:string|null;
  /** true khi audio/chữ trả về là lời đã được người tạo truyện duyệt trong gói kể chuyện. */
  isApprovedResponse?:boolean;
  /** Nguồn lời đáp: approved_bank | grounded_ai | fixed_reply | story_data | fallback. */
  answerSource?:string|null;
  /** Danh sách mã dữ kiện đã duyệt làm căn cứ cho lời đáp Gemini. */
  citedFactIds?:string[]|null;
  /** Số trang bé xin nghe lại, theo thứ tự; chỉ gồm trang đã tới. */
  replayPages?:number[]|null;
  /** Câu đáp định sẵn: tên file giọng đọc trong /audio/tale/. */
  replyKey?:string|null;
  /** Nói xong lời đáp thì nghe bé thêm một lần, chưa kể tiếp. */
  listenAgain?:boolean;
  /** Câu hỏi Tale nghe được trong lượt này, chỉ để hiện trên màn. */
  heardText?:string|null;
}
