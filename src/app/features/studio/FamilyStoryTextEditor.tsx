import '@/app/styles/features/review/review.css';
import { useState, type ReactNode } from 'react';
import { PenLine, RotateCcw, WandSparkles, X } from 'lucide-react';
import ProposalCard from '@/app/features/review/ProposalCard';
import RevisionPanel from '@/app/features/review/RevisionPanel';
import { StoryEditor, StoryView } from '@/app/features/review/StoryTab';
import type { StorySelection } from '@/app/features/story-workflow/storySelection';
import { confirmDialog } from '@/app/lib/confirm';
import { showToast } from '@/app/lib/toast';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import { parentPackageService, type FamilyAiStoryWorkspace } from '@/app/services/parentPackageService';
import type { AIProposalDto, StoryReviewDto, UpdateStoryReviewRequestDto } from '@/app/types/aiStory';

type Mode = 'self' | 'ai';

/**
 * Sửa bản truyện viết chung cho nhóm bé: tự sửa hoặc nhờ AI viết lại một đoạn. Lưu xong là một bản mới, được kiểm tra lại
 * với hồ sơ của từng bé. `children` là bản đang đọc, ẩn đi trong lúc sửa. Bản đã chốt phải mở lại trước; đang giao cho bé thì phải thu hồi quyền đọc.
 */
export default function FamilyStoryTextEditor({ workspace, onChanged, children }: { workspace: FamilyAiStoryWorkspace; onChanged: () => Promise<void>; children: ReactNode }) {
  const { storyId } = workspace;
  const [mode, setMode] = useState<Mode | null>(null);
  const [story, setStory] = useState<StoryReviewDto | null>(null);
  const [selection, setSelection] = useState<StorySelection | null>(null);
  const [proposal, setProposal] = useState<AIProposalDto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (label: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(label);
    try { await action(); } finally { setBusy(null); }
  };
  const close = () => { setMode(null); setStory(null); setSelection(null); setProposal(null); };

  const open = (next: Mode) => run('Đang mở bản truyện…', async () => {
    const response = await api.getStoryReview(storyId);
    if (!response.success || !response.data) { showToast(response.message, 'err'); return; }
    setStory(response.data);
    setMode(next);
  });

  const save = async (draft: Omit<UpdateStoryReviewRequestDto, 'versionId'>) => {
    const response = await api.updateStoryReview(storyId, { versionId: story!.versionId, ...draft });
    if (!response.success) { showToast(response.message, 'err'); return false; }
    close();
    showToast('Đã lưu bản truyện chung. Xem lại kết quả kiểm tra của từng bé.');
    await onChanged();
    return true;
  };

  const askAi = (picked: StorySelection, instruction: string) => run('AI đang viết lại đoạn đã chọn…', async () => {
    const created = await api.partialEditStory(storyId, { versionId: story!.versionId, selection: picked, instruction });
    const loaded = created.success && created.data ? await api.getProposal(storyId, created.data.proposalId) : null;
    if (!loaded?.success || !loaded.data) { showToast((loaded ?? created).message, 'err'); return; }
    setProposal(loaded.data);
  });

  const discard = async () => { await api.discardProposal(storyId, proposal!.proposalId); setProposal(null); };

  const accept = () => run('Đang áp dụng đề xuất…', async () => {
    const response = await api.applyProposal(storyId, proposal!.proposalId);
    if (!response.success) { showToast(response.message, 'err'); return; }
    close();
    showToast('Đã áp dụng đề xuất của AI. Xem lại kết quả kiểm tra của từng bé.');
    await onChanged();
  });

  const reopen = async () => {
    if (!(await confirmDialog('Mở lại bản truyện chung để sửa? Các gói đã tạo cho từng bé sẽ không dùng được nữa, bạn cần chốt và tạo gói lại sau khi sửa.'))) return;
    await run('Đang mở lại…', async () => {
      const response = await parentPackageService.reopen(storyId, {
        operationId: crypto.randomUUID(), revisionToken: workspace.revisionToken, baseVersionId: workspace.storyVersionId!,
      });
      if (!response.success) { showToast(response.message, 'err'); return; }
      showToast('Đã mở lại bản truyện chung.');
      await onChanged();
    });
  };

  if (workspace.storyVersionId === null || !workspace.content) return children;
  if (workspace.isFinalized) return <>{children}{workspace.grants.length > 0
    ? <p className="notice">Truyện đang được giao cho {workspace.grants.length} bé. Muốn sửa bản truyện, hãy thu hồi quyền đọc của các bé ở bước Chốt và giao.</p>
    : <button className="btn btn-s" disabled={busy !== null} onClick={() => void reopen()}><RotateCcw className="ic" />Mở lại để sửa</button>}</>;

  if (mode === 'self' && story) return <StoryEditor key={story.versionId} story={story} actor="parent" busy={busy !== null}
    onSave={(draft) => void run('Đang lưu…', async () => { await save(draft); })} onCancel={close} />;

  if (mode === 'ai' && story) return <div className="story-editor">
    <StoryView story={story} selection={selection} selectable={!busy && !proposal} onSelect={setSelection} />
    {busy && <p className="sub" role="status">{busy}</p>}
    {proposal
      ? <ProposalCard proposal={proposal} busy={busy !== null} onApply={() => void accept()} onDiscard={() => void run('Đang bỏ đề xuất…', discard)} />
      : <RevisionPanel selection={selection} disabled={busy !== null} onSubmit={(instruction) => { if (selection) void askAi(selection, instruction); }} />}
    <button className="btn btn-g" disabled={busy !== null} onClick={close}><X className="ic" />Đóng</button>
  </div>;

  return <>{children}<div className="row">
    <button className="btn btn-s" disabled={busy !== null} onClick={() => void open('self')}><PenLine className="ic" />Tự sửa truyện</button>
    <button className="btn btn-s" disabled={busy !== null} onClick={() => void open('ai')}><WandSparkles className="ic" />Nhờ AI sửa một đoạn</button>
    {busy && <span className="sub" role="status">{busy}</span>}
  </div></>;
}
