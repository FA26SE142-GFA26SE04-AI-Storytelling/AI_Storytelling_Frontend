import type { ReactNode } from 'react';
import {
  Activity, Baby, BookOpen, CircleCheck, Clock, Coins, HandCoins, Repeat, Sparkles,
  TimerOff, TriangleAlert, UserPlus, UserX, Users, Wallet, Zap,
} from 'lucide-react';
import RankedBars from '@/app/components/stats/RankedBars';
import StatCard from '@/app/components/stats/StatCard';
import { count, money } from '@/app/components/stats/statFormat';
import { staffService } from '@/app/services/staffService';
import type { RevenueStatisticsDto, UserAccountStatisticsDto } from '@/app/types/backendContracts';
import { CREDIT_SOURCE_LABEL } from './statLabels';
import { useAdminStats } from './useAdminStats';

type Range = { from: string; to: string };

const loadRevenue = (q: Range, signal: AbortSignal) => staffService.revenueStats(q.from, q.to, signal);
const loadAccounts = (q: Range, signal: AbortSignal) => staffService.accountStats(q.from, q.to, signal);

/** Tỷ lệ 0..1 của backend → "12,5%". */
const rate = (value: number) =>
  `${(value * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="admin-stats-fact-group">
      <h3 className="sec-h">{title}</h3>
      <div className="admin-stats-fact-metrics">{children}</div>
    </section>
  );
}

/** Số F-15 của báo cáo doanh thu: dùng chung cho tab Doanh thu và popup báo cáo đã lưu. */
export function RevenueFacts({ revenue, totals = false }: { revenue: RevenueStatisticsDto; totals?: boolean }) {
  const { transactionsByStatus: status, creditsGrantedBySource } = revenue;
  return (
    <div className="st-card admin-stats-facts admin-stats-full">
      {totals && (
        <Group title="Tổng quan">
          <StatCard plain icon={Wallet} label="Tổng doanh thu" value={money(revenue.totalRevenueVnd)} />
          <StatCard plain icon={Users} label="Phụ huynh trả phí" value={count(revenue.buyingParents)} />
          <StatCard plain icon={Coins} label="Quỹ nhà sáng tạo" value={money(revenue.creatorFundVnd)} />
        </Group>
      )}
      <Group title="Giao dịch">
        <StatCard plain icon={CircleCheck} label="Đã trả" value={count(status.paid)} />
        <StatCard plain icon={Clock} label="Chờ thanh toán" value={count(status.pending)} />
        <StatCard plain icon={TimerOff} label="Hết hạn" value={count(status.expired)} />
        <StatCard plain icon={TriangleAlert} label="Sai số tiền" value={count(status.mismatchAmount)}
          tone={status.mismatchAmount > 0 ? 'gold' : 'default'} />
        <StatCard plain icon={HandCoins} label="Admin đánh dấu tay" value={count(revenue.manuallyMarkedPaidCount)} />
        <StatCard plain icon={Wallet} label="Tiền đánh dấu tay" value={money(revenue.manuallyMarkedPaidRevenueVnd)} />
      </Group>
      <Group title="Lượt tạo truyện AI">
        <StatCard plain icon={Sparkles} label="Tổng lượt AI đã cấp" value={count(revenue.creditsGranted)}
          sub="Bằng tổng các nguồn bên dưới" />
        {/* Lượt dùng trong kỳ có thể lấy từ lô cấp trước kỳ, nên có thể lớn hơn số đã cấp. */}
        <StatCard plain icon={Zap} label="Lượt AI đã dùng" value={count(revenue.creditsUsed)}
          sub="Gồm cả lượt cấp từ trước kỳ" />
        <RankedBars
          rows={creditsGrantedBySource.map(({ source, credits }) => ({ key: source, label: source, value: credits, share: null }))}
          title="Lượt đã cấp theo nguồn"
          format={count}
          labelOf={(key, label) => CREDIT_SOURCE_LABEL[key] ?? label}
        />
      </Group>
      <Group title="Mua lại và trích quỹ">
        <StatCard plain icon={Repeat} label="Phụ huynh mua lại" value={count(revenue.repeatBuyingParents)} />
        <StatCard plain icon={BookOpen} label="Trích quỹ Gói Đọc" value={rate(revenue.readingFundRate)} />
        <StatCard plain icon={Sparkles} label="Trích quỹ Gói Sáng tạo" value={rate(revenue.creativeFundRate)} />
      </Group>
    </div>
  );
}

/** Số F-16 của báo cáo tài khoản; `skipActive` bỏ số hoạt động khi trang đã có sẵn. */
export function AccountFacts({ accounts, skipActive = false }: { accounts: UserAccountStatisticsDto; skipActive?: boolean }) {
  return (
    <div className="st-card admin-stats-facts admin-stats-full">
      <Group title="Tài khoản">
        <StatCard plain icon={Users} label="Tổng phụ huynh" value={count(accounts.totalParentAccounts)} />
        <StatCard plain icon={UserPlus} label="Đăng ký mới" value={count(accounts.newAccounts)} />
        {!skipActive && <StatCard plain icon={Activity} label="Đang hoạt động" value={count(accounts.activeAccounts)} />}
        <StatCard plain icon={UserX} label="Bị khoá" value={count(accounts.lockedOrDisabledAccounts)}
          tone={accounts.lockedOrDisabledAccounts > 0 ? 'gold' : 'default'} />
        <StatCard plain icon={Baby} label="Hồ sơ bé" value={count(accounts.childProfiles)} />
      </Group>
    </div>
  );
}

/** Tải theo kỳ đang lọc; thiếu quyền hoặc lỗi thì ẩn khối (lỗi đã có toast). */
export function RevenueFactsBlock({ range }: { range: Range }) {
  const { data, forbidden } = useAdminStats(loadRevenue, { from: range.from, to: range.to });
  return !data || forbidden ? null : <RevenueFacts revenue={data} />;
}

export function AccountFactsBlock({ range }: { range: Range }) {
  const { data, forbidden } = useAdminStats(loadAccounts, { from: range.from, to: range.to });
  return !data || forbidden ? null : <AccountFacts accounts={data} skipActive />;
}
