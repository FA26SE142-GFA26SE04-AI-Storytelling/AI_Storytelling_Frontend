'use client';

import { useRef, useState } from 'react';
import { Check, LoaderCircle, Undo2, WandSparkles, X } from 'lucide-react';
import { wordDiff } from '@/app/features/review/versionDiff';
import { createOperationKey } from '@/app/lib/operationKey';
import { regenerationMessage } from '@/app/lib/storyRules';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { EditOutlineRequestDto, OutlineSection, OutlineSectionProposalDto, RegenerationCounter } from '@/app/types/aiStory';

/** Khớp giới hạn lời dặn ở máy chủ. */
export const OUTLINE_WISH_MAX = 500;

type Props = {
  storyId: number;
  versionNo: number;
  section: OutlineSection;
  /** Tên phần hiện cho người dùng: Mở đầu, Diễn biến, Kết thúc. */
  label: string;
  /** Dàn ý đang hiện trên màn hình, kể cả phần chưa lưu. */
  draft: EditOutlineRequestDto;
  usage: RegenerationCounter;
  disabled: boolean;
  onUsage: (usage: RegenerationCounter) => void;
  /** AI đang viết hoặc có đề xuất chờ chọn: khoá ô này và chưa cho lưu/duyệt. */
  onLock: (locked: boolean) => void;
  onUse: (text: string) => void;
};

function Side({ before, after, side }: { before: string; after: string; side: 'old' | 'new' }) {
  const skip = side === 'old' ? 'add' : 'remove';
  return <p>{wordDiff(before.trim(), after.trim()).filter((part) => part.kind !== skip).map((part, i) =>
    part.kind === 'remove' ? <del key={i}>{part.text}</del> : part.kind === 'add' ? <ins key={i}>{part.text}</ins> : part.text)}</p>;
}

/** Nhờ AI sửa một phần dàn ý theo lời dặn: xem bản cũ và bản mới cạnh nhau rồi mới chọn Dùng hoặc Bỏ. */
export default function OutlineSectionAi({ storyId, versionNo, section, label, draft, usage, disabled, onUsage, onLock, onUse }: Props) {
  const [open, setOpen] = useState(false);
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<OutlineSectionProposalDto | null>(null);
  // Gửi lại y nguyên (ví dụ rớt mạng) thì giữ mã cũ: máy chủ trả lại đúng kết quả đó, không tính thêm lượt.
  const attempt = useRef({ content: '', key: '' });

  const send = async () => {
    const input = { section, instruction: wish.trim(), ...draft };
    const content = JSON.stringify(input);
    if (attempt.current.content !== content) attempt.current = { content, key: createOperationKey() };
    setBusy(true);
    setError(null);
    onLock(true);
    const result = await api.editOutlineSection(storyId, versionNo, { ...input, operationKey: attempt.current.key });
    setBusy(false);
    if (result.success && result.data) {
      onUsage(result.data.usage);
      setProposal(result.data);
      return;
    }
    setError(regenerationMessage(result.message));
    onLock(false);
  };

  const finish = () => {
    setProposal(null);
    setOpen(false);
    setWish('');
    attempt.current = { content: '', key: '' };
    onLock(false);
  };

  if (proposal) return (
    <div className="outline-ai" role="region" aria-label={`Bản AI sửa ${label}`}>
      {proposal.explanation && <p className="outline-ai-why"><b>AI đã sửa:</b> {proposal.explanation}</p>}
      <div className="outline-ai-pair">
        <div><b>Bản cũ</b><Side before={draft[section]} after={proposal.text} side="old" /></div>
        <div className="now"><b>Bản AI viết</b><Side before={draft[section]} after={proposal.text} side="new" /></div>
      </div>
      {proposal.notes.map((note) => <p key={note} className="notice warn" role="status" data-inline-notice>{note}</p>)}
      <div className="row">
        <button type="button" className="btn btn-p btn-c" onClick={() => { onUse(proposal.text); finish(); }}><Check className="ic" />Dùng bản này</button>
        <button type="button" className="btn btn-s btn-c" onClick={finish}><Undo2 className="ic" />Bỏ, giữ bản cũ</button>
      </div>
      <p className="hint">Bấm Dùng thì chữ mới vào ô bên trên. Nhớ bấm Lưu chỉnh sửa để giữ lại.</p>
    </div>
  );

  if (!open) return (
    <div className="outline-ai-open">
      <button type="button" className="btn btn-g btn-c" aria-label={`Nhờ AI sửa ${label}`} disabled={disabled || usage.remaining <= 0 || !draft[section].trim()}
        title={usage.remaining <= 0 ? 'Đã hết lần nhờ AI sửa của truyện này. Bạn vẫn sửa trực tiếp được.' : `Còn ${usage.remaining}/${usage.limit} lần nhờ AI sửa`}
        onClick={() => setOpen(true)}><WandSparkles className="ic" />Nhờ AI sửa</button>
    </div>
  );

  return (
    <div className="outline-ai">
      <label className="field"><span className="lbl">Bạn muốn sửa {label} thế nào?</span>
        <textarea className="inp" rows={2} maxLength={OUTLINE_WISH_MAX} aria-label={`Bạn muốn sửa ${label} thế nào?`} disabled={busy} value={wish}
          placeholder="Ví dụ: thêm chú mèo tên Mun, bớt cảnh đáng sợ" onChange={(e) => setWish(e.target.value)} /></label>
      {error && <p className="notice err" role="alert" data-inline-notice>{error}</p>}
      <div className="row">
        <button type="button" className="btn btn-p btn-c" disabled={disabled || busy || wish.trim().length < 2 || usage.remaining <= 0} onClick={() => void send()}>
          {busy ? <LoaderCircle className="ic spin" /> : <WandSparkles className="ic" />}{busy ? 'AI đang sửa và kiểm tra lại…' : `AI sửa phần này (còn ${usage.remaining})`}
        </button>
        {!busy && <button type="button" className="btn btn-g btn-c" onClick={finish}><X className="ic" />Đóng</button>}
      </div>
      <p className="hint" role="status">{busy ? 'Thường mất khoảng nửa phút, có khi lâu hơn. Bạn đừng rời trang nhé.' : 'Chỉ tính lượt khi AI làm đúng lời dặn. Các phần khác giữ nguyên.'}</p>
    </div>
  );
}
