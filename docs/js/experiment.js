import { flipProbability, stochasticError, coherentError, firstCrossing, overrotation, simulateCoherent, simulateStochastic } from './physics.js';

const NS = 'http://www.w3.org/2000/svg';
const MAX = 120, LIMIT = 0.1;
const pct = (v) => {
  const s = (v * 100).toFixed(2);
  return s === '100.00' && v < 1 ? '>99.99%' : v > 0 && s === '0.00' ? '<0.01%' : `${s}%`;
};

export function createExperiment(root) {
  const $ = (s) => root.querySelector(s);
  const svg = $('.plot svg'), range = $('#gates'), select = $('#fidelity');
  let box = { w: 0, h: 0, l: 44, r: 14, t: 14, b: 34 };
  const p = () => flipProbability(Number(select.value));
  const X = (n) => box.l + (n / MAX) * (box.w - box.l - box.r);
  const Y = (v) => box.t + (1 - v) * (box.h - box.t - box.b);
  const make = (name, attrs, text) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    svg.append(n);
    return n;
  };
  let marks;

  function frame() {
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${box.w} ${box.h}`);
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      make('line', { class: 'grid', x1: X(0), x2: X(MAX), y1: Y(v), y2: Y(v) });
      make('text', { class: 'tick', x: box.l - 8, y: Y(v) + 5, 'text-anchor': 'end' }, `${v * 100}%`);
    }
    for (const n of [0, 30, 60, 90, 120]) make('text', { class: 'tick', x: X(n), y: box.h - 10, 'text-anchor': n === MAX ? 'end' : 'middle' }, n);
    make('line', { class: 'threshold', x1: X(0), x2: X(MAX), y1: Y(LIMIT), y2: Y(LIMIT) });
    const curve = (fn, cls) => {
      let d = '';
      for (let n = 0; n <= MAX; n++) d += `${n ? 'L' : 'M'}${X(n).toFixed(1)} ${Y(fn(n, p())).toFixed(1)}`;
      make('path', { class: `curve ${cls}`, d });
    };
    curve(stochasticError, 'random');
    curve(coherentError, 'fixed');
    marks = {
      line: make('line', { class: 'cross', y1: box.t, y2: box.h - box.b }),
      random: make('circle', { class: 'dot random', r: 6 }),
      fixed: make('circle', { class: 'dot fixed', r: 6 }),
    };
    make('text', { class: 'tick threshold-name', x: X(MAX), y: Y(LIMIT) + 17, 'text-anchor': 'end' }, '10% error');
  }

  function dial(node, y, z, trail) {
    // y-z plane of the Bloch sphere, after undoing the ideal X^n. Up is the correct state.
    node.querySelector('.vec').setAttribute('x2', y * 50);
    node.querySelector('.vec').setAttribute('y2', -z * 50);
    node.querySelector('.tip').setAttribute('cx', y * 50);
    node.querySelector('.tip').setAttribute('cy', -z * 50);
    node.querySelector('.trail').setAttribute('d', trail);
  }

  function update() {
    const n = Number(range.value), q = p(), theta = overrotation(q);
    const s = stochasticError(n, q), c = coherentError(n, q);
    if (marks) {
      marks.line.setAttribute('x1', X(n)); marks.line.setAttribute('x2', X(n));
      marks.random.setAttribute('cx', X(n)); marks.random.setAttribute('cy', Y(s));
      marks.fixed.setAttribute('cx', X(n)); marks.fixed.setAttribute('cy', Y(c));
    }
    $('#n-out').textContent = n;
    $('#v-random').textContent = pct(s);
    $('#v-fixed').textContent = pct(c);
    $('#target').textContent = `After ${n} ${n === 1 ? 'gate' : 'gates'} the correct result is |${n % 2}⟩.`;
    range.setAttribute('aria-valuetext', `${n} gates. Random flips ${pct(s)} wrong, fixed overrotation ${pct(c)} wrong.`);
    dial($('#dial-random'), 0, (1 - 2 * q) ** n, 'M0 -50V0');
    let d = '';
    for (let k = 0; k <= n; k++) d += `${k ? 'L' : 'M'}${(Math.sin(k * theta) * 50).toFixed(2)} ${(-Math.cos(k * theta) * 50).toFixed(2)}`;
    dial($('#dial-fixed'), Math.sin(n * theta), Math.cos(n * theta), d);
    root.querySelectorAll('[data-n]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.n) === n));
  }

  function params() {
    const q = p();
    const a = firstCrossing((n) => coherentError(n, q), LIMIT), b = firstCrossing((n) => stochasticError(n, q), LIMIT);
    $('#crossing').textContent = `The fixed overrotation first reaches 10% error at ${a} gates. Random flips first reach it at ${b}.`;
    $('#p-out').textContent = q.toFixed(5).replace(/0+$/, '');
    $('#theta-out').textContent = ((overrotation(q) * 180) / Math.PI).toFixed(2);
    $('#samples').replaceChildren(...[1, 2, 9, 40, 41, 75, 81, 120].map((n) => {
      const tr = document.createElement('tr');
      const rs = simulateStochastic(n, q), rc = simulateCoherent(n, q);
      const ok = Math.abs(rs - stochasticError(n, q)) < 1e-9 && Math.abs(rc - coherentError(n, q)) < 1e-9;
      tr.innerHTML = `<th scope="row">${n}</th><td>|${n % 2}⟩</td><td>${pct(stochasticError(n, q))}</td><td>${pct(coherentError(n, q))}</td><td>${ok ? 'agrees' : 'differs'}</td>`;
      return tr;
    }));
    if (box.w) frame();
    update();
  }

  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (!w || w === box.w) return;
    box = { ...box, w, h: Math.round(Math.max(260, Math.min(400, w * 0.56))) };
    frame();
    update();
  }).observe($('.plot'));

  range.addEventListener('input', update);
  select.addEventListener('change', params);
  root.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => { range.value = b.dataset.n; update(); }));
  const scrub = (ev) => {
    const r = svg.getBoundingClientRect();
    const n = Math.round((((ev.clientX - r.left) / r.width) * box.w - box.l) / (box.w - box.l - box.r) * MAX);
    range.value = Math.max(0, Math.min(MAX, n));
    update();
  };
  svg.addEventListener('pointerdown', scrub);
  svg.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse' || ev.buttons) scrub(ev); });
  params();
}
