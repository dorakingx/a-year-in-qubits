// Browser checks on phone, tablet and desktop sizes. Needs Playwright with Chromium.
//   npm run test:browser            run the checks
//   SHOTS=some/folder npm run ...   also save screenshots
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createApp } from '../server/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core'), 'utf8');
const docs = new URL('../docs/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

// Same shape as GitHub Pages: a static site under a subpath, with no API.
const SUB = '/quantum-field-notes-2026/';
const pages = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const f = path.join(docs, p.slice(SUB.length) || 'index.html');
  if (!p.startsWith(SUB) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const base = `http://127.0.0.1:${await listen(pages)}${SUB}`;

const browser = await chromium.launch();
let failed = 0;
async function check(name, options, run) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.includes('/api/status')) errors.push(m.text()); });
  try {
    await run(page);
    assert.deepEqual(errors, []);
    console.log(`pass ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`);
  }
  await context.close();
}
const open = async (page, hash = '') => {
  await page.goto(base + hash);
  await page.waitForSelector('#circuit:not([hidden]) .gate');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000); // opening sweep
};
const visible = (page) => page.$$eval('.entry', (n) => n.filter((x) => !x.hidden).map((x) => x.id));

for (const [name, width, height] of [['320px phone', 320, 640], ['phone', 390, 844], ['tablet', 820, 1100], ['desktop', 1440, 900]]) {
  for (const colorScheme of ['light', 'dark']) {
    await check(`${name}, ${colorScheme}: no overflow, usable targets, no axe violations`, { viewport: { width, height }, colorScheme }, async (page) => {
      await open(page);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page scrolls sideways');
      const small = await page.$$eval('button:not([hidden]), input, select', (n) => n.filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect()).filter((r) => r.width < 24 || r.height < 24).length);
      assert.equal(small, 0, 'targets under 24px');
      await page.$$eval('details', (n) => n.forEach((d) => { d.open = true; }));
      await page.evaluate(axe);
      const bad = await page.evaluate(async () => (await globalThis.axe.run()).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((x) => x.target).join(' ')}`));
      assert.deepEqual(bad, []);
      if (process.env.SHOTS) {
        fs.mkdirSync(process.env.SHOTS, { recursive: true });
        await page.$$eval('details', (n) => n.forEach((d) => { d.open = false; }));
        await page.screenshot({ path: path.join(process.env.SHOTS, `${name.replace(' ', '-')}-${colorScheme}.png`), fullPage: true });
      }
    });
  }
}

const desktop = { viewport: { width: 1280, height: 900 } };

await check('keyboard moves through the notes and updates the address', desktop, async (page) => {
  await open(page);
  assert.deepEqual(await visible(page), ['six-and-two']);
  await page.focus('#gate-six-and-two');
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await visible(page), ['qldpc-layouts']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'gate-qldpc-layouts');
  assert.ok(page.url().endsWith('#qldpc-layouts'));
  await page.keyboard.press('End');
  assert.deepEqual(await visible(page), ['same-fidelity']);
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await visible(page), ['raw-qft-distance']);
  assert.equal(await page.$$eval('.gate[tabindex="0"]', (n) => n.length), 1);
});

await check('permalinks open the right note, and broken fragments are harmless', desktop, async (page) => {
  await open(page, '#q11-emergency');
  assert.deepEqual(await visible(page), ['q11-emergency']);
  assert.ok(await page.$eval('#q11-emergency', (n) => { const r = n.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }));
  await page.click('#story a[href="#metrics-in-common"]');
  await page.waitForTimeout(100);
  assert.deepEqual(await visible(page), ['metrics-in-common']);
  await page.evaluate(() => { location.hash = '#%E0%A4%A'; });
  await page.waitForTimeout(100);
  assert.deepEqual(await visible(page), ['metrics-in-common']);
  await page.goto('about:blank');
  await open(page, '#%E0%A4%A');
  assert.deepEqual(await visible(page), ['six-and-two']);
});

await check('filters, list view and previous/next agree', desktop, async (page) => {
  await open(page);
  await page.click('.filters button:has-text("Error correction")');
  assert.equal(await page.$$eval('.gate', (n) => n.filter((x) => !x.hidden).length), 2);
  assert.deepEqual(await visible(page), ['qldpc-layouts']);
  await page.click('#next');
  assert.deepEqual(await visible(page), ['q11-emergency']);
  await page.click('#all');
  assert.equal((await visible(page)).length, 2);
  await page.click('.filters button:has-text("All topics")');
  assert.equal((await visible(page)).length, 11);
});

await check('experiment shows 5.66% and 99.95% at 40, and 9 and 75 as crossings', desktop, async (page) => {
  await open(page);
  assert.equal(await page.textContent('#v-random'), '5.66%');
  assert.equal(await page.textContent('#v-fixed'), '99.95%');
  assert.match(await page.textContent('#crossing'), /at 9 gates.*at 75\./);
  await page.focus('#gates');
  await page.keyboard.press('ArrowRight');
  assert.match(await page.textContent('#target'), /41 gates the correct result is \|1⟩/);
  for (const f of ['0.99', '0.9999']) {
    await page.selectOption('#fidelity', f);
    assert.deepEqual(await page.$$eval('#samples td:last-child', (n) => [...new Set(n.map((x) => x.textContent))]), ['agrees']);
  }
});

await check('local search links to notes and never calls a server from the archive', desktop, async (page) => {
  await open(page);
  await page.fill('#q', 'classical baseline');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#answer h3'), /local search/);
  await page.click('#answer a[href="#classical-baseline"]');
  await page.waitForTimeout(100);
  assert.deepEqual(await visible(page), ['classical-baseline']);
  assert.ok(await page.$eval('#gemini', (n) => n.hidden));
});

await check('capsule passes, then fails after one changed character', desktop, async (page) => {
  await open(page);
  await page.click('#verify');
  await page.waitForSelector('#checks li');
  assert.equal(await page.$$eval('#checks .ok', (n) => n.length), 4);
  await page.click('#tamper');
  await page.waitForSelector('#checks .bad');
  assert.equal(await page.$$eval('#checks .bad', (n) => n.length), 3);
});

await check('all notes are readable without JavaScript', { ...desktop, javaScriptEnabled: false }, async (page) => {
  await page.goto(base);
  assert.equal(await page.locator('.entry:visible').count(), 11);
  assert.equal(await page.locator('#circuit:visible, .controls:visible').count(), 0);
});

await check('reduced motion jumps straight to the note', { ...desktop, reducedMotion: 'reduce' }, async (page) => {
  await page.goto(base);
  await page.waitForSelector('#circuit:not([hidden]) .gate');
  const x = () => page.$eval('.needle', (n) => n.getAttribute('x1'));
  await page.waitForTimeout(60);
  const before = await x();
  await page.waitForTimeout(400);
  assert.equal(await x(), before);
});

// Gemini path with a stubbed reply. No request leaves this machine.
const stub = async () => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ answerable: true, answer: 'Feedback beat score-free proposals in 2 of 6 settings.', entry_ids: ['six-and-two'] }) }] } }] }));
const local = createApp({ key: 'stub', model: 'stub-model', fetch: stub });
const port = await listen(local);
await check('Gemini button appears only with a local key and labels its answer', desktop, async (page) => {
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('#gemini:not([hidden])');
  await page.fill('#q', 'Did feedback help?');
  await page.click('#gemini');
  await page.waitForSelector('.generated');
  assert.match(await page.textContent('#answer h3'), /Generated by Gemini \(stub-model\)/);
  assert.equal(await page.$$eval('#answer .src', (n) => n.length), 1);
});

await browser.close();
for (const s of [pages, local]) { s.closeAllConnections(); s.close(); }
console.log(failed ? `${failed} failed` : 'all browser checks passed');
process.exitCode = failed ? 1 : 0;
