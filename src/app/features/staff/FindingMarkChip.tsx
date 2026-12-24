import type * as B from '@/app/types/backendContracts';

export type MarkViewer = 'creator' | 'moderator';

export const MARK_STATUS_LABEL: Record<B.FindingChangeStatus, string> = {
  Changed: 'Đã thay đổi',
  Unchanged: 'Chưa đổi gì',
  Removed: 'Đã bỏ',
  NotComparable: 'Không so sánh tự động được',
  NotPrepared: 'Chưa chuẩn bị ở bản mới',
};

export const markWarning = (viewer: MarkViewer): string =>
  viewer === 'creator'
    ? 'Bạn chọn "Đã sửa" nhưng chỗ này chưa thay đổi.'
    : 'Người sáng tác chọn "Đã sửa" nhưng chỗ này chưa thay đổi.';

/** Chip trạng thái thay đổi của một mục lỗi, kèm cảnh báo mềm khi "Đã sửa" mà chưa đổi gì. */
export default function FindingMarkChip({ mark, viewer }: { mark?: B.FindingChangeMarkDto; viewer: MarkViewer }) {
  if (!mark) return null;
  return (
    <>
      <span className={`pill ${mark.status === 'Unchanged' ? 'flag' : ''}`.trim()} data-status={mark.status}>
        {MARK_STATUS_LABEL[mark.status]}
      </span>
      {mark.fixedButUnchanged && <p className="notice warn" role="status" data-inline-notice>{markWarning(viewer)}</p>}
    </>
  );
}
