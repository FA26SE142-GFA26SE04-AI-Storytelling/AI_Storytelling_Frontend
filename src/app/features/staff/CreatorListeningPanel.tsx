'use client';

import { useEffect, useRef, useState } from 'react';
import { creatorService } from '@/app/services/creatorService';
import type { CreatorResult, ManualListeningStatus } from '@/app/types/creator';

export async function generateListeningSequence(types: string[], versionId: number,
  generate: (type: string) => Promise<CreatorResult<ManualListeningStatus>>,
  onStatus: (status: ManualListeningStatus) => void, cancelled: () => boolean = () => false): Promise<string | null> {
  for (const type of types) {
    if (cancelled()) return null;
    const result = await generate(type);
    if (cancelled()) return null;
    if (!result.ok || !result.data || result.data.versionId !== versionId)
      return result.message || `Không sinh được ${LABELS[type] ?? type}.`;
    onStatus(result.data);
  }
  return null;
}

const LABELS: Record<string, string> = {
  Checkpoint: 'Câu hỏi kiểm tra', RolePlay: 'Nhập vai', CharacterLetter: 'Chữ cái trong tên nhân vật',
  PicturePrediction: 'Đoán tranh', WhoSaidIt: 'Ai đã nói câu này', PictureSearch: 'Tìm trong tranh',
  TrueFalse: 'Đúng hay sai', SentenceBuilder: 'Ghép câu', FollowAction: 'Làm theo lời kể',
  EventOrdering: 'Sắp xếp sự kiện', AlternateReading: 'Đọc luân phiên', InferenceQuestion: 'Câu hỏi suy luận',
  SceneTitle: 'Đặt tên cảnh', ThoughtBubble: 'Bong bóng suy nghĩ', CauseEffect: 'Nguyên nhân và kết quả',
  FindWrongDetail: 'Tìm chi tiết sai', RelationshipMap: 'Sơ đồ quan hệ nhân vật', StoryEditor: 'Biên tập truyện',
  CharacterTrial: 'Phiên tòa nhân vật', WhatIf: 'Nếu như', LogicPuzzle: 'Câu đố logic',
  ConsequenceChain: 'Chuỗi hệ quả', CompareTable: 'Bảng so sánh', ProblemPlan: 'Lập kế hoạch',
  ParallelTracks: 'Ghép các tuyến truyện',
};

const ERRORS: Record<string, string> = {
  LISTENING_PLAN_INFEASIBLE: 'Truyện chưa đủ đoạn hoặc nhân vật để tạo 5 tương tác. Hãy sửa nội dung rồi lưu bản mới.',
  STALE_STORY_VERSION: 'Nội dung vừa được lưu bản mới. Hãy tải lại bước này rồi sinh tương tác cho bản mới.',
  MANUAL_CONTENT_REQUIRED: 'Hãy viết và lưu nội dung truyện trước khi sinh tương tác.',
  MANUAL_LISTENING_NOT_ENABLED: 'Truyện này không dùng tương tác lúc nghe.',
  LISTENING_TYPE_NOT_IN_PLAN: 'Loại tương tác này không thuộc bộ của tuổi đã chọn.',
  INVALID_STORY_STATUS: 'Truyện không còn ở trạng thái bản nháp nên không sinh thêm được.',
};
const errorText = (message: string) => Object.entries(ERRORS).find(([code]) => message.includes(code))?.[1] ?? message;

export default function CreatorListeningPanel({ storyId, versionId, disabled, onStatus }: {
  storyId: number; versionId: number; disabled: boolean;
  onStatus: (status: ManualListeningStatus | null) => void;
}) {
  const [status, setStatus] = useState<ManualListeningStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    let active = true;
    onStatus(null);
    void creatorService.listeningStatus(storyId).then((result) => {
      if (!active) return;
      if (result.ok && result.data?.versionId === versionId) {
        setStatus(result.data);
        onStatus(result.data);
      } else setNote(errorText(result.message || 'Không tải được trạng thái tương tác.'));
    });
    return () => { active = false; };
  }, [storyId, versionId, onStatus]);

  const generate = async (types: string[]) => {
    setBusy(true); setNote('');
    const error = await generateListeningSequence(types, versionId,
      (type) => creatorService.generateListening(storyId, type), (value) => { setStatus(value); onStatus(value); },
      () => !mounted.current);
    if (!mounted.current) return;
    if (error) setNote(errorText(error));
    setBusy(false);
  };

  return <section className="pa-card" aria-label="Tương tác lúc nghe">
    <div className="pa-head"><h3>Tương tác lúc nghe</h3></div>
    {!status && !note && <p className="sub">Đang tải bộ tương tác…</p>}
    {status && <>
      <p className="sub">Bộ tương tác dành cho bé {status.age} tuổi. Cần sinh đủ trước khi chốt nội dung.</p>
      {status.shortfallReason && <p className="notice warn" role="status">{status.shortfallReason}</p>}
      <ul>{status.types.map((item) => <li key={item.type}>
        <span>{LABELS[item.type] ?? item.type}: {item.done ? 'Đã sinh' : 'Chưa sinh'}</span>{' '}
        {!item.done && <button type="button" className="btn btn-s" disabled={disabled || busy || !!status.shortfallReason}
          onClick={() => void generate([item.type])}>Sinh</button>}
      </li>)}</ul>
      {!status.complete && status.types.every((item) => item.done) &&
        <p className="notice warn" role="status">Bộ tương tác chưa qua kiểm tra. Hãy chỉnh nội dung và lưu phiên bản mới để sinh lại.</p>}
      <button type="button" className="btn btn-p" disabled={disabled || busy || status.complete || !!status.shortfallReason || status.types.every((item) => item.done)}
        onClick={() => void generate(status.types.filter((item) => !item.done).map((item) => item.type))}>
        {busy ? 'Đang sinh tương tác…' : 'Sinh tất cả'}
      </button>
      {status.complete && <p className="notice ok" role="status">Đã đủ bộ tương tác. Bạn có thể chốt nội dung.</p>}
    </>}
    {note && <p className="notice err" role="alert">{note}</p>}
  </section>;
}
