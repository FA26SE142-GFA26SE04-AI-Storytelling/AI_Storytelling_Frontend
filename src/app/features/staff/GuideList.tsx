'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Undo2 } from 'lucide-react';
import IconButton from '@/app/components/IconButton';
import type { AuthoringGuide } from '@/app/types/backendContracts';
import { GUIDE_GROUPS } from './GuideItemEditor';
import { groupGuides, type GuideChange } from './guideDiff';

const BADGE: Record<Exclude<GuideChange, 'unchanged'>, string> = { new: 'Mới', edited: 'Đã sửa' };

/** Danh sách hướng dẫn gom theo 7 nhóm (gập/mở). Ở bản nháp có thêm nhãn thay đổi, nút Lên/Xuống, Xóa và Khôi phục mục đã xóa. */
export default function GuideList({ items, changes, removed = [], editable, disabled, onEdit, onMove, onRemove, onRestore, onAdd }: {
  items: AuthoringGuide[];
  /** Nhãn Mới/Đã sửa theo id (chỉ có ở bản nháp). */
  changes?: Record<string, GuideChange>;
  /** Mục có ở bản đang dùng nhưng đã bị xóa khỏi nháp. */
  removed?: AuthoringGuide[];
  editable: boolean;
  disabled: boolean;
  onEdit?: (id: string) => void;
  onMove?: (id: string, dir: 'up' | 'down') => void;
  onRemove?: (item: AuthoringGuide) => void;
  onRestore?: (item: AuthoringGuide) => void;
  onAdd?: (group: string) => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const setAll = (value: boolean) => setOpen(Object.fromEntries(Object.keys(GUIDE_GROUPS).map(k => [k, value])));
  const grouped = groupGuides(items);
  const gone = groupGuides(removed);
  return (
    <div className="gd-list">
      <div className="row">
        <button type="button" className="btn btn-g btn-s" onClick={() => setAll(true)}>Mở hết</button>
        <button type="button" className="btn btn-g btn-s" onClick={() => setAll(false)}>Thu hết</button>
      </div>
      {Object.entries(GUIDE_GROUPS).map(([key, label]) => {
        const rows = grouped[key] ?? [];
        const dropped = gone[key] ?? [];
        if (!editable && rows.length === 0) return null;
        const changed = rows.filter(g => changes?.[g.id] && changes[g.id] !== 'unchanged').length + dropped.length;
        return (
          <details key={key} className="gd-group" open={!!open[key]} onToggle={e => { const v = e.currentTarget.open; setOpen(o => o[key] === v ? o : { ...o, [key]: v }); }}>
            <summary>
              <span className="gd-group-name">{label}</span>
              <span className="gd-count">{rows.length} mục{changed ? ` · ${changed} thay đổi` : ''}</span>
              {editable && onAdd && (
                <IconButton icon={Plus} label={`Thêm hướng dẫn vào nhóm ${label}`} className="btn btn-g btn-s" disabled={disabled}
                  onClick={e => { e.preventDefault(); onAdd(key); }} />
              )}
            </summary>
            <ul className="gd-rows">
              {rows.map((g, i) => {
                const change = changes?.[g.id];
                return (
                  <li key={g.id} className={`gd-row${change && change !== 'unchanged' ? ` ${change}` : ''}`}>
                    <div className="gd-row-main">
                      <div className="gd-row-title">
                        <span className="gd-pos" title="Vị trí trong nhóm">{i + 1}</span>
                        <b>{g.title}</b>
                        <span className="gd-type">{g.itemType === 'template' ? 'Mẫu điền' : 'Câu hỏi'}</span>
                        {change && change !== 'unchanged' && <span className={`gd-badge ${change}`}>{BADGE[change]}</span>}
                      </div>
                      <p className="gd-row-text">{g.instruction}</p>
                      {g.itemType === 'template' && g.templateText && <p className="gd-row-tpl">{g.templateText}</p>}
                    </div>
                    {editable && (
                      <div className="gd-row-actions">
                        <IconButton icon={ArrowUp} label={`Đưa “${g.title}” lên`} className="btn btn-g btn-s" disabled={disabled || i === 0} onClick={() => onMove?.(g.id, 'up')} />
                        <IconButton icon={ArrowDown} label={`Đưa “${g.title}” xuống`} className="btn btn-g btn-s" disabled={disabled || i === rows.length - 1} onClick={() => onMove?.(g.id, 'down')} />
                        <button type="button" className="btn btn-s" disabled={disabled} onClick={() => onEdit?.(g.id)}>Sửa</button>
                        <IconButton icon={Trash2} label={`Xóa “${g.title}” khỏi bản nháp`} className="btn btn-g btn-s" disabled={disabled} onClick={() => onRemove?.(g)} />
                      </div>
                    )}
                  </li>
                );
              })}
              {dropped.map(g => (
                <li key={`gone-${g.id}`} className="gd-row removed">
                  <div className="gd-row-main">
                    <div className="gd-row-title"><b>{g.title}</b><span className="gd-badge removed">Bị xóa</span></div>
                    <p className="gd-row-text">{g.instruction}</p>
                  </div>
                  {editable && (
                    <div className="gd-row-actions">
                      <button type="button" className="btn btn-s" disabled={disabled} onClick={() => onRestore?.(g)}><Undo2 className="ic" />Khôi phục</button>
                    </div>
                  )}
                </li>
              ))}
              {rows.length === 0 && dropped.length === 0 && <li className="gd-empty">Chưa có hướng dẫn nào trong nhóm này.</li>}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
