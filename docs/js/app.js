import { createCircuit } from './circuit.js';
import { createExperiment } from './experiment.js';
import { setupAsk } from './ask.js';
import { setupCapsule } from './capsule.js';

const $ = (s, r = document) => r.querySelector(s);
const DEFAULT = 'six-and-two';

createExperiment($('#experiment'));

try {
  const res = await fetch(new URL('../data/entries.json', import.meta.url));
  if (!res.ok) throw new Error(res.status);
  const archive = await res.json();
  setupNotes(archive);
  setupAsk($('#ask'), archive);
  setupCapsule($('#capsule'), archive);
} catch (err) {
  console.error(err);
  // The notes are already in the page as a plain list, so nothing is lost.
  $('#status').textContent = 'The interactive circuit could not load. All notes are listed below.';
}

function setupNotes({ entries, topics }) {
  const host = $('#entries'), status = $('#status');
  const cards = new Map(entries.map((e) => [e.id, document.getElementById(e.id)]));
  let selected = null, topic = 'all', listed = false;
  const shown = () => entries.filter((e) => topic === 'all' || e.topic === topic || e.also === topic);

  for (const [id, card] of cards) {
    card.setAttribute('role', 'tabpanel');
    card.removeAttribute('aria-label');
    card.setAttribute('aria-labelledby', `gate-${id}`);
    card.tabIndex = -1;
    const link = $('.permalink', card);
    link.addEventListener('click', async (ev) => {
      ev.preventDefault();
      history.replaceState(null, '', `#${id}`);
      try {
        await navigator.clipboard.writeText(location.href);
        link.textContent = 'Link copied';
      } catch {
        link.textContent = 'Link is in the address bar';
      }
      setTimeout(() => { link.textContent = 'Copy link to this note'; }, 2500);
    });
    link.textContent = 'Copy link to this note';
  }

  const circuit = createCircuit($('#circuit'), { entries, topics, onSelect: (id, how) => {
    select(id, true);
    if (listed && how === 'click') cards.get(id).scrollIntoView();
  } });

  function render() {
    const list = shown();
    const on = new Set(list.map((e) => e.id));
    circuit.setFilter(on);
    host.className = listed ? 'listed' : 'paged';
    for (const [id, card] of cards) card.hidden = listed ? !on.has(id) : id !== selected;
    const at = list.findIndex((e) => e.id === selected) + 1;
    status.textContent = listed ? `${list.length} of ${entries.length}` : `${at} of ${list.length}${topic === 'all' ? '' : ` in ${topics[topic]}`}`;
    for (const b of document.querySelectorAll('#prev, #next')) b.hidden = listed;
  }
  function select(id, updateUrl) {
    selected = id;
    circuit.select(id);
    if (updateUrl) history.replaceState(null, '', `#${id}`);
    render();
  }
  function step(by) {
    const list = shown();
    const at = list.findIndex((e) => e.id === selected);
    select(list[(at + by + list.length) % list.length].id, true);
  }
  $('#prev').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));
  $('#all').addEventListener('click', (ev) => {
    listed = !listed;
    ev.currentTarget.setAttribute('aria-pressed', listed);
    render();
  });

  const filters = $('.filters');
  for (const [key, name] of [['all', 'All topics'], ...Object.entries(topics)]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.setAttribute('aria-pressed', key === 'all');
    b.addEventListener('click', () => {
      topic = key;
      filters.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      if (!shown().some((e) => e.id === selected)) select(shown()[0].id, true);
      else render();
    });
    filters.append(b);
  }

  function fromHash() {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken fragment such as #%E0 selects nothing */ }
    if (!cards.has(id)) return false;
    if (!shown().some((e) => e.id === id)) filters.firstChild.click();
    select(id, false);
    cards.get(id).focus({ preventScroll: true });
    cards.get(id).scrollIntoView();
    return true;
  }
  document.querySelectorAll('.filters, .circuit, .hint, .controls').forEach((n) => { n.hidden = false; });
  addEventListener('hashchange', fromHash);
  // Clicking a link to the note that is already in the address bar fires no hashchange.
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href^="#"]:not(.permalink)');
    if (a && a.hash === location.hash) fromHash();
  });
  if (!fromHash()) select(DEFAULT, false);
}
