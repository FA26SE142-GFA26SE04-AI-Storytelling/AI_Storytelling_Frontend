import { useState } from 'react';
import type { ChildProfile } from '@/app/types/childProfile';
import { childAgeLabel } from '@/app/lib/storyView';

export default function FamilyAudiencePicker({ kids, selected, onConfirm, onBack, onChooseOne }: {
  kids: ChildProfile[];
  selected?: number[];
  onConfirm: (ids: number[]) => void;
  onBack: () => void;
  /** Đổi ý, chỉ tạo truyện cho một bé. */
  onChooseOne: () => void;
}) {
  // Bé đã tạm dừng hoặc xoá không có trong danh sách để bỏ chọn, nên không giữ từ nhóm cũ.
  const [ids, setIds] = useState(() => (selected ?? []).filter(id => kids.some(kid => kid.id === id)));
  return <section className="ws dock"><div className="pane"><div className="pb">
    <h2 className="display">Tạo truyện cho nhiều bé</h2>
    <p>Chọn các bé sẽ dùng chung bản truyện. Mỗi bé có gói học liệu theo hồ sơ của mình.</p>
    <fieldset className="cpick-list">
      <legend>Chọn ít nhất hai bé</legend>
      {kids.map(kid => <label className="cpick" key={kid.id}>
        <input type="checkbox" checked={ids.includes(kid.id)} onChange={event => {
          const checked = event.currentTarget.checked;
          setIds(previous => checked ? [...previous, kid.id] : previous.filter(id => id !== kid.id));
        }} />
        <span><b>{kid.nickname}</b><small>{childAgeLabel(kid)}</small></span>
      </label>)}
    </fieldset>
    <div className="row">
      <button className="btn btn-s" onClick={onBack}>Quay lại</button>
      <button className="btn btn-s" onClick={onChooseOne}>Tạo cho một bé</button>
      <button className="btn btn-p" disabled={ids.length < 2 || ids.length > 20} onClick={() => onConfirm([...ids].sort((a, b) => a - b))}>Tiếp tục</button>
    </div>
  </div></div></section>;
}
