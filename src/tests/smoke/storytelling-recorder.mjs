import assert from 'node:assert/strict';
import { realpath, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
const manual = process.argv.includes('--manual');
const outputIndex = process.argv.indexOf('--sample-output');
if (outputIndex >= 0 && (!manual || !process.argv[outputIndex + 1])) {
  throw new Error('--sample-output requires --manual and an existing output directory.');
}
const sampleOutput = outputIndex < 0 ? null : await realpath(process.argv[outputIndex + 1]);
const manualPort = sampleOutput ? 3012 : 3010;
const server = await createServer({
  configFile: false,
  root,
  resolve: { alias: { '@': root.replace(/[\\/]$/, '') } },
  define: {
    'process.env.NEXT_PUBLIC_API_URL': JSON.stringify('http://127.0.0.1:5259/api/v1'),
    'process.env.NEXT_PUBLIC_STORYTELLING_LOCAL_SAVE': JSON.stringify(sampleOutput ? '1' : ''),
  },
  oxc: { jsx: { runtime: 'automatic' } },
  plugins: [{
    name: 'storytelling-playback-fixtures',
    configureServer(server) {
      const waves = {
        '/trial-audio/narration.wav': makeTone(24),
        '/trial-audio/revised.wav': makeTone(24),
        '/trial-audio/invitation.wav': makeTone(0.25),
        '/trial-audio/response.wav': makeTone(0.25),
      };
      if (sampleOutput) server.middlewares.use(saveRecording(sampleOutput, manualPort));
      server.middlewares.use((request, response, next) => {
        const wav = waves[request.url];
        if (!Buffer.isBuffer(wav)) return next();
        response.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length });
        response.end(wav);
      });
    },
  }],
  server: { host: '127.0.0.1', port: manual ? manualPort : 0, strictPort: true },
});

function saveRecording(output, port) {
  return async (request, response, next) => {
    const sample = /^\/storytelling-samples\/(doc-lai|hoi-dom-dom)$/.exec(request.url ?? '')?.[1];
    if (!sample || request.method !== 'POST') return next();
    const end = status => { response.statusCode = status; response.end(); };
    if (request.headers.origin !== `http://127.0.0.1:${port}` || request.headers['content-type'] !== 'audio/wav') return end(403);

    const limit = 200_000;
    const chunks = [];
    let length = 0;
    try {
      for await (const chunk of request) {
        length += chunk.length;
        if (length > limit) return end(413);
        chunks.push(chunk);
      }
      const wav = Buffer.concat(chunks, length);
      if (length <= 44 || wav.toString('ascii', 0, 4) !== 'RIFF' ||
          wav.toString('ascii', 8, 16) !== 'WAVEfmt ' || wav.readUInt32LE(16) !== 16 ||
          wav.readUInt16LE(20) !== 1 || wav.readUInt16LE(22) !== 1 ||
          wav.readUInt32LE(24) !== 12_000 || wav.readUInt16LE(34) !== 16 ||
          wav.toString('ascii', 36, 40) !== 'data' || wav.readUInt32LE(4) !== length - 8 ||
          wav.readUInt32LE(40) !== length - 44 || length % 2 !== 0) return end(400);
      await writeFile(join(output, `${sample}.wav`), wav, { flag: 'wx' });
      return end(204);
    } catch (error) {
      return end(error.code === 'EEXIST' ? 409 : 500);
    }
  };
}

try {
  await server.listen();
  const address = server.httpServer.address();
  const url = `http://127.0.0.1:${address.port}/tests/smoke/storytelling-recorder.html`;
  if (manual) {
    console.log(url);
    await new Promise(resolve => {
      process.once('SIGINT', resolve);
      process.once('SIGTERM', resolve);
    });
  } else {
    await smokeTest(url);
  }
} finally {
  await server.close();
}

async function smokeTest(url) {
  const browser = await chromium.launch({
    channel: 'msedge',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.addInitScript(() => {
      const getDevice = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      window.mic = { requests: 0, mode: 'allow', streams: [], finish: null };
      const play = HTMLMediaElement.prototype.play;
      window.audioStarts = [];
      window.playedAudio = [];
      window.activeAudio = new Set();
      HTMLMediaElement.prototype.play = function () {
        for (const element of window.activeAudio) {
          if (element.paused || element.ended) window.activeAudio.delete(element);
        }
        window.audioStarts.push({
          path: new URL(this.src).pathname,
          time: this.currentTime,
          overlap: [...window.activeAudio].some(element => element !== this)
            || window.mic.streams.some(stream => stream.getTracks().some(track => track.readyState === 'live')),
        });
        window.activeAudio.add(this);
        this.addEventListener('playing', () => window.playedAudio.push(new URL(this.src).pathname), { once: true });
        return play.call(this);
      };
      navigator.mediaDevices.getUserMedia = async constraints => {
        window.mic.requests += 1;
        window.mic.lastConstraints = constraints;
        if (window.mic.mode === 'deny') throw new DOMException('Denied', 'NotAllowedError');
        if (window.mic.mode === 'wait') await new Promise(resolve => { window.mic.finish = resolve; });
        const stream = await getDevice(constraints);
        window.mic.streams.push(stream);
        return stream;
      };
    });
    await page.goto(url);
    const consent = page.getByRole('checkbox');
    const record = page.getByRole('button', { name: 'Ghi âm', exact: true });
    const state = value => page.locator(`output[data-state="${value}"]`).waitFor();

    assert.equal(await record.isDisabled(), true);
    assert.equal(await page.evaluate(() => window.mic.requests), 0);

    await consent.check();
    await record.click();
    await page.locator('output[data-state="recording"][data-seconds="0"]').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Dừng ghi' }).isDisabled(), true);
    await page.locator('output[data-state="recording"][data-seconds="2"]').waitFor();
    await page.getByRole('button', { name: 'Dừng ghi' }).click();
    await state('ready');
    await page.locator('audio[src^="blob:"]').waitFor();
    const downloadLink = page.getByRole('link', { name: 'Tải file WAV' });
    assert.equal(await downloadLink.getAttribute('download'), 'doc-lai.wav');
    const wav = await downloadLink.evaluate(async link => {
      const file = await (await fetch(link.href)).arrayBuffer();
      const pcm = new DataView(file);
      return {
        signature: new TextDecoder().decode(file.slice(0, 4)),
        sampleRate: pcm.getUint32(24, true),
        frames: pcm.getUint32(40, true) / 2,
        hasSignal: new Uint8Array(file, 44).some(value => value !== 0),
      };
    });
    assert.equal(wav.signature, 'RIFF');
    assert.equal(wav.sampleRate, 12_000);
    assert.ok(wav.frames >= 24_000);
    assert.equal(wav.hasSignal, true);
    await page.waitForFunction(() => window.mic.streams[0].getTracks().every(track => track.readyState === 'ended'));

    const inputPicker = page.getByLabel('Micro dùng cho lần ghi tiếp theo');
    await inputPicker.locator('option').nth(1).waitFor({ state: 'attached' });
    const inputId = await inputPicker.locator('option').nth(1).getAttribute('value');
    assert.ok(inputId);
    await inputPicker.selectOption(inputId);
    await record.click();
    await state('recording');
    assert.equal(await page.evaluate(() => window.mic.lastConstraints.audio.deviceId.exact), inputId);
    await page.getByRole('button', { name: 'Bỏ qua lượt' }).click();
    await state('idle');
    await page.waitForFunction(() => window.mic.streams[1].getTracks().every(track => track.readyState === 'ended'));
    assert.equal(await page.locator('audio').count(), 0);

    await record.click();
    await state('recording');
    await page.locator('output[data-state="ready"]').waitFor({ timeout: 12_000 });
    await page.waitForFunction(() => window.mic.streams[2].getTracks().every(track => track.readyState === 'ended'));

    await page.evaluate(() => { window.mic.mode = 'deny'; });
    await record.click();
    await state('denied');
    assert.equal(await page.locator('audio').count(), 0);

    await page.evaluate(() => { window.mic.mode = 'wait'; });
    await record.click();
    await page.waitForFunction(() => window.mic.finish !== null);
    await consent.uncheck();
    await state('idle');
    await page.evaluate(() => { window.mic.finish(); window.mic.finish = null; });
    await page.waitForFunction(() => window.mic.streams.length === 4 &&
      window.mic.streams[3].getTracks().every(track => track.readyState === 'ended'));
    await state('idle');

    await consent.check();
    await record.click();
    await page.waitForFunction(() => window.mic.finish !== null);
    await page.getByRole('button', { name: 'Đóng lượt' }).click();
    await page.evaluate(() => window.mic.finish());
    await page.waitForFunction(() => window.mic.streams.length === 5 &&
      window.mic.streams[4].getTracks().every(track => track.readyState === 'ended'));
    assert.equal(await page.locator('audio').count(), 0);
    assert.deepEqual(pageErrors, []);
    console.log('Edge recorder smoke passed: consent, recording, skip, time limit, permission denied, revocation, and late permission after close.');
    try {
      await playbackSmoke(page, url, pageErrors);
    } catch (error) {
      const evidence = await page.evaluate(() => ({
        phase: document.querySelector('output')?.dataset.phase,
        recorder: document.querySelector('output')?.dataset.recorder,
        starts: window.audioStarts,
        played: window.playedAudio,
      }));
      console.error(JSON.stringify({ ...evidence, pageErrors }));
      throw error;
    }
  } finally {
    await browser.close();
  }
}

async function playbackSmoke(page, url, pageErrors) {
  await page.goto(`${url}?playback=1`);
  const phase = value => page.locator(`output[data-phase="${value}"]`).waitFor();
  const narrator = page.locator('audio[aria-label]');
  const ask = page.getByRole('button', { name: 'Hỏi trong lúc nghe' });
  const explain = page.getByRole('button', { name: 'Hỏi về đom đóm' });
  const skip = page.getByRole('button', { name: 'Bỏ qua câu hỏi' });
  const listen = page.getByRole('button', { name: 'Nghe truyện', exact: true });
  await listen.click();
  await phase('listening');
  const position = await narrator.evaluate(audio => audio.currentTime);
  assert.ok(position >= 1);
  assert.equal(await narrator.evaluate(audio => audio.paused), true);
  assert.equal(await page.evaluate(() => window.mic.requests), 0);
  await page.locator('output[data-phase="narrating"]').waitFor({ timeout: 10_000 });
  await page.waitForFunction(() => !document.querySelector('audio').paused);
  const [initial, invitation, resume] = await page.evaluate(() => window.audioStarts);
  assert.equal(initial.path, '/trial-audio/narration.wav');
  assert.equal(invitation.path, '/trial-audio/invitation.wav');
  assert.equal(resume.path, '/trial-audio/narration.wav');
  assert.ok(Math.abs(resume.time - position) < 0.05, `Held at ${position}s, restarted at ${resume.time}s`);

  const checkpoint = page.getByRole('checkbox', { name: 'Mở hoạt động đọc hiểu' });
  await checkpoint.check();
  assert.equal(await ask.isDisabled(), true);
  await checkpoint.uncheck();
  await listen.click();

  const consent = page.getByRole('checkbox', { name: 'Cho phép micro khi nhường lượt' });
  await consent.check();
  await page.evaluate(() => { window.mic.mode = 'deny'; });
  await ask.click();
  await page.locator('output[data-phase="listening"][data-recorder="denied"]').waitFor();
  await page.getByRole('button', { name: 'Giả lập ASR lỗi' }).click();
  await phase('narrating');
  await page.waitForFunction(() => !document.querySelector('audio').paused);
  await page.evaluate(() => { window.mic.mode = 'allow'; });

  await ask.click();
  await page.locator('output[data-phase="listening"][data-recorder="recording"]').waitFor();
  await explain.click();
  await phase('resolving');
  await skip.click();
  await phase('narrating');
  await ask.click();
  await page.locator('output[data-phase="listening"][data-recorder="recording"]').waitFor();
  await explain.click();
  await page.waitForFunction(() => window.playedAudio.includes('/trial-audio/response.wav'));
  await phase('narrating');
  assert.match(await page.locator('output').innerText(), /viên pha lê/);

  await ask.click();
  await page.locator('output[data-phase="listening"][data-recorder="recording"]').waitFor();
  await page.getByRole('button', { name: 'Nghe lại đoạn này' }).click();
  await phase('narrating');
  const starts = await page.evaluate(() => window.audioStarts);
  assert.equal(starts.filter(entry => entry.path === '/trial-audio/response.wav').length, 1);
  assert.equal(starts.at(-1).path, '/trial-audio/narration.wav');
  assert.ok(starts.at(-1).time < 0.05);
  assert.equal(starts.some(entry => entry.overlap), false);

  await ask.click();
  await page.locator('output[data-phase="listening"][data-recorder="recording"]').waitFor();
  await page.getByRole('button', { name: 'Đổi nguồn audio thử nghiệm' }).click();
  await phase('narrating');
  assert.equal(await narrator.evaluate(audio => audio.paused), true);
  assert.match(await narrator.getAttribute('src'), /revised\.wav$/);
  await page.waitForFunction(() => window.mic.streams.at(-1).getTracks().every(track => track.readyState === 'ended'));
  assert.equal(await page.evaluate(() => window.audioStarts.length), starts.length);

  await listen.click();
  await ask.click();
  await page.locator('output[data-phase="listening"][data-recorder="recording"]').waitFor();
  await explain.click();
  await phase('resolving');
  const startsBeforeRevocation = await page.evaluate(() => window.audioStarts.length);
  await page.getByRole('button', { name: 'Gỡ quyền nghe truyện' }).click();
  await phase('narrating');
  // Observe beyond the fixture's 350 ms recognition delay.
  await page.waitForTimeout(450);
  assert.doesNotMatch(await page.locator('output').innerText(), /viên pha lê/);
  assert.equal(await narrator.evaluate(audio => audio.paused), true);
  assert.equal(await ask.isDisabled(), true);
  assert.equal(await page.evaluate(() => window.audioStarts.length), startsBeforeRevocation);
  assert.deepEqual(pageErrors, []);
  await page.goto(url + '?playback=1');
  await consent.check();
  await listen.click();
  await page.locator('output[data-phase="listening"][data-recorder="recording"]').waitFor();
  await page.waitForFunction(() => window.playedAudio.includes('/trial-audio/response.wav'), null, { timeout: 14_000 });
  await phase('narrating');
  assert.equal(await page.evaluate(() => window.mic.requests), 1);
  assert.deepEqual(pageErrors, []);
  console.log('Edge invitation smoke passed: the seven-second recording submits without a button press.');
  console.log('Edge playback smoke passed: exact resume, Learning collision, push-to-talk, replay, source change, revocation, and late response cancellation.');
}

function makeTone(seconds) {
  const rate = 8_000;
  const count = Math.round(seconds * rate);
  const wave = Buffer.alloc(44 + count * 2);
  wave.write('RIFF');
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write('WAVEfmt ', 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(rate, 24);
  wave.writeUInt32LE(rate * 2, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write('data', 36);
  wave.writeUInt32LE(count * 2, 40);
  for (let index = 0; index < count; index++) {
    wave.writeInt16LE(Math.round(360 * Math.sin(2 * Math.PI * 440 * index / rate)), 44 + index * 2);
  }
  return wave;
}
