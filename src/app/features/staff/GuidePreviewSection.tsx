'use client';
import { ChevronLeft, ChevronRight, CircleCheck, Eye } from 'lucide-react';
import IconButton from '@/app/components/IconButton';
import Select from '@/app/components/Select';
import type { GuideDraftPreview } from '@/app/types/authoringGuideManagement';
import type { AuthoringGuide } from '@/app/types/backendContracts';
import { GUIDE_GROUPS, GUIDE_PURPOSES } from './GuideItemEditor';

const PURPOSE_OPTIONS = [{ value: '', label: 'Mọi mục đích' }, ...Object.entries(GUIDE_PURPOSES).map(([value, label]) => ({ value, label }))];
const GROUP_OPTIONS = [{ value: '', label: 'Mọi nhóm' }, ...Object.entries(GUIDE_GROUPS).map(([value, label]) => ({ value, label }))];

/**
 * Khối Xem thử bản nháp hướng dẫn sáng tác (tài liệu 10): tách riêng, giữ biến nhập khi lỗi và không tự phát hành.
 * Hai việc tách rõ: xem danh sách như phụ huynh sẽ thấy, và điền thử một mẫu; phát hành nằm ở chân khối.
 */
export default function GuidePreviewSection({
  purpose,
  group,
  previewPage,
  selectedGuide,
  guides = [],
  values,
  preview,
  previewValid,
  dirty,
  disabled,
  publishDisabled = false,
  onPurposeChange,
  onGroupChange,
  onPreviewPageChange,
  onSelectGuide,
  onValueChange,
  onRunPreview,
  onPublish,
}: {
  purpose: string;
  group: string;
  previewPage: number;
  /** Mục đang được điền thử. */
  selectedGuide?: AuthoringGuide;
  /** Các mục của bản nháp để chọn điền thử (chỉ mẫu điền có biến mới cần điền). */
  guides?: AuthoringGuide[];
  values: Record<string, string>;
  preview: GuideDraftPreview | null;
  previewValid: boolean;
  dirty: boolean;
  disabled: boolean;
  /** Tài khoản chỉ được xem: khoá riêng nút phát hành. */
  publishDisabled?: boolean;
  onPurposeChange: (value: string) => void;
  onGroupChange: (value: string) => void;
  onPreviewPageChange: (page: number) => void;
  onSelectGuide?: (id: string) => void;
  onValueChange: (key: string, value: string) => void;
  onRunPreview: (render?: boolean, page?: number) => void;
  onPublish: () => void;
}) {
  const list = preview?.page;
  const totalPages = list ? Math.max(1, Math.ceil(list.totalCount / Math.max(1, list.pageSize))) : 1;
  const goPage = (p: number) => { onPreviewPageChange(p); onRunPreview(false, p); };
  const guideOptions = guides.filter(g => g.itemType === 'template' && (!group || g.supportGroup === group) && (!purpose || g.purposes.includes(purpose))).map(g => ({ value: g.id, label: `${GUIDE_GROUPS[g.supportGroup as keyof typeof GUIDE_GROUPS] ?? g.supportGroup}: ${g.title}` }));
  return (
    <section className="st-card gd-prev" aria-label="Xem thử bản nháp">
      <h3>Xem thử trước khi phát hành</h3>
      <p className="sub">
        Xem thử thành công không tự động phát hành bộ hướng dẫn. Bạn cần xem thử ít nhất một lần sau lần sửa cuối thì nút Phát hành mới mở.
      </p>
      {dirty && (
        <p className="notice warn" role="status" data-inline-notice>
          Bạn có chỉnh sửa đang mở chưa lưu; hãy lưu hoặc đóng form sửa xong trước khi xem thử.
        </p>
      )}
      <fieldset disabled={disabled || dirty} className="gd-prev-fs">
        <div className="gd-prev-block">
          <h4>1. Xem danh sách như phụ huynh</h4>
          <div className="gd-prev-filters">
            <label className="field">Mục đích<Select<string> ariaLabel="Lọc mục đích" value={purpose} options={PURPOSE_OPTIONS} onChange={onPurposeChange} /></label>
            <label className="field">Nhóm<Select<string> ariaLabel="Lọc nhóm" value={group} options={GROUP_OPTIONS} onChange={onGroupChange} /></label>
            <button type="button" className="btn btn-s gd-prev-go" onClick={() => onRunPreview(false, 1)}><Eye className="ic" />Xem danh sách</button>
          </div>
          {previewValid && list && (
            <div className="gd-prev-result">
              {list.items.length === 0 && <p className="sub">Không có hướng dẫn nào khớp bộ lọc.</p>}
              {list.items.map(g => (
                <article key={g.id} className="st-quote">
                  <h4>{g.title}</h4>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{g.instruction}</p>
                  {g.example && <p className="sub" style={{ whiteSpace: 'pre-wrap' }}>{g.example}</p>}
                </article>
              ))}
              {totalPages > 1 && (
                <div className="gd-prev-pager">
                  <IconButton icon={ChevronLeft} label="Trang trước" className="btn btn-g btn-s" disabled={previewPage <= 1} onClick={() => goPage(previewPage - 1)} />
                  <span className="sub">Trang {previewPage}/{totalPages} · {list.totalCount} mục</span>
                  <IconButton icon={ChevronRight} label="Trang sau" className="btn btn-g btn-s" disabled={previewPage >= totalPages} onClick={() => goPage(previewPage + 1)} />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="gd-prev-block">
          <h4>2. Điền thử một mẫu</h4>
          <p className="sub">Danh sách mẫu bên dưới theo bộ lọc ở phần 1.</p>
          {onSelectGuide && guideOptions.length > 0 && (
            <label className="field">Chọn mẫu<Select<string> ariaLabel="Chọn mẫu để điền thử" value={selectedGuide?.id ?? ''} options={guideOptions} placeholder="Chọn một mẫu điền trong bản nháp" onChange={onSelectGuide} /></label>
          )}
          {selectedGuide ? (
            <>
              <p><b>{selectedGuide.title}</b></p>
              {selectedGuide.placeholderDefinitions.length === 0 ? (
                <p className="sub">Hướng dẫn này không có biến placeholder cần điền.</p>
              ) : (
                selectedGuide.placeholderDefinitions.map(p => (
                  <label className="field" key={p.key}>
                    <span>{p.label ?? p.key}</span>
                    <input className="inp" placeholder={p.hint ?? undefined} value={values[p.key] ?? ''} onChange={e => onValueChange(p.key, e.target.value)} />
                  </label>
                ))
              )}
              <div>
                <button type="button" className="btn btn-s" onClick={() => onRunPreview(true)} title="Ghép các giá trị vừa điền vào câu mẫu">
                  Ghép thử câu mẫu
                </button>
              </div>
            </>
          ) : (
            <p className="sub">Chọn một mẫu điền ở trên (danh sách theo bộ lọc Mục đích và Nhóm của phần 1) để điền biến thử và xem câu hoàn chỉnh. Câu hỏi gợi ý không có biến nên không cần điền thử.</p>
          )}
          {previewValid && preview?.render && (
            <div className="st-quote">
              <small>Kết quả dựng xem thử</small>
              <p style={{ whiteSpace: 'pre-wrap' }}>{preview.render.text}</p>
            </div>
          )}
        </div>
      </fieldset>

      <div className="gd-prev-foot">
        <p className={`gd-prev-state${previewValid ? ' ok' : ''}`}>
          {previewValid ? <><CircleCheck className="ic" />Đã xem thử, sẵn sàng phát hành.</> : 'Chưa xem thử sau lần sửa cuối.'}
        </p>
        <button type="button" className="btn btn-ok" disabled={disabled || publishDisabled || dirty || !previewValid} onClick={onPublish}>
          Phát hành bộ nháp
        </button>
      </div>
    </section>
  );
}
