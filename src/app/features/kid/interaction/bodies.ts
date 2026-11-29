import { choice, inference, whoSaidIt } from './ChoiceBodies';
import { characterLetter } from './CharacterLetter';
import { eventOrdering, followAction, sentenceBuilder } from './DragBodies';
import { pictureSearch, trueFalse } from './PictureBodies';
import { fillBlank, rolePlay } from './SpeakBodies';
import { alternateReading, causeEffect } from './Age8Bodies';
import { characterTrial, findWrongDetail, storyEditor, whatIf } from './Age9Bodies';
import { relationshipMap } from './RelationshipMap';
import { logicPuzzle } from './Age10Puzzle';
import { compareTable } from './Age10Compare';
import { problemPlan } from './Age10Plan';
import { consequenceChain } from './Age10Chain';
import { parallelTracks } from './Age10Tracks';
import type { BodyEntry } from './kit';

/** Phần thân theo loại tương tác; thêm loại mới chỉ cần một file thân và một dòng ở đây. */
export const BODIES: Partial<Record<string, BodyEntry>> = {
  Checkpoint: choice, PicturePrediction: choice, RolePlay: rolePlay, FillBlank: fillBlank, EventOrdering: eventOrdering,
  CharacterLetter: characterLetter, WhoSaidIt: whoSaidIt,                                                             // tuổi 6
  PictureSearch: pictureSearch, TrueFalse: trueFalse, FollowAction: followAction, SentenceBuilder: sentenceBuilder,   // tuổi 7
  AlternateReading: alternateReading, InferenceQuestion: inference, CauseEffect: causeEffect, SceneTitle: choice, ThoughtBubble: choice,   // tuổi 8
  CharacterTrial: characterTrial, FindWrongDetail: findWrongDetail, RelationshipMap: relationshipMap, StoryEditor: storyEditor, WhatIf: whatIf,   // tuổi 9
  LogicPuzzle: logicPuzzle, CompareTable: compareTable, ProblemPlan: problemPlan, ConsequenceChain: consequenceChain, ParallelTracks: parallelTracks,   // tuổi 10
};
