import type * as B from '@/app/types/backendContracts';
import { apiRequest } from './apiClient';

const path = (storyId: number) => `/parent/stories/${storyId}/outline-expansions`;
const fallback = 'Chưa thực hiện được thao tác với dàn ý. Vui lòng thử lại.';
export const parentOutlineExpansionService = {
  create: (storyId: number, body: B.CreateOutlineExpansionRequest, signal?: AbortSignal) =>
    apiRequest<B.OutlineExpansionDto>(path(storyId), fallback, { method: 'POST', body, signal }),
  draft: (storyId: number, id: number, body: B.OutlineExpansionCommand, signal?: AbortSignal) =>
    apiRequest<B.OutlineExpansionDto>(`${path(storyId)}/${id}/draft`, fallback, { method: 'POST', body, signal }),
  get: (storyId: number, id: number, signal?: AbortSignal) =>
    apiRequest<B.OutlineExpansionDto>(`${path(storyId)}/${id}`, fallback, { signal }),
  cancel: (storyId: number, id: number, body: B.OutlineExpansionCommand, signal?: AbortSignal) =>
    apiRequest<B.OutlineExpansionDto>(`${path(storyId)}/${id}/cancel`, fallback, { method: 'POST', body, signal }),
  close: (storyId: number, id: number, body: B.OutlineExpansionCommand, signal?: AbortSignal) =>
    apiRequest<B.OutlineExpansionDto>(`${path(storyId)}/${id}/close`, fallback, { method: 'POST', body, signal }),
};
