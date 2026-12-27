"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { aiStoryCreationService } from "@/app/services/aiStoryCreationService";
import { storyService } from "@/app/services/storyService";
import type { ListeningInteractionDto, ListeningReviewDto, QuizQuestionDto } from "@/app/types/aiStory";
import type { PreviewStory } from "./usePreviewPages";

/**
 * Phân bổ các tương tác nghe hiểu vào từng trang theo sceneIndex.
 * - Key của Map là chỉ số trang (0-based, vị trí trong mảng pages).
 * - Với mỗi trang i: sceneIndex hiệu lực = pages[i].sceneIndex ?? i.
 * - Item có sceneIndex != null và khớp sceneIndex hiệu lực của trang i -> đưa vào trang i đầu tiên khớp.
 * - Item không khớp trang nào hoặc sceneIndex null/undefined -> đưa vào trang cuối (pages.length - 1).
 * - pages rỗng -> trả về Map rỗng.
 */
export function learningByPage(
  pages: { sceneIndex?: number }[],
  interactions: ListeningInteractionDto[],
): Map<number, ListeningInteractionDto[]> {
  const result = new Map<number, ListeningInteractionDto[]>();
  if (pages.length === 0) {
    return result;
  }

  for (let i = 0; i < pages.length; i++) {
    result.set(i, []);
  }

  const effectiveSceneIndices = pages.map((page, index) => page.sceneIndex ?? index);
  const lastPageIndex = pages.length - 1;

  for (const item of interactions) {
    if (item.sceneIndex != null) {
      const matchIndex = effectiveSceneIndices.indexOf(item.sceneIndex);
      if (matchIndex !== -1) {
        result.get(matchIndex)?.push(item);
      } else {
        result.get(lastPageIndex)?.push(item);
      }
    } else {
      result.get(lastPageIndex)?.push(item);
    }
  }

  return result;
}

/** Các trang sau truyện, đúng thứ tự bé gặp: bài học rồi câu đố. Truyện cũ không có "Bài học cho bé" thì bé không có trang này. */
export const previewEndPages = (lesson: string, quizCount: number): ("lesson" | "quiz")[] => [
  ...(lesson ? (["lesson"] as const) : []),
  ...(quizCount > 0 ? (["quiz"] as const) : []),
];

export function usePreviewLearning(story: PreviewStory, loadContent?: () => Promise<string>): {
  ages: number[];
  age: number | null;
  setAge: (age: number) => void;
  interactions: ListeningInteractionDto[];
  quiz: QuizQuestionDto[];
  loading: boolean;
} {
  const [listening, setListening] = useState<ListeningReviewDto | null>(null);
  const [quiz, setQuiz] = useState<QuizQuestionDto[]>([]);
  const [age, setAgeState] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const storyId = story.id;
  const isFamily = Boolean(story.family);
  const isCreator = Boolean(story.creator);
  const hasLoadContent = Boolean(loadContent);

  useEffect(() => {
    if (isFamily) {
      setListening(null);
      setQuiz([]);
      setAgeState(null);
      setLoading(false);
      return;
    }

    setListening(null);
    setQuiz([]);
    setAgeState(null);
    setLoading(true);

    const controller = new AbortController();
    const signal = controller.signal;

    const loadData = async () => {
      try {
        let listeningData: ListeningReviewDto | null = null;
        let quizItems: QuizQuestionDto[] = [];

        if (isCreator && !hasLoadContent) {
          const learningRes = await storyService.getCommunityLearning(storyId, signal).catch(() => null);
          if (signal.aborted) return;

          const learning = learningRes?.success ? learningRes.data : null;
          listeningData = learning?.listening ?? null;
          quizItems = learning?.quiz?.items ?? [];
        } else {
          const [listeningRes, quizRes] = await Promise.all([
            aiStoryCreationService.getListeningReview(storyId, signal).catch(() => null),
            aiStoryCreationService.getQuizReview(storyId, signal).catch(() => null),
          ]);
          if (signal.aborted) return;

          listeningData = listeningRes?.success ? listeningRes.data : null;
          quizItems = (quizRes?.success ? quizRes.data?.items : null) ?? [];
        }

        if (signal.aborted) return;

        setListening(listeningData);
        setQuiz(quizItems);

        if (listeningData?.ageSets && listeningData.ageSets.length > 0) {
          const sortedAges = Array.from(new Set(listeningData.ageSets.map((s) => s.targetAge))).sort((a, b) => a - b);
          setAgeState(sortedAges[0] ?? null);
        } else {
          setAgeState(null);
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      controller.abort();
    };
  }, [storyId, isFamily, isCreator, hasLoadContent]);

  const ages = useMemo<number[]>(() => {
    if (!listening?.ageSets || listening.ageSets.length === 0) {
      return [];
    }
    const uniqueAges = Array.from(new Set(listening.ageSets.map((s) => s.targetAge)));
    return uniqueAges.sort((a, b) => a - b);
  }, [listening]);

  const interactions = useMemo<ListeningInteractionDto[]>(() => {
    if (!listening) {
      return [];
    }
    if (listening.ageSets && listening.ageSets.length > 0) {
      if (age === null) return [];
      const matchedSet = listening.ageSets.find((s) => s.targetAge === age);
      return matchedSet?.items ?? [];
    }
    return listening.items ?? [];
  }, [listening, age]);

  const setAge = useCallback((newAge: number) => {
    setAgeState(newAge);
  }, []);

  return {
    ages,
    age,
    setAge,
    interactions,
    quiz,
    loading,
  };
}
