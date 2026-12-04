import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type * as B from '@/app/types/backendContracts';
import AuthoringWorkspace from '@/app/features/authoring/AuthoringWorkspace';
import StoryFields from '@/app/features/authoring/StoryFields';

const workspaceData = vi.hoisted(() => ({ children: [] as { id: number; nickname: string; status: string }[], childrenLoading: false }));
vi.mock('@/app/context/WorkspaceDataContext', () => ({ useWorkspaceData: () => workspaceData }));
vi.mock('@/app/lib/chooseChild', () => ({ chooseChild: vi.fn() }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));

// Mock ParentAuthoringWorkspace so we can verify the props passed to it
vi.mock('@/app/features/authoring/ParentAuthoringWorkspace', () => {
  return {
    default: (props: { childId?: number | null; initialStoryId?: number | null; onDone?: () => void }) => {
      return (
        <div data-testid="parent-authoring-workspace" data-initial-story-id={props.initialStoryId ?? 'none'}>
          Parent Authoring Workspace Loaded
        </div>
      );
    },
  };
});

describe('AuthoringWorkspace: chọn bé trước khi soạn truyện mới', () => {
  it('truyện mới và có bé đang hoạt động thì hiện bước chọn bé, chưa vào soạn nội dung', () => {
    workspaceData.children = [{ id: 1, nickname: 'Bé Minh', status: 'Active' }, { id: 2, nickname: 'Bé An', status: 'Active' }];
    const html = renderToStaticMarkup(<AuthoringWorkspace go={vi.fn()} />);
    expect(html).toContain('Soạn truyện cho bé nào?');
    expect(html).toContain('Chọn bé');
    expect(html).not.toContain('data-testid="parent-authoring-workspace"');
  });

  it('chưa có bé đang hoạt động thì vào thẳng ParentAuthoringWorkspace (giữ cách cũ)', () => {
    workspaceData.children = [];
    const go = vi.fn();
    const html = renderToStaticMarkup(<AuthoringWorkspace go={go} />);

    // Must render the workspace directly
    expect(html).toContain('data-testid="parent-authoring-workspace"');
    expect(html).toContain('Parent Authoring Workspace Loaded');
    expect(html).not.toContain('Soạn truyện cho bé nào?');
  });

  it('mở lại truyện dở thì không hỏi bé, truyền resumeStoryId làm initialStoryId', () => {
    workspaceData.children = [{ id: 1, nickname: 'Bé Minh', status: 'Active' }, { id: 2, nickname: 'Bé An', status: 'Active' }];
    const go = vi.fn();
    const html = renderToStaticMarkup(<AuthoringWorkspace go={go} resumeStoryId={123} />);

    expect(html).toContain('data-initial-story-id="123"');
    expect(html).not.toContain('Đang mở bản nháp');
    expect(html).not.toContain('Soạn truyện cho bé nào?');
  });

  it('allows CreateParentDraftRequest to have null or undefined childProfileId', () => {
    const request: B.CreateParentDraftRequest = {
      operationId: 'op-123',
      childProfileId: null,
      title: 'Truyện của gia đình',
      language: 'vi',
      purpose: 'free',
      experienceMode: 'reading',
    };
    expect(request.childProfileId).toBeNull();
    expect(request.title).toBe('Truyện của gia đình');
  });

  it('renders StoryFields manuscript canvas with paper textarea and live word/paragraph metrics', () => {
    const html = renderToStaticMarkup(
      <StoryFields
        form={{
          title: 'Ếch con đi học',
          content: 'Sáng sớm ếch con thức dậy.\n\nẾch con cắp sách tới trường.',
          sourceDeclaration: 'Tự sáng tác',
          rightsDeclaration: 'Tôi là tác giả',
        }}
        onChange={vi.fn()}
        onSelect={vi.fn()}
        rightsLabel="Cam kết quyền sử dụng"
      />
    );

    expect(html).toContain('pa-manuscript-box');
    expect(html).toContain('pa-story-textarea');
    expect(html).toContain('pa-editor-foot');
    expect(html).toContain('<b>12</b> từ · <b>2</b> đoạn');
    expect(html).toContain('Cam kết quyền sử dụng');
  });
});
