import { useMemo, useRef, useState, type ReactNode } from 'react';
import { sentenceRows, wordDiff } from '@/app/features/review/versionDiff';
import '@/app/styles/features/version-history.css';
import { LISTENING_TYPE_LABEL } from '@/app/features/learning/listeningLabels';
import type * as B from '@/app/types/backendContracts';
import FindingMarksSection, { MarkTags, marksForArtifact, marksForQuote, marksForScene } from './FindingMarksSection';
import type { MarkViewer } from './FindingMarkChip';

const CHANGE: Record<string, string> = { added: 'Thêm mới', removed: 'Đã bỏ', modified: 'Đã sửa' };
const KIND: Record<string, string> = { listening: 'Tương tác nghe', quiz: 'Câu đố', vocabulary: 'Từ vựng' };
const FIELD: Record<string, string> = {
  lesson: 'Bài học', lessonMessage: 'Bài học cho bé', title: 'Tiêu đề', description: 'Mô tả truyện', labels: 'Nhãn nội dung', content: 'Nội dung', outlineOpening: 'Dàn ý: mở đầu', outlineDevelopment: 'Dàn ý: diễn biến', outlineEnding: 'Dàn ý: kết thúc',
};

/** Tên học liệu cho người đọc. Khóa tương tác nghe của backend là mã nội bộ `Loại@vị trí`: chỉ hiện tên tiếng Việt của loại. */
const artifactName = (kind: string, key: string) =>
  kind === 'listening' ? LISTENING_TYPE_LABEL[key.split('@')[0]] ?? '' : key;

const text = (value: number | null) => value == null ? '—' : String(value);

/** Chỉ số hai bản trên một dòng: chỉ số có đổi đứng trước dạng cũ → mới, chỉ số không đổi chỉ ghi một giá trị. */
function MetricLine({ base, current }: { base: B.PublicVersionMetricsDto; current: B.PublicVersionMetricsDto }) {
  const items: { before: number | null; after: number | null; show: (value: string) => string; onlyChanged?: boolean }[] = [
    { before: base.wordCount, after: current.wordCount, show: v => `${v} từ` },
    { before: base.sentenceCount, after: current.sentenceCount, show: v => `${v} câu` },
    { before: base.averageSentenceLength, after: current.averageSentenceLength, show: v => `trung bình ${v} từ mỗi câu`, onlyChanged: true },
    { before: base.readabilityFre, after: current.readabilityFre, show: v => `dễ đọc ${v}` },
    { before: base.safetyScore ?? null, after: current.safetyScore ?? null, show: v => `an toàn ${v}` },
  ];
  const changed = items.filter(x => x.before !== x.after);
  const same = items.filter(x => x.before === x.after && x.before != null && !x.onlyChanged).map(x => x.show(text(x.after))).join(' · ');
  return <p className="sub">
    {changed.map((x, i) => <span key={i}>{i > 0 && ' · '}<b>{x.show(`${text(x.before)} → ${text(x.after)}`)}</b></span>)}
    {same && (changed.length ? ` · ${same}` : `Chỉ số không đổi: ${same}`)}
  </p>;
}

/** Tên hai bản đang so sánh; hộp thoại dùng làm tiêu đề để không lặp hai tiêu đề. */
export function comparisonTitle(data: Pick<B.PublicVersionComparisonDto, 'against' | 'baseVersionNo' | 'currentVersionNo'>): string {
  if (data.currentVersionNo === data.baseVersionNo) return `Bản ${data.currentVersionNo}: sau khi sửa so với trước khi sửa`;
  const base = `bản ${data.baseVersionNo}`;
  return `Bản ${data.currentVersionNo} so với ${data.against === 'public' ? `bản công khai (${base})` : base}`;
}

/** Một phần của báo cáo: tên phần bên trái, nội dung bên phải, ngăn nhau bằng đường kẻ mảnh. */
function Section({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return <section className="vh-sec"><h4>{name}{note && <small aria-live="polite">{note}</small>}</h4><div>{children}</div></section>;
}

function sceneChangeText(s: B.SceneChangeDto): string {
  const scene = `Cảnh ${s.sceneIndex + 1}`;
  if (s.change === 'added') return `${scene} thêm mới`;
  if (s.change === 'removed') return `${scene} đã bỏ`;
  return `${scene} đổi ${[s.textChanged && 'chữ', s.imageChanged && 'tranh', s.audioChanged && 'âm thanh'].filter(Boolean).join(', ')}`;
}

function Passage({before,after,split}:{before:string;after:string;split:boolean}) {
  const parts=useMemo(()=>wordDiff(before,after),[before,after]);
  const show=(side:'both'|'left'|'right')=>parts.map(({kind,text},i)=>
    kind==='same' ? text : kind==='remove' ? side==='right'?null:<del key={i}>{text}</del>
    : side==='left'?null:<ins key={i}>{text}</ins>);
  return split ? <div className="vh-pair"><div>{before?show('left'):'—'}</div><div>{after?show('right'):'—'}</div></div>
    : <div className="vh-line">{show('both')}</div>;
}

export default function VersionComparison({ data, viewer = 'moderator', showTitle = true }: { data: B.PublicVersionComparisonDto; viewer?: MarkViewer; showTitle?: boolean }) {
  const marks = data.findingMarks ?? [];
  const [split,setSplit]=useState(false);
  const [showAll,setShowAll]=useState(false);
  const [position,setPosition]=useState(-1);
  const root=useRef<HTMLDivElement>(null);
  const rows=useMemo(()=>sentenceRows(data.textDiff),[data.textDiff]);
  const count=rows.filter(d=>d.type!=='unchanged').length;
  const sameNo=data.currentVersionNo===data.baseVersionNo;
  // Nút xem và chú thích màu chỉ có ích khi có chữ để đặt cạnh nhau.
  const hasText=count>0||data.changedFields.length>0||data.artifactChanges.some(a=>a.before!==a.after);
  const jump=(step:number)=>{
    const rows=root.current?.querySelectorAll<HTMLElement>('[data-change]');
    if(!rows?.length)return;
    const next=position<0?(step>0?0:rows.length-1):(position+step+rows.length)%rows.length;
    setPosition(next);
    rows[next].focus({preventScroll:true});
    rows[next].scrollIntoView({block:'center'});
  };
  return <div className="vh-compare vh-report" ref={root}>
    {showTitle && <h3>{comparisonTitle(data)}</h3>}
    {!data.isIdentical && <MetricLine base={data.baseMetrics} current={data.currentMetrics} />}
    <FindingMarksSection marks={marks} viewer={viewer} />
    {data.isIdentical ? <p>Hai phiên bản giống hệt nhau.</p> : <>
      {hasText && <div className="vh-bar">
        <button type="button" className="btn btn-s" onClick={()=>setSplit(!split)}>{split?'Xem gộp một cột':'Xem song song'}</button>
        {count>0 && <label><input type="checkbox" checked={showAll} onChange={()=>setShowAll(!showAll)} /> Hiện cả câu không đổi</label>}
        {count>1 && <><button type="button" className="btn btn-g" onClick={()=>jump(-1)}>Câu trước</button>
          <button type="button" className="btn btn-g" onClick={()=>jump(1)}>Câu tiếp</button></>}
        <span className="sub vh-legend"><del>Chữ bỏ đi</del> <ins>Chữ thêm vào</ins></span>
      </div>}
      {split && hasText && <div className="vh-pair vh-pair-head"><b>Bản cũ · bản {data.baseVersionNo}</b><b>Bản mới · bản {data.currentVersionNo}</b></div>}
      {data.changedFields.map(name=>{
        const field=data.fieldChanges?.find(x=>x.type===name);
        return <Section key={name} name={FIELD[name]??name}>
          {field ? <Passage before={field.before??''} after={field.after??''} split={split}/> : 'Đã thay đổi'}</Section>;
      })}
      <Section name="Nội dung truyện" note={count ? `${position>=0 ? `${position+1} / ` : ''}${count} câu thay đổi` : undefined}>
        {!count && 'Không có câu thay đổi.'}
        {rows.map((d,i)=>d.type==='unchanged' ? showAll?<p className="vh-same" key={i}>{d.before??d.after}</p>:null :
          <div className="vh-item" key={i} tabIndex={-1} data-change="">
            <p className="sub">{d.type==='moved'?'Đã di chuyển':CHANGE[d.type]??'Thay đổi'} · {
              d.from&&d.to&&d.from!==d.to ? `Câu ${d.from} → câu ${d.to}` : `Câu ${d.to||d.from||'—'}`
            } <MarkTags marks={marks} found={marksForQuote(marks, d.before)} /></p>
            <Passage before={d.before??''} after={d.after??''} split={split}/>
          </div>)}
      </Section>
      {data.currentScenesNotPrepared && <Section name="Theo cảnh"><p role="status">
        {sameNo ? 'Bản đang sửa' : `Bản ${data.currentVersionNo}`} chưa chuẩn bị tranh và giọng đọc nên chưa so sánh theo cảnh được.
        {' '}Tranh và giọng đọc của {sameNo ? 'bản trước' : `bản ${data.baseVersionNo}`} vẫn còn.
        {viewer === 'creator' && ' Bạn hoàn tất bước Tranh và giọng đọc rồi mở lại mục này.'}</p></Section>}
      {!!data.sceneChanges.length && <Section name="Theo cảnh">{data.sceneChanges.map(s=><p key={s.sceneIndex}>
        {sceneChangeText(s)} <MarkTags marks={marks} found={marksForScene(marks, s.sceneIndex)} /></p>)}</Section>}
      {!!data.artifactChanges.length && <Section name="Học liệu">{data.artifactChanges.map((a,i)=>
        <div className="vh-item" key={i}><p className="sub">{KIND[a.kind]??a.kind} · {CHANGE[a.change]??a.change} <MarkTags marks={marks} found={marksForArtifact(marks, a.kind, a.key)} /></p>
          <b>{artifactName(a.kind, a.key)}</b>
          {a.before!==a.after && <Passage before={a.before??''} after={a.after??''} split={split}/>}
        </div>)}</Section>}
    </>}
  </div>;
}
