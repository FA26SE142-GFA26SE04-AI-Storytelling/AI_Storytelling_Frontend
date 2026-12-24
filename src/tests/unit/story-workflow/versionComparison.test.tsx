import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type * as B from '@/app/types/backendContracts';
import VersionComparison, { comparisonTitle } from '@/app/features/staff/VersionComparison';
import { sentenceRows, wordDiff } from '@/app/features/review/versionDiff';

describe('Lịch sử bản truyện',()=>{
  it('nhận diện câu được chuyển vị trí mà không gạch xóa hai lần',()=>{
    const rows=sentenceRows([{type:'removed',before:'A.'},{type:'unchanged',before:'B.',after:'B.'},{type:'added',after:'A.'}]);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({type:'moved',from:1,to:2});
  });
  it.each([
    ['Bé rất vui.', 'Bé hơi lo.'],
    ['Gấu Trúc Mẹ', 'Gấu Trúc Mẹ'],
    ['Nhà.\nMẹ!', 'Nhà.  Mẹ ơi!'],
    ['', 'Mở đầu'], ['Kết thúc', ''],
    ['A '.repeat(800), 'B '.repeat(800)],
  ])('giữ được nguyên văn cả hai phía %#',(before,after)=>{
    const parts=wordDiff(before,after);
    expect(parts.filter(p=>p.kind!=='add').map(p=>p.text).join('')).toBe(before);
    expect(parts.filter(p=>p.kind!=='remove').map(p=>p.text).join('')).toBe(after);
  });
  it('chỉ tô từ đổi và ẩn câu không đổi',()=>{
    const metrics={wordCount:5,sentenceCount:2,averageSentenceLength:2.5,readabilityFkgl:null,readabilityFre:null};
    const html=renderToStaticMarkup(<VersionComparison data={{
      against:'saved',baseVersionId:1,baseVersionNo:1,currentVersionId:3,currentVersionNo:3,
      isIdentical:false,findingMarks:[],baseMetrics:metrics,currentMetrics:metrics,changedFields:['lesson'],
      fieldChanges:[{type:'lesson',before:'Chào hỏi',after:'Dũng cảm'}],
      textDiff:[{type:'unchanged',before:'Bé chào mẹ.',after:'Bé chào mẹ.'},
        {type:'modified',before:'Bé vui.',after:'Bé buồn.'}],
      sceneChanges:[],artifactChanges:[{kind:'listening',key:'WhoSaidIt@1165',change:'modified',before:'Cam',after:'Quýt'}],
    }}/>);
    expect(html).not.toContain('Bé chào mẹ.');
    expect(html).not.toContain('unchanged');
    expect(html).toContain('Bé <del>vui</del><ins>buồn</ins>.');
    expect(html).toContain('Tương tác nghe');
    expect(html).toContain('Ai đã nói câu này');
    expect(html).not.toContain('WhoSaidIt');
    expect(html).not.toContain('@1165');
    expect(html).toContain('Quýt');
    expect(html).toContain('Dũng');
  });
});

describe('Bố cục tối giản',()=>{
  const metrics:B.PublicVersionMetricsDto={wordCount:1520,sentenceCount:81,averageSentenceLength:18.77,readabilityFkgl:5.5,readabilityFre:39.12,safetyScore:100};
  const same:B.PublicVersionComparisonDto={
    against:'saved',baseVersionId:1,baseVersionNo:1,currentVersionId:2,currentVersionNo:2,isIdentical:false,findingMarks:[],
    baseMetrics:metrics,currentMetrics:metrics,changedFields:[],fieldChanges:[],textDiff:[{type:'unchanged',before:'Bé chào mẹ.',after:'Bé chào mẹ.'}],
    sceneChanges:[],artifactChanges:[],
  };
  const edited:B.PublicVersionComparisonDto={...same,currentMetrics:{...metrics,wordCount:1498},textDiff:[{type:'modified',before:'Bé vui.',after:'Bé buồn.'}]};
  const html=(data:B.PublicVersionComparisonDto,showTitle?:boolean)=>renderToStaticMarkup(<VersionComparison data={data} showTitle={showTitle}/>);

  it('gom chỉ số không đổi vào một dòng, không lặp giá trị cũ và mới',()=>{
    expect(html(same)).toContain('Chỉ số không đổi: 1520 từ · 81 câu · dễ đọc 39.12 · an toàn 100');
    expect(html(same)).not.toContain('→');
  });
  it('chỉ chỉ số đổi mới ghi cũ → mới',()=>{
    expect(html(edited)).toContain('<b>1520 → 1498 từ</b>');
    expect(html(edited)).toContain('81 câu · dễ đọc 39.12 · an toàn 100');
    expect(html(edited)).not.toContain('Chỉ số không đổi');
  });
  it('bỏ qua chỉ số chưa có ở cả hai bản',()=>{
    const none={...metrics,readabilityFre:null,safetyScore:null};
    const out=html({...same,baseMetrics:none,currentMetrics:none});
    expect(out).toContain('1520 từ · 81 câu');
    expect(out).not.toContain('dễ đọc');
    expect(out).not.toContain('an toàn');
  });
  it('chỉ hiện nút xem và chú thích màu khi có chỗ để so',()=>{
    for(const text of ['Xem song song','Hiện cả câu không đổi','Chữ bỏ đi'])expect(html(same)).not.toContain(text);
    for(const text of ['Xem song song','Hiện cả câu không đổi','Chữ bỏ đi','1 câu thay đổi'])expect(html(edited)).toContain(text);
    const lesson=html({...same,changedFields:['lesson'],fieldChanges:[{type:'lesson',before:'Cũ',after:'Mới'}]});
    expect(lesson).toContain('Xem song song');
    expect(lesson).not.toContain('Hiện cả câu không đổi');
  });
  it('câu bị bỏ hoặc thêm ghi đúng số câu, không ghi Câu 0',()=>{
    const removed=html({...same,textDiff:[{type:'unchanged',before:'A.',after:'A.'},{type:'removed',before:'B.'}]});
    expect(removed).toContain('Đã bỏ · Câu 2');
    const added=html({...same,textDiff:[{type:'unchanged',before:'A.',after:'A.'},{type:'added',after:'C.'}]});
    expect(added).toContain('Thêm mới · Câu 2');
    expect(removed+added).not.toContain('Câu 0');
  });
  it('ghi thay đổi theo cảnh thành câu ngắn',()=>{
    const out=html({...same,sceneChanges:[{sceneIndex:17,change:'modified',textChanged:false,imageChanged:true,audioChanged:false},
      {sceneIndex:2,change:'removed',textChanged:true,imageChanged:true,audioChanged:true}]});
    expect(out).toContain('Cảnh 18 đổi tranh');
    expect(out).toContain('Cảnh 3 đã bỏ');
  });
  it('hộp thoại đã có tiêu đề thì không lặp lại bên trong',()=>{
    expect(comparisonTitle(same)).toBe('Bản 2 so với bản 1');
    expect(comparisonTitle({...same,against:'public'})).toBe('Bản 2 so với bản công khai (bản 1)');
    expect(comparisonTitle({...same,currentVersionNo:1})).toBe('Bản 1: sau khi sửa so với trước khi sửa');
    expect(html(same)).toContain('Bản 2 so với bản 1');
    expect(html(same,false)).not.toContain('Bản 2 so với bản 1');
  });
});
