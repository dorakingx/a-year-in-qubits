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
const html = read('docs/index.html');

test('eleven entries in date order with the supplied dates and sources', () => {
  assert.deepEqual(archive.entries.map((e) => [e.date, e.source]), [
    ['2026-02-01', 'https://github.com/dorakingx/iquhack2026-superquantum/commit/12d2374ea505483d781dee0f1f83475235b8306b'],
    ['2026-06-23', 'https://github.com/ketqat/ketqat-sdk/pull/10'],
    ['2026-07-16', 'https://github.com/dorakingx/llm-vqc/pull/1'],
    ['2026-08-07', 'https://github.com/dorakingx/QSimCity/pull/1'],
    ['2026-08-13', 'https://github.com/ketqat/ketqat-benchmarks/commit/533d61f1da635fe2d3f4517fc819574dd7b5ca7a'],
    ['2026-09-21', 'https://github.com/dorakingx/llm-vqc/blob/main/GSoC2026_FINAL_REPORT.md'],
    ['2026-10-10', 'https://github.com/unitaryfoundation/qldpc-challenge/pull/3067'],
    ['2026-10-22', 'https://dev.to/doraking/an-ai-tutor-not-an-ai-coder-22-of-23-challenges-at-qhack-2026-lbo'],
    ['2026-11-09', 'https://github.com/dorakingx/q11-emergency/commit/70031925c1781541e75510b80e71dbe52665e448'],
    ['2026-11-27', 'https://github.com/ketqat/ketqat-sdk/commit/e33088f02ba8bee3751030632ef4904dee4e60f7'],
    ['2026-12-20', 'https://thequantuminformation.com/p/gate-fidelity-99-9-coherent-error-40-repetitions'],
  ]);
});

test('ids are unique and topics exist', () => {
  assert.equal(new Set(archive.entries.map((e) => e.id)).size, 11);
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
  assert.equal(a.months.reduce((s, m) => s + m.total, 0), 11);
  assert.deepEqual(a.months.filter((m) => !m.total).map((m) => m.month), ['2026-01', '2026-03', '2026-04', '2026-05']);
  assert.deepEqual(a.longest_gap, { from: '2026-02-01', to: '2026-06-23', days: 142 });
  assert.equal(a.evidence.reduce((s, x) => s + x.count, 0), 11);
  assert.equal(a.quantified.yes, 6);
  assert.equal(a.quantified.yes + a.quantified.missing.length, 11);
});

test('the page works under a subpath and loads nothing from other hosts', () => {
  const loaded = [...html.matchAll(/<(?:link|script|img|source)\b[^>]*\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(loaded.length >= 4);
  for (const url of [...loaded, ...[...html.matchAll(/<a\b[^>]*href="(?!https:|#)([^"]+)"/g)].map((m) => m[1])]) {
    assert.doesNotMatch(url, /^(?:[a-z]+:|\/)/, url);
    assert.ok(fs.existsSync(path.join(root, 'docs', url)), `missing ${url}`);
  }
  for (const [, url] of read('docs/styles.css').matchAll(/url\(([^)#]+)\)/g)) assert.ok(fs.existsSync(path.join(root, 'docs', url)), url);
});

test('every in-page link has a target', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(id), `#${id}`);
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
  assert.equal(top('classical baseline'), 'classical-baseline');
  assert.equal(top('What is open source?'), 'open-catalog');
  assert.equal(top('What did feedback add in GSoC?'), 'six-and-two');
  assert.equal(top('hackathon in October'), 'qhack');
  const qec = searchArchive(archive.entries, 'Which notes are about error correction?').map((r) => r.entry.id);
  assert.ok(qec.includes('q11-emergency') && qec.includes('qldpc-layouts'));
  assert.deepEqual(searchArchive(archive.entries, 'pizza recipe'), []);
  assert.deepEqual(searchArchive(archive.entries, 'what is the'), []);
});
