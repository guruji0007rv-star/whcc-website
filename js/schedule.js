// Schedule, bye, knockout aur champion ka hisaab. Sirf data, koi screen nahi.
export const isKO = s => /knock|quarter|semi|final|नॉक|फ़ाइनल/i.test(s);
export const isFinal = s => /^\s*(final|फ़ाइनल)\s*$/i.test(s);
export const STAGES = { league: ['League'], knockout: ['Knockout', 'Quarter final', 'Semi final', 'Final'], both: ['League', 'Semi final', 'Final'] };
const roundName = n => n <= 2 ? 'Final' : n <= 4 ? 'Semi final' : n <= 8 ? 'Quarter final' : 'Knockout';
const fx = (stage, a, b, round) => ({ stage, a, b, bye: !b, round, at: '', venue: '' });

export function roundRobin(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) out.push(fx('League', ids[i], ids[j], 1));
  return out;
}
// Pehla knockout round: list ke upar wali teamon ko bye milta hai.
export function firstKnockout(ids, round = 1) {
  let size = 2;
  while (size < ids.length) size *= 2;
  const byes = size - ids.length, stage = roundName(size), rest = ids.slice(byes);
  const out = ids.slice(0, byes).map(id => fx(stage, id, null, round));
  for (let i = 0; i < rest.length / 2; i++) out.push(fx(stage, rest[i], rest[rest.length - 1 - i], round));
  return out;
}
// Har fixture ko uska match (stage + dono team) deta hai.
export function linkResults(fixtures, matches) {
  const used = new Set();
  return fixtures.map(f => {
    const m = f.bye ? null : matches.find(x => !used.has(x.id) && x.stage === f.stage && x.teamIds.includes(f.a) && x.teamIds.includes(f.b));
    if (m) used.add(m.id);
    const winner = f.bye ? f.a : m?.winner ? m.teamIds[m.teamNames.indexOf(m.winner)] : null;
    return { ...f, match: m || null, winner };
  });
}
// Lautata hai: { list } naye matches, ya { why } kyun nahi ban sakte.
export function nextRound(type, teamIds, fixtures, matches, table) {
  if (!fixtures.length) return { list: type === 'knockout' ? firstKnockout(teamIds) : roundRobin(teamIds) };
  const linked = linkResults(fixtures, matches);
  const round = Math.max(...linked.map(f => f.round || 1));
  const last = linked.filter(f => (f.round || 1) === round);
  if (last.some(f => !f.bye && !f.match)) return { why: 'w_unplayed' };
  if (!last.some(f => isKO(f.stage))) {
    if (type !== 'both') return { why: 'w_done' };
    const top = table.map(r => r.id);
    if (top.length >= 4) return { list: [fx('Semi final', top[0], top[3], round + 1), fx('Semi final', top[1], top[2], round + 1)] };
    return { list: [fx('Final', top[0], top[1], round + 1)] };
  }
  if (last.some(f => !f.winner)) return { why: 'w_tied' };
  if (last.length === 1) return { why: 'w_done' };
  const w = last.map(f => f.winner), out = [];
  if (w.length % 2) return { why: 'w_manual' };
  for (let i = 0; i < w.length / 2; i++) out.push(fx(roundName(w.length), w[i], w[w.length - 1 - i], round + 1));
  return { list: out };
}
export function champion(type, fixtures, matches, table) {
  const final = matches.find(m => isFinal(m.stage) && m.winner);
  if (final) return final.teamIds[final.teamNames.indexOf(final.winner)];
  if (type === 'league' && fixtures.length && linkResults(fixtures, matches).every(f => f.match)) return table[0]?.id || null;
  return null;
}
