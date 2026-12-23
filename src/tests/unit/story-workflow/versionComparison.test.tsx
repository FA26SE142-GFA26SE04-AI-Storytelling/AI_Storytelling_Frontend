import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import VersionComparison from '@/app/features/staff/VersionComparison';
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
