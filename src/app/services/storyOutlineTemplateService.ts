import { apiQuery, apiRequest } from './apiClient';
import type { StoryOutlineTemplatePage, RenderStoryOutlineResult } from '@/app/types/backendContracts';

export const storyOutlineTemplateService = {
  get: (purpose: string, age: number, signal?: AbortSignal) =>
    apiRequest<StoryOutlineTemplatePage>(`/story-outline-templates${apiQuery({ locale: 'vi', purpose, age })}`,
      'Không tải được mẫu dàn ý.', { signal }),
  render: (templateId: string, age: number, values: Record<string, string>) =>
    apiRequest<RenderStoryOutlineResult>(`/story-outline-templates/${encodeURIComponent(templateId)}/render${apiQuery({ age })}`,
      'Không xem trước được dàn ý.', { method: 'POST', body: { values } }),
};
