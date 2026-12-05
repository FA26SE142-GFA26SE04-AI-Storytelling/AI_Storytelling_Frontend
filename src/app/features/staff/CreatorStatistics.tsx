"use client";

import { useState } from "react";
import type { CreatorPageProps } from "./CreatorStories";
import { Page } from "./ui";
import { defaultPeriod, lastMonths, type Period } from "@/app/lib/monthPeriods";
import PeriodPicker from "@/app/components/stats/PeriodPicker";
import StatTabs from "@/app/components/stats/StatTabs";
import { CreatorOverviewTab } from './creator-statistics/CreatorOverviewTab';
import '@/app/styles/features/staff/creator-statistics/CreatorStatistics.css';
import { CreatorReadingTab } from "./CreatorReadingTab";
import { CreatorIncomeTab } from "./CreatorIncomeTab";
import CreatorContentTab from "./CreatorContentTab";
import { CreatorPayoutsTab } from "./CreatorPayoutsTab";
import { useUrlQuery } from "@/app/lib/urlQuery";

const STAT_TABS = ["overview", "reading", "income", "content", "payouts"] as const;
type StatTab = (typeof STAT_TABS)[number];

export function CreatorStatistics({ go }: CreatorPageProps) {
  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const [months] = useState(() => lastMonths(6));
  // Tab nằm trên URL (?tab=…): thông báo chi trả mở thẳng tab Chi trả, tải lại vẫn giữ tab.
  const [query, setQuery] = useUrlQuery();
  const raw = query.get("tab");
  const tab = STAT_TABS.find((t) => t === raw) ?? "overview";
  const setTab = (t: StatTab) => setQuery({ tab: t === "overview" ? null : t });

  return (
    <Page title="Thống kê">
      {/* Nhận tiền không theo kỳ: số dư và lịch sử là toàn bộ. */}
      {tab !== "payouts" && <PeriodPicker value={period} onChange={setPeriod} />}
      <StatTabs
        label="Thống kê"
        items={[
          { id: "overview", label: "Tổng quan" },
          { id: "reading", label: "Lượt đọc" },
          { id: "income", label: "Thu nhập" },
          { id: "content", label: "Nội dung" },
          { id: "payouts", label: "Nhận tiền" },
        ]}
        value={tab}
        onChange={(val) => setTab(val as StatTab)}
      />
      {tab === "overview" ? (
        <CreatorOverviewTab period={period} months={months} go={go} onOpenTab={setTab} />
      ) : tab === "reading" ? (
        <CreatorReadingTab period={period} months={months} />
      ) : tab === "income" ? (
        <CreatorIncomeTab period={period} months={months} />
      ) : tab === "content" ? (
        <CreatorContentTab period={period} go={go} />
      ) : (
        <CreatorPayoutsTab />
      )}
    </Page>
  );
}
