'use client';

import Frog from '@/app/components/brand/Frog';
import '@/app/styles/components/stats/StatsEmpty.css';

export default function StatsEmpty({ onShowAll }: { onShowAll?: () => void }) {
  return (
    <div className="stats-empty">
      <Frog mood="think" />
      <p>Chưa có dữ liệu trong kỳ này</p>
      {onShowAll && <button type="button" className="btn btn-s" onClick={onShowAll}>Xem toàn thời gian</button>}
    </div>
  );
}
