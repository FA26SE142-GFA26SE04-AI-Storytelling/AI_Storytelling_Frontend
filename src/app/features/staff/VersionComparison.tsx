import { useMemo, useRef, useState } from 'react';
import { sentenceRows, wordDiff } from '@/app/features/review/versionDiff';
import '@/app/styles/features/version-history.css';
import { LISTENING_TYPE_LABEL } from '@/app/features/learning/listeningLabels';
import type * as B from '@/app/types/backendContracts';
import FindingMarksSection, { MarkTags, marksForArtifact, marksForQuote, marksForScene } from './FindingMarksSection';
import type { MarkViewer } from './FindingMarkChip';

const AGAINST: Record<string, string> = { saved: 'bản đã lưu', previous: 'bản trước', public: 'bản công khai' };
const CHANGE: Record<string, string> = { added: 'Thêm mới', removed: 'Đã bỏ', modified: 'Đã sửa' };
const KIND: Record<string, string> = { listening: 'Tương tác nghe', quiz: 'Câu đố', vocabulary: 'Từ vựng' };
const FIELD: Record<string, string> = {
  lesson: 'Bài học', lessonMessage: 'Lời nhắn cho bé', title: 'Tiêu đề', content: 'Nội dung', outlineOpening: 'Dàn ý: mở đầu', outlineDevelopment: 'Dàn ý: diễn biến', outlineEnding: 'Dàn ý: kết thúc',
};

/** Tên học liệu cho người đọc. Khóa tương tác nghe của backend là mã nội bộ `Loại@vị trí`: chỉ hiện tên tiếng Việt của loại. */
const artifactName = (kind: string, key: string) =>
  kind === 'listening' ? LISTENING_TYPE_LABEL[key.split('@')[0]] ?? '' : key;

/** Một chỉ số của hai phiên bản: giá trị cũ → mới, tô màu khi có đổi. */
function Metric({ label, base, current }: { label: string; base: number | null; current: number | null }) {
  const changed = base !== current;
  return <div className="st-metric"><small>{label}</small><b>{base ?? '—'}<span aria-hidden> → </span><span className={changed ? 'st-metric-new' : ''}>{current ?? '—'}</span></b></div>;
}


function Passage({before,after,split}:{before:string;after:string;split:boolean}) {
  const parts=useMemo(()=>wordDiff(before,after),[before,after]);
  const show=(side:'both'|'left'|'right')=>parts.map(({kind,text},i)=>
    kind==='same' ? text : kind==='remove' ? side==='right'?null:<del key={i}>{text}</del>
    : side==='left'?null:<ins key={i}>{text}</ins>);
  return split ? <div className="vh-pair"><div>{before?show('left'):'—'}</div><div>{after?show('right'):'—'}</div></div>
    : <div className="vh-line">{show('both')}</div>;
}

export default function VersionComparison({ data, viewer = 'moderator' }: { data: B.PublicVersionComparisonDto; viewer?: MarkViewer }) {
  const marks = data.findingMarks ?? [];
  const [split,setSplit]=useState(false);
  const [only,setOnly]=useState(true);
  const [position,setPosition]=useState(-1);
  const root=useRef<HTMLDivElement>(null);
  const rows=useMemo(()=>sentenceRows(data.textDiff),[data.textDiff]);
  const count=rows.filter(d=>d.type!=='unchanged').length;
  const jump=(step:number)=>{
    const rows=root.current?.querySelectorAll<HTMLElement>('[data-change]');
    if(!rows?.length)return;
    const next=position<0?(step>0?0:rows.length-1):(position+step+rows.length)%rows.length;
    setPosition(next);
    rows[next].focus({preventScroll:true});
    rows[next].scrollIntoView({block:'center'});
  };
  return <div className="vh-compare" ref={root}>
    <h3>{data.currentVersionNo === data.baseVersionNo
      ? `Bản ${data.currentVersionNo}: sau khi sửa so với trước khi sửa`
      : `Bản ${data.currentVersionNo} so với ${AGAINST[data.against] ?? 'bản trước'} (bản ${data.baseVersionNo})`}</h3>
    <FindingMarksSection marks={marks} viewer={viewer} />
    {data.isIdentical ? <p>Hai phiên bản giống hệt nhau.</p> : <>
      <div className="vh-metrics">

        <Metric label="Số từ" base={data.baseMetrics.wordCount} current={data.currentMetrics.wordCount} />
        <Metric label="Số câu" base={data.baseMetrics.sentenceCount} current={data.currentMetrics.sentenceCount} />
        <Metric label="Độ dài câu TB" base={data.baseMetrics.averageSentenceLength} current={data.currentMetrics.averageSentenceLength} />
        <Metric label="Độ dễ đọc (FRE)" base={data.baseMetrics.readabilityFre} current={data.currentMetrics.readabilityFre} />

        <Metric label="An toàn" base={data.baseMetrics.safetyScore ?? null} current={data.currentMetrics.safetyScore ?? null} />
      </div>
      <div className="vh-bar">
        <button type="button" className="btn btn-s" onClick={()=>setSplit(!split)}>{split?'Xem trực tiếp':'Xem song song'}</button>
        <label><input type="checkbox" checked={only} onChange={()=>setOnly(!only)} /> Chỉ hiện thay đổi</label>
        {count>0 && <><button type="button" className="btn btn-g" onClick={()=>jump(-1)}>Câu trước</button>
          <span aria-live="polite">{position>=0 ? (position+1)+' / ':''}{count} câu thay đổi</span>
          <button type="button" className="btn btn-g" onClick={()=>jump(1)}>Câu tiếp</button></>}
      </div>
      <p className="sub"><del>− Bỏ ở V{data.baseVersionNo}</del> · <ins>+ Thêm ở V{data.currentVersionNo}</ins></p>
      {split && <div className="vh-pair"><b>Bản cũ · V{data.baseVersionNo}</b><b>Bản mới · V{data.currentVersionNo}</b></div>}
      {data.changedFields.map(name=>{
        const field=data.fieldChanges?.find(x=>x.type===name);
        return <div className="vh-block" key={name}><b>{FIELD[name]??name}</b>
          {field && <Passage before={field.before??''} after={field.after??''} split={split}/>}</div>;
      })}
      <h4>Nội dung truyện</h4>
      {!count && <p className="sub">Không có câu thay đổi.</p>}
      {rows.map((d,i)=>d.type==='unchanged' ? only?null:<p key={i}>{d.before??d.after}</p> :
        <div className="vh-block" key={i} tabIndex={-1} data-change="">
          <b>{d.type==='moved'?'Đã di chuyển':CHANGE[d.type]??'Thay đổi'}</b>
          <small> · {d.from ? 'Câu '+d.from : '—'} → {d.to ? 'Câu '+d.to : '—'}</small>
          <MarkTags marks={marks} found={marksForQuote(marks, d.before)} />
          <Passage before={d.before??''} after={d.after??''} split={split}/>
        </div>)}
      {!!data.sceneChanges.length && <><h4>Thay đổi theo cảnh</h4>{data.sceneChanges.map(s=><p key={s.sceneIndex}>
        Cảnh {s.sceneIndex+1} · {CHANGE[s.change]??s.change} {[s.textChanged&&'chữ',s.imageChanged&&'tranh',s.audioChanged&&'âm thanh'].filter(Boolean).join(', ')} <MarkTags marks={marks} found={marksForScene(marks, s.sceneIndex)} /></p>)}</>}
      {!!data.artifactChanges.length && <><h4>Thay đổi học liệu</h4>{data.artifactChanges.map((a,i)=>
        <div className="vh-block" key={i}><b>{KIND[a.kind]??a.kind} · {CHANGE[a.change]??a.change}</b> {artifactName(a.kind, a.key)} <MarkTags marks={marks} found={marksForArtifact(marks, a.kind, a.key)} />
          {a.before!==a.after && <Passage before={a.before??''} after={a.after??''} split={split}/>}
        </div>)}</>}
    </>}
    <p className="sub">Dấu — chỉ dữ liệu chưa có. Học liệu và media phản ánh dữ liệu còn lưu theo mỗi bản truyện.</p>
  </div>;
}
