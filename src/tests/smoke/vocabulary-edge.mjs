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
    return <VocabularyPanel items={r.bundle.vocabulary.items} story={r.bundle.story}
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
    getStoryReview:()=>ok({content:'Bầu trời trong veo và xanh biếc. Gió thổi trong veo.'}),
    getVocabularyReview:()=>ok(), getQuizReview:()=>ok(), getListeningReview:()=>ok(),
    validateReview:()=>ok(),
    getVocabularySuggestions:(id, term)=>Promise.resolve({success:true,data:{dictionaryAvailable:true,dictionary:['Nghĩa của '+term+'.'],dictionaryUrl:'https://vi.wiktionary.org/wiki/x',stories:[{definition:'Nghĩa cũ của '+term+'.',storyTitle:'Truyện trước'}]}}),
    updateVocabularyReview:(id, body)=>{
      if (window.fail) return {success:false,message:'Lưu thất bại'};
      window.writes.push({id,...body});
      items = body.items.map((v,i)=>({id:40+i,...v,...(v.term==='trong veo'&&!v.reviewed?{sourceQuote:'Bầu trời trong veo và xanh lơ.',needsReview:true}:{needsReview:false}),reviewed:undefined}));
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
  define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},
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
    const meaning = page.getByLabel('Giải nghĩa');
    const context = page.getByLabel('Ngữ cảnh trong truyện');
    // Truyện nằm cạnh form: bấm đúp lấy một tiếng, bôi đen lấy cụm từ, chạm vào đoạn chỉ đổi ngữ cảnh.
    const at = text => page.evaluate(wanted => {
      const p = document.querySelector('.quiz-source p[data-start]');
      const from = p.textContent.indexOf(wanted);
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let seen = 0, node; (node = walker.nextNode()); seen += node.length) {
        if (from >= seen && from < seen + node.length) range.setStart(node, from - seen);
        const end = from + wanted.length;
        if (end > seen && end <= seen + node.length) range.setEnd(node, end - seen);
      }
      const box = range.getBoundingClientRect();
      return { left: box.left, right: box.right, x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }, text);
    await button('Thêm từ').click();
    const gio = await at('Gió');
    await page.mouse.dblclick(gio.x, gio.y);
    assert.equal(await term.inputValue(),'Gió');
    assert.equal(await context.inputValue(),'Gió thổi trong veo.');
    const sky2 = await at('xanh biếc');
    await page.mouse.move(sky2.left + 1, sky2.y);
    await page.mouse.down();
    await page.mouse.move(sky2.right - 1, sky2.y, {steps:5});
    await page.mouse.up();
    assert.equal(await term.inputValue(),'xanh biếc');
    await button('Nghĩa của xanh biếc.').click();
    assert.equal(await meaning.inputValue(),'Nghĩa của xanh biếc.');
    assert.equal(await context.inputValue(),'Bầu trời trong veo và xanh biếc.');
    await term.fill('Gió');
    await page.mouse.click(gio.x, gio.y);
    assert.equal(await term.inputValue(),'Gió');
    assert.equal(await context.inputValue(),'Gió thổi trong veo.');
    await button('Hủy').click();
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
    // Câu cũ không còn trong truyện: điền sẵn câu hiện tại, lưu được ngay; câu không có trong truyện thì không cho lưu.
    await button('Sửa từ trong veo').click();
    assert.equal(await context.inputValue(),'Bầu trời trong veo và xanh biếc.');
    assert(await button('Lưu').isEnabled());
    await context.fill('Dòng suối trong veo.');
    assert(await button('Lưu').isDisabled());
    await context.fill('Gió thổi trong veo.');
    await button('Lưu').click();
    await page.getByText('Cần xem lại').waitFor({state:'detached'});
    await button('Sửa từ trong veo').click();
    assert.equal(await context.inputValue(),'Gió thổi trong veo.');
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
    assert.equal(writes.length,5);
    assert(writes.every(w=>w.id===7 && w.versionId===12));
    assert.deepEqual(writes[2].items[0],{id:40,term:'trong veo',definition:'Trong sáng',sourceQuote:'Gió thổi trong veo.',reviewed:true});
    const sky = 'Bầu trời trong veo và xanh biếc.';
    assert.deepEqual(writes[3].items[0],{id:40,term:'Bầu trời',definition:'Khoảng không trên cao',sourceQuote:sky});
    assert.deepEqual(writes[4].items.map(v=>[v.id,v.term,v.sourceQuote]),[[41,'xanh biếc',sky]]);
    console.log(actor,'OK');
    await page.close();
  }
} finally { await browser.close(); }
