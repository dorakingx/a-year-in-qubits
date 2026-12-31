// Plain keyword search over the notes. No AI and no network.
const STOP = new Set('a about after all an and any are as at be been before both but by can could did do does each for from had has have how i if in into is it its me my no not of on one or our show so tell than that the their them there these they this to up was we were what when where which who why will with work worked would year you your'.split(' '));
const SAME = { llm: 'llm-vqc', gsoc: 'gsoc llm-vqc', qec: 'error correction', noise: 'error noise', reproducible: 'baseline archived check', oss: 'open source', benchmark: 'baseline benchmarks', teaching: 'teaches teaching', education: 'teaches teaching education', contest: 'qhack iquhack', hackathon: 'qhack iquhack' };
const stem = (w) => (w.length > 4 ? w.replace(/(ations?|ings?|ed|es|s)$/, '') : w);
export const tokens = (text) => (text.toLowerCase().match(/[a-z0-9]+(?:\.[0-9]+)*/g) ?? []).filter((w) => !STOP.has(w)).map(stem);

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const fields = (e) => [
  [4, e.title], [2, `${e.note} ${e.id}`], [2, `${e.topic} ${e.also ?? ''} ${e.evidence}`],
  [3, MONTHS[Number(e.date.slice(5, 7)) - 1]], [1, `${e.measured} ${e.limit}`],
];

export function searchArchive(entries, question, max = 4) {
  const plain = tokens(question);
  const wanted = new Set([...plain, ...question.toLowerCase().split(/[^a-z0-9]+/).flatMap((w) => (SAME[w] ? tokens(SAME[w]) : []))]);
  const docs = entries.map((e) => fields(e).map(([weight, text]) => [weight, tokens(text)]));
  const inDocs = (w) => docs.filter((d) => d.some(([, t]) => t.includes(w))).length;
  const idf = new Map([...wanted].map((w) => [w, Math.log(1 + entries.length / (1 + inDocs(w)))]));
  return entries
    .map((entry, i) => ({ entry, score: [...wanted].reduce((sum, w) => sum + idf.get(w) * docs[i].reduce((s, [weight, t]) => s + (t.includes(w) ? weight : 0), 0), 0) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.date.localeCompare(b.entry.date))
    .filter((r, _, all) => r.score >= all[0].score * 0.35)
    .slice(0, max);
}
