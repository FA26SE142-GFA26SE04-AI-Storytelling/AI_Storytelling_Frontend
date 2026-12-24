'use client';

import { TriangleAlert } from 'lucide-react';
import type { PersonalInfoMatch, PersonalInfoReport } from '@/app/types/parentCommunity';

const FIELD: Record<PersonalInfoMatch['field'], string> = { title: 'Tên truyện', description: 'Giới thiệu truyện', content: 'Nội dung' };
const AROUND = 30;

/** Đoạn chữ quanh tên bị tìm thấy; vị trí không khớp chữ thì chỉ hiện tên. */
function excerpt(match: PersonalInfoMatch, source: string | undefined) {
  const end = match.start + match.length;
  const found = source?.slice(match.start, end);
  if (!source || !found || found.toLowerCase() !== match.text.toLowerCase()) return <mark>{match.text}</mark>;
  return <>{match.start > AROUND ? '…' : ''}{source.slice(Math.max(0, match.start - AROUND), match.start)}<mark>{found}</mark>{source.slice(end, end + AROUND)}{end + AROUND < source.length ? '…' : ''}</>;
}

/** Báo thông tin riêng của gia đình còn trong bản đã lưu: email, số điện thoại phải bỏ; tên người thì nhắc xem lại. */
export default function PersonalInfoNotice({ report, texts }: { report: PersonalInfoReport; texts: Partial<Record<PersonalInfoMatch['field'], string>> }) {
  return <>
    {report.hasContactInfo && <p className="notice err" role="alert" data-inline-notice>Truyện có email hoặc số điện thoại. Hãy bỏ thông tin này trước khi chia sẻ công khai.</p>}
    {report.warnings.length > 0 && <div className="notice warn cs-names" role="status" data-inline-notice>
      <b><TriangleAlert className="ic" />Truyện còn tên người trong gia đình bạn</b>
      <span>Mọi người trong cộng đồng sẽ đọc được. Hãy cân nhắc đổi sang tên khác.</span>
      <ul>{report.warnings.map((w, i) => <li key={i}>{FIELD[w.field] ?? w.field}: {excerpt(w, texts[w.field])}</li>)}</ul>
    </div>}
  </>;
}
