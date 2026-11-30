"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlarmClock,
  Archive,
  ChartColumn,
  ChevronRight,
  CircleCheck,
  Flag,
  Hand,
  Inbox,
  LibraryBig,
  RefreshCw,
  RotateCcw,
  Route,
  ShieldAlert,
  Star,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type * as B from "@/app/types/backendContracts";
import type { QueueItem } from "@/app/types/staff";
import { defaultPeriod, PRESET_LABEL, type Period } from "@/app/lib/monthPeriods";
import { useRiseIn } from "@/app/lib/motion";
import { moderationStatisticsService } from "@/app/services/moderationStatisticsService";
import { staffService } from "@/app/services/staffService";
import StatCard from "@/app/components/stats/StatCard";
import PeriodPicker from "@/app/components/stats/PeriodPicker";
import { count } from "@/app/components/stats/statFormat";
import type { CreatorPageProps } from "./CreatorStories";
import { moderationStatusLabel, moderationTypeLabel } from "./moderationConfig";
import { queueDueInfo, queueSubmitterLabel, queueWorkTitle } from "./moderationQueueDisplay";
import { canOpenPage } from "./staffPageAccess";
import { useAccessLookup, useAccessReady } from "./staffAccess";
import { Page } from "./ui";
import "@/app/styles/features/staff/AdminDashboard.css";
import "@/app/styles/features/staff/ModeratorOverview.css";

type QueueLane = {
  itemType: string;
  pageId: string;
  label: string;
  hint: string;
  tone: "wait" | "flag" | "ai" | "ok";
  icon: LucideIcon;
};

const QUEUE_LANES: QueueLane[] = [
  {
    itemType: "PublicStoryReview",
    pageId: "queue",
    label: "Duyệt truyện công khai",
    hint: "Truyện nhà sáng tạo gửi lên thư viện cộng đồng",
    tone: "wait",
    icon: Inbox,
  },
  {
    itemType: "GrayZoneStory",
    pageId: "gray-zone",
    label: "Kiểm tra vùng xám",
    hint: "Nội dung cần đánh giá theo tiêu chí an toàn",
    tone: "flag",
    icon: ShieldAlert,
  },
  {
    itemType: "ContentReport",
    pageId: "content-reports",
    label: "Báo cáo nội dung",
    hint: "Phản ánh vi phạm từ người dùng",
    tone: "flag",
    icon: Flag,
  },
  {
    itemType: "StoryRating",
    pageId: "story-ratings",
    label: "Đánh giá truyện",
    hint: "Đánh giá phụ huynh bị báo cáo hoặc lọc tự động",
    tone: "ai",
    icon: Star,
  },
  {
    itemType: "PublicStoryRemoval",
    pageId: "removal-requests",
    label: "Yêu cầu gỡ truyện",
    hint: "Đề nghị gỡ truyện công khai từ nhà sáng tạo",
    tone: "ok",
    icon: Archive,
  },
  {
    itemType: "RoadmapTemplateReview",
    pageId: "templates",
    label: "Lộ trình mẫu",
    hint: "Kiểm duyệt lộ trình học mẫu",
    tone: "ai",
    icon: Route,
  },
];

const ITEM_TYPE_TO_PAGE: Record<string, string> = Object.fromEntries(
  QUEUE_LANES.map((lane) => [lane.itemType, lane.pageId]),
);

const show = (v: number | null | undefined) => (v === undefined ? "…" : v === null ? "—" : count(v));

export default function ModeratorOverview({ go }: CreatorPageProps) {
  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const lookup = useAccessLookup();
  const ready = useAccessReady();
  const canOpen = useCallback(
    (pageId: string) => canOpenPage("Moderator", pageId, { has: (code) => lookup(code).state !== "Hidden" }),
    [lookup],
  );

  const canStats = canOpen("stats");
  const visibleLanes = QUEUE_LANES.filter((lane) => canOpen(lane.pageId));

  const [stats, setStats] = useState<B.ModerationStatisticsDto | null | undefined>(undefined);
  const [pendingItems, setPendingItems] = useState<QueueItem[] | null | undefined>(undefined);
  const [refreshTick, setRefreshTick] = useState(0);

  const animRef = useRiseIn<HTMLDivElement>(".ce-stat, .adm-card", [], { delay: 40, distance: 14 });

  const reload = useCallback(() => setRefreshTick((n) => n + 1), []);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const ctrl = new AbortController();

    if (canStats) {
      moderationStatisticsService.get(period.start, period.end, ctrl.signal).then(
        (r) => {
          if (alive) setStats(r.success ? r.data : null);
        },
        () => {
          if (alive) setStats(null);
        },
      );
    } else {
      setStats(null);
    }

    if (visibleLanes.length > 0) {
      staffService.queue({ status: "Pending", pageIndex: 1, pageSize: 8 }, ctrl.signal).then(
        (r) => {
          if (alive) setPendingItems(r.success && r.data ? r.data.items : null);
        },
        () => {
          if (alive) setPendingItems(null);
        },
      );
    } else {
      setPendingItems([]);
    }

    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [ready, canStats, period.start, period.end, refreshTick, visibleLanes.length]);

  useEffect(() => {
    const onChanged = () => reload();
    window.addEventListener("moderation-queue-changed", onChanged);
    return () => window.removeEventListener("moderation-queue-changed", onChanged);
  }, [reload]);

  const queueMap = new Map<string, B.ModerationQueueCountDto>();
  for (const q of stats?.queueByType ?? []) queueMap.set(q.itemType, q);

  const totalOpen = visibleLanes.reduce((sum, lane) => {
    const q = queueMap.get(lane.itemType);
    return sum + (q?.pending ?? 0) + (q?.claimed ?? 0);
  }, 0);

  const myApproved = stats?.myApproved ?? 0;
  const myChanges = stats?.myChangesRequested ?? 0;
  const myRejected = stats?.myRejected ?? 0;
  const myTotalDecisions = stats ? myApproved + myChanges + myRejected : undefined;

  const pct = (n: number) => (myTotalDecisions && myTotalDecisions > 0 ? `${(n / myTotalDecisions) * 100}%` : "0%");

  return (
    <Page title="Tổng quan">
      <div ref={animRef} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div className="adm-head">
          <p className="sub">
            Toàn cảnh hàng đợi kiểm duyệt hiện tại và quyết định của bạn trong {PRESET_LABEL[period.preset].toLowerCase()}.
          </p>
          <div className="mod-dash-actions">
            <PeriodPicker value={period} onChange={setPeriod} dropdown />
            <button
              type="button"
              className="btn btn-g"
              onClick={reload}
              aria-label="Tải lại bảng điều khiển"
              title="Tải lại"
            >
              <RefreshCw className="ic" />
              <span>Tải lại</span>
            </button>
          </div>
        </div>

        <div className="ce-stats adm-kpis">
          <StatCard
            icon={Inbox}
            tone={stats && stats.pending > 0 ? "gold" : "default"}
            label="Chờ tiếp nhận"
            value={show(stats === undefined ? undefined : stats?.pending ?? null)}
            sub="Hồ sơ mới đang chờ nhận duyệt"
          />
          <StatCard
            icon={Hand}
            label="Đang giữ xử lý"
            value={show(stats === undefined ? undefined : stats?.claimed ?? null)}
            sub="Hồ sơ đang được kiểm duyệt"
          />
          <StatCard
            icon={AlarmClock}
            tone={stats && stats.overdue > 0 ? "gold" : "default"}
            label="Quá hạn SLA"
            value={show(stats === undefined ? undefined : stats?.overdue ?? null)}
            sub={stats ? (stats.overdue > 0 ? "Cần ưu tiên xử lý ngay" : "Mọi hồ sơ đang đúng hạn") : undefined}
          />
          <StatCard
            icon={CircleCheck}
            label="Đã xử lý trong kỳ"
            value={show(stats === undefined ? undefined : myTotalDecisions ?? null)}
            sub={stats ? `${count(myApproved)} duyệt · ${count(myChanges)} sửa · ${count(myRejected)} từ chối` : undefined}
          />
        </div>

        <div className="mod-dash-grid">
          <section className="adm-card adm-todo" aria-labelledby="mod-lanes-h">
            <div className="adm-card-h">
              <h2 id="mod-lanes-h" className="display">Hàng đợi theo loại mục</h2>
              <span className="adm-card-meta">
                {stats === undefined ? "…" : `${count(totalOpen)} đang mở`}
              </span>
            </div>

            {visibleLanes.length === 0 ? (
              <p className="empty-line">Bạn chưa được cấp quyền xử lý hàng đợi nào.</p>
            ) : (
              visibleLanes.map(({ itemType, pageId, label, hint, tone, icon: Icon }) => {
                const q = queueMap.get(itemType);
                const pending = q?.pending ?? 0;
                const claimed = q?.claimed ?? 0;
                const overdue = q?.overdue ?? 0;
                const total = stats === undefined ? undefined : pending + claimed;
                return (
                  <button
                    key={itemType}
                    type="button"
                    className={`adm-todo-item${total === 0 ? " done" : ""}`}
                    onClick={() => go(pageId)}
                  >
                    <span className={`adm-todo-ic ${tone}`}><Icon aria-hidden /></span>
                    <span className="adm-todo-txt">
                      <b>{label}</b>
                      <small>{hint}</small>
                      {stats && (pending > 0 || claimed > 0 || overdue > 0) && (
                        <span className="mod-queue-meta">
                          <span className="mod-queue-chip">{count(pending)} chờ nhận</span>
                          {claimed > 0 && <span className="mod-queue-chip held">{count(claimed)} đang giữ</span>}
                          {overdue > 0 && <span className="mod-queue-chip late">{count(overdue)} quá hạn</span>}
                        </span>
                      )}
                    </span>
                    <span className={`adm-todo-n ${overdue > 0 ? "flag" : tone}`}>{show(total)}</span>
                    <ChevronRight className="adm-todo-go" aria-hidden />
                  </button>
                );
              })
            )}
          </section>

          <section className="adm-card" aria-labelledby="mod-perf-h">
            <div className="adm-card-h">
              <h2 id="mod-perf-h" className="display">Quyết định của bạn</h2>
              <span className="adm-card-meta">
                {stats === undefined ? "…" : `${count(myTotalDecisions ?? 0)} lượt`}
              </span>
            </div>

            <div className="mod-decision-bar" role="img" aria-label="Tỷ lệ quyết định kiểm duyệt trong kỳ">
              <span className="mod-decision-seg ok" style={{ width: pct(myApproved) }} />
              <span className="mod-decision-seg wait" style={{ width: pct(myChanges) }} />
              <span className="mod-decision-seg flag" style={{ width: pct(myRejected) }} />
            </div>

            <div className="mod-decision-list">
              <div className="mod-decision-box">
                <span><i className="mod-dot ok" />Đã duyệt</span>
                <b>{show(stats === undefined ? undefined : myApproved)}</b>
              </div>
              <div className="mod-decision-box">
                <span><i className="mod-dot wait" />Yêu cầu sửa</span>
                <b>{show(stats === undefined ? undefined : myChanges)}</b>
              </div>
              <div className="mod-decision-box">
                <span><i className="mod-dot flag" />Từ chối</span>
                <b>{show(stats === undefined ? undefined : myRejected)}</b>
              </div>
            </div>

            <div className="mod-extra-row">
              <div className="mod-extra-item">
                <span><RotateCcw className="ic" aria-hidden />Lượt gửi lại</span>
                <b>{show(stats === undefined ? undefined : stats?.resubmissionCount ?? null)}</b>
              </div>
              <div className="mod-extra-item">
                <span><ShieldAlert className="ic" aria-hidden />Vùng xám</span>
                <b>{show(stats === undefined ? undefined : stats?.grayZoneCount ?? null)}</b>
              </div>
            </div>

            <div className="mod-quick-links">
              {canOpen("stats") && (
                <button type="button" className="btn btn-s" onClick={() => go("stats")}>
                  <ChartColumn className="ic" />Thống kê chi tiết
                </button>
              )}
              {canOpen("published") && (
                <button type="button" className="btn btn-s" onClick={() => go("published")}>
                  <LibraryBig className="ic" />Rà soát thư viện
                </button>
              )}
              {canOpen("events") && (
                <button type="button" className="btn btn-s" onClick={() => go("events")}>
                  <Trophy className="ic" />Sự kiện & Quà
                </button>
              )}
            </div>
          </section>
        </div>

        {visibleLanes.length > 0 && (
          <section className="adm-card adm-tx-card" aria-labelledby="mod-pending-h">
            <div className="adm-card-h">
              <h2 id="mod-pending-h" className="display">Hồ sơ đang chờ tiếp nhận</h2>
              {canOpen("queue") && (
                <button type="button" className="btn btn-s" onClick={() => go("queue")}>
                  Mở hàng đợi duyệt truyện
                </button>
              )}
            </div>

            {pendingItems === undefined ? (
              <p className="sub">Đang tải danh sách hồ sơ…</p>
            ) : pendingItems === null ? (
              <p className="empty-line">Không tải được danh sách hồ sơ đang chờ.</p>
            ) : pendingItems.length === 0 ? (
              <p className="empty-line">Hiện không có hồ sơ nào đang chờ tiếp nhận.</p>
            ) : (
              <div className="st-scroll">
                <table className="st-table stack-table adm-table">
                  <thead>
                    <tr>
                      <th>Hồ sơ</th>
                      <th>Loại</th>
                      <th>Tác giả / Nguồn</th>
                      <th>Trạng thái</th>
                      <th>Hạn SLA</th>
                      <th className="num">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingItems.map((item) => {
                      const typeLabel = moderationTypeLabel(item.itemType);
                      const title = queueWorkTitle(item, typeLabel);
                      const submitter = queueSubmitterLabel(item);
                      const due = queueDueInfo(item.slaDueAt, item.status);
                      const targetPage = ITEM_TYPE_TO_PAGE[item.itemType] ?? "queue";
                      const statusLabel = moderationStatusLabel(item.itemType, item.status);

                      return (
                        <tr key={item.id}>
                          <td data-label="Hồ sơ">
                            <b>{title}</b>
                            {item.isResubmission && (
                              <span className="pill wait" style={{ marginLeft: 8 }}>Gửi lại</span>
                            )}
                          </td>
                          <td data-label="Loại">{typeLabel}</td>
                          <td data-label="Tác giả / Nguồn">{submitter || "—"}</td>
                          <td data-label="Trạng thái">
                            <span className="pill wait">{statusLabel}</span>
                          </td>
                          <td data-label="Hạn SLA">
                            {due ? (
                              <span className={`mod-sla-pill ${due.late ? "late" : "ok"}`}>
                                <AlarmClock className="ic" style={{ width: 13, height: 13 }} aria-hidden />
                                {due.late ? `Quá hạn ${due.span}` : `Còn ${due.span}`}
                              </span>
                            ) : (
                              <span className="mod-sla-pill none">Chưa đặt hạn</span>
                            )}
                          </td>
                          <td data-label="Thao tác" className="num">
                            <button
                              type="button"
                              className="btn btn-p"
                              onClick={() => go(targetPage)}
                            >
                              Xử lý
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </Page>
  );
}
