"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { childProfileService } from "@/app/services/childProfileService";
import { storyService } from "@/app/services/storyService";
import { useAccessLookup } from "@/app/features/staff/staffAccess";
import type { ChildProfile } from "@/app/types/childProfile";
import { countStories, EMPTY_STORY_COUNTS, type StoryCounts } from "@/app/lib/storyView";

/** Dữ liệu dùng chung của khu phụ huynh. Không có "bé đang chọn": trang nào cần bé thì tự giữ lựa chọn hoặc hỏi bằng chooseChild. */
type DataState = {
  children: ChildProfile[];
  childrenLoading: boolean;
  /** Tải lại danh sách bé (sau khi tạo, sửa, kích hoạt, nhận lời mời). */
  reloadChildren: () => Promise<void>;
  /** Số truyện AI của tôi theo trạng thái. Màn cần danh sách thì tự tải. */
  storyCounts: StoryCounts;
  error: string | null;
  reload: () => Promise<void>;
};

const Ctx = createContext<DataState | null>(null);

export function useWorkspaceData(): DataState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspaceData phải nằm trong WorkspaceDataProvider");
  return v;
}

export function WorkspaceDataProvider({ children: node }: { children: React.ReactNode }) {
  const meId = useAuth().user?.id;
  const [kids, setKids] = useState<ChildProfile[]>([]);
  const [kidsLoading, setKidsLoading] = useState(true);
  const [storyCounts, setStoryCounts] = useState(EMPTY_STORY_COUNTS);
  const latestReload = useRef(0);
  const [storyError, setError] = useState<string | null>(null);
  const [kidsError, setKidsError] = useState<string | null>(null);
  // Không có quyền hồ sơ bé thì API từ chối là đúng, không báo "Lỗi kết nối".
  const noKids = useAccessLookup()("child.profile.manage").state === "Hidden";
  const error = storyError ?? (noKids ? null : kidsError);

  const reloadChildren = useCallback(async () => {
    const res = await childProfileService.getMyChildProfiles();
    const list = (res.data ?? []).filter((c) => !/archived/i.test(c.status));
    setKids(list);
    setKidsError(res.success ? null : res.message);
    setKidsLoading(false);
  }, []);

  useEffect(() => {
    void reloadChildren();
  }, [reloadChildren]);

  const reload = useCallback(async () => {
    const run = ++latestReload.current;
    if (!meId) { setStoryCounts(EMPTY_STORY_COUNTS); return; }
    const res = await storyService.getStorySummary();
    if (run !== latestReload.current) return; // đã có lần tải mới hơn
    // Lỗi thì giữ số cũ, chỉ báo lỗi.
    if (res.success) setStoryCounts(countStories(res.data?.groups ?? []));
    setError(res.success ? null : res.message);
  }, [meId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<DataState>(() => ({
    children: kids,
    childrenLoading: kidsLoading,
    reloadChildren,
    storyCounts,
    error,
    reload,
  }), [kids, kidsLoading, storyCounts, error, reload, reloadChildren]);

  return <Ctx.Provider value={value}>{node}</Ctx.Provider>;
}
