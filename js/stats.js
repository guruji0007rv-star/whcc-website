// Points yahan se badlein.
export const POINTS = { run: 1, ball: 1, wicket: 20, bowled: 1, conceded: 1, out: 10, four: 0, six: 0, teamWin: 0, potm: 0, tableWin: 2, tableShared: 1 };
export const MIN_INNINGS = 5;

export function playerStats(matches, rules = POINTS) {
  const map = new Map();
  const get = (id, name) => {
    if (!map.has(id)) map.set(id, { id, name, matches: 0, inns: 0, outs: 0, runs: 0, balls: 0, fours: 0, sixes: 0,
      fifties: 0, hundreds: 0, bowlInns: 0, bowlBalls: 0, conceded: 0, wkts: 0, wins: 0, potm: 0, points: 0, notOuts: 0, best: null, bestNotOut: false, teamId: null });
    return map.get(id);
  };
  for (const m of matches) {
    const inMatch = new Map(); // id -> team
    m.innings.forEach(inn => {
      const batted = new Set();
      const other = m.teamNames.find(t => t !== inn.team);
      for (const b of inn.bat) {
        const p = get(b.id, b.name); inMatch.set(b.id, inn.team);
        if (!batted.has(b.id)) { p.inns++; batted.add(b.id); }
        if (b.out) p.outs++; else p.notOuts++;
        if (p.best === null || b.runs > p.best || (b.runs === p.best && !b.out)) { p.best = b.runs; p.bestNotOut = !b.out; }
        p.runs += b.runs; p.balls += b.balls; p.fours += b.fours; p.sixes += b.sixes;
        if (b.runs >= 100) p.hundreds++; else if (b.runs >= 50) p.fifties++;
      }
      for (const b of inn.bowl) {
        const p = get(b.id, b.name); inMatch.set(b.id, other);
        p.bowlInns++; p.bowlBalls += b.balls; p.conceded += b.runs; p.wkts += b.wkts;
      }
    });
    for (const [id, team] of inMatch) {
      const p = map.get(id); p.matches++;
      p.teamId ??= m.teamIds?.[m.teamNames.indexOf(team)] ?? null; // matches naye se purane
      if (m.winner === team) p.wins++;
      if (m.potm && p.name === m.potm) p.potm++;
    }
  }
  for (const p of map.values()) {
    p.points = p.runs * rules.run + p.fours * rules.four + p.sixes * rules.six + p.wkts * rules.wicket
      + p.wins * rules.teamWin + p.potm * rules.potm
      + p.balls * rules.ball + p.bowlBalls * rules.bowled - p.conceded * rules.conceded - p.outs * rules.out;
    // Data na ho to null: koi banawati aankda nahi.
    p.batAvg = p.outs ? p.runs / p.outs : null;
    p.bowlAvg = p.wkts ? p.conceded / p.wkts : null;
    p.strikeRate = p.balls ? p.runs * 100 / p.balls : null;
    p.economy = p.bowlBalls ? p.conceded * 6 / p.bowlBalls : null;
  }
  return [...map.values()];
}

export function teamTable(matches, rules = POINTS) {
  const map = new Map();
  const get = id => {
    if (!map.has(id)) map.set(id, { id, played: 0, won: 0, lost: 0, shared: 0, points: 0, rf: 0, bf: 0, ra: 0, ba: 0 });
    return map.get(id);
  };
  for (const m of matches) {
    const ids = m.teamNames.map(n => m.teamIds[m.teamNames.indexOf(n)]);
    ids.forEach(id => get(id).played++);
    if (m.outcome === 'win') {
      const w = m.teamNames.indexOf(m.winner);
      get(ids[w]).won++; get(ids[w]).points += rules.tableWin; get(ids[1 - w]).lost++;
    } else ids.forEach(id => { get(id).shared++; get(id).points += rules.tableShared; });
    if (m.format !== 'TEST') for (const inn of m.innings) {
      const i = m.teamNames.indexOf(inn.team);
      const faced = inn.wkts >= m.maxWickets && m.overs ? m.overs * 6 : inn.balls;
      const a = get(ids[i]), b = get(ids[1 - i]);
      a.rf += inn.runs; a.bf += faced; b.ra += inn.runs; b.ba += faced;
    }
  }
  for (const t of map.values()) t.nrr = t.bf && t.ba ? (t.rf / t.bf - t.ra / t.ba) * 6 : 0;
  // Barabar points par: NRR, phir aapas ka match, phir zyada jeet.
  const h2h = (x, y) => matches.reduce((n, m) => {
    if (!m.winner || !m.teamIds.includes(x) || !m.teamIds.includes(y)) return n;
    return n + (m.teamIds[m.teamNames.indexOf(m.winner)] === x ? 1 : -1);
  }, 0);
  return [...map.values()].sort((a, b) => b.points - a.points || Math.round(b.nrr * 1000) - Math.round(a.nrr * 1000) || h2h(b.id, a.id) || b.won - a.won);
}
