'use client';

import { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import type { WorkspaceProps } from '@/app/components/shell/nav';
import { useAccessLookup } from '@/app/features/staff/staffAccess';
import { statusKey, type StoryCard } from '@/app/lib/storyView';
import { parentCommunityService } from '@/app/services/parentCommunityService';
import type { CommunityShare } from '@/app/types/parentCommunity';
import ShareStartDialog from './ShareStartDialog';
import { SHARE_LABEL, shareState } from './shareState';

/** Truyện chia sẻ được: truyện AI đã xong (kể cả có cờ xuất bản cũ, cờ đó không đưa truyện vào thư viện), hoặc truyện tự viết đã lưu nội dung. Backend kiểm lại khi tạo. */
export function canShareStory(story: StoryCard): boolean {
  const key = statusKey(story.raw);
  if (['blocked', 'rejected', 'archived'].includes(key)) return false;
  return story.family ? !!story.hasContent : key === 'ready' || key === 'published';
}

/** Nút "Chia sẻ lên cộng đồng" ở khung Chi tiết của Truyện của tôi; đã có bản chia sẻ thì hiện trạng thái và mở bản đó. */
export default function ShareStoryButton({ story, go }: { story: StoryCard; go: WorkspaceProps['go'] }) {
  const allowed = useAccessLookup()('parent.community.publish').state !== 'Hidden';
  const show = allowed && canShareStory(story);
  const [share, setShare] = useState<CommunityShare | null | undefined>(undefined);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!show) return;
    let alive = true;
    void parentCommunityService.list(1, 1, story.id).then((r) => {
      // Tải lỗi thì vẫn cho bấm: backend báo nếu đã có bản chia sẻ và hộp thoại sẽ mở bản đó.
      if (alive) setShare(r.data?.items[0] ?? null);
    });
    return () => { alive = false; };
  }, [show, story.id]);

  if (!show) return null;
  const open = (storyId: number) => go('community-share', { storyId });
  return <>
    <button type="button" className="btn btn-s btn-c" disabled={share === undefined} onClick={() => (share ? open(share.storyId) : setStarting(true))}>
      <Share2 className="ic" />{share ? `Bản chia sẻ: ${SHARE_LABEL[shareState(share)]}` : 'Chia sẻ lên cộng đồng'}
    </button>
    {starting && <ShareStartDialog story={{ id: story.id, title: story.title, description: story.raw.description }}
      onClose={() => setStarting(false)} onCreated={(id) => { setStarting(false); open(id); }} />}
  </>;
}
