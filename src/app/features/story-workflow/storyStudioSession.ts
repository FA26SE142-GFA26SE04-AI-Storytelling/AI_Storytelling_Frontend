import type { CreatorSavedStoryInput } from '@/app/types/creator';

export const STORY_SESSION_PREFIX = 'ai-story-studio:v1:';
export interface StoryStudioSnapshot { storyId: number; requestId: number | null }
export function storySessionKey(userId: number, childId: number): string { return `${STORY_SESSION_PREFIX}${userId}:${childId}`; }
export function readStorySession(userId: number, childId: number): StoryStudioSnapshot | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(storySessionKey(userId, childId)) ?? 'null');
    return value && Number.isSafeInteger(value.storyId) && value.storyId > 0 &&
      (value.requestId === null || (Number.isSafeInteger(value.requestId) && value.requestId > 0)) ? value : null;
  } catch { return null; }
}
export function writeStorySession(userId: number, childId: number, snapshot: StoryStudioSnapshot) {
  try { sessionStorage.setItem(storySessionKey(userId, childId), JSON.stringify(snapshot)); } catch { /* Storage can be disabled; API remains authoritative. */ }
}
export function clearStorySessions() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(STORY_SESSION_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch { /* No persistent workflow data is required to log out. */ }
}
export function removeStorySession(userId: number, childId: number) {
  try { sessionStorage.removeItem(storySessionKey(userId, childId)); } catch { /* Optional browser storage. */ }
}

/** Bé thật của một truyện theo backend; childId null khi không xác định được (không có quyền, truyện đã xoá). */
export interface StoryOwner { storyId: number; childId: number | null; familyChildIds?: number[] }
export type StudioTarget =
  | { kind: 'loading' }
  | { kind: 'resume'; childId: number | null }
  | { kind: 'fresh'; dropStale: boolean };

/**
 * Studio mở lại truyện (`resumeStoryId`, từ URL ?storyId=) hoặc phiên tạm của bé đang chọn (`cachedStoryId`) chỉ khi đã biết
 * bé thật của truyện, để không bao giờ gắn truyện của bé này vào phiên của bé khác. Phiên của bé chứa truyện của bé khác thì bỏ.
 */
export function studioTarget(input: {
  resumeStoryId: number | null;
  chosenChildId: number | null;
  cachedStoryId: number | null;
  owner: StoryOwner | null;
}): StudioTarget {
  const { resumeStoryId, chosenChildId, cachedStoryId, owner } = input;
  const checkId = resumeStoryId ?? cachedStoryId;
  if (checkId !== null && owner?.storyId !== checkId) return { kind: 'loading' };
  if (resumeStoryId !== null) return { kind: 'resume', childId: owner?.childId ?? chosenChildId };
  return { kind: 'fresh', dropStale: cachedStoryId !== null && owner?.childId !== chosenChildId };
}

/** Khu nhân viên: trang đang mở (và truyện đang xem) để tải lại trang hay quay lại từ tab khác không bị đưa về trang đầu. */
export interface StaffWorkspaceSnapshot { pageId: string; target: number | null }
const staffKey = (userId: number) => `${STORY_SESSION_PREFIX}staff:${userId}`;
export function readStaffWorkspace(userId: number): StaffWorkspaceSnapshot | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(staffKey(userId)) ?? 'null');
    return value && typeof value.pageId === 'string' && (value.target === null || (Number.isSafeInteger(value.target) && value.target > 0)) ? value : null;
  } catch { return null; }
}
export function writeStaffWorkspace(userId: number, snapshot: StaffWorkspaceSnapshot) {
  try { sessionStorage.setItem(staffKey(userId), JSON.stringify(snapshot)); } catch { /* Optional browser storage. */ }
}

/** Truyện AI Content Creator đang soạn ở trang "Dùng AI"; null là xóa (bắt đầu truyện mới). */
const creatorAiKey = (userId: number) => `${STORY_SESSION_PREFIX}creator-ai:${userId}`;
export function readCreatorAiStory(userId: number): number | null {
  try {
    const value = Number(sessionStorage.getItem(creatorAiKey(userId)));
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  } catch { return null; }
}
export function writeCreatorAiStory(userId: number, storyId: number | null) {
  try {
    if (storyId === null) sessionStorage.removeItem(creatorAiKey(userId));
    else sessionStorage.setItem(creatorAiKey(userId), String(storyId));
  } catch { /* Optional browser storage. */ }
}

/** Truyện AI dùng chung cho nhiều bé phụ huynh đang làm: không thuộc bé nào nên nhớ theo tài khoản. null là quên (bắt đầu truyện mới). */
const familyAiKey = (userId: number) => `${STORY_SESSION_PREFIX}family-ai:${userId}`;
export function readFamilyAiStory(userId: number): number | null {
  try {
    const value = Number(sessionStorage.getItem(familyAiKey(userId)));
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  } catch { return null; }
}
export function writeFamilyAiStory(userId: number, storyId: number | null) {
  try {
    if (storyId === null) sessionStorage.removeItem(familyAiKey(userId));
    else sessionStorage.setItem(familyAiKey(userId), String(storyId));
  } catch { /* Optional browser storage. */ }
}

export interface CreatorIdeaReuseDraft {
  sourceStoryId: number;
  input: CreatorSavedStoryInput;
}

const creatorReuseKey = (userId: number) => `${STORY_SESSION_PREFIX}creator-reuse:${userId}`;
export function readCreatorIdeaReuse(userId: number): CreatorIdeaReuseDraft | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(creatorReuseKey(userId)) ?? 'null');
    if (
      raw &&
      Number.isSafeInteger(raw.sourceStoryId) &&
      raw.sourceStoryId > 0 &&
      raw.input &&
      typeof raw.input.topic === 'string' &&
      typeof raw.input.lesson === 'string'
    ) {
      return raw as CreatorIdeaReuseDraft;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCreatorIdeaReuse(userId: number, payload: CreatorIdeaReuseDraft | null) {
  try {
    if (payload === null) sessionStorage.removeItem(creatorReuseKey(userId));
    else sessionStorage.setItem(creatorReuseKey(userId), JSON.stringify(payload));
  } catch { /* Optional browser storage. */ }
}

/** Truyện Tự viết (phụ huynh) đang soạn dở của từng bé (hoặc truyện gia đình khi childId null): thoát ra rồi vào lại vẫn mở đúng truyện đó. */
const manualKey = (userId: number, childId: number | null) => `${STORY_SESSION_PREFIX}manual:${userId}:${childId ?? 'family'}`;
export function readManualStory(userId: number, childId: number | null): number | null {
  try {
    const value = Number(sessionStorage.getItem(manualKey(userId, childId)));
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  } catch { return null; }
}
export function writeManualStory(userId: number, childId: number | null, storyId: number | null) {
  try {
    if (storyId === null) sessionStorage.removeItem(manualKey(userId, childId));
    else sessionStorage.setItem(manualKey(userId, childId), String(storyId));
  } catch { /* Optional browser storage. */ }
}

/** Truyện giao theo cách cũ cần chuyển sang gói: lần mở Tự viết kế tiếp vào thẳng bước gói (chỉ dùng một lần). */
const upgradeKey = (storyId: number) => `${STORY_SESSION_PREFIX}upgrade-package:${storyId}`;
export function requestPackageUpgrade(storyId: number) {
  try { sessionStorage.setItem(upgradeKey(storyId), '1'); } catch { /* Optional browser storage. */ }
}
export function consumePackageUpgrade(storyId: number): boolean {
  try {
    const on = sessionStorage.getItem(upgradeKey(storyId)) === '1';
    if (on) sessionStorage.removeItem(upgradeKey(storyId));
    return on;
  } catch { return false; }
}
