import { describe, expect, it } from 'vitest';
import { SAVE_RETRY_MS, saveFailure } from '@/app/features/safety/autoSave';

describe('safety auto-save failure', () => {
  it('retries when the server could not be reached', () => {
    expect(saveFailure(0, 'Có lỗi xảy ra.')).toEqual({
      retryInMs: SAVE_RETRY_MS,
      text: 'Chưa lưu được vì không kết nối được máy chủ. Trang sẽ tự lưu lại khi máy chủ trả lời.',
    });
    expect(saveFailure(undefined, 'x').retryInMs).toBe(SAVE_RETRY_MS);
    expect(saveFailure(503, 'x').retryInMs).toBe(SAVE_RETRY_MS);
  });

  it('does not retry a change the server refused, and shows its reason', () => {
    expect(saveFailure(400, 'Độ dài truyện không hợp lệ.')).toEqual({ retryInMs: null, text: 'Độ dài truyện không hợp lệ.' });
    expect(saveFailure(403, 'Không có quyền.').retryInMs).toBeNull();
  });
});
