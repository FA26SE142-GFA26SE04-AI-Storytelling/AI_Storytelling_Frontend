"use client";
import { useEffect, useMemo, useState } from "react";
import type * as B from "@/app/types/backendContracts";
import { authoringGuideService as service } from "@/app/services/authoringGuideService";

/** Thứ tự và tên hiển thị của các nhóm gợi ý. */
const GROUP_LABELS: Record<string, string> = {
  starting_point: "Điểm bắt đầu",
  opening: "Mở đầu",
  events: "Diễn biến",
  emotion: "Cảm xúc",
  dialogue: "Lời thoại",
  transition: "Chuyển đoạn",
  ending: "Kết",
};
const GROUP_ORDER = Object.keys(GROUP_LABELS);

export default function AuthoringGuides({
  onInsert,
  purpose,
}: {
  /** Mục đích của bản nháp: backend chỉ trả các gợi ý hợp mục đích này. Component được dựng lại (key) khi mục đích đổi. */
  purpose?: string;
  onInsert: (text: string) => void;
}) {
  const [guides, setGuides] = useState<B.GuidePage | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<B.AuthoringGuide | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    void service
      .get(1, purpose, undefined, controller.signal)
      .then((r) => {
        if (alive) {
          setGuides(r.data);
          setError(r.success ? "" : r.message);
        }
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [purpose]);

  const groups = useMemo(() => {
    const map = new Map<string, B.AuthoringGuide[]>();
    for (const g of guides?.items ?? []) map.set(g.supportGroup, [...(map.get(g.supportGroup) ?? []), g]);
    const rank = (k: string) => { const i = GROUP_ORDER.indexOf(k); return i < 0 ? GROUP_ORDER.length : i; };
    return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]));
  }, [guides]);

  const insert = async () => {
    if (!selected || busy) return;
    // Câu hỏi không có mẫu câu để ghép: chèn chính câu hỏi vào bài để phụ huynh viết câu trả lời ngay bên dưới.
    if (selected.itemType === "question") { onInsert(selected.title); return; }
    setBusy(true);
    const r = await service.render(selected.id, { values });
    setBusy(false);
    if (r.success && r.data?.isPlainText) onInsert(r.data.text);
    else setError(r.message || "Không nhận được gợi ý văn bản hợp lệ.");
  };

  return (
    <details className="pa-guides-details" open>
      <summary>Câu hỏi gợi ý và hướng dẫn soạn</summary>
      <p className="sub">
        Nội dung biên tập sẵn, dùng làm khung tham khảo. Chọn một mẫu bên dưới
        để điền thông tin và chèn nhanh vào bài viết.
      </p>
      {error && <p className="notice err">{error}</p>}
      {groups.map(([group, items]) => (
        <section className="pa-guide-group" key={group}>
          <h4 className="pa-guide-group-title">{GROUP_LABELS[group] ?? group}</h4>
          <div className="pa-wrap">
            {items.map((g) => (
              <button
                type="button"
                className={`btn pa-guide-chip ${selected?.id === g.id ? "on" : ""}`}
                key={g.id}
                onClick={() => {
                  setSelected((prev) => (prev?.id === g.id ? null : g));
                  setValues({});
                }}
              >
                {g.title}
              </button>
            ))}
          </div>
        </section>
      ))}
      {selected && (
        <div className="sec pa-guide-detail">
          <p className="pa-guide-inst">{selected.instruction}</p>
          {selected.example && (
            <blockquote className="pa-guide-quote">
              {selected.example}
            </blockquote>
          )}
          {selected.placeholderDefinitions.map((p) => (
            <label className="field" key={p.key}>
              <span className="lbl">{p.label ?? p.key}</span>
              <input
                className="inp"
                placeholder={p.hint ?? undefined}
                value={values[p.key] ?? ""}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, [p.key]: e.target.value }))
                }
              />
            </label>
          ))}
          <div className="pa-actions">
            <button
              type="button"
              className="btn btn-p"
              disabled={busy}
              onClick={() => void insert()}
            >
              {selected.itemType === "question" ? "Chèn câu hỏi" : "Chèn gợi ý"}
            </button>
          </div>
        </div>
      )}
    </details>
  );
}
