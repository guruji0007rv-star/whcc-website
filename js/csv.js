// Hand cricket match CSV parser. Kitni bhi innings (Test ki 4) padh leta hai.
export const cleanName = s => {
  s = String(s).trim();
  if (s.includes('⭐')) return s.split('⭐')[0].trim();
  return s.replace(/\s*\([^()]*\)\s*$/, '').trim();
};
const balls = o => { const [a, b] = String(o).split('.'); return (+a || 0) * 6 + (+b || 0); };

export function parseMatch(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim());
  const m = { title: lines[0] || '', innings: [], result: '', potm: '', playedOn: '' };
  const head = m.title.match(/(\d+)\s*Overs\s*,\s*(\d+)\s*Wickets/i);
  m.overs = head ? +head[1] : 0;
  m.maxWickets = head ? +head[2] : 10;
  let inn = null, mode = '';
  for (const l of lines) {
    if (!l) { mode = ''; continue; }
    const cols = l.split(',');
    let x;
    if ((x = cols[0].match(/^(.*?)\s+Batting\b/i))) {
      const total = l.match(/(\d+)\s*\/\s*(\d+)\s*\(([\d.]+)\)/);
      inn = { team: x[1].trim(), runs: total ? +total[1] : 0, wkts: total ? +total[2] : 0,
              balls: total ? balls(total[3]) : 0, bat: [], bowl: [] };
      m.innings.push(inn); mode = 'bat';
    } else if (/\sBowling\b/i.test(cols[0])) mode = 'bowl';
    else if (/^(Batter ID|Bowler ID|Fall of Wickets)/i.test(l)) continue;
    else if (/^Played on/i.test(l)) m.playedOn = l.replace(/^Played on\s*/i, '');
    else if (/player of the match/i.test(l)) { m.potm = cleanName(l.replace(/\s*is player of the match.*$/i, '')); mode = ''; }
    else if (/\b(won|draw|drawn|tie|tied)\b/i.test(cols[0]) && cols.length < 3) { m.result = l; mode = ''; }
    else if (inn && mode === 'bat' && cols.length >= 7) {
      const [id, ...rest] = cols; const n = rest.length;
      const raw = rest.slice(0, n - 5).join(',');
      const [runs, b, fours, sixes] = rest.slice(n - 5).map(Number);
      inn.bat.push({ id: id.trim(), name: cleanName(raw), runs, balls: b, fours, sixes, out: !/\(not out\)/i.test(raw) });
    } else if (inn && mode === 'bowl' && cols.length >= 6) {
      const [id, ...rest] = cols; const n = rest.length;
      const [o, runs, wkts] = rest.slice(n - 4);
      inn.bowl.push({ id: id.trim(), name: cleanName(rest.slice(0, n - 4).join(',')), balls: balls(o), runs: +runs, wkts: +wkts });
    }
  }
  const names = [...new Set(m.innings.map(i => i.team))];
  if (names.length !== 2) throw new Error('teams');
  if (!m.innings.every(i => i.bat.length && i.bat.every(r => r.id && Number.isFinite(r.runs)))) throw new Error('rows');
  m.teamNames = names;
  const r = m.result.toLowerCase();
  m.winner = /\bwon\b/.test(r) ? (names.find(n => r.startsWith(n.toLowerCase())) ?? null) : null;
  m.outcome = m.winner ? 'win' : /draw/.test(r) ? 'draw' : /\btie/.test(r) ? 'tie' : 'unknown';
  return m;
}

// Same match dobara upload na ho: content se pakki ID.
export async function matchId(m) {
  const key = JSON.stringify([m.playedOn, m.innings.map(i => [i.team, i.runs, i.wkts, i.balls, i.bat.map(b => [b.id, b.runs, b.balls])])]);
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return 'M' + [...new Uint8Array(h)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
