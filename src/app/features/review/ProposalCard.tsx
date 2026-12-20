"use client";

import { ArrowRight, Check, Sparkles, X } from "lucide-react";
import { LISTENING_TYPE_LABELS, type AIProposalDto, type ListeningInteractionDto, type ListeningOptionDto } from "@/app/types/aiStory";
import { artifactProposalItems, storyProposalView } from "@/app/features/story-workflow/revisionIntents";
import { countWords } from "@/app/features/story-workflow/storySelection";
import { usePop } from "@/app/lib/motion";
import { ArtifactItems, ARTIFACT_LABEL, type ArtifactKind } from "./ArtifactList";
import ListeningItemDetails from "./ListeningItemDetails";

type Props = { proposal: AIProposalDto; busy: boolean; onApply: () => void; onDiscard: () => void };

/** Bản nháp tương tác trong đề xuất AI (ListeningInteractionDraft): thứ tự / quan hệ còn là chuỗi JSON. */
type ListeningDraft = Partial<Omit<ListeningInteractionDto, "options">> & {
  acceptedOrdersJson?: string | null; relationsJson?: string | null; options?: Partial<ListeningOptionDto>[];
};
const parseJson = (s: string | null | undefined): unknown => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
function draftToItem(d: ListeningDraft, i: number, type: string): ListeningInteractionDto {
  const relations = (parseJson(d.relationsJson) as { edges?: ListeningInteractionDto["relations"] } | null)?.edges ?? null;
  return {
    anchorBlockId: "", anchorOffset: 0, kind: null, prompt: null, sourceQuote: null, characterName: null, hiddenWord: null, hint: null,
    revealBlockId: null, explanation: null, matchFeedback: null, noMatchFeedback: null, waitFeedback: null, ...d,
    id: -(i + 1), type: d.type ?? type, isStale: false,
    acceptedOrders: parseJson(d.acceptedOrdersJson) as number[][] | null, relations,
    options: (d.options ?? []).map((o, j) => ({
      feedback: null, isMatch: false, correctOrder: null, blockId: null, sourceQuote: null, imageDescription: null, text: "", ...o, id: j + 1, sortOrder: j,
    })),
  };
}

/** Đề xuất của AI chỉ là bản xem trước: chưa có gì thay đổi cho tới khi bấm Áp dụng. */
export default function ProposalCard({ proposal, busy, onApply, onDiscard }: Props) {
  const ref = usePop<HTMLDivElement>(proposal.proposalId, 0.97);
  const story = storyProposalView(proposal);
  const kind = proposal.artifactType as ArtifactKind;
  const artifact = story ? null : artifactProposalItems(proposal);
  const listening = proposal.artifactType.startsWith("listening:");
  const listeningType = proposal.artifactType.slice("listening:".length);
  const listeningItems = listening && artifact ? (artifact.after as ListeningDraft[]).map((d, i) => draftToItem(d, i, listeningType)) : [];
  const listeningAge = listeningItems[0]?.targetAge;

  return (
    <div ref={ref} className="proposal" role="region" aria-label="Đề xuất của AI">
      <div className="proposal-h">
        <Sparkles className="ic" />
        <b>{listening ? "AI đề xuất tương tác khi nghe mới" : story ? "AI đề xuất sửa đoạn này" : `AI đề xuất ${ARTIFACT_LABEL[kind]?.toLowerCase() ?? "học liệu"} mới`}</b>
        <span className="pill wait" title="Chưa thay đổi gì cho tới khi bạn áp dụng">Chưa áp dụng</span>
      </div>
      {listening ? (
        <div className="proposal-body">
          <p className="notice">
            <b>{LISTENING_TYPE_LABELS[listeningType] ?? listeningType}{listeningAge != null && ` · Tuổi ${listeningAge}`}</b>: {listeningItems.length} tương tác mới sẽ thay các tương tác cùng loại hiện tại.
          </p>
          {listeningItems.map((it) => <ListeningItemDetails key={it.id} item={it} />)}
        </div>
      ) : story ? (
        <>
          <div className="diff">
            <div className="del"><small>Bản hiện tại · {countWords(story.selectedText)} từ</small><p>{story.selectedText}</p></div>
            <ArrowRight className="ic diff-arrow" />
            <div className="ins"><small>Đề xuất · {countWords(story.suggestedText)} từ</small><p>{story.suggestedText}</p></div>
          </div>
        </>
      ) : artifact && (
        <div className="proposal-body">
          {artifact.before && (artifact.after.length < artifact.before.length
            ? <p className="notice warn" role="alert" data-inline-notice>Bản mới ít hơn {artifact.before.length - artifact.after.length} mục: {artifact.before.length} → {artifact.after.length}. Áp dụng sẽ thay toàn bộ danh sách.</p>
            : <p className="notice">{artifact.before.length} mục hiện tại → {artifact.after.length} mục mới. Áp dụng sẽ thay toàn bộ danh sách.</p>)}
          <ArtifactItems kind={kind} items={artifact.after} />
        </div>
      )}
      <div className="row proposal-act">
        <button className="btn btn-g" disabled={busy} onClick={onDiscard}><X className="ic" />Bỏ đề xuất</button>
        <button className="btn btn-p" disabled={busy} onClick={onApply}><Check className="ic" />Đồng ý</button>
      </div>
    </div>
  );
}
