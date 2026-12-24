'use client';

import type { WorkspaceProps } from '@/app/components/shell/nav';
import StatTabs from '@/app/components/stats/StatTabs';
import { useUrlQuery } from '@/app/lib/urlQuery';
import ShareEditor from './ShareEditor';
import ShareIncomeTab from './ShareIncomeTab';
import ShareList from './ShareList';

/** Phụ huynh chia sẻ truyện lên thư viện cộng đồng: danh sách bản chia sẻ, trình soạn một bản, và thu nhập. */
export default function CommunityShareWorkspace({ go, resumeStoryId = null }: Pick<WorkspaceProps, 'go' | 'resumeStoryId'>) {
  const [query, setQuery] = useUrlQuery();
  const tab = query.get('tab') === 'income' ? 'income' : 'stories';
  return (
    <section className="ws dock" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="pane"><div className="pb community-share">
        {resumeStoryId
          ? <ShareEditor key={resumeStoryId} storyId={resumeStoryId} onBack={() => go('community-share')} />
          : <>
            <StatTabs label="Chia sẻ cộng đồng" value={tab} onChange={(id) => setQuery({ tab: id === 'income' ? id : null })}
              items={[{ id: 'stories', label: 'Truyện chia sẻ' }, { id: 'income', label: 'Thu nhập' }]} />
            {tab === 'income' ? <ShareIncomeTab /> : <ShareList onOpen={(storyId) => go('community-share', { storyId })} onPick={() => go('created')} />}
          </>}
      </div></div>
    </section>
  );
}
