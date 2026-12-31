// Local counterpart of snowflake/02_monthly_activity.sql and 03_evidence_gaps.sql.
const DAY = 86400000;
const day = (iso) => Date.parse(iso + 'T00:00:00Z') / DAY;

export function analyse({ year, topics, entries }) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const ids = Object.keys(topics);
  const months = Array.from({ length: 12 }, (_, m) => {
    const key = `${year}-${String(m + 1).padStart(2, '0')}`;
    const rows = sorted.filter((e) => e.date.startsWith(key));
    return { month: key, total: rows.length, by_topic: Object.fromEntries(ids.map((t) => [t, rows.filter((e) => e.topic === t).length])) };
  });
  const gaps = sorted.slice(1).map((e, i) => ({ from: sorted[i].date, to: e.date, days: day(e.date) - day(sorted[i].date) }));
  const longest_gap = gaps.reduce((a, b) => (b.days > a.days ? b : a));
  const kinds = [...new Set(sorted.map((e) => e.evidence))];
  const evidence = kinds
    .map((k) => ({ evidence: k, count: sorted.filter((e) => e.evidence === k).length }))
    .sort((a, b) => b.count - a.count || a.evidence.localeCompare(b.evidence));
  const yes = sorted.filter((e) => e.quantified).length;
  return {
    months, gaps, longest_gap, evidence,
    quantified: { yes, total: sorted.length, missing: sorted.filter((e) => !e.quantified).map((e) => e.id) },
  };
}
