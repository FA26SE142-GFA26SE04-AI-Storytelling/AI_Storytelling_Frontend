/** Thử lưu lại sau bao lâu khi không kết nối được máy chủ. */
export const SAVE_RETRY_MS = 4000;

/**
 * Tab An toàn tự lưu. Không kết nối được máy chủ (mất mạng, máy chủ đang khởi động lại) thì tự thử lại,
 * để lựa chọn của phụ huynh không chỉ nằm trên màn hình. Máy chủ từ chối thì không thử lại, chỉ báo lý do.
 */
export function saveFailure(status: number | undefined, message: string): { retryInMs: number | null; text: string } {
  const unreachable = !status || status >= 500;
  return unreachable
    ? { retryInMs: SAVE_RETRY_MS, text: 'Chưa lưu được vì không kết nối được máy chủ. Trang sẽ tự lưu lại khi máy chủ trả lời.' }
    : { retryInMs: null, text: message };
}
