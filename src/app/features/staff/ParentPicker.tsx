"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { adminParentService as svc } from "@/app/services/adminParentService";
import type { ParentAccountDto } from "@/app/types/backendContracts";

export const parentLabel = (p: ParentAccountDto) => p.fullName || p.username;

/** Ô tìm phụ huynh theo tên / email, gợi ý từ API; chọn một người thì gọi `onPick`. */
export default function ParentPicker({ text, onText, onPick }: { text: string; onText: (v: string) => void; onPick: (p: ParentAccountDto) => void }) {
  const [items, setItems] = useState<ParentAccountDto[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    // Gõ xong 300 ms mới tìm, tránh gọi API mỗi phím.
    const id = setTimeout(() => {
      void svc.list({ search: text.trim() || undefined, pageIndex: 1, pageSize: 8 }).then((r) => {
        if (alive) { setItems(r.success && r.data ? r.data.items : []); setHi(0); }
      });
    }, 300);
    return () => { alive = false; clearTimeout(id); };
  }, [text, open]);
  const pick = (p: ParentAccountDto) => { setOpen(false); onPick(p); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); if (items.length) setHi((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length); }
    else if (e.key === "Enter" && open && items[hi]) { e.preventDefault(); pick(items[hi]); }
  };
  return (
    <div className="sel" style={{ maxWidth: 320 }}>
      <input className="inp" type="search" name="parent-search" autoComplete="off" role="combobox" aria-expanded={open} aria-controls="parent-picker-list" aria-label="Tìm phụ huynh theo tên hoặc email" placeholder="Tìm phụ huynh theo tên hoặc email" value={text}
        onChange={(e) => { onText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey} />
      {open && <ul id="parent-picker-list" className="sel-list" role="listbox" aria-label="Phụ huynh">
        {items.length === 0 && <li className="sel-empty" role="presentation"><Search className="ic" /> Không tìm thấy phụ huynh.</li>}
        {items.map((p, i) => <li key={p.id} role="option" aria-selected={i === hi} className={`sel-opt${i === hi ? " hi" : ""}`}
          onMouseMove={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
          <span>{parentLabel(p)} · {p.email}</span></li>)}
      </ul>}
    </div>
  );
}
