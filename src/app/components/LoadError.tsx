import { RefreshCw } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';

/** Lỗi tải danh sách kèm nút "Thử lại". `stale`: vẫn còn danh sách cũ bên dưới nên chỉ hiện một dòng báo. */
export default function LoadError({ title, message, stale, busy, onRetry }: {
  title: string;
  message: string;
  stale: boolean;
  busy: boolean;
  onRetry: () => void;
}) {
  const retry = (
    <button type="button" className="btn btn-s" disabled={busy} onClick={onRetry}><RefreshCw className="ic" />Thử lại</button>
  );
  if (stale) return (
    <div className="notice err" role="alert" data-inline-notice>
      <span>{message} Danh sách bên dưới có thể chưa phải mới nhất.</span> {retry}
    </div>
  );
  return (
    <div className="empty" role="alert">
      <Frog size={110} mood="think" />
      <b className="display">{title}</b>
      <span>{message}</span>
      {retry}
    </div>
  );
}
