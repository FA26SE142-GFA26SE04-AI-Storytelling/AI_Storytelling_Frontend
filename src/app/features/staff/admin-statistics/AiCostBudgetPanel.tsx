import { Settings } from 'lucide-react';
import RankedBars from '@/app/components/stats/RankedBars';
import { count } from '@/app/components/stats/statFormat';
import type { AiCostStats } from '@/app/types/adminStatistics';
import { BUDGET_USAGE_LABEL } from './statLabels';

/** Mức dùng ngân sách của các lượt AI đã chốt, đặt cạnh cấu hình đang áp dụng để Admin chỉnh ngân sách. */
export default function AiCostBudgetPanel({ data, canEdit, onEdit }: {
  data: AiCostStats;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const { summary, currentBudget: budget } = data;
  const value = (key: string) => count(summary[key]?.value ?? 0);
  // Giá 0 nghĩa là Admin chưa nhập; backend cũ không trả giá media thì không tính là thiếu.
  const missingPrice = [
    budget.inputPricePerMillionVnd, budget.outputPricePerMillionVnd, budget.imageOutputPricePerMillionVnd,
    budget.speechOutputPricePerMillionVnd, budget.speechToTextPricePerMinuteVnd,
  ].includes(0);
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
        <p>Ngân sách: {count(budget.tokenBudgetPerCredit)} token / lượt</p>
        {missingPrice && <p className="hint">Còn đơn giá chưa nhập</p>}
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
