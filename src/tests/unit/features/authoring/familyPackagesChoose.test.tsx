import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ParentPackage } from '@/app/services/parentPackageService';
import type { ChildProfile } from '@/app/types/childProfile';

const env = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock('@/app/features/authoring/useFamilyPackages', async (original) => ({
  ...await original<object>(),
  usePackageList: () => ({ list: env.list, retrying: false, reload: async () => {} }),
}));

import FamilyPackages from '@/app/features/authoring/FamilyPackages';

const kids = [{ id: 1, nickname: 'Bé An', status: 'Active' }, { id: 2, nickname: 'Bé Bình', status: 'Active' }] as ChildProfile[];
const pack = (childProfileId: number, status: string) => ({
  packageId: 100 + childProfileId, storyId: 10, storyVersionId: 5, childProfileId, revision: 1, packageToken: 't', status,
  components: { vocabulary: false, quiz: false, listening: false, images: false, narration: false }, check: null,
  lastErrorCode: null, confirmedAt: null, componentStatus: {}, vocabularyCount: 0, quizCount: 0, listeningCount: 0,
}) as unknown as ParentPackage;
const html = () => renderToStaticMarkup(<FamilyPackages view="choose" story={{ storyId: 10, selectedVersionId: 5, revisionToken: 'r' }}
  kids={kids} workflow={[]} canWrite onReload={() => {}} />);

beforeEach(() => { env.list = []; });

it('mở lại truyện để sửa: gói cũ hết hiệu lực thì không còn báo "Đã có gói"', () => {
  env.list = [pack(1, 'Stale'), pack(2, 'Cancelled')];
  const text = html();
  expect(text).not.toContain('Đã có gói cho');
  expect(text).toContain('Chọn bé nhận truyện');
});

it('chỉ kể tên bé có gói còn dùng được', () => {
  env.list = [pack(1, 'Stale'), pack(2, 'Review')];
  expect(html()).toContain('Đã có gói cho: Bé Bình. Qua bước 3');
});

it('cho phép thu hồi quyền đọc khi canRevoke=true kể cả khi canWrite=false', () => {
  env.list = [pack(1, 'Confirmed')];
  const markup = renderToStaticMarkup(
    <FamilyPackages
      view="send"
      story={{ storyId: 10, selectedVersionId: 5, revisionToken: 'r' }}
      kids={kids}
      workflow={[]}
      canWrite={false}
      canRevoke={true}
      onReload={() => {}}
      familyAi={{
        finalized: true,
        listeningRequired: false,
        grants: [{ confirmationId: 77, childProfileId: 1 } as never],
      }}
    />,
  );
  expect(markup).toContain('Thu hồi quyền đọc');
  expect(markup).not.toMatch(/disabled=""[^>]*>[^<]*Thu hồi quyền đọc/);
});
