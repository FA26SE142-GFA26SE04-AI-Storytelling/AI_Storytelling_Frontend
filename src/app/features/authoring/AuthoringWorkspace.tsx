"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkspaceProps } from "@/app/components/shell/nav";
import Frog from "@/app/components/brand/Frog";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { chooseChild } from "@/app/lib/chooseChild";
import { useAuth } from "@/app/context/AuthContext";
import { parentAuthoringService } from "@/app/services/parentAuthoringService";
import { readManualStory, writeManualStory } from "@/app/features/story-workflow/storyStudioSession";
import ParentAuthoringWorkspace from "./ParentAuthoringWorkspace";

/**
 * Trang Tự viết: phụ huynh tự soạn truyện gia đình, tự kiểm tra và giao cho bé.
 * Truyện mới chọn bé trước (giống Tạo truyện AI) rồi mới vào soạn nội dung; mở lại truyện đang dở thì dùng bé của truyện đó.
 * Muốn giao nhiều bé thì dùng nút "Giao cho nhiều bé" ở các bước sau.
 */
export default function AuthoringWorkspace({ go, resumeStoryId }: Pick<WorkspaceProps, "go" | "resumeStoryId">) {
  const { user } = useAuth();
  const { children: kids, childrenLoading } = useWorkspaceData();
  const activeKids = kids.filter((k) => k.status === "Active");
  const [kidId, setKidId] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  // Truyện đang soạn dở của bé này (từ lần vào trước); chỉ dùng khi còn mở được và đúng bé.
  const [resumeId, setResumeId] = useState<number | null>(null);
  const asked = useRef(false);
  const resuming = resumeStoryId != null;

  const pickKid = async () => {
    // Chỉ có một bé phù hợp thì chooseChild trả về bé đó luôn, không hiện hộp thoại.
    const kid = await chooseChild({ title: "Soạn truyện cho bé nào?", filter: (k) => k.status === "Active" });
    if (!kid) return;
    let saved: number | null = null;
    const cached = user ? readManualStory(user.id, kid.id) : null;
    if (user && cached !== null) {
      const r = await parentAuthoringService.get(cached);
      const s = r.data?.story;
      const childId = r.data?.childProfileId ?? null;
      // Bản trống không gắn bé là của truyện gia đình: không dùng cho bé đã chọn.
      const ofKid = childId === kid.id || (childId === null && s?.selectedVersionId != null);
      const gone = r.success || r.status === 404 || r.status === 403;
      // Chỉ quên truyện khi biết chắc không mở được nữa; mất mạng thì vẫn mở lại truyện đó (trang soạn có nút thử lại).
      if (!gone || (s && ofKid && !s.isPublished && !s.isTrashed && !s.isArchived)) saved = cached;
      else writeManualStory(user.id, kid.id, null);
    }
    setResumeId(saved);
    setKidId(kid.id);
    setRun((n) => n + 1);
  };
  // Vào trang tạo truyện mới thì hỏi bé ngay, chỉ một lần.
  useEffect(() => {
    if (resuming || kidId !== null || asked.current || childrenLoading || activeKids.length === 0) return;
    asked.current = true;
    void pickKid();
  });

  // Mở lại truyện dở, hoặc chưa có hồ sơ bé nào đang hoạt động: giữ cách cũ (bản nháp tự mang bé của nó / truyện gia đình).
  if (resuming || (!childrenLoading && activeKids.length === 0)) {
    return (
      <ParentAuthoringWorkspace
        key={resumeStoryId ?? "new"}
        initialStoryId={resumeStoryId ?? null}
        onDone={() => go("created")}
      />
    );
  }
  if (kidId === null) {
    return (
      <section className="ws dock" style={{ gridTemplateColumns: "1fr" }}>
        <div className="pane"><div className="empty">
          <Frog size={100} mood="think" />
          <b className="display">Soạn truyện cho bé nào?</b>
          {childrenLoading && <span>Đang tải hồ sơ bé…</span>}
          {!childrenLoading && <button className="btn btn-p" style={{ marginTop: 6 }} onClick={() => void pickKid()}>Chọn bé</button>}
        </div></div>
      </section>
    );
  }
  return (
    <ParentAuthoringWorkspace
      key={`new:${kidId}:${run}`}
      childId={kidId}
      initialStoryId={resumeId}
      onChangeKid={() => void pickKid()}
      onDone={() => { if (user) writeManualStory(user.id, kidId, null); go("created"); }}
    />
  );
}
