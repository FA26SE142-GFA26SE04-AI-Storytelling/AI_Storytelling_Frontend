export type Part = { kind: 'same' | 'add' | 'remove'; text: string };

type Sentence = {type:string;before?:string|null;after?:string|null};

// Pair only unique, exact moves. Repeated dialogue is ambiguous.
export function sentenceRows(entries: Sentence[]) {
  const removed=new Map<string,number[]>(), added=new Map<string,number[]>();
  let left=0,right=0;
  const rows=entries.map(entry=>{
    const from=entry.before ? ++left : 0;
    const to=entry.after ? ++right : 0;
    if(entry.before){
      const ids=removed.get(entry.before)??[];
      ids.push(from); removed.set(entry.before,ids);
    }
    if(entry.after){
      const ids=added.get(entry.after)??[];
      ids.push(to); added.set(entry.after,ids);
    }
    return {...entry,from,to};
  });
  const removedText=new Set(rows.filter(row=>row.type==='removed').map(row=>row.before));
  const addedText=new Set(rows.filter(row=>row.type==='added').map(row=>row.after));
  return rows.flatMap(row=>{
    const text=row.before??row.after;
    if(!text || !removedText.has(text) || !addedText.has(text))return [row];
    const a=removed.get(text), b=added.get(text);
    if(a?.length!==1 || b?.length!==1 || a[0]===b[0])return [row];
    return row.type==='removed'?[]:[{...row,type:'moved',before:text,from:a[0]}];
  });
}
const tokens = (text: string) => text.match(/[\p{L}\p{N}\p{M}]+|\s+|[^\s\p{L}\p{N}\p{M}]/gu) ?? [];

// Keep Vietnamese accents, punctuation and whitespace. Bound work on very long passages.
export function wordDiff(before: string, after: string): Part[] {
  if (before === after) return [{kind:'same',text:before}];
  const a = tokens(before), b = tokens(after);
  const out: Part[] = [];
  function push(kind: Part['kind'], text: string) {
    if (!text) return;
    const last = out[out.length-1];
    if (last?.kind === kind) last.text += text;
    else out.push({kind,text});
  }
  let i=0, j=0, m=a.length, n=b.length;
  while(i<m && j<n && a[i]===b[j]) { push('same',a[i++]); j++; }
  while(m>i && n>j && a[m-1]===b[n-1]) { m--; n--; }
  const width = n-j+1;
  if (i===m || j===n || (m-i+1)*width>250000) {
    push('remove',a.slice(i,m).join(''));
    push('add',b.slice(j,n).join(''));
  } else {
    const start=i, offset=j;
    const index=(x:number,y:number)=>(x-start)*width+y-offset;
    const dp=new Uint32Array((m-i+1)*width);
    for(let x=m-1;x>=i;x--) for(let y=n-1;y>=j;y--)
      dp[index(x,y)] = a[x]===b[y] ? 1+dp[index(x+1,y+1)] : Math.max(dp[index(x+1,y)],dp[index(x,y+1)]);
    while(i<m || j<n) {
      if(i<m && j<n && a[i]===b[j]) { push('same',a[i++]); j++; }
      else if(i<m && (j===n || dp[index(i+1,j)]>=dp[index(i,j+1)])) push('remove',a[i++]);
      else push('add',b[j++]);
    }
  }
  push('same',a.slice(m).join(''));
  return out;
}
