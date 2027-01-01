"use client";

import { useState } from "react";
import { Check, CircleAlert, Headphones, RotateCcw, WandSparkles } from "lucide-react";
import { LISTENING_TYPE_LABELS, type ListeningInteractionDto, type ListeningReviewDto, type ListeningSkippedDto, type RegenerationCounter } from "@/app/types/aiStory";
import { RegenerateButton } from "./ArtifactList";
import ListeningItemDetails, { checkpointKindLabel } from "./ListeningItemDetails";

type Age = number | null;
const typeLabel = (t: string) => LISTENING_TYPE_LABELS[t] ?? t;
const ageKey = (a: Age | undefined) => a ?? null;

/** Một loại tương tác trong bộ của một tuổi: tiêu đề, nút sinh lại riêng loại đó và nội dung soạn sẵn. */
function TypeSection({ type, items, needsFix, reasons, counter, canRegenerate, busy, onRegenerate, onEdit, skipped, isLast, onSkip }: {
  skipped?: ListeningSkippedDto; /** Hoạt động duy nhất còn lại của tuổi này. */ isLast: boolean; onSkip?: (skip: boolean) => void;
  onEdit?: (item: ListeningInteractionDto) => void;
  type: string; items: ListeningInteractionDto[]; needsFix: boolean; /** Vì sao loại này chưa đạt. */ reasons: string[]; counter?: RegenerationCounter; canRegenerate: boolean; busy: boolean; onRegenerate: () => void;
}) {
  const stale = items.some((i) => i.isStale);
  const kind = type === "Checkpoint" ? checkpointKindLabel(items[0]?.kind ?? null) : null;
  if (skipped) return (
    <li className="li-type skipped">
      <div className="row li-type-h">
        <b className="grow">{typeLabel(type)}</b>
        <span className="pill draft">{skipped.bySystem ? "Tạm bỏ qua" : "Đã bỏ"}</span>
        {onSkip && (
          <button type="button" className="btn btn-s" disabled={busy} aria-label={`Khôi phục hoạt động ${typeLabel(type)}`} onClick={() => onSkip(false)}>
            <RotateCcw className="ic" />Khôi phục
          </button>
        )}
      </div>
      <p className="sub">{skipped.bySystem && "AI đã thử vài lần nhưng chưa soạn được hoạt động này từ truyện. "}Bé không gặp hoạt động này khi nghe truyện.{!skipped.hasContent && " Nếu khôi phục, bạn cần tạo nội dung cho hoạt động."}</p>
    </li>
  );
  return (
    <li className={`li-type${needsFix ? " bad" : ""}`}>
      <div className="row li-type-h">
        <b className="grow">{typeLabel(type)}</b>
        {kind && <span className="pill draft">{kind}</span>}
        {needsFix && <span className="pill wait"><CircleAlert className="ic" />{stale || items.length === 0 ? "Cần sinh lại" : "Cần sửa"}</span>}
        {canRegenerate && (
          <RegenerateButton label="Sinh lại" counter={counter} disabled={busy} onClick={onRegenerate} title={`Sinh lại "${typeLabel(type)}"`} />
        )}
        {onSkip && (
          <button type="button" className="btn btn-s" disabled={busy || isLast} aria-label={`Bỏ hoạt động ${typeLabel(type)}`} onClick={() => onSkip(true)}>Bỏ</button>
        )}
        {onSkip && isLast && <small className="sub">Cần giữ ít nhất một hoạt động.</small>}
      </div>
      {needsFix && items.length > 0 && reasons.length > 0 && (
        <p className="notice warn" role="note" data-inline-notice>Chưa đạt: {reasons.join("; ")}. {stale || !onEdit ? "Hãy sinh lại loại này." : "Bấm “Chỉnh sửa” để sửa tay, hoặc sinh lại."}</p>
      )}
      {items.length === 0
        ? <p className="sub">Chưa có tương tác loại này.</p>
        : items.map((it, index) => (
          <div key={it.id}>
            <ListeningItemDetails item={it} />
            {onEdit && !it.isStale && it.targetAge != null && (
              <button type="button" className="btn btn-s" disabled={busy}
                aria-label={`Chỉnh sửa ${typeLabel(type)} ${index + 1}`} onClick={() => onEdit(it)}>
                Chỉnh sửa
              </button>
            )}
          </div>
        ))}
    </li>
  );
}

/** Tab "Khi nghe": xem bộ tương tác lúc nghe của từng tuổi, sinh lại từng loại, rồi xác nhận (backend yêu cầu trước khi duyệt). */
export default function ListeningPanel({ listening, busy, canConfirm, canRegenerate, onConfirm, onRegenerate, onEdit, onSkip }: {
  onEdit?: (item: ListeningInteractionDto) => void;
  /** Bỏ (skip = true) hoặc khôi phục một loại của một tuổi. */
  onSkip?: (type: string, targetAge: number, skip: boolean) => void;
  listening: ListeningReviewDto; busy: boolean; canConfirm: boolean; canRegenerate: boolean;
  onConfirm: () => void; onRegenerate: (type: string, targetAge: Age) => void;
}) {
  // Backend cũ chưa có ageSets: một nhóm duy nhất, không chia tuổi.
  const groups = listening.ageSets?.length ? listening.ageSets : [{ targetAge: null as Age, items: listening.items }];
  const [picked, setPicked] = useState<Age>(groups[0].targetAge);
  const group = groups.find((g) => g.targetAge === picked) ?? groups[0];
  const planFor = (age: Age) => listening.plan.filter((p) => ageKey(p.targetAge) === age);
  // Loại có lỗi (lỗi thời, thiếu, sai luật) chưa kèm tuổi: tra tuổi qua kế hoạch (mỗi tuổi có bộ loại riêng).
  const badTypes = [...new Set(listening.issues.map((x) => x.type).filter((t): t is string => !!t))];
  const fixes = badTypes.flatMap((type) => {
    const ages = listening.plan.filter((p) => p.type === type).map((p) => ageKey(p.targetAge));
    return (ages.length ? [...new Set(ages)] : [null]).map((targetAge) => ({ type, targetAge }));
  });
  const needsFix = (type: string, age: Age, items: ListeningInteractionDto[]) =>
    items.some((i) => i.isStale) || fixes.some((f) => f.type === type && (f.targetAge === age || f.targetAge === null));
  const reasonsOf = (type: string) => [...new Set(listening.issues.filter((x) => x.type === type).map((x) => x.message).filter((m): m is string => !!m))];
  const counterOf = (type: string, age: Age) => listening.regenerations?.find((x) => x.type === type && x.targetAge === age);
  const skippedOf = (type: string) => listening.skipped?.find((x) => x.type === type && x.targetAge === group.targetAge);
  const types = [...new Set([...planFor(group.targetAge).map((p) => p.type), ...group.items.map((i) => i.type),
    ...(listening.skipped ?? []).filter((x) => x.targetAge === group.targetAge).map((x) => x.type)])];
  const age = group.targetAge;
  const ofType = (type: string) => group.items.filter((i) => i.type === type);

  return (
    <article className="sheet li-panel">
      <div className="row">
        <h3 className="display grow" style={{ margin: 0 }}>Tương tác khi nghe</h3>
        {listening.reviewed
          ? <span className="pill ai"><Check className="ic" />Đã xác nhận</span>
          : <button className="btn btn-ok" disabled={busy || !canConfirm || listening.issues.length > 0} onClick={onConfirm}>
              <Headphones className="ic" />Xác nhận
            </button>}
      </div>
      {listening.issues.length > 0 && (
        <div className="notice warn li-issues" role="status" data-inline-notice>
          <span className="li-issue-msg"><CircleAlert className="ic" />Chưa thể xác nhận vì có tương tác chưa đạt. Xem lý do ở từng loại bên dưới để chỉnh sửa, hoặc bấm tên loại để sinh lại.</span>
          {canRegenerate && fixes.length > 0 && (
            <div className="row li-fixes">
              {fixes.map((f) => {
                const label = `${f.targetAge !== null && groups.length > 1 ? `Tuổi ${f.targetAge}: ` : ""}${typeLabel(f.type)}`;
                // Hết lần sinh lại: đường tạo phần còn thiếu luôn miễn phí nên truyện không bị kẹt.
                return counterOf(f.type, f.targetAge)?.remaining === 0
                  ? <span key={`${f.type}-${f.targetAge}`}><b>{label}</b>: Hãy bấm “Tạo học liệu còn thiếu” để tạo lại phần này.</span>
                  : (
                    <button key={`${f.type}-${f.targetAge}`} className="btn btn-s" disabled={busy} onClick={() => onRegenerate(f.type, f.targetAge)}>
                      <WandSparkles className="ic" />{label}
                    </button>
                  );
              })}
            </div>
          )}
        </div>
      )}
      {listening.shortfallReason && (
        <div className="notice" role="status" data-inline-notice>
          <CircleAlert className="ic" /> Lưu ý về bộ tương tác: {listening.shortfallReason}
        </div>
      )}
      {groups.length > 1 && (
        <div className="seg li-ages" role="tablist" aria-label="Chọn tuổi">
          {groups.map((g) => {
            const bad = [...new Set([...planFor(g.targetAge).map((p) => p.type), ...g.items.map((i) => i.type)])]
              .some((t) => needsFix(t, g.targetAge, g.items.filter((i) => i.type === t)));
            return (
              <button key={String(g.targetAge)} role="tab" aria-selected={g === group} className={g === group ? "on" : ""} onClick={() => setPicked(g.targetAge)}>
                Tuổi {g.targetAge}<span className="pill draft">{g.items.length}</span>{bad && <CircleAlert className="ic li-bad" aria-label="Cần sinh lại" />}
              </button>
            );
          })}
        </div>
      )}
      {types.length === 0
        ? <p className="sub">Chưa có tương tác nào.</p>
        : <ol key={String(group.targetAge)} className="li-types">
            {types.map((t) => (
              <TypeSection key={t} type={t} items={ofType(t)} needsFix={needsFix(t, group.targetAge, ofType(t))} reasons={reasonsOf(t)} counter={counterOf(t, group.targetAge)}
                canRegenerate={canRegenerate} onEdit={onEdit} busy={busy} onRegenerate={() => onRegenerate(t, group.targetAge)}
                skipped={skippedOf(t)} isLast={group.items.every((i) => i.type === t)} onSkip={onSkip && age != null ? (skip) => onSkip(t, age, skip) : undefined} />
            ))}
          </ol>}
    </article>
  );
}
