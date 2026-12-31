'use client';
import { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { groupCategories } from '@/app/lib/guardian';
import { customGenresOf, labelIdsForGenre, publicationLabelMax } from '@/app/features/story-workflow/publicationLabelSelection';
import type { ContentCategory } from '@/app/types/childProfile';

type Props = {
  /** null = đang tải danh mục. */
  categories: ContentCategory[] | null;
  selectedIds: number[];
  /** Thể loại của truyện ở bước Ý tưởng ("A, B"); tên có trong danh mục đã được chọn sẵn. */
  genre: string;
  /** Truyện từng gửi duyệt (bị trả về vì thể loại hoặc đã rút): mục chọn sẵn là của lần gửi trước, không phải từ bước Ý tưởng. */
  returned?: boolean;
  /** Chưa có thể loại dùng được (chỉ có thể loại tự nhập, hoặc bị trả về vì thể loại): mở sẵn danh mục để chọn. */
  needsPick: boolean;
  disabled: boolean;
  onToggle: (id: number) => void;
};

/**
 * Khung Thể loại khi gửi duyệt. Đã có thể loại trong danh mục (từ bước Ý tưởng hoặc lần gửi trước) thì chỉ hiện kết quả,
 * bấm "Chọn thêm hoặc đổi" mới mở danh mục; danh mục chia tab theo nhóm. Thể loại tự nhập luôn hiện kèm và tính vào mức tối đa.
 */
export default function CreatorPublicationLabels({ categories, selectedIds, genre, returned = false, needsPick, disabled, onToggle }: Props) {
  const [tab, setTab] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const catalog = categories ?? [];
  const groups = groupCategories(catalog);
  const active = groups.find(group => group.id === tab) ?? groups[0];
  const selected = catalog.filter(c => selectedIds.includes(c.id));
  const customs = customGenresOf(genre, catalog);
  const max = publicationLabelMax(genre, catalog);
  const limit = customs.length + max;
  const full = selectedIds.length >= max;
  const genreIds = labelIdsForGenre(genre, catalog);
  const fromGenre = !returned && genreIds.length === selectedIds.length && genreIds.every(id => selectedIds.includes(id));
  const open = needsPick || editing || selected.length === 0;
  const guide = !open ? `${fromGenre ? 'Lấy từ bước Ý tưởng, không cần chọn lại.' : 'Truyện sẽ được gửi duyệt với các thể loại này.'} Nếu truyện có cảnh đáng sợ hoặc bạo lực, hãy thêm mục trong nhóm Cảnh báo an toàn.`
    : customs.length > 0 && selected.length === 0 ? 'Bạn đã tự nhập thể loại. Hãy chọn thêm ít nhất một thể loại có sẵn gần nhất, để phụ huynh lọc được truyện phù hợp cho bé.'
    : `Chọn thêm nếu muốn, tối đa ${limit} thể loại.`;
  return (
    <div className="pa-labels" role="group" aria-label="Thể loại">
      <div className="pa-labels-head">
        <b>Thể loại</b>
        {!!active && <span className={`genre-count${full ? ' full' : ''}`} aria-live="polite">Đã chọn {customs.length + selectedIds.length}/{limit}</span>}
      </div>
      {!categories ? <span role="status">Đang tải thể loại…</span>
        : !active ? <span>Chưa có thể loại nào để chọn. Hãy liên hệ quản trị viên.</span>
        : <>
          <p className="sub">{guide}</p>
          <div className="pa-label-picked">
            {customs.map(name => <span key={name} className="pa-label-chip" title="Thể loại bạn tự nhập ở bước Ý tưởng">{name} (tự nhập)</span>)}
            {selected.map(c => open
              ? <button type="button" key={c.id} className="pa-label-chip on" disabled={disabled} aria-label={`Bỏ thể loại ${c.displayName}`} title="Bấm để bỏ thể loại này" onClick={() => onToggle(c.id)}>{c.displayName}<X className="ic" aria-hidden="true" /></button>
              : <span key={c.id} className="pa-label-chip on">{c.displayName}</span>)}
            {customs.length + selected.length === 0 && <span className="sub">Chưa chọn thể loại nào.</span>}
          </div>
          {!needsPick && selected.length > 0 && <button type="button" className="btn btn-s pa-label-edit" aria-expanded={open} disabled={disabled} onClick={() => setEditing(!open)}>{open ? <><Check className="ic" aria-hidden="true" />Xong</> : <><Pencil className="ic" aria-hidden="true" />Chọn thêm hoặc đổi</>}</button>}
          {open && <>
            {selectedIds.length > max && <span className="notice warn" role="status" data-inline-notice>Chỉ gửi được tối đa {limit} thể loại. Hãy bỏ bớt {selectedIds.length - max} thể loại.</span>}
            <div className="genre-tabs" role="tablist" aria-label="Nhóm thể loại">
              {groups.map(group => {
                const count = group.items.filter(c => selectedIds.includes(c.id)).length;
                return <button type="button" role="tab" key={group.id} aria-selected={group.id === active.id} className={`genre-tab${group.id === active.id ? ' on' : ''}`} onClick={() => setTab(group.id)}><span>{group.label}</span>{count > 0 && <small>{count}</small>}</button>;
              })}
            </div>
            {active.id === 'SafetyWarning' && <p className="sub">Chỉ chọn khi truyện có nội dung này.</p>}
            <div className="pa-label-chips" role="group" aria-label={active.label}>
              {active.items.map(c => {
                const on = selectedIds.includes(c.id);
                return <button type="button" key={c.id} className={`pa-label-chip${on ? ' on' : ''}`} aria-pressed={on} disabled={disabled || (full && !on)} title={full && !on ? `Đã đủ ${limit} thể loại, bỏ bớt một mục để chọn mục này` : undefined} onClick={() => onToggle(c.id)}>{on && <Check className="ic" aria-hidden="true" />}{c.displayName}</button>;
              })}
            </div>
          </>}
        </>}
    </div>
  );
}
