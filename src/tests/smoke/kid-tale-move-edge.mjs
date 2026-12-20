// Chạy trong thư mục src: node tests/smoke/kid-tale-move-edge.mjs
// Kiểm tra trên Edge thật: đặt ếch Tale không đổi micro, Esc chỉ huỷ di chuyển, mất WebGL thì hiện lại hình SVG.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { build } from 'vite';

const root = process.cwd().replaceAll('\\', '/');
const entry = `${root}/kid-tale-move-demo.tsx`;
const demo = `import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import KidTale from '@/app/features/kid/KidTale';
window.toggles = 0; window.readerEsc = 0; window.otherClicks = 0;
// Màn đọc cũng nghe Esc trên window để thoát chế độ tranh to, và đăng ký trước ếch.
window.addEventListener('keydown', e => { if (e.key === 'Escape') window.readerEsc++; });
function Demo() {
  const [on, setOn] = useState(true);
  return <div style={{ padding: 200 }}>
    <button style={{ position: 'fixed', right: 0, bottom: 0, width: 60, height: 60 }} onClick={() => window.otherClicks++}>Trang sau</button>
    <KidTale status={{ state: 'ready', text: 'xin chào' }} on={on} canToggle onToggle={() => { window.toggles++; setOn(v => !v); }} />
  </div>;
}
createRoot(document.querySelector('main')).render(<Demo />);`;
const bundle = await build({
  configFile: false, envFile: false, logLevel: 'silent', resolve: { alias: { '@': root } },
  plugins: [{
    name: 'demo', enforce: 'pre',
    resolveId: id => id.endsWith('kid-tale-move-demo.tsx') ? entry : undefined,
    load: id => id.endsWith('kid-tale-move-demo.tsx') ? demo : undefined,
  }],
  build: { lib: { entry, name: 'Demo', formats: ['iife'] }, write: false },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
});
const code = bundle[0].output.find(file => file.type === 'chunk').code;
const css = fs.readFileSync('app/styles/features/kid/child-reading.css', 'utf8');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const failed = [];
async function check(name, run) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.setDefaultTimeout(5000);
  try {
    await page.route('http://kid.test/', route => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
    await page.goto('http://kid.test/');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: code });
    await run(page);
    console.log(`PASS ${name}`);
  } catch (error) {
    failed.push(name);
    console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
}
const seen = page => page.evaluate(() => ({
  toggles: window.toggles, readerEsc: window.readerEsc, otherClicks: window.otherClicks, pos: localStorage.getItem('kid-tale-pos'),
}));
const carry = async page => {
  await page.locator('.kid-tale-face').hover();
  await page.getByRole('button', { name: 'Di chuyển Tale' }).click();
};
const press = async page => {
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(50);
};

try {
  await check('đặt ếch không đổi micro, bấm ếch sau đó vẫn đổi', async page => {
    await carry(page);
    await page.mouse.move(700, 500, { steps: 8 });
    await press(page);
    const dropped = await seen(page);
    assert.ok(dropped.pos);
    assert.equal(dropped.toggles, 0);
    await press(page);
    assert.equal((await seen(page)).toggles, 1);
  });
  await check('đặt ếch sát góc không bấm nhầm nút bên dưới', async page => {
    await carry(page);
    await page.mouse.move(1197, 797, { steps: 8 });
    await press(page);
    const { toggles, otherClicks } = await seen(page);
    assert.deepEqual({ toggles, otherClicks }, { toggles: 0, otherClicks: 0 });
  });
  await check('kéo thả trực tiếp không đổi micro', async page => {
    const box = await page.locator('.kid-tale-face').boundingBox();
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(500, 400, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(50);
    const dropped = await seen(page);
    assert.ok(dropped.pos);
    assert.equal(dropped.toggles, 0);
  });
  await check('Esc chỉ huỷ di chuyển, lần Esc sau mới tới màn đọc', async page => {
    await carry(page);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.kid-tale').getAttribute('data-moving'), 'false');
    assert.equal((await seen(page)).readerEsc, 0);
    const box = await page.locator('.kid-tale-face').boundingBox();
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(500, 400, { steps: 8 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    assert.equal((await seen(page)).readerEsc, 0);
    await page.keyboard.press('Escape');
    assert.equal((await seen(page)).readerEsc, 1);
  });
  await check('Esc giữa lúc kéo rồi nhả chuột trên ếch không đổi micro', async page => {
    const box = await page.locator('.kid-tale-face').boundingBox();
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 62, box.y + 50, { steps: 4 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(50);
    await page.mouse.up();
    await page.waitForTimeout(50);
    assert.equal((await seen(page)).toggles, 0);
  });
  await check('mất WebGL thì hiện SVG, có lại thì về 3D', async page => {
    const canvas = page.locator('.kid-tale-canvas');
    await page.locator('.kid-tale-canvas.is-ready').waitFor({ state: 'attached' });
    await canvas.evaluate(el => { window.lose = el.getContext('webgl2').getExtension('WEBGL_lose_context'); window.lose.loseContext(); });
    await page.locator('.kid-tale-canvas:not(.is-ready)').waitFor({ state: 'attached', timeout: 2000 });
    await page.evaluate(() => window.lose.restoreContext());
    await page.locator('.kid-tale-canvas.is-ready').waitFor({ state: 'attached', timeout: 2000 });
  });
} finally {
  await browser.close();
}
if (failed.length) process.exitCode = 1;
