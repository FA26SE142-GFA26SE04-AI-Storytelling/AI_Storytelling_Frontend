'use client';

import '@/app/styles/features/staff/CreatorContentTab.css';
import { CircleCheck, Star, Circle } from 'lucide-react';
import KpiCard, { changeState } from '@/app/components/stats/KpiCard';
import RankedBars from '@/app/components/stats/RankedBars';
import StatsEmpty from '@/app/components/stats/StatsEmpty';
import InfoTip from '@/app/components/InfoTip';
import { count, pct } from '@/app/components/stats/statFormat';
import type { Period } from '@/app/lib/monthPeriods';
import { creatorStatisticsService } from '@/app/services/creatorStatisticsService';
import type * as B from '@/app/types/backendContracts';
import type { CreatorPageProps } from './CreatorStories';
import { isPartnerTier, submissionOutcomes } from './creator-statistics/creatorStatsMetrics';
import { metric } from './creator-statistics/creatorStatsPeriods';
import { useCreatorPeriodStats } from './creator-statistics/useCreatorPeriodStats';

function criterionLabel(key: string, target: number): string {
  switch (key) {
    case 'published_stories':
      return 'Truyện đã xuất bản';
    case 'completion_rate':
      return 'Tỉ lệ đọc xong';
    case 'valid_reads':
      return 'Lượt đọc hợp lệ';
    case 'no_violation_removals':
      return target === 0 ? 'Không bị gỡ vì vi phạm' : `Bị gỡ vì vi phạm tối đa ${target} truyện`;
    default:
      return key;
  }
}

function criterionPct(c: B.PartnerCriterionDto): number {
  if (c.key === 'no_violation_removals') {
    return c.met ? 100 : 0;
  }
  if (!c.target || c.target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((c.current / c.target) * 100)));
}

function criterionValue(c: B.PartnerCriterionDto): string {
  switch (c.key) {
    case 'published_stories':
      return `${c.current}/${c.target}`;
    case 'completion_rate':
      return `${pct(c.current)} / ${pct(c.target)}`;
    case 'valid_reads':
      return `${count(c.current)}/${count(c.target)}`;
    case 'no_violation_removals':
      return c.target === 0 ? (c.current === 0 ? 'Không có' : `${c.current} truyện`) : `${c.current}/${c.target} truyện`;
    default:
      return `${c.current}/${c.target}`;
  }
}

export default function CreatorContentTab({ period, go }: { period: Period; go?: CreatorPageProps['go'] }) {
  const { data, previous, previousLabel, loading, error, retry } = useCreatorPeriodStats(creatorStatisticsService.content, period);

  if (!data) {
    return error ? (
      <div className="st-card crs-error">
        <p role="alert">{error}</p>
        <button type="button" className="btn btn-g" onClick={retry}>Thử lại</button>
      </div>
    ) : <p className="sub">Đang tải…</p>;
  }

  const outcomes = submissionOutcomes(data);
  const total = outcomes.reduce((sum, { value }) => sum + value, 0);
  const previousTotal = previous ? submissionOutcomes(previous).reduce((sum, { value }) => sum + value, 0) : null;
  const change = changeState(metric(total, previousTotal));
  const direction = change.kind === 'up' ? '▲' : change.kind === 'down' ? '▼' : '';
  const color = change.kind === 'up' ? ' is-good' : change.kind === 'down' ? ' is-bad' : '';
  const statuses = [
    { label: 'Đã xuất bản', value: data.published },
    { label: 'Chờ duyệt', value: data.pendingReview },
    { label: 'Sẵn sàng', value: data.ready },
    { label: 'Nháp', value: data.draft },
  ];
  const isPartner = isPartnerTier(data.tier);
  const { windowDays } = data.partnerProgress;
  const windowText = windowDays !== undefined
    ? `Tính trong ${windowDays} ngày gần nhất.`
    : 'Tính trong những ngày gần nhất theo cấu hình.';
  const partnerInfo = isPartner
    ? 'Không đạt đủ 4 tiêu chí hai tháng liền, hoặc số truyện bị gỡ vì vi phạm vượt giới hạn, thì mất hạng đối tác.'
    : 'Đạt cả 4 tiêu chí để lên hạng đối tác.';
  // Giới hạn 0 mà chưa có truyện nào bị gỡ là trạng thái bình thường, không cần cảnh báo.
  const atRemovalLimit = isPartner && (data.partnerProgress.criteria ?? []).some(({ key, current, target }) =>
    key === 'no_violation_removals' && current > 0 && current === target);
  const empty = total === 0 && statuses.every(({ value }) => value === 0);

  return (
    <div className="cct-tab crs-tab" aria-busy={loading}>
      <h3 className="sec-h">
        Truyện của tôi <InfoTip text="Số hiện tại, không tính theo kỳ" />
      </h3>
      {empty ? <StatsEmpty /> : (
        <div className="crs-kpis">
          {statuses.map(({ label, value }, index) => (
            <KpiCard key={label} label={label} metric={metric(value, null)} previousLabel="" showChange={false} hero={index === 0} />
          ))}
        </div>
      )}

      <div className="crs-grid">
        {!empty && (
          <section className="st-card crs-main">
            <header className="crs-chart-heading">
              <h3 className="sec-h">Kết quả gửi duyệt trong kỳ</h3>
              <strong>{count(total)} lần</strong>
            </header>
            <RankedBars rows={outcomes} format={count} sort={false} />
            <p className="crs-note">
              Tổng {count(total)} lần
              {previousLabel && (
                <>
                  {', '}
                  <span className={`kpi-card-change kpi-card-change--${change.kind}${color}`}>
                    {direction && <span>{direction}</span>}{change.text}
                  </span>
                  {' '}so với {previousLabel}
                </>
              )}
            </p>
          </section>
        )}
        <section className="st-card crs-aside">
          <h3 className="sec-h">
            Lượt còn lại <InfoTip text="Số hiện tại, không tính theo kỳ" />
          </h3>
          <dl className="crs-credits">
            <div><dt>Lượt tạo truyện AI</dt><dd>{count(data.remainingAiCredits)}</dd></div>
            <div><dt>Lượt gửi duyệt</dt><dd>{count(data.remainingSubmitCredits)}</dd></div>
          </dl>
          {go && <button type="button" className="btn btn-g" onClick={() => go('account-plan')}>Xem gói và lượt</button>}
        </section>
      </div>
      <div className="st-card cct-partner">
        <div className="cct-partner-head">
          <h3 className="sec-h">
            {isPartner ? 'Tiêu chí giữ hạng đối tác' : 'Tiến độ lên nhà sáng tạo đối tác'}{' '}
            <InfoTip text={`${windowText} ${partnerInfo}`} />
          </h3>
          <span className="pill cct-tier">
            <Star aria-hidden /> {isPartner ? 'Nhà sáng tạo đối tác' : 'Nhà sáng tạo thường'}
          </span>
          {data.partnerProgress.isEligible && (
            <span className="pill cct-eligible">Đủ điều kiện</span>
          )}
        </div>
        <div className="cct-crit">
          {(data.partnerProgress?.criteria ?? []).map((c: B.PartnerCriterionDto) => {
            const pctValue = criterionPct(c);
            return (
              <div className="cct-row" key={c.key}>
                <span>{criterionLabel(c.key, c.target)}</span>
                <div className="cct-bar">
                  <i style={{ width: `${pctValue}%` }} />
                </div>
                <span className="cct-val">{criterionValue(c)}</span>
                {c.met ? (
                  <CircleCheck className="cct-ok" aria-label="Đạt" role="img" />
                ) : (
                  <Circle className="cct-no" aria-label="Chưa đạt" role="img" />
                )}
              </div>
            );
          })}
        </div>
        {atRemovalLimit && (
          <p className="cct-limit-warning" role="status">
            Đã chạm giới hạn. Thêm một truyện bị gỡ vì vi phạm sẽ mất hạng đối tác.
          </p>
        )}
      </div>
    </div>
  );
}
