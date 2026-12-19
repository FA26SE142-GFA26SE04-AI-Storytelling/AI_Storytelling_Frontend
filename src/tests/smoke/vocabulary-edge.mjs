// Run from src with node tests/smoke/vocabulary-edge.mjs. No real stories or network.
import assert from 'node:assert/strict';
import { build } from 'vite';
import { chromium } from 'playwright';

const root = process.cwd().replaceAll('\\', '/');
const entry = root + '/vocabulary-demo.tsx';
const service = root + '/vocabulary-api.ts';
const demo = `
  import {createRoot} from 'react-dom/client';
  import {useStoryReview} from '@/app/features/story-workflow/useStoryReview';
  import VocabularyPanel from '@/app/features/review/VocabularyPanel';
  function Demo() {
    const r = useStoryReview(7, window.actor);
    if (!r.bundle) return null;
    return <VocabularyPanel items={r.bundle.vocabulary.items} content={r.bundle.story.content}
      disabled={r.busy} busy={r.busy} error={r.error} save={r.saveVocabulary} regenerate={()=>{}} />;
  }
  createRoot(document.querySelector('main')).render(<Demo/>);
`;
const fixture = `
  let items = [];
  const ok = (extra={}) => ({success:true,data:{storyId:7,versionId:12,items,...extra}});
  window.writes = [];
  export const aiStoryCreationService = {
    getReviewPackage:()=>ok({storyVersionId:12,canEdit:true}),
    getStoryReview:()=>ok({content:'Bầu trời trong veo và xanh biếc.'}),
    getVocabularyReview:()=>ok(), getQuizReview:()=>ok(), getListeningReview:()=>ok(),
    validateReview:()=>ok(),
    updateVocabularyReview:(id, body)=>{
      if (window.fail) return {success:false,message:'Lưu thất bại'};
      window.writes.push({id,...body});
      items = body.items.map((v,i)=>({id:40+i,...v,...(v.term==='trong veo'?{sourceQuote:'trong veo'}:{})}));
      return ok();
    }
  };
`;
const [{output}] = await build({
  configFile:false, envFile:false, logLevel:'silent',
  resolve:{alias:{'@':root}},
  plugins:[{
    name:'fixture', enforce:'pre',
    resolveId(id) {
      if (id.endsWith('vocabulary-demo.tsx')) return entry;
      if (id.endsWith('/services/aiStoryCreationService')) return service;
    },
    load(id) {
      if (id.endsWith('vocabulary-demo.tsx')) return demo;
      if (id.endsWith('vocabulary-api.ts')) return fixture;
    },
  }],
  build:{lib:{entry,name:'Demo',formats:['iife']},write:false},
  define:{'process.env.NODE_ENV':'"production"'},
});
const browser = await chromium.launch({channel:'msedge',headless:true});
try {
  for (const actor of ['parent','creator']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    page.on('pageerror', e => console.error(e.message));
    await page.setContent('<main></main>');
    await page.evaluate(role => { window.actor = role; }, actor);
    await page.addScriptTag({content:output.find(o=>o.type==='chunk').code});
    const button = name => page.getByRole('button',{name,exact:true});
    const term = page.locator('input');
    const meaning = page.locator('textarea');
    await button('Thêm từ').click();
    await term.fill('mưa');
    await meaning.fill('Trong sáng');
    assert(await button('Lưu').isDisabled());
    await term.fill('  trong veo ');
    await button('Lưu').click();
    await button('Thêm từ').click();
    await term.fill('TRONG VEO');
    await meaning.fill('Xanh đậm');
    assert(await button('Lưu').isDisabled());
    await term.fill('xanh biếc');
    await button('Lưu').click();
    await button('Sửa từ trong veo').click();
    assert(await button('Lưu').isDisabled());
    await term.fill('Bầu trời');
    await meaning.fill('Khoảng không trên cao');
    await page.evaluate(()=>{window.fail=true;});
    await button('Lưu').click();
    await page.getByText('Lưu thất bại').waitFor();
    assert.equal(await meaning.inputValue(),'Khoảng không trên cao');
    await page.evaluate(()=>{window.fail=false;});
    await button('Lưu').click();
    await page.getByText('Khoảng không trên cao').waitFor();
    page.once('dialog', d=>d.dismiss());
    await button('Xóa từ Bầu trời').click();
    page.once('dialog', d=>d.accept());
    await button('Xóa từ Bầu trời').click();
    await button('Xóa từ Bầu trời').waitFor({state:'detached'});
    const writes = await page.evaluate(()=>window.writes);
    assert.equal(writes.length,4);
    assert(writes.every(w=>w.id===7 && w.versionId===12));
    assert.deepEqual(writes[2].items[0],{id:40,term:'Bầu trời',definition:'Khoảng không trên cao'});
    assert.deepEqual(writes[3].items,[{id:41,term:'xanh biếc',definition:'Xanh đậm'}]);
    console.log(actor,'OK');
    await page.close();
  }
} finally { await browser.close(); }
