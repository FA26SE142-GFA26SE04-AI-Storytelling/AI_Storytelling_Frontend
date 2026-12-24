// CSS của mọi màn khu phụ huynh, nạp cùng khung trang theo một thứ tự cố định.
// Code từng màn tải động (next/dynamic), còn CSS thì không: nhiều màn dùng chung lớp CSS, nạp theo từng màn thì giao diện đổi theo thứ tự mở.
// Thứ tự này đúng với bản build trước khi tách màn, kể cả mobile.css ở giữa: đổi chỗ là đổi giao diện.
// Màn mới có file CSS riêng thì thêm vào cuối.
import "@/app/styles/features/review/review-tools.css";
import "@/app/styles/components/PartnerBadge.css";
import "@/app/styles/features/account/CreatorQuotaPanel.css";
import "@/app/styles/features/studio/studio.css";
import "@/app/styles/components/shell/aside.css";
import "@/app/styles/features/created/created.css";
import "@/app/styles/features/authoring/authoring.css";
import "@/app/styles/features/review/review.css";
import "@/app/styles/features/studio/media-assets.css";
import "@/app/styles/components/StoryRatingDialog.css";
import "@/app/styles/components/StoryStatsBadge.css";
import "@/app/styles/features/events/events.css";
import "@/app/styles/mobile.css";
import "@/app/styles/features/version-history.css";
import "@/app/styles/features/library/library.css";
import "@/app/styles/components/StarRating.css";
import "@/app/styles/features/studio/workflow.css";
import "@/app/styles/features/roadmap/roadmap.css";
import "@/app/styles/features/report/report.css";
import "@/app/styles/features/kid/kid.css";
import "@/app/styles/features/children/children.css";
import "@/app/styles/features/safety/safety.css";
import "@/app/styles/features/learning/learning.css";
import "@/app/styles/components/roadmap/LilyPondRoadmap.css";
import "@/app/styles/components/stats/PeriodPicker.css";
import "@/app/styles/components/stats/StatTabs.css";
import "@/app/styles/components/stats/Sparkline.css";
import "@/app/styles/components/stats/KpiCard.css";
import "@/app/styles/components/stats/MonthBars.css";
import "@/app/styles/components/stats/RankedBars.css";
import "@/app/styles/components/stats/StatsEmpty.css";
import "@/app/styles/features/staff/creator-statistics/CreatorStatistics.css";
import "@/app/styles/features/community-share/community-share.css";
import "@/app/styles/components/stats/FunnelChart.css";
import "@/app/styles/features/staff/CreatorReadingTab.css";
