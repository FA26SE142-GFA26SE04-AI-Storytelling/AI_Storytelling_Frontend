import type { ReactNode } from 'react';
import { Baby, Sparkles, UserX, Users, Zap } from 'lucide-react';
import RankedBars from '@/app/components/stats/RankedBars';
import StatCard from '@/app/components/stats/StatCard';
import { count } from '@/app/components/stats/statFormat';
import type { GoTo } from '@/app/features/staff/adminTodo';
import { staffService } from '@/app/services/staffService';
import type { RevenueStatisticsDto, UserAccountStatisticsDto } from '@/app/types/backendContracts';
import { CREDIT_SOURCE_LABEL, PARENTS_PLACE } from './statLabels';
import { useAdminStats } from './useAdminStats';

type Range = { from: string; to: string };

const loadRevenue = (q: Range, signal: AbortSignal) => staffService.revenueStats(q.from, q.to, signal);
const loadAccounts = (q: Range, signal: AbortSignal) => staffService.accountStats(q.from, q.to, signal);

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="admin-stats-fact-group">
      <h3 className="sec-h">{title}</h3>
      <div className="admin-stats-fact-metrics">{children}</div>
    </section>
  );
}

/** Lượt tạo truyện AI đã cấp và đã dùng trên toàn hệ thống. */
export function AiCreditFacts({ revenue }: { revenue: RevenueStatisticsDto }) {
  return (
    <div className="st-card admin-stats-facts admin-stats-full">
      <Group title="Lượt tạo truyện AI">
        <StatCard plain icon={Sparkles} label="Tổng lượt AI được cộng" value={count(revenue.creditsGranted)}
          sub="Bằng tổng các nguồn bên dưới" />
        {/* Lượt dùng trong kỳ có thể lấy từ lô cấp trước kỳ, nên có thể lớn hơn số đã cấp. */}
        <StatCard plain icon={Zap} label="Lượt AI đã dùng" value={count(revenue.creditsUsed)}
          sub="Gồm cả lượt có từ trước kỳ" />
        <RankedBars
          rows={revenue.creditsGrantedBySource.map(({ source, credits }) => ({ key: source, label: source, value: credits, share: null }))}
          title="Lượt được cộng đến từ đâu"
          format={count}
          labelOf={(key, label) => CREDIT_SOURCE_LABEL[key] ?? label}
        />
        <small className="admin-revenue-note">Không áp dụng bộ lọc phạm vi.</small>
      </Group>
    </div>
  );
}

/** Số F-16 của báo cáo tài khoản, trừ số đăng ký mới và số hoạt động đã có ở thẻ, phễu và biểu đồ. */
export function AccountFacts({ accounts, go }: { accounts: UserAccountStatisticsDto; go?: GoTo }) {
  const parents = go && { place: PARENTS_PLACE, onOpen: () => go('parents') };
  const locked = go && { place: PARENTS_PLACE, onOpen: () => go('parents', null, { status: 'Suspended' }) };
  const withChildren = go && { place: PARENTS_PLACE, onOpen: () => go('parents', null, { children: 'yes' }) };
  return (
    <div className="st-card admin-stats-facts admin-stats-full">
      <Group title="Tài khoản">
        <StatCard plain icon={Users} label="Tổng phụ huynh" value={count(accounts.totalParentAccounts)} detail={parents} />
        <StatCard plain icon={UserX} label="Bị khoá" value={count(accounts.lockedOrDisabledAccounts)}
          tone={accounts.lockedOrDisabledAccounts > 0 ? 'gold' : 'default'} detail={locked} />
        <StatCard plain icon={Baby} label="Hồ sơ bé" value={count(accounts.childProfiles)} detail={withChildren} />
      </Group>
    </div>
  );
}

/** Tải theo kỳ đang lọc; thiếu quyền hoặc lỗi thì ẩn khối (lỗi đã có toast). */
export function AiCreditFactsBlock({ range }: { range: Range }) {
  const { data, forbidden } = useAdminStats(loadRevenue, { from: range.from, to: range.to });
  return !data || forbidden ? null : <AiCreditFacts revenue={data} />;
}

export function AccountFactsBlock({ range, go }: { range: Range; go?: GoTo }) {
  const { data, forbidden } = useAdminStats(loadAccounts, { from: range.from, to: range.to });
  return !data || forbidden ? null : <AccountFacts accounts={data} go={go} />;
}
