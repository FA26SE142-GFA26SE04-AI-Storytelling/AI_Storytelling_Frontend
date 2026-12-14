import { Settings } from 'lucide-react';
import RankedBars from '@/app/components/stats/RankedBars';
import { count } from '@/app/components/stats/statFormat';
import type { AiCostStats } from '@/app/types/adminStatistics';
import { BUDGET_USAGE_LABEL } from './statLabels';

/** Giá 0 nghĩa là Admin chưa nhập giá: không hiện "0 đ" để khỏi đọc nhầm là AI miễn phí. */
export const priceText = (price: number) => (price > 0 ? `${count(price)} đ / 1 triệu token` : 'Chưa nhập giá');

/** Mức dùng ngân sách của các lượt AI đã chốt, đặt cạnh cấu hình đang áp dụng để Admin chỉnh ngân sách. */
export default function AiCostBudgetPanel({ data, canEdit, onEdit }: {
  data: AiCostStats;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const { summary, currentBudget: budget } = data;
  const value = (key: string) => count(summary[key]?.value ?? 0);
  return (
    <div className="admin-ai-budget">
      <RankedBars rows={data.budgetUsage} title="Lượt AI dùng bao nhiêu ngân sách" format={count} sort={false}
        labelOf={(key, label) => BUDGET_USAGE_LABEL[key] ?? label} />
      <p className="hint">
        Hết ngân sách {value('budgetExhausted')} · Dùng thêm lượt {value('toppedUp')} · Bỏ dở bị trừ {value('abandonedCharged')}
        {' '}· Bỏ dở được trả {value('abandonedRefunded')}
      </p>
      <div className="admin-ai-budget-settings">
        <h3 className="sec-h">Cấu hình hiện tại</h3>
        <dl>
          <dt>Ngân sách</dt><dd>{count(budget.tokenBudgetPerCredit)} token / lượt</dd>
          <dt>Trả lượt</dt><dd>khi bỏ truyện mà dùng dưới {count(budget.refundMaxUsedPercent)}%</dd>
          <dt>Giá token vào</dt><dd>{priceText(budget.inputPricePerMillionVnd)}</dd>
          <dt>Giá token ra</dt><dd>{priceText(budget.outputPricePerMillionVnd)}</dd>
        </dl>
        {canEdit && (
          <button type="button" className="btn btn-s" onClick={onEdit}>
            <Settings className="ic" aria-hidden="true" />
            Chỉnh ngân sách và đơn giá
          </button>
        )}
      </div>
    </div>
  );
}
