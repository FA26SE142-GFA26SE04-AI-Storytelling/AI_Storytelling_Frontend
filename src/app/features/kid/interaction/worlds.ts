// Mỗi loại tương tác thuộc một "thế giới chơi": pond = nhớ/ghép (câu cá), case = suy luận (vụ án), stage = nói/sáng tạo (sân khấu rối nước).
export type World = 'pond' | 'case' | 'stage';
export const WORLD: Partial<Record<string, World>> = {
  Checkpoint: 'pond', WhoSaidIt: 'pond', EventOrdering: 'pond', PicturePrediction: 'pond', FillBlank: 'pond', TrueFalse: 'pond',
  FollowAction: 'pond', SentenceBuilder: 'pond', SceneTitle: 'pond', ThoughtBubble: 'pond',
  InferenceQuestion: 'case', FindWrongDetail: 'case', PictureSearch: 'case', CauseEffect: 'case', CharacterTrial: 'case', RelationshipMap: 'case',
  LogicPuzzle: 'case', CompareTable: 'case', ProblemPlan: 'case', ConsequenceChain: 'case', ParallelTracks: 'case',
  RolePlay: 'stage', AlternateReading: 'stage', CharacterLetter: 'stage', WhatIf: 'stage', StoryEditor: 'stage',
};
