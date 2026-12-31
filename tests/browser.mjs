// Browser checks on phone, tablet and desktop sizes. Needs Playwright with Chromium.
//   npm run test:browser            run the checks
//   SHOTS=some/folder npm run ...   also save screenshots
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core'), 'utf8');
const docs = fileURLToPath(new URL('../docs/', import.meta.url));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };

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
const open = async (page, where = '') => {
  await page.goto(base + where);
  await page.waitForSelector(where.startsWith('notes') ? '#checks, #capsule' : '.filters:not([hidden])');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
};
const at = (page) => page.textContent('#name');

await Promise.all([['320px phone', 320, 640], ['phone', 390, 844], ['tablet', 820, 1100], ['desktop', 1440, 900]].map(async ([name, width, height]) => {
  for (const [where, colorScheme] of [['', 'light'], ['', 'dark'], ['notes.html', 'light'], ['notes.html', 'dark']]) {
    await check(`${name}, ${where || 'index.html'}, ${colorScheme}: no overflow, usable targets, no axe violations`, { viewport: { width, height }, colorScheme, reducedMotion: 'reduce' }, async (page) => {
      await open(page, where);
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
        await page.screenshot({ path: path.join(process.env.SHOTS, `${name.replace(' ', '-')}-${where ? 'notes' : 'index'}-${colorScheme}.png`), fullPage: true });
      }
    });
  }
}));

const desktop = { viewport: { width: 1280, height: 900 } };

await check('the year scrubs by keyboard, mouse and touch position', { ...desktop, reducedMotion: 'reduce' }, async (page) => {
  await open(page);
  assert.equal(await at(page), 'QSimCity');
  await page.focus('#scrub');
  await page.keyboard.press('End');
  assert.equal(await at(page), 'ClauseGuard');
  assert.match(await page.getAttribute('#scrub', 'aria-valuetext'), /ClauseGuard, 4 December/);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await at(page), 'CashRun');
  const box = await page.locator('#yearbar').boundingBox();
  await page.mouse.move(box.x + 4, box.y + 40);
  assert.equal(await at(page), 'iQuHACK: Superquantum');
  assert.match(await page.getAttribute('#stage', 'href'), /iquhack2026-superquantum/);
  await page.mouse.click(box.x + box.width - 4, box.y + 40);
  assert.equal(await at(page), 'ClauseGuard');
  assert.deepEqual(await page.$$eval('.bars .bar', (n) => n.flatMap((x, i) => (x.classList.contains('on') ? [i] : []))), [35]);
  await page.waitForFunction(() => document.querySelector('#screen').src.endsWith('img/clauseguard.webp'));
});

await check('the slideshow moves at a steady pace, wraps after December, and can be stopped', desktop, async (page) => {
  await page.goto(base);
  await page.evaluate(() => { window.turns = []; new MutationObserver(() => turns.push([performance.now(), document.querySelector('#name').textContent])).observe(document.querySelector('#name'), { childList: true }); });
  await page.waitForFunction(() => turns.length === 3, null, { timeout: 14000 });
  const turns = await page.evaluate(() => window.turns);
  assert.deepEqual(turns.map((t) => t[1]), ['Paper2Proof', 'PlanRace', 'PortVerdict']);
  for (const k of [1, 2]) assert.ok(Math.abs(turns[k][0] - turns[k - 1][0] - 3000) < 500, `gap ${turns[k][0] - turns[k - 1][0]}`);
  await page.locator('#scrub').fill('35');
  assert.equal(await at(page), 'ClauseGuard');
  await page.waitForTimeout(3600);
  assert.equal(await at(page), 'ClauseGuard', 'waits while the slider has keyboard focus');
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForFunction(() => document.querySelector('#name').textContent === 'iQuHACK: Superquantum', null, { timeout: 9000 });
  await page.click('#play');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play the slideshow');
  const held = await at(page);
  await page.waitForTimeout(3600);
  assert.equal(await at(page), held);
});

await check('the pinned year lights the project in view and goes to any other', { ...desktop, reducedMotion: 'reduce' }, async (page) => {
  await open(page, '');
  assert.equal(await page.locator('#strip:visible').count(), 0, 'hidden on the first screen');
  await page.evaluate(() => document.querySelector('#w-musiq').scrollIntoView());
  await page.waitForSelector('#strip:visible');
  assert.equal(await page.textContent('#strip b'), 'Musiq');
  assert.equal(await page.locator('#strip .on').count(), 1);
  const at = async (i) => { const r = await page.locator('.ticks i').nth(i).boundingBox(); await page.mouse.move(r.x + r.width / 2, r.y + 10); await page.mouse.down(); await page.mouse.up(); await page.mouse.move(5, 600); await page.waitForTimeout(150); };
  await at(35);
  const last = await page.locator('.list li').last().boundingBox();
  assert.ok(last.y > 50 && last.y < 800, `last project in view, y ${last.y}`);
  await at(28);
  assert.equal(await page.textContent('#strip b'), 'Q11 Emergency');
});
await check('filters show only their own kind, with honest counts', { ...desktop, reducedMotion: 'reduce' }, async (page) => {
  await open(page);
  for (const b of await page.$$('.filters button')) {
    await b.click();
    const [name, n] = (await b.textContent()).match(/^(.*) (\d+)$/).slice(1);
    assert.equal(await page.locator('.list li:visible').count(), Number(n), name);
    assert.equal(await page.locator('.filters [aria-pressed=true]').count(), 1);
  }
});

await check('links to the first version still arrive', desktop, async (page) => {
  await page.goto(`${base}#q11-emergency`);
  await page.waitForURL('**/notes.html#q11-emergency');
  await page.waitForFunction(() => { const r = document.querySelector('#q11-emergency').getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight; }, null, { timeout: 5000 });
});

await check('experiment shows 5.66% and 99.95% at 40, and 9 and 75 as crossings', desktop, async (page) => {
  await open(page, 'notes.html');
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
  await open(page, 'notes.html');
  await page.fill('#q', 'overrotation fidelity');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#answer h3'), /local search/);
  await page.click('#answer a[href="#same-fidelity"]');
  assert.ok(page.url().endsWith('#same-fidelity'));
  assert.ok(await page.$eval('#gemini', (n) => n.hidden));
});

await check('capsule passes, then fails after one changed character', desktop, async (page) => {
  await open(page, 'notes.html');
  await page.click('#verify');
  await page.waitForSelector('#checks li');
  assert.equal(await page.$$eval('#checks .ok', (n) => n.length), 4);
  await page.click('#tamper');
  await page.waitForSelector('#checks .bad');
  assert.equal(await page.$$eval('#checks .bad', (n) => n.length), 3);
});

await check('everything is readable without JavaScript', { ...desktop, javaScriptEnabled: false }, async (page) => {
  await page.goto(base);
  assert.equal(await page.locator('.list li:visible').count(), 36);
  assert.equal(await page.locator('.filters:visible, #scrub:visible').count(), 0);
  await page.goto(`${base}notes.html`);
  assert.equal(await page.locator('.entry:visible').count(), 8);
});

await check('reduced motion keeps the page still', { ...desktop, reducedMotion: 'reduce' }, async (page) => {
  await open(page);
  await page.waitForTimeout(3600);
  assert.equal(await at(page), 'QSimCity');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play the slideshow');
});

// Gemini path with a stubbed reply. No request leaves this machine.
const stub = async () => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ answerable: true, answer: 'Feedback beat score-free proposals in 2 of 6 settings.', entry_ids: ['six-and-two'] }) }] } }] }));
const local = createApp({ key: 'stub', model: 'stub-model', fetch: stub });
const port = await listen(local);
await check('Gemini button appears only with a local key and labels its answer', desktop, async (page) => {
  await page.goto(`http://127.0.0.1:${port}/notes.html`);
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
