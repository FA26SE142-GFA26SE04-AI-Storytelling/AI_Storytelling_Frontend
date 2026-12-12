import { writeCreatorIdeaReuse } from '@/app/features/story-workflow/storyStudioSession';
import { joinCharacters } from '@/app/features/story-workflow/aiStoryInputFlowUtils';
import { showToast } from '@/app/lib/toast';
import { creatorService } from '@/app/services/creatorService';
import type { CreatorStoryAllowedActionsDto } from '@/app/types/backendContracts';
import type { CreatorSavedStoryInput } from '@/app/types/creator';

export interface IdeaReuseSourceShape {
  source?: string | null;
  isLocked?: boolean | null;
  isArchived?: boolean | null;
  moderationOutcome?: string | null;
  isTrashed?: boolean | null;
  trashedAt?: string | null;
  hasSavedInput?: boolean;
  canReuseIdea?: boolean;
  allowedActions?: Pick<CreatorStoryAllowedActionsDto, 'hasSavedInput' | 'canReuseIdea'> | null;
}

export function canReuseStoryIdea(item: IdeaReuseSourceShape | null | undefined): boolean {
  if (!item || item.isTrashed || item.trashedAt != null) return false;
  if (item.source && item.source.toLowerCase() !== 'ai') return false;
  const locked = item.isLocked ?? (item.moderationOutcome === 'RemoveAndLock' || item.isArchived === true);
  if (!locked) return false;
  const hasSaved = item.allowedActions?.hasSavedInput ?? item.hasSavedInput;
  const canReuse = item.allowedActions?.canReuseIdea ?? item.canReuseIdea;
  return hasSaved === true && canReuse === true;
}

export interface CreatorReuseBriefSeed {
  sourceStoryId: number;
  topic: string;
  lesson: string;
  genre: string;
  charactersText: string;
  setting: string;
}

/** Prefills ONLY the 5 creative input fields + sourceStoryId (never story content, media, age/level, or old status). */
export function buildReuseBriefSeed(input: CreatorSavedStoryInput, sourceStoryId: number): CreatorReuseBriefSeed {
  return {
    sourceStoryId,
    topic: input.topic ?? '',
    lesson: input.lesson ?? '',
    genre: input.genre ?? '',
    charactersText: Array.isArray(input.characters) ? joinCharacters(input.characters.filter(Boolean)) : '',
    setting: input.setting ?? '',
  };
}

export function isIdeaReuseDeniedResponse(
  res: { status?: number; message?: string; code?: string; errors?: string[] | null } | null | undefined,
): boolean {
  if (!res) return false;
  if (res.code === 'IDEA_REUSE_NOT_PERMITTED') return true;
  if (res.errors?.some((e) => e.includes('IDEA_REUSE_NOT_PERMITTED'))) return true;
  if (res.message && /IDEA_REUSE_NOT_PERMITTED|không còn quyền dùng lại ý tưởng/i.test(res.message)) return true;
  return (res.status === 403 || res.status === 409) && /dùng lại ý tưởng|reuse/i.test(res.message ?? '');
}

export async function startIdeaReuseFlow(opts: {
  storyId: number;
  userId: number | null | undefined;
  mode?: 'create-ai' | 'create-manual';
  onNavigate: (pageId: string) => void;
  onDenied?: () => void;
}): Promise<boolean> {
  const r = await creatorService.getSavedInput(opts.storyId);
  if (!r.success || !r.data) {
    showToast(r.message || 'Không thể dùng lại ý tưởng từ truyện này.', 'err');
    opts.onDenied?.();
    return false;
  }
  if (opts.userId != null) {
    writeCreatorIdeaReuse(opts.userId, { sourceStoryId: opts.storyId, input: r.data });
  }
  opts.onNavigate(opts.mode ?? 'create-ai');
  return true;
}
