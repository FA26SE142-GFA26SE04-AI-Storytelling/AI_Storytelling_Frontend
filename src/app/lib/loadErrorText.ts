/** Câu báo khi tải trang lỗi. Mất mạng thì không dùng câu của lệnh lưu ("Nội dung đang sửa vẫn còn…"). */
export const loadErrorText = (r: { status?: number; message: string }, fallback: string) =>
  r.status === 0 ? "Không kết nối được máy chủ. Hãy kiểm tra mạng rồi bấm Thử lại." : r.message || fallback;
