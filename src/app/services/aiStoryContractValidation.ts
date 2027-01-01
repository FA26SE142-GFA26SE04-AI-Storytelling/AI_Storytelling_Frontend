/** Reject malformed success envelopes before a workflow can advance. */
export function validStoryPayload(path: string, value: unknown): boolean {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : null;
  const positiveId = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
  // Cảnh báo ý tưởng trả về một mảng (có thể rỗng), không phải tiến trình của một yêu cầu.
  if (path.endsWith('/input-warnings')) return Array.isArray(value);
  if (path.endsWith('/suggest-elements')) return !!data && Array.isArray(data.characters);
  if (path.startsWith('/ai-story-input/')) {
    if (path === '/ai-story-input/family/context') return !!data && Array.isArray(data.childProfileIds) &&
      data.childProfileIds.length >= 2 && data.childProfileIds.every(positiveId) && new Set(data.childProfileIds).size === data.childProfileIds.length &&
      typeof data.maximumLength === 'number' && Array.isArray(data.interests);
    if (path.endsWith('/context')) return !!data && positiveId(data.childProfileId) && typeof data.maximumLength === 'number' && Array.isArray(data.interests);
    return !!data && positiveId(data.storyId) && positiveId(data.requestId) &&
      ['pending_input', 'checking_input', 'input_accepted', 'input_blocked', 'input_check_failed'].includes(String(data.inputStatus));
  }
  if (path.endsWith('/generation/progress') || path.endsWith('/generation/retry')) {
    return !!data && positiveId(data.storyId) && typeof data.storyStatus === 'string' && typeof data.currentStep === 'string' && typeof data.isComplete === 'boolean';
  }
  if (/\/media\/(progress|retry)$/.test(path)) return !!data && positiveId(data.storyId) && typeof data.storyStatus === 'string' && typeof data.isReady === 'boolean';
  if (path.endsWith('/review/listening')) return !!data && positiveId(data.storyId) && positiveId(data.versionId) &&
    typeof data.required === 'boolean' && typeof data.reviewed === 'boolean' &&
    Array.isArray(data.plan) && data.plan.every(item => item && typeof item.type === 'string' && Number.isInteger(item.count) && item.count >= 0) &&
    Array.isArray(data.items) && data.items.every(item => item && positiveId(item.id) && typeof item.type === 'string' &&
      typeof item.isStale === 'boolean' && Array.isArray(item.options)) && Array.isArray(data.issues) &&
    (data.ageSets === undefined || Array.isArray(data.ageSets) && data.ageSets.every(set => set && Number.isInteger(set.targetAge) && Array.isArray(set.items)));
  if (path.endsWith('/review/confirm-package')) return !!data && positiveId(data.storyId) &&
    (positiveId(data.versionId) && ['Approved', 'MediaProcessing'].includes(String(data.status)) && typeof data.confirmedAt === 'string' ||
      data.storyStatus === 'OutlineReview' && typeof data.currentStep === 'string' && typeof data.isComplete === 'boolean');
  if (path.endsWith('/media/listening')) return !!data && positiveId(data.storyId) && positiveId(data.storyVersionId) && Array.isArray(data.items) &&
    data.items.every(item => item && positiveId(item.interactionId) && Array.isArray(item.images) && Array.isArray(item.audio));
  if (path.endsWith('/media/package')) return !!data && positiveId(data.storyId) && positiveId(data.storyVersionId) && Array.isArray(data.scenes);
  if (path.endsWith('/section-edits')) return !!data && typeof data.text === 'string' && !!data.text.trim() && Array.isArray(data.notes) &&
    !!data.usage && Number.isInteger((data.usage as Record<string, unknown>).remaining);
  if (/\/outline$/.test(path) || /\/outline\/.*\/(regenerate|approve|reject)$/.test(path) || path.endsWith('/outline/retry') || path.endsWith('/outline/story-elements')) {
    if (!data || !positiveId(data.storyId) || typeof data.storyStatus !== 'string') return false;
    const version = data.currentVersion;
    if (version === null) return true;
    if (!version || typeof version !== 'object') return false;
    const v = version as Record<string, unknown>;
    return positiveId(v.versionNo) && ['title', 'opening', 'development', 'ending'].every(k => typeof v[k] === 'string');
  }
  return value !== null && value !== undefined;
}
