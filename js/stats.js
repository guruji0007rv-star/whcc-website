// Points yahan se badlein.
export const POINTS = { run: 1, four: 1, six: 2, wicket: 20, teamWin: 10, potm: 25, tableWin: 2, tableShared: 1 };
export const MIN_INNINGS = 5;

export function playerStats(matches) {
  const map = new Map();
  const get = (id, name) => {
    if (!map.has(id)) map.set(id, { id, name, matches: 0, inns: 0, outs: 0, runs: 0, balls: 0, fours: 0, sixes: 0,
      fifties: 0, hundreds: 0, bowlInns: 0, bowlBalls: 0, conceded: 0, wkts: 0, wins: 0, potm: 0, points: 0 });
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
        if (b.out) p.outs++;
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
      if (m.winner === team) p.wins++;
      if (m.potm && p.name === m.potm) p.potm++;
    }
  }
  for (const p of map.values()) {
    p.points = p.runs * POINTS.run + p.fours * POINTS.four + p.sixes * POINTS.six + p.wkts * POINTS.wicket
      + p.wins * POINTS.teamWin + p.potm * POINTS.potm;
    p.batAvg = p.outs ? p.runs / p.outs : (p.runs || 0);
    p.bowlAvg = p.wkts ? p.conceded / p.wkts : null;
  }
  return [...map.values()];
}

export function teamTable(matches) {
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
      get(ids[w]).won++; get(ids[w]).points += POINTS.tableWin; get(ids[1 - w]).lost++;
    } else ids.forEach(id => { get(id).shared++; get(id).points += POINTS.tableShared; });
    if (m.format !== 'TEST') for (const inn of m.innings) {
      const i = m.teamNames.indexOf(inn.team);
      const faced = inn.wkts >= m.maxWickets && m.overs ? m.overs * 6 : inn.balls;
      const a = get(ids[i]), b = get(ids[1 - i]);
      a.rf += inn.runs; a.bf += faced; b.ra += inn.runs; b.ba += faced;
    }
  }
  for (const t of map.values()) t.nrr = t.bf && t.ba ? (t.rf / t.bf - t.ra / t.ba) * 6 : 0;
  return [...map.values()].sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won);
}
