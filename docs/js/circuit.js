// Draws the year as a circuit. Left of the cursor each wire is one measured
// line. Right of it the wire is still a bundle of possible paths.
// It is an illustration of the archive, not a simulation.
const NS = 'http://www.w3.org/2000/svg';
const GHOSTS = 6;
const el = (name, attrs, parent) => {
  const node = document.createElementNS(NS, name);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  parent.append(node);
  return node;
};

const start = Date.UTC(2026, 0, 1);
export const yearFraction = (iso) => (Date.parse(iso + 'T00:00:00Z') - start) / 86400000 / 365;

export function createCircuit(root, { entries, topics, onSelect }) {
  const svg = root.querySelector('svg');
  const tabs = root.querySelector('[role=tablist]');
  const ids = Object.keys(topics);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0, cursor = 0, frame = 0, selected = null, active = new Set(entries.map((e) => e.id));
  const top = 54, gap = 78, height = top + 6 + gap * ids.length;
  const rowY = (topic) => top + 40 + ids.indexOf(topic) * gap;
  const x = (iso) => yearFraction(iso) * width;

  const buttons = new Map(entries.map((e) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `gate-${e.id}`;
    b.className = 'gate';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', e.id);
    const d = new Date(e.date + 'T00:00:00Z');
    b.setAttribute('aria-label', `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}: ${e.title}`);
    b.innerHTML = `<span>${d.getUTCDate()}</span>`;
    b.style.left = `${yearFraction(e.date) * 100}%`;
    b.style.top = `${rowY(e.topic)}px`;
    b.addEventListener('click', () => onSelect(e.id, 'click'));
    tabs.append(b);
    return [e.id, b];
  }));

  tabs.addEventListener('keydown', (ev) => {
    const list = entries.filter((e) => active.has(e.id)).map((e) => e.id);
    const at = list.indexOf(selected);
    const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[ev.key];
    if (next === undefined || !list.length) return;
    ev.preventDefault();
    const id = list[(next + list.length) % list.length];
    onSelect(id, 'key');
    buttons.get(id).focus();
  });

  let ghosts = [], lines = [], needle, meter;
  function build() {
    svg.replaceChildren();
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    root.style.setProperty('--circuit-h', `${height}px`);
    const months = el('g', { class: 'months' }, svg);
    for (let m = 0; m < 12; m++) {
      const mx = ((Date.UTC(2026, m, 1) - start) / 86400000 / 365) * width;
      el('line', { x1: mx, x2: mx, y1: 26, y2: height - 6 }, months);
      const label = new Date(Date.UTC(2026, m, 1)).toLocaleDateString('en-GB', { month: width < 620 ? 'narrow' : 'short', timeZone: 'UTC' });
      el('text', { x: mx + 5, y: 38 }, months).textContent = label;
    }
    ghosts = ids.map(() => Array.from({ length: GHOSTS }, () => el('path', { class: 'ghost' }, svg)));
    lines = ids.map((id) => el('line', { class: 'wire', x1: 0, y1: rowY(id), y2: rowY(id) }, svg));
    ids.forEach((id) => { el('text', { class: 'wire-name', x: 0, y: rowY(id) - 25 }, svg).textContent = topics[id]; });
    for (const e of entries) if (e.also) {
      const link = el('g', { class: 'link', 'data-id': e.id }, svg);
      el('line', { x1: x(e.date), x2: x(e.date), y1: rowY(e.also), y2: rowY(e.topic) }, link);
      el('circle', { cx: x(e.date), cy: rowY(e.also), r: 5 }, link);
    }
    needle = el('line', { class: 'needle', y1: 22, y2: height - 6 }, svg);
    meter = el('g', { class: 'meter' }, svg);
    el('path', { d: 'M-11 6a11 11 0 0 1 22 0M0 6L8 -7' }, meter);
  }

  function draw(cx) {
    cursor = cx;
    ids.forEach((id, row) => {
      const y = rowY(id);
      lines[row].setAttribute('x2', cx);
      ghosts[row].forEach((path, g) => {
        let d = `M${cx.toFixed(1)} ${y}`;
        for (let px = cx + 6; px <= width + 6; px += 6) {
          const t = (px - cx) / width;
          const amp = 15 * (1 - Math.exp(-t * 9));
          const k = (0.021 + g * 0.0032) * Math.max(1, 900 / width);
          d += `L${px.toFixed(1)} ${(y + amp * Math.sin(k * (px - cx) + (g - 2.5) * 0.55 * Math.min(1, t * 8) + row) - amp * Math.sin(row) * Math.exp(-t * 20)).toFixed(1)}`;
        }
        path.setAttribute('d', d);
      });
    });
    needle.setAttribute('x1', cx); needle.setAttribute('x2', cx);
    meter.setAttribute('transform', `translate(${Math.min(width - 12, Math.max(12, cx))} 11)`);
    for (const e of entries) buttons.get(e.id).classList.toggle('measured', x(e.date) <= cx + 0.5);
  }

  function moveTo(target) {
    cancelAnimationFrame(frame);
    if (still.matches) return draw(target);
    const from = cursor, t0 = performance.now(), ms = Math.min(900, 260 + Math.abs(target - from) * 0.9);
    const step = (now) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      draw(from + (target - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  new ResizeObserver(() => {
    const w = Math.round(tabs.clientWidth);
    if (!w || w === width) return;
    const first = !width;
    width = w;
    cancelAnimationFrame(frame);
    build();
    setFilter(active);
    draw(first && !still.matches ? 0 : selected ? x(entries.find((e) => e.id === selected).date) : 0);
    if (first && selected) moveTo(x(entries.find((e) => e.id === selected).date));
  }).observe(tabs);

  function select(id) {
    selected = id;
    for (const [key, b] of buttons) {
      b.setAttribute('aria-selected', key === id);
      b.tabIndex = key === id ? 0 : -1;
    }
    if (width) moveTo(x(entries.find((e) => e.id === id).date));
  }
  function setFilter(set) {
    active = set;
    for (const [key, b] of buttons) b.hidden = !set.has(key);
    svg.querySelectorAll('.link').forEach((l) => l.classList.toggle('off', !set.has(l.dataset.id)));
  }
  return { select, setFilter };
}
