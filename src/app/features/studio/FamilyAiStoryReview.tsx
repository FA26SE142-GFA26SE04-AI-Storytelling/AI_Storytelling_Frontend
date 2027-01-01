import { useCallback, useEffect, useState } from 'react';
import FamilyPackages, { packagesBusy } from '@/app/features/authoring/FamilyPackages';
import StoryHistory from '@/app/features/review/StoryHistory';
import { useTabActions } from '@/app/features/story-workflow/tabActions';
import FamilyStoryTextEditor from './FamilyStoryTextEditor';
import { parentPackageService, type FamilyAiStoryWorkspace, type ParentPackage } from '@/app/services/parentPackageService';
import type { ChildProfile } from '@/app/types/childProfile';

const ISSUE_LABELS: Record<string, string> = {
  CONSENT_REQUIRED: 'Thiếu đồng thuận sử dụng AI',
  LANGUAGE_CONTEXT_MISMATCH: 'Ngôn ngữ truyện khác hồ sơ',
  STORY_TOO_LONG: 'Truyện dài hơn giới hạn của bé',
  READABILITY_POLICY_NOT_MET: 'Bản truyện chưa đạt mức đọc của bé',
  BLOCKED_CATEGORY: 'Có chủ đề bị chặn trong hồ sơ',
  CONTENT_SAFETY_NOT_PASSED: 'Kết quả kiểm tra an toàn chưa đạt',
  LISTENING_PLAN_INFEASIBLE: 'Chưa có kế hoạch tương tác nghe phù hợp',
  CHILD_NOT_ACTIVE: 'Hồ sơ bé không còn hoạt động',
};

const VIEWS = [
  ['choose', 'Chọn gói'],
  ['make', 'Tạo học liệu'],
  ['media', 'Tranh và giọng đọc'],
  ['send', 'Chốt và giao'],
] as const;

export default function FamilyAiStoryReview({ storyId, kids }: { storyId: number; kids: ChildProfile[] }) {
  const tabActions = useTabActions();
  const [workspace, setWorkspace] = useState<FamilyAiStoryWorkspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>('choose');
  const [reselectMode, setReselectMode] = useState(false);
  const [packages, setPackages] = useState<ParentPackage[]>([]);
  // Bản chung đổi thì các gói cũ hết dùng: dựng lại phần gói để tải danh sách mới.
  const [textRevision, setTextRevision] = useState(0);
  const reload = useCallback(async (signal?: AbortSignal) => {
    const response = await parentPackageService.getFamilyAiWorkspace(storyId, signal);
    if (signal?.aborted) return;
    if (response.success && response.data) {
      setWorkspace(response.data);
      setError(null);
    } else setError(response.message);
  }, [storyId]);
  useEffect(() => {
    const controller = new AbortController();
    void reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  if (!workspace) return <div className="pane"><div className="pb">
    {tabActions && <div className="row" style={{ justifyContent: 'flex-end' }}><div className="tab-actions">{tabActions}</div></div>}
    <p role={error ? 'alert' : 'status'}>{error ?? 'Đang mở bản truyện chung…'}</p>
    {error && <button className="btn btn-s" onClick={() => void reload()}>Thử lại</button>}
  </div></div>;

  const group = kids.filter(kid => workspace.childProfileIds.includes(kid.id));
  const hasContent = workspace.storyVersionId !== null && Boolean(workspace.content);
  // Bé không còn hoạt động không nhận được gói nên không giữ chân các bé còn lại (khớp luật chốt của Backend).
  const remaining = workspace.suitability.filter(item => !item.issues.includes('CHILD_NOT_ACTIVE'));
  const allSuitable = workspace.suitability.length === workspace.childProfileIds.length &&
    remaining.length > 0 && !remaining.some(item => item.issues.length > 0);
  const canPackage = hasContent && allSuitable;
  // Khi bản truyện đã chốt, 1 bé đổi hồ sơ hoặc tạm dừng không được khoá quyền thu hồi hay thao tác gói của các bé còn lại.
  const canManage = hasContent && (allSuitable || workspace.isFinalized);
  const canRevoke = workspace.storyVersionId !== null;
  const showPackages = canManage || workspace.grants.length > 0;
  const busyPackages = packagesBusy(packages);
  return <div className="pane"><div className="pb">
    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <h2 className="display" style={{ margin: 0 }}>{workspace.title}</h2>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <StoryHistory actor="parent" storyId={storyId} />
        {tabActions && <div className="tab-actions">{tabActions}</div>}
      </div>
    </div>
    <p>{workspace.isFinalized ? 'Đã chốt bản truyện chung' : 'Xem bản truyện chung trước khi chốt'}</p>
    <FamilyStoryTextEditor workspace={workspace} onChanged={async () => { await reload(); setReselectMode(false); setPackages([]); setTextRevision(n => n + 1); setView('choose'); }}>
      {workspace.content?.split(/\n\s*\n/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
    </FamilyStoryTextEditor>
    <h3 className="display">Kiểm tra theo từng bé</h3>
    <ul>{workspace.suitability.map(item => <li key={item.childProfileId}>
      <b>{group.find(kid => kid.id === item.childProfileId)?.nickname ?? `Bé #${item.childProfileId}`}</b>
      {item.age !== null && ` · ${item.age} tuổi`}
      {item.readingLevel !== null && ` · Mức đọc ${item.readingLevel}`}
      {' · '}{item.issues.length ? item.issues.map(issue => ISSUE_LABELS[issue] ?? issue).join(', ') : 'Đạt kiểm tra trước khi tạo gói'}
      {item.listeningTypes.length > 0 && ` · ${item.listeningTypes.length} dạng tương tác khả thi`}
      {item.listeningNote && <p className="sub">{item.listeningNote}</p>}
    </li>)}</ul>
    {error && <p role="alert" className="notice err">{error}</p>}
    {(!canPackage || remaining.length < workspace.suitability.length) && <button className="btn btn-s" onClick={() => void reload()}>Kiểm tra lại hồ sơ và nội dung</button>}
    {showPackages && <>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div className="seg" role="group" aria-label="Gói học liệu từng bé">
          {VIEWS.map(([key, label]) => <button key={key} className={view === key ? 'on' : ''} aria-pressed={view === key} onClick={() => { if (key !== 'choose') setReselectMode(false); setView(key); }}>{label}</button>)}
        </div>
        {canManage && packages.length > 0 && !reselectMode && (
          <button type="button" className="btn btn-s" disabled={busyPackages} onClick={() => { setView('choose'); setReselectMode(true); }}>
            Chọn lại thành phần gói
          </button>
        )}
      </div>
      <FamilyPackages key={textRevision} story={{ storyId, revisionToken: workspace.revisionToken, selectedVersionId: workspace.storyVersionId }}
        kids={group} workflow={[]} canWrite={canManage} canRevoke={canRevoke} onReload={reload} onList={setPackages} view={view} onCreated={() => setView('make')}
        reselectMode={reselectMode} onReselectDone={() => { setReselectMode(false); setView('make'); }} onCancelReselect={() => setReselectMode(false)}
        familyAi={{ finalized: workspace.isFinalized, listeningRequired: workspace.listeningRequired, grants: workspace.grants }} />
    </>}
  </div></div>;
}
