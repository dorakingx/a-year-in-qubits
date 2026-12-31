import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyse } from '../tools/lib/analytics.mjs';
import { searchArchive } from '../docs/js/search.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const archive = JSON.parse(read('docs/data/entries.json'));
const work = JSON.parse(read('docs/data/projects.json'));
const pages = ['docs/index.html', 'docs/notes.html'].map((f) => [f, read(f)]);

test('eight entries in date order with the supplied dates and sources', () => {
  assert.deepEqual(archive.entries.map((e) => [e.date, e.source]), [
    ['2026-02-01', 'https://github.com/dorakingx/iquhack2026-superquantum/commit/12d2374ea505483d781dee0f1f83475235b8306b'],
    ['2026-07-16', 'https://github.com/dorakingx/llm-vqc/pull/1'],
    ['2026-08-07', 'https://github.com/dorakingx/QSimCity/pull/1'],
    ['2026-09-21', 'https://github.com/dorakingx/llm-vqc/blob/main/GSoC2026_FINAL_REPORT.md'],
    ['2026-10-10', 'https://github.com/unitaryfoundation/qldpc-challenge/pull/3067'],
    ['2026-10-22', 'https://dev.to/doraking/an-ai-tutor-not-an-ai-coder-22-of-23-challenges-at-qhack-2026-lbo'],
    ['2026-11-09', 'https://github.com/dorakingx/q11-emergency/commit/70031925c1781541e75510b80e71dbe52665e448'],
    ['2026-12-20', 'https://thequantuminformation.com/p/gate-fidelity-99-9-coherent-error-40-repetitions'],
  ]);
});

test('ids are unique and topics exist', () => {
  assert.equal(new Set(archive.entries.map((e) => e.id)).size, 8);
  for (const e of archive.entries) {
    assert.ok(e.topic in archive.topics, e.id);
    assert.ok(e.also === null || e.also in archive.topics, e.id);
    assert.equal(typeof e.quantified, 'boolean');
    assert.ok(e.note && e.measured && e.limit, e.id);
  }
});

test('claims keep their limits', () => {
  const by = (id) => archive.entries.find((e) => e.id === id);
  assert.match(by('six-and-two').limit, /Only 4 of the 6 differences/);
  assert.match(by('six-and-two').limit, /no claim of quantum advantage/);
  assert.match(by('qhack').note, /91–100 band/);
  assert.match(by('same-fidelity').limit, /synthetic/);
});

test('committed derived files are current', () => {
  execFileSync(process.execPath, ['tools/build-data.mjs', '--check'], { cwd: root });
});

test('analytics add up', () => {
  const a = analyse(archive);
  assert.equal(a.months.reduce((s, m) => s + m.total, 0), 8);
  assert.deepEqual(a.months.filter((m) => !m.total).map((m) => m.month), ['2026-01', '2026-03', '2026-04', '2026-05', '2026-06']);
  assert.deepEqual(a.longest_gap, { from: '2026-02-01', to: '2026-07-16', days: 165 });
  assert.equal(a.evidence.reduce((s, x) => s + x.count, 0), 8);
  assert.equal(a.quantified.yes, 5);
  assert.equal(a.quantified.yes + a.quantified.missing.length, 8);
});

test('the page works under a subpath and loads nothing from other hosts', () => {
  for (const [name, html] of pages) {
  const loaded = [...html.matchAll(/<(?:link|script|img|source)\b[^>]*\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(loaded.length >= 3, name);
  for (const url of [...loaded, ...[...html.matchAll(/<a\b[^>]*href="(?!https:|#)([^"#]+)[^"]*"/g)].map((m) => m[1])]) {
    assert.doesNotMatch(url, /^(?:[a-z]+:|\/)/, url);
    assert.ok(fs.existsSync(path.join(root, 'docs', url)), `missing ${url}`);
  }
  }
  for (const [, url] of read('docs/styles.css').matchAll(/url\(([^)#]+)\)/g)) assert.ok(fs.existsSync(path.join(root, 'docs', url)), url);
});

test('every in-page link has a target', () => {
  for (const [name, html] of pages) {
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(id), `${name}#${id}`);
  }
});

test('36 projects in date order, each with a tile, a link and a row on the page', () => {
  const html = pages[0][1];
  assert.equal(work.projects.length, 36);
  assert.equal(new Set(work.projects.map((p) => p.id)).size, 36);
  assert.deepEqual(work.projects.map((p) => p.date), work.projects.map((p) => p.date).toSorted());
  for (const p of work.projects) {
    assert.match(p.date, /^2026-/, p.id);
    assert.ok(p.kind in work.kinds, p.id);
    assert.match(p.url, /^https:/, p.id);
    assert.ok(p.commits === null || p.commits > 0, p.id);
    for (const f of [`${p.id}.webp`, `${p.id}-s.webp`]) assert.ok(fs.existsSync(path.join(root, 'docs/img', f)), f);
    assert.ok(html.includes(`data-id="${p.id}"`), p.id);
  }
  assert.equal(html.match(/class="bar[ "]/g).length, 37); // the header plus one bar per project
});

test('no emails, keys or emoji in tracked text', () => {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n')
    .filter((f) => /\.(html|css|js|mjs|json|md|sql|csv|svg|txt|py|example)$/.test(f) && !f.includes('OFL-') && f !== 'package-lock.json' && fs.existsSync(path.join(root, f)));
  assert.ok(files.length > 20);
  for (const f of files) {
    const text = read(f);
    assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.(?:com|org|net|io)\b/, f);
    assert.doesNotMatch(text, /AIza[\w-]{30,}/, f);
    assert.doesNotMatch(text, /\p{Extended_Pictographic}/u, f);
  }
});

test('local search finds the right notes', () => {
  const top = (q) => searchArchive(archive.entries, q)[0]?.entry.id;
  assert.equal(top('What happened in October?')?.startsWith('q'), true);
  assert.equal(top('What did feedback add in GSoC?'), 'six-and-two');
  assert.equal(top('hackathon in October'), 'qhack');
  const qec = searchArchive(archive.entries, 'Which notes are about error correction?').map((r) => r.entry.id);
  assert.ok(qec.includes('q11-emergency') && qec.includes('qldpc-layouts'));
  assert.deepEqual(searchArchive(archive.entries, 'pizza recipe'), []);
  assert.deepEqual(searchArchive(archive.entries, 'what is the'), []);
});
