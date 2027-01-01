"use client";

import "@/app/styles/features/review/review-tools.css";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { useWorkspaceData } from "@/app/context/WorkspaceDataContext";
import { ensureChild, subscribeChooseChild, type ChooseChildRequest } from "@/app/lib/chooseChild";
import { avatarOf } from "@/app/lib/guardian";
import { childAgeLabel } from "@/app/lib/storyView";

/** Hiển thị hộp chọn bé cho chooseChild(). */
export default function ChildPickerHost() {
  const { children: kids, childrenLoading } = useWorkspaceData();
  const meId = useAuth().user?.id ?? -1;
  const [req, setReq] = useState<ChooseChildRequest | null>(null);

  useEffect(() => subscribeChooseChild((r) => {
    // Không có bé phù hợp thì báo bằng toast, không mở hộp chọn rỗng.
    if (!ensureChild(kids, childrenLoading, r.filter)) { r.resolve(null); return; }
    const options = kids.filter((k) => !r.filter || r.filter(k));
    if (options.length === 1) { r.resolve(options[0]); return; }
    setReq(r);
  }), [kids, childrenLoading]);

  useEffect(() => {
    if (!req) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { req.resolve(null); setReq(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [req]);

  if (!req) return null;
  const close = (pick: (typeof kids)[number] | null) => { req.resolve(pick); setReq(null); };
  const options = kids.filter((k) => !req.filter || req.filter(k))
    .sort((a, b) => Number(b.ownerUserId === meId) - Number(a.ownerUserId === meId));

  return (
    <div className="dlg-backdrop confirm-backdrop" role="dialog" aria-modal="true" aria-label={req.title} onClick={(e) => { if (e.target === e.currentTarget) close(null); }}>
      <div className="dlg cpick-dlg">
        <div className="row"><b className="display grow" style={{ fontSize: "var(--fs-lg)" }}>{req.title}</b><button className="btn btn-g" aria-label="Đóng" onClick={() => close(null)}><X className="ic" /></button></div>
        {options.length === 0 ? <p className="sub">Chưa có bé nào phù hợp.</p> : (
          <div className="cpick-list">
            {options.map((k) => (
              <button key={k.id} type="button" className="cpick" onClick={() => close(k)}>
                <span className="av" aria-hidden>{avatarOf(k.avatarId).emoji}</span>
                <span className="grow">
                  <b>{k.nickname}</b><small>{childAgeLabel(k)}</small>
                  {(k.age ?? null) === null && <small className="cpick-warn">Chưa chọn tuổi cụ thể: không tạo được truyện tương tác cho bé này. Vào Hồ sơ bé để chọn tuổi.</small>}
                </span>
              </button>
            ))}
          </div>
        )}
        {req.onChooseGroup && <button className="btn btn-s" type="button" onClick={() => { close(null); req.onChooseGroup?.(); }}>Tạo truyện cho nhiều bé</button>}
      </div>
    </div>
  );
}
