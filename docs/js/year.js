// Links to the first version of this page pointed at sections that now live in notes.html.
if (/^#(six-and-two|experiment|entries|evidence|ask|capsule|raw-qft-distance|output-graphs|qsimcity|qldpc-layouts|qhack|q11-emergency|same-fidelity)$/.test(location.hash)) location.replace(`notes.html${location.hash}`);

const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { projects, kinds } = await (await fetch(new URL('../data/projects.json', import.meta.url))).json();

// ---------- the year: one bar per project, one real screen at a time ----------
const bars = [...document.querySelectorAll('.bars .bar')], scrub = $('#scrub'), screen = $('#screen'), stage = $('#stage'), box = $('#yearbar');
const day = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
let at = Number(scrub.value), settle;
const small = new Map(projects.map((p) => [p.id, Object.assign(new Image(), { decoding: 'async' })]));

function show(i, ready = false) {
  at = i;
  const p = projects[i];
  bars.forEach((b, k) => b.classList.toggle('on', k === i));
  scrub.value = i;
  box.style.setProperty('--at', i);
  scrub.setAttribute('aria-valuetext', `${p.name}, ${day(p.date)}`);
  $('#name').textContent = p.name;
  $('#what').textContent = p.what;
  const [won, ...where] = (p.award_short ?? p.award ?? '').split(', ');
  $('#award').replaceChildren(won, Object.assign(document.createElement('span'), { textContent: where.length ? `, ${where.join(', ')}` : '' }));
  $('#award').hidden = !p.award;
  $('#date').textContent = day(p.date);
  $('#open').href = stage.href = p.url;
  $('#open').textContent = p.url.includes('github.com') ? 'See the code' : p.url.includes('dev.to') ? 'Read the story' : 'Open it';
  // Drawings are shown whole on their own colour. Screens fill the frame.
  const whole = { 'code-205': '#16181d', 'llm-vqc': '#fff' }[p.id];
  stage.toggleAttribute('data-whole', !!whole);
  stage.style.setProperty('--whole', whole ?? '');
  screen.src = `img/${p.id}${ready ? '' : '-s'}.webp`;
  screen.alt = `${p.name} on screen`;
  clearTimeout(settle);
  if (ready) return;
  // The light image follows the finger. The sharp one replaces it once the hand rests.
  settle = setTimeout(async () => {
    const big = new Image();
    big.src = `img/${p.id}.webp`;
    try { await big.decode(); if (at === i) screen.src = big.src; } catch { /* the light image stays */ }
  }, 140);
}
const from = (ev) => {
  const r = box.getBoundingClientRect();
  return Math.max(0, Math.min(projects.length - 1, Math.floor(((ev.clientX - r.left) / r.width) * projects.length)));
};
const take = () => box.classList.add('used');
scrub.hidden = false;
$('.step').hidden = false;
for (const [id, d] of [['#prev', -1], ['#next', 1]]) $(id).addEventListener('click', () => { take(); show((at + d + projects.length) % projects.length); });
scrub.addEventListener('input', () => { take(); show(Number(scrub.value)); });
box.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' && from(ev) !== at) { take(); show(from(ev)); } });
box.addEventListener('pointerdown', (ev) => { take(); show(from(ev)); });

// ---------- the year stays with you ----------
// Past the first screen the same bars wait at the top. They light up the project in view, and a press goes to any other.
const strip = $('#strip'), ticks = strip.querySelector('.ticks'), label = strip.querySelector('b');
ticks.append(...bars.map((b) => { const i = document.createElement('i'); i.style.setProperty('--h', b.style.getPropertyValue('--h')); i.className = b.classList.contains('none') ? 'none' : ''; const m = b.querySelector('b'); if (m) i.append(Object.assign(document.createElement('small'), { textContent: m.textContent[0] })); return i; }));
const place = (p) => document.getElementById(`w-${p.id}`) ?? document.querySelector(`.list [data-id="${p.id}"]`);
const months = [...document.querySelectorAll('.month')];
let aim = -1, waiting = false;
const light = (ids, text) => { [...ticks.children].forEach((x, i) => x.classList.toggle('on', ids.includes(projects[i].id))); label.textContent = text; };
function follow() {
  waiting = false;
  strip.hidden = $('.hero').getBoundingClientRect().bottom > 60;
  if (strip.hidden || aim >= 0) return;
  const eye = innerHeight * 0.4, sees = (el) => { const q = el.getBoundingClientRect(); return q.top <= eye && q.bottom > eye; };
  const seen = [...document.querySelectorAll('.work')].filter(sees).map((x) => projects.find((p) => `w-${p.id}` === x.id)), m = months.find(sees);
  if (seen.length) return light(seen.map((p) => p.id), seen.length > 2 ? 'Three more' : seen.map((p) => p.name).join(', '));
  if (m) return light([...m.querySelectorAll('li')].map((x) => x.dataset.id), m.querySelector('h3').textContent);
  light([], '2026');
}
const later = () => { if (!waiting) { waiting = true; requestAnimationFrame(follow); } };
addEventListener('scroll', later, { passive: true });
addEventListener('resize', later);
const over = (ev) => { const r = ticks.getBoundingClientRect(); return Math.max(0, Math.min(projects.length - 1, Math.floor(((ev.clientX - r.left) / r.width) * projects.length))); };
const point = (ev) => { aim = over(ev); light([projects[aim].id], projects[aim].name); };
ticks.addEventListener('pointermove', point);
ticks.addEventListener('pointerdown', (ev) => { ticks.setPointerCapture(ev.pointerId); point(ev); });
ticks.addEventListener('pointerup', (ev) => {
  const p = projects[over(ev)];
  let to = place(p);
  if (to.closest('[hidden]')) { filters.firstElementChild.click(); to = place(p); }
  to.scrollIntoView({ block: to.matches('li') ? 'center' : 'start', behavior: still ? 'auto' : 'smooth' });
  aim = -1;
});
for (const end of ['pointerleave', 'pointercancel']) ticks.addEventListener(end, () => { aim = -1; follow(); });
follow();

// ---------- the index ----------
const rows = [...document.querySelectorAll('.list li')], filters = $('.filters');
for (const [key, name] of [['all', 'Everything'], ...Object.entries(kinds)]) {
  const b = document.createElement('button');
  const n = key === 'all' ? projects.length : projects.filter((p) => p.kind === key).length;
  b.type = 'button';
  b.append(name, ' ', Object.assign(document.createElement('small'), { textContent: n }));
  b.setAttribute('aria-pressed', key === 'all');
  b.addEventListener('click', () => {
    for (const x of filters.children) x.setAttribute('aria-pressed', x === b);
    for (const r of rows) r.hidden = key !== 'all' && r.dataset.kind !== key;
    for (const m of months) m.hidden = key !== 'all' && !m.querySelector('li:not([hidden])');
  });
  filters.append(b);
}
filters.hidden = false;

// ---------- the slideshow ----------
// The year moves on by one project every three seconds, and after December it starts again.
// It waits while someone uses the first screen, and while nobody can see it. The button stops it for good.
const PACE = 3000, play = $('#play'), hero = $('.hero');
let playing = !still && !navigator.connection?.saveData, due = performance.now() + PACE, turning = false;
const rest = (ms) => { due = Math.max(due, performance.now() + ms); };
const paint = () => { play.classList.toggle('off', !playing); play.setAttribute('aria-label', playing ? 'Pause the slideshow' : 'Play the slideshow'); };
play.addEventListener('click', () => { playing = !playing; due = performance.now() + 400; paint(); });
for (const type of ['pointermove', 'pointerdown', 'keydown']) hero.addEventListener(type, (ev) => { if (!ev.target.closest('#play')) rest(5000); });
paint();
play.hidden = false;

async function turn() {
  if (!playing || turning) return;
  const busy = document.hidden || !strip.hidden || hero.querySelector(':is(a, input, .step button):focus-visible');
  if (busy) return rest(1000);
  if (performance.now() < due) return;
  turning = true;
  due = performance.now() + PACE;
  const from = at, next = (at + 1) % projects.length, big = new Image();
  big.src = `img/${projects[next].id}.webp`;
  // A sharp picture is worth a short wait. After that the light one goes first.
  const ready = await Promise.race([big.decode().then(() => true, () => false), new Promise((r) => setTimeout(r, 1500, false))]);
  if (playing && at === from) show(next, ready);
  turning = false;
}
setInterval(turn, 100);

// The light images load once the first screen is up, so dragging never waits.
await screen.decode().catch(() => {});
for (const p of projects) small.get(p.id).src = `img/${p.id}-s.webp`;
