import RankedBars from '@/app/components/stats/RankedBars';
import { count, money } from '@/app/components/stats/statFormat';
import { useAccess } from '@/app/features/staff/staffAccess';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { AiCostStats, AiCostStatsQuery } from '@/app/types/adminStatistics';
import AiCostBudgetPanel from './AiCostBudgetPanel';
import { AiCreditFactsBlock } from './FinanceFacts';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import StatsMultiSelect from './StatsMultiSelect';
import { AI_MEDIA_OPERATION_LABEL, AI_OPERATION_LABEL, formatMetric, optionsOf, STORY_SCOPE_LABEL } from './statLabels';
import { toCommonQuery, useAdminStats } from './useAdminStats';

type AiCostFilters = Required<Pick<AiCostStatsQuery, 'scopes'>>;
export const DEFAULT_AI_COST_FILTERS: AiCostFilters = { scopes: [] };

const keys = ['totalCostVnd', 'totalTokens', 'costPerCompletedStoryVnd', 'p90TokensPerStory'];
const metrics = ['costVnd', 'tokens', 'failedTokens'] as const;
const metricLabels = { costVnd: 'Chi phí', tokens: 'Token', failedTokens: 'Token gọi lỗi' };

export function AiCostStatsFilters({ filters, onFilters }: {
  filters: AiCostFilters;
  onFilters: (next: AiCostFilters) => void;
}) {
  return (
    <StatsMultiSelect
      label="Phạm vi"
      options={optionsOf(STORY_SCOPE_LABEL)}
      value={filters.scopes}
      onChange={(scopes) => onFilters({ scopes: scopes as AiCostFilters['scopes'] })}
    />
  );
}

/**
 * Ghi chú khi có token hoặc lần làm ảnh, giọng đọc chưa có giá: chi phí hiển thị thấp hơn thực tế.
 * Chi phí chốt lúc gọi AI, nên khi đã nhập đủ giá thì phần còn thiếu là của các lần gọi trước lúc nhập.
 */
function UncostedNotice({ data, canEdit, onEdit }: { data: AiCostStats; canEdit: boolean; onEdit: () => void }) {
  const share = data.summary.uncostedTokenShare?.value ?? 0;
  const mediaCalls = data.storyCost?.uncostedMediaCalls?.value ?? 0;
  if (share <= 0 && mediaCalls <= 0) return null;
  const budget = data.currentBudget;
  const noTokenPrice = budget.inputPricePerMillionVnd === 0 && budget.outputPricePerMillionVnd === 0;
  const noMediaPrice = [budget.imageOutputPricePerMillionVnd, budget.speechOutputPricePerMillionVnd, budget.speechToTextPricePerMinuteVnd].includes(0);
  const missingPrice = noTokenPrice || (mediaCalls > 0 && noMediaPrice);
  const uncosted = [
    share > 0 && `${formatMetric('uncostedTokenShare', share)} token`,
    mediaCalls > 0 && `${count(mediaCalls)} lần tạo ảnh, giọng đọc`,
  ].filter(Boolean).join(' và ');
  const reason = missingPrice ? 'chưa có giá' : 'thuộc các lần gọi AI cũ, trước khi nhập đơn giá,';
  const hint = 'Nhập đơn giá trong Cài đặt tạo truyện AI.';
  return (
    <p className="notice warn" role="status" data-inline-notice>
      {uncosted} trong kỳ {reason} nên chi phí đang thấp hơn thực tế.
      {missingPrice && <> {canEdit ? <button type="button" className="link-btn" onClick={onEdit}>{hint}</button> : hint}</>}
    </p>
  );
}

const STORY_COST_PARTS = [
  { key: 'textCostPerStoryVnd', label: 'Văn bản' },
  { key: 'imageCostPerStoryVnd', label: 'Ảnh' },
  { key: 'speechCostPerStoryVnd', label: 'Giọng đọc' },
  { key: 'otherMediaCostPerStoryVnd', label: 'Khác' },
];

/** Chi phí trọn vẹn của một truyện hoàn thành, để Admin so với giá gói. */
function StoryCostSection({ storyCost }: { storyCost: NonNullable<AiCostStats['storyCost']> }) {
  const value = (key: string) => storyCost[key]?.value ?? 0;
  return (
    <section className="pane admin-stats-section admin-stats-detail">
      {value('costedStories') > 0 ? (
        <>
          <RankedBars title="Chi phí trung bình một truyện" format={money} sort={false}
            rows={STORY_COST_PARTS.map((part) => ({ ...part, value: value(part.key), share: null }))} />
          <p className="hint">Truyện tốn nhất: {money(value('maxCostPerStoryVnd'))}</p>
        </>
      ) : (
        <>
          <h3 className="sec-h">Chi phí trung bình một truyện</h3>
          <p className="hint">Chưa có truyện đủ số liệu trong kỳ này. Cần truyện có ảnh, giọng đọc và mọi lần gọi AI đều đã có giá.</p>
        </>
      )}
    </section>
  );
}

/** Chi phí theo việc kèm token. Chưa nhập đơn giá thì chi phí toàn 0 đ nên hiện token thay thế. */
function OperationSection({ data }: { data: AiCostStats }) {
  const tokens = new Map(data.byOperationTokens.map(({ key, value }) => [key, value]));
  const operationLabel = (key: string, label: string) => AI_OPERATION_LABEL[key] ?? AI_MEDIA_OPERATION_LABEL[key] ?? label;
  return (
    <section className="pane admin-stats-section admin-stats-detail">
      {data.byOperationCost.some(({ value }) => value !== 0) ? (
        <RankedBars rows={data.byOperationCost} title="Chi phí theo việc" format={money} max={14}
          labelOf={(key, label) => {
            const used = tokens.get(key) ?? 0;
            return used > 0 ? `${operationLabel(key, label)} · ${count(used)} token` : operationLabel(key, label);
          }} />
      ) : (
        <RankedBars rows={data.byOperationTokens} title="Token theo việc" format={count} labelOf={operationLabel} />
      )}
    </section>
  );
}

export function AiCostStatsTab({ filters, ...props }: StatsTabProps & { filters: AiCostFilters }) {
  const result = useAdminStats(adminStatisticsService.getAiCost, { ...toCommonQuery(props.filter), ...filters }, props.filter.range.preset);
  const canEdit = useAccess('payment.manage').state !== 'Hidden';
  const { data } = result;
  const metric = (key: string) => data?.summary[key]?.value ?? 0;
  // Có truyện đủ số liệu thì thẻ hiện chi phí trọn vẹn; chưa có thì vẫn là phần văn bản như trước và ghi rõ điều đó.
  const storyCost = data?.storyCost;
  const costedStories = storyCost?.costedStories?.value ?? 0;
  const shown = data && storyCost && costedStories > 0
    ? { ...data, summary: { ...data.summary, costPerCompletedStoryVnd: storyCost.fullCostPerStoryVnd } }
    : data;
  const storyCostNote = !storyCost ? `trên ${count(metric('completedStories'))} truyện hoàn thành`
    : costedStories > 0 ? `trên ${count(costedStories)} truyện hoàn thành đủ số liệu`
      : 'chỉ phần văn bản, chưa có truyện đủ số liệu';
  const revenueScope = filters.scopes.length > 0 ? 'doanh thu toàn hệ thống' : 'doanh thu';
  const openSettings = () => props.go?.('system-settings', null, { group: 'ai-cost' });

  return (
    <StatsTabResults
      {...props}
      {...result}
      data={shown}
      keys={keys}
      metrics={metrics}
      metricLabels={metricLabels}
      subtitles={data ? {
        totalCostVnd: data.revenueVnd === 0 ? 'chưa có doanh thu trong kỳ'
          : `${formatMetric('costToRevenueRate', metric('costToRevenueRate'))} ${revenueScope}`,
        totalTokens: `${formatMetric('failedTokenShare', metric('failedTokenShare'))} từ lần gọi lỗi`,
        costPerCompletedStoryVnd: storyCostNote,
        // Gồm mọi token của truyện, kể cả học liệu sinh sau khi chốt lượt: không so với ngân sách lượt.
        p90TokensPerStory: `trung vị ${count(metric('medianTokensPerStory'))} · gồm cả học liệu`,
      } : undefined}
      notice={data && <UncostedNotice data={data} canEdit={canEdit} onEdit={openSettings} />}
      footer={<AiCreditFactsBlock range={props.filter.range} />}
      side={data && <AiCostBudgetPanel data={data} canEdit={canEdit} onEdit={openSettings} />}
    >
      {data && (
        <>
          {storyCost && <StoryCostSection storyCost={storyCost} />}
          <OperationSection data={data} />
          <section className={`pane admin-stats-section ${storyCost ? 'admin-stats-full' : 'admin-stats-detail'}`}>
            <RankedBars rows={data.byScope} title="Chi phí theo phạm vi" format={money}
              labelOf={(key, label) => STORY_SCOPE_LABEL[key] ?? label} />
          </section>
        </>
      )}
    </StatsTabResults>
  );
}
