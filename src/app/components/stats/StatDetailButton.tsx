import { ChevronRight } from 'lucide-react';
import '@/app/styles/components/stats/StatDetailButton.css';

/** Nơi xem chi tiết của một số liệu: `place` là tên tab hoặc trang sẽ mở. */
export type StatDetail = { place: string; onOpen: () => void };

/** Nút trong suốt phủ kín thẻ số liệu, để bấm chỗ nào trên thẻ cũng mở nơi xem chi tiết. */
export default function StatDetailButton({ label, place, onOpen }: StatDetail & { label: string }) {
  return (
    <button type="button" className="stat-detail" aria-label={`${label}: xem chi tiết ở ${place}`} title={`Xem chi tiết ở ${place}`} onClick={onOpen}>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}
