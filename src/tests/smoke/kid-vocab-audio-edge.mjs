// Run from src with node tests/smoke/kid-vocab-audio-edge.mjs. No real stories or network.
import assert from 'node:assert/strict';
import { build } from 'vite';
import { chromium } from 'playwright';

const root = process.cwd().replaceAll('\\', '/');
const entry = root + '/kid-vocab-audio-demo.tsx';
const auth = root + '/kid-vocab-audio-auth.ts';
const demo = `
  import {createRoot} from 'react-dom/client';
  import KidVocabWord from '@/app/features/kid/KidVocabWord';
  const authed = '/api/v1/child/manual-stories/1/assets/2';
  window.played = []; window.ensureCalls = 0; window.fetches = 0;
  window.Audio = class { constructor(src){this.src=src;} play(){window.played.push(this.src);return Promise.resolve();} pause(){} };
  const word = (id, text, props) => <KidVocabWord id={id} definition={null} busy={false} disabled={false}
    onLookup={()=>{}} onSave={()=>{}} {...props}>{text}</KidVocabWord>;
  createRoot(document.querySelector('main')).render(<div style={{padding:40}}>
    {word(1,'chậm',{onEnsureAudio:()=>{window.ensureCalls++;return new Promise(r=>{window.resolveAudio=()=>r('https://cdn.test/slow.mp3');});}})}
    <p/>{word(2,'lỗi',{initialAudioUrl:authed,onEnsureAudio:async()=>{window.ensureCalls++;return authed;}})}
  </div>);
`;
const fixture = `
  export const authService = { authenticatedFetch: async () => {
    window.fetches++;
    return window.online ? new Response(new Blob(['x'])) : new Response(null,{status:503});
  } };
`;
const [{output}] = await build({
  configFile:false, envFile:false, logLevel:'silent',
  resolve:{alias:{'@':root}},
  plugins:[{
    name:'fixture', enforce:'pre',
    resolveId(id) {
      if (id.endsWith('kid-vocab-audio-demo.tsx')) return entry;
      if (id.endsWith('/services/authService')) return auth;
    },
    load(id) {
      if (id.endsWith('kid-vocab-audio-demo.tsx')) return demo;
      if (id.endsWith('kid-vocab-audio-auth.ts')) return fixture;
    },
  }],
  build:{lib:{entry,name:'Demo',formats:['iife']},write:false},
  define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},
});
const browser = await chromium.launch({channel:'msedge',headless:true});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror', e => console.error(e.message));
  await page.route('http://kid.test/', r=>r.fulfill({contentType:'text/html',body:'<main></main>'}));
  await page.goto('http://kid.test/');
  await page.addScriptTag({content:output.find(o=>o.type==='chunk').code});
  const listen = page.getByRole('button',{name:'Nghe phát âm từ này'});
  const played = () => page.evaluate(()=>window.played);

  // Đóng ô khi giọng chưa tạo xong: giọng về sau không được phát.
  await page.getByRole('button',{name:'chậm'}).hover();
  await listen.click();
  await page.keyboard.press('Escape');
  await listen.waitFor({state:'detached'});
  await page.evaluate(()=>window.resolveAudio());
  await page.waitForTimeout(200);
  assert.deepEqual(await played(),[]);

  // Tải giọng lỗi: nút không kẹt, báo lỗi; có mạng lại thì bấm Nghe phát được.
  await page.getByRole('button',{name:'lỗi'}).hover();
  await page.waitForTimeout(200);
  await listen.click();
  await page.getByText('Chưa phát được âm thanh.').waitFor();
  assert(await listen.isEnabled());
  await page.evaluate(()=>{window.online=true;});
  await listen.click();
  await page.waitForFunction(()=>window.played.length===1);
  assert.match((await played())[0],/^blob:/);
  console.log('Kid vocabulary audio smoke passed');
} finally { await browser.close(); }
