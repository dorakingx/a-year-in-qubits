// Regenerates every derived file from docs/data/entries.json.
// The outputs are committed, so the site itself needs no build step.
//   node tools/build-data.mjs           write files
//   node tools/build-data.mjs --check   exit 1 if any committed file is stale
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { analyse } from './lib/analytics.mjs';
import { capsuleBytes } from '../docs/js/canonical.js';
import { buildUnsignedMemo, memoText, readMemoTransaction, MEMO_PROGRAM, PLACEHOLDER } from '../docs/js/solana-memo.js';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const read = (p) => (fs.existsSync(at(p)) ? fs.readFileSync(at(p), 'utf8') : null);
const check = process.argv.includes('--check');
const data = JSON.parse(read('docs/data/entries.json'));
const stats = analyse(data);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const long = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const month = (key, style) => new Date(key + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: style, timeZone: 'UTC' });
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

const sourceName = { commit: 'Commit', 'pull request': 'Pull request', report: 'Report', article: 'Article' };
const entryHtml = (e) => `<section class="entry" aria-label="${esc(e.title)}" id="${e.id}">
  <p class="when"><time datetime="${e.date}">${long(e.date)}</time><span>${esc(data.topics[e.topic])}</span><span>${sourceName[e.evidence]}</span></p>
  <div>
    <h3>${esc(e.title)}</h3>
    <p class="note">${esc(e.note)}</p>
    <p class="src"><a href="${esc(e.source)}">${sourceName[e.evidence]} on ${new URL(e.source).host.replace('www.', '')}</a>${e.more_source ? `<a href="${esc(e.more_source)}">Standings on ${new URL(e.more_source).host.replace('www.', '')}</a>` : ''}<a class="permalink" href="#${e.id}">Link to this note</a></p>
  </div>
  <dl>
    <dt>What was measured</dt><dd>${esc(e.measured)}</dd>
    <dt>What it does not show</dt><dd>${esc(e.limit)}</dd>
  </dl>
</section>`;

const silent = stats.months.filter((m) => !m.total).map((m) => month(m.month, 'long'));
const gap = stats.longest_gap;
const q = stats.quantified;
const evidenceHtml = `  <h2 id="ev-h">What the record leaves out</h2>
  <div class="ev-body">
    <div class="scroll" tabindex="0" role="region" aria-label="Notes by month and topic"><table class="matrix">
      <caption>Notes per month by main topic</caption>
      <thead><tr><td></td>${stats.months.map((m) => `<th scope="col"${m.total ? '' : ' class="silent"'}><abbr title="${month(m.month, 'long')}">${month(m.month, 'short')[0]}<span>${month(m.month, 'short').slice(1, 3)}</span></abbr></th>`).join('')}<th scope="col">All</th></tr></thead>
      <tbody>
${Object.entries(data.topics).map(([id, name]) => `        <tr><th scope="row">${esc(name)}</th>${stats.months.map((m) => `<td${m.total ? '' : ' class="silent"'}>${m.by_topic[id] ? `<i style="--n:${m.by_topic[id]}">${m.by_topic[id]}</i>` : '<span class="none">0</span>'}</td>`).join('')}<td>${stats.months.reduce((s, m) => s + m.by_topic[id], 0)}</td></tr>`).join('\n')}
      </tbody>
    </table></div>
    <div class="gaps">
      <p>${words[silent.length][0].toUpperCase() + words[silent.length].slice(1)} months have no selected notes (${list(silent)}). The longest gap is <b>${gap.days} days</b>, from ${long(gap.from).replace(' 2026', '')} to ${long(gap.to).replace(' 2026', '')}. The gaps reflect which records I chose to include.</p>
      <p><b>${q.yes} of ${q.total}</b> notes state a result as a number. The others describe a fix, a tool or a lesson, and you need to open the source to judge them.</p>
      <p>The sources include ${list(stats.evidence.map((x) => `${x.count} ${x.evidence}${x.count > 1 ? 's' : ''}`))}.</p>
      <p class="fine">Computed from <a href="data/entries.json">entries.json</a> by a local script. The <a href="https://github.com/dorakingx/a-year-in-qubits/tree/main/snowflake">Snowflake SQL</a> was checked locally using SQLGlot and DuckDB. Running it on Snowflake requires a separate account.</p>
    </div>
  </div>`;

const between = (html, name, body) => {
  const [a, b] = [`<!-- ${name}:start -->`, `<!-- ${name}:end -->`];
  if (!html.includes(a) || !html.includes(b)) throw new Error(`missing ${name} markers`);
  return `${html.slice(0, html.indexOf(a) + a.length)}\n${body}\n${html.slice(html.indexOf(b))}`;
};

const out = new Map();
let html = read('docs/index.html');
html = between(html, 'entries', data.entries.map(entryHtml).join('\n'));
html = between(html, 'evidence', evidenceHtml);

// Time capsule and offline memo transaction.
const bytes = capsuleBytes(data);
const hash = createHash('sha256').update(bytes).digest('hex');
const tx = buildUnsignedMemo(memoText(hash));
readMemoTransaction(tx); // throws if the bytes do not read back
html = between(html, 'hash', `      <p class="hash"><code id="hash">${hash}</code></p>`);
out.set('docs/capsule/capsule.json', Buffer.from(bytes).toString('utf8'));
out.set('docs/capsule/capsule.sha256', `${hash}  capsule.json\n`);
out.set('docs/capsule/memo.json', JSON.stringify({
  status: 'Built offline. Unsigned, never simulated, never sent.',
  sha256: hash,
  memo: memoText(hash),
  memo_program: MEMO_PROGRAM,
  fee_payer: PLACEHOLDER,
  blockhash: PLACEHOLDER,
  placeholder_note: 'The fee payer and blockhash are 32 zero bytes and the signature slot is empty.',
  transaction_base64: Buffer.from(tx).toString('base64'),
}, null, 2) + '\n');

// Snowflake load script and CSV export.
const columns = ['ID', 'ENTRY_DATE', 'TITLE', 'TOPIC', 'ALSO_TOPIC', 'EVIDENCE', 'QUANTIFIED', 'NOTE', 'MEASURED', 'LIMIT_NOTE', 'SOURCE_URL', 'MORE_SOURCE_URL'];
const row = (e) => [e.id, e.date, e.title, e.topic, e.also, e.evidence, e.quantified, e.note, e.measured, e.limit, e.source, e.more_source ?? null];
const sql = (v) => (v === null ? 'NULL' : typeof v === 'boolean' ? String(v).toUpperCase() : `'${v.replaceAll('\\', '\\\\').replaceAll("'", "''")}'`);
const csv = (v) => (v === null ? '' : `"${String(v).replaceAll('"', '""')}"`);
out.set('snowflake/01_load.sql', `-- Generated by tools/build-data.mjs from docs/data/entries.json. Do not edit.
-- Creates one small database and loads the archive. Needs a role that may create databases.
CREATE DATABASE IF NOT EXISTS QUANTUM_FIELD_NOTES;
CREATE SCHEMA IF NOT EXISTS QUANTUM_FIELD_NOTES.ARCHIVE;
USE SCHEMA QUANTUM_FIELD_NOTES.ARCHIVE;

CREATE OR REPLACE TEMPORARY TABLE TOPICS (TOPIC VARCHAR NOT NULL, TOPIC_NAME VARCHAR NOT NULL);
INSERT INTO TOPICS (TOPIC, TOPIC_NAME) VALUES
${Object.entries(data.topics).map(([k, v]) => `  (${sql(k)}, ${sql(v)})`).join(',\n')};

CREATE OR REPLACE TEMPORARY TABLE ENTRIES (
  ID VARCHAR NOT NULL,
  ENTRY_DATE DATE NOT NULL,
  TITLE VARCHAR NOT NULL,
  TOPIC VARCHAR NOT NULL,
  ALSO_TOPIC VARCHAR,
  EVIDENCE VARCHAR NOT NULL,
  QUANTIFIED BOOLEAN NOT NULL,
  NOTE VARCHAR NOT NULL,
  MEASURED VARCHAR NOT NULL,
  LIMIT_NOTE VARCHAR NOT NULL,
  SOURCE_URL VARCHAR NOT NULL,
  MORE_SOURCE_URL VARCHAR
);
INSERT INTO ENTRIES (${columns.join(', ')}) VALUES
${data.entries.map((e) => `  (${row(e).map(sql).join(', ')})`).join(',\n')};
`);
out.set('snowflake/entries.csv', [columns.join(','), ...data.entries.map((e) => row(e).map(csv).join(','))].join('\n') + '\n');
out.set('docs/index.html', html);
out.set('docs/data/analytics.json', JSON.stringify(stats, null, 2) + '\n');

let stale = 0;
for (const [path, body] of out) {
  if (read(path) === body) continue;
  stale++;
  if (check) console.error(`stale: ${path}`);
  else { fs.writeFileSync(at(path), body); console.log(`wrote ${path}`); }
}
if (check && stale) process.exit(1);
console.log(check ? 'all derived files are current' : `${out.size} files checked, ${stale} written`);
