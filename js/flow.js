// Har request ka raasta: kaun approve kare, kitne chahiye, aur manzoori par kya badle.
// firestore.rules.template mein yahi niyam server par lagte hain.
export const FIRST = { membership: 'reg', teamAdd: 'reg', teamClose: 'reg', join: 'reg', resign: 'reg', discipline: 'reg', appeal: 'reg', committee: 'mds', mdChange: 'mds', vp: 'mds', removeOfficer: 'mds', article: 'mds' };
export function after(type, stage) {
  if (stage === 'reg') return type === 'membership' ? 'done' : type === 'join' ? 'md' : 'pres';
  if (stage === 'mds') return type === 'article' ? 'pres' : 'done';
  return 'done';
}
export function need(type, stage, mdCount) {
  if (stage === 'reg') return type === 'membership' ? 1 : 2; // membership: ek member, code ke saath
  if (stage !== 'mds') return 1;
  if (type === 'vp') return Math.floor(mdCount / 2) + 1;
  if (type === 'removeOfficer') return Math.floor((mdCount * 2 + 2) / 3);
  return Math.max(1, Math.min(8, mdCount));
}
// Discipline aur appeal shikayat/anushasan committee ke paas, baaki 'reg' wale kaam registration committee ke paas.
export const stageCommittee = type => type === 'discipline' || type === 'appeal' ? 'complaint' : 'registration';
export function canVote(p, board, me, now = Date.now()) {
  if (p.status !== 'open' || !me || p.subject === me) return false;
  if (p.stage === 'reg') return board[stageCommittee(p.type)].includes(me) && !p.yes[me] && !p.no[me];
  if (p.stage === 'pres') return board.president === me || (!board.president && board.vp === me);
  if (p.stage === 'md') return board.mds[me] === p.team;
  return !!board.mds[me] && !p.mdYes[me] && !p.mdNo[me] && (!p.ends || now < p.ends);
}
// Ek vote ke baad request ki nayi haalat.
export function voted(p, me, yes, board, note = '') {
  const q = { yes: { ...p.yes }, no: { ...p.no }, mdYes: { ...p.mdYes }, mdNo: { ...p.mdNo }, stage: p.stage, status: p.status, note: note || p.note };
  const count = Object.keys(board.mds).length, needed = need(p.type, p.stage, count);
  const advance = () => { const n = after(p.type, p.stage); if (n === 'done') q.status = 'done'; else q.stage = n; };
  if (p.stage === 'reg') {
    (yes ? q.yes : q.no)[me] = true;
    if (yes && Object.keys(q.yes).length >= needed) advance();
    if (!yes && Object.keys(q.no).length >= needed) q.status = 'rejected';
  } else if (p.stage === 'mds') {
    (yes ? q.mdYes : q.mdNo)[me] = true;
    if (yes && Object.keys(q.mdYes).length >= needed) advance();
    if (!yes && Object.keys(q.mdNo).length > count - needed) q.status = 'rejected';
  } else if (yes) advance(); else q.status = 'rejected';
  return q;
}
// Manzoor request (p) se hone wale badlav. ctx: { board, members, teams, article, now }
export function effects(p, ctx) {
  const d = p.data, b = ctx.board, via = p.id, now = ctx.now || Date.now();
  const member = (id, change) => ['update', 'members', id, { ...change, via }];
  const boardOp = change => ['set', 'meta', 'board', { ...b, ...change, via }];
  const mdsWithout = team => Object.fromEntries(Object.entries(b.mds).filter(([, t]) => t !== team));
  switch (p.type) {
    case 'membership': return [['set', 'members', p.subject, { name: p.subjectName, city: d.city || '', country: d.country || '', teamId: '', position: '', status: 'member', until: 0, via }]];
    case 'teamAdd': return [['set', 'teams', p.team, { name: d.name, country: d.country, mdUid: d.mdUid, mdName: d.mdName, status: 'active', via }],
      member(d.mdUid, { teamId: p.team, position: '' }), boardOp({ mds: { ...b.mds, [d.mdUid]: p.team } })];
    case 'teamClose': return [['update', 'teams', p.team, { status: 'closed', via }],
      ...ctx.members.filter(m => m.teamId === p.team).map(m => member(m.id, { teamId: '', position: '' })), boardOp({ mds: mdsWithout(p.team) })];
    case 'mdChange': return [['update', 'teams', p.team, { mdUid: d.mdUid, mdName: d.mdName, via }],
      member(d.mdUid, { teamId: p.team, position: '' }), boardOp({ mds: { ...mdsWithout(p.team), [d.mdUid]: p.team } })];
    case 'join': return [member(p.subject, { teamId: p.team, position: '' })];
    case 'resign': return [member(p.subject, { teamId: '', position: '' })];
    case 'discipline':
      if (d.action === 'suspend') return [member(p.subject, { until: d.until })];
      if (d.action === 'remove') return [member(p.subject, { teamId: '', position: '' })];
      return [member(p.subject, { status: 'banned', teamId: '', position: '' })];
    case 'appeal': return [member(p.subject, { status: 'member', until: 0 })];
    case 'committee': {
      const old = b[d.committee] || [];
      return [boardOp({ [d.committee]: d.op === 'add' ? [...old.filter(x => x !== d.uid), d.uid] : old.filter(x => x !== d.uid) })];
    }
    case 'vp': return [boardOp({ vp: d.uid, vpEnds: now + 90 * 864e5 })];
    case 'removeOfficer': return [boardOp(d.office === 'president' ? { president: '', presidentEnds: 0 } : { vp: '', vpEnds: 0 })];
    case 'article': {
      const old = ctx.article;
      const history = old ? [...(old.history || []), { titleEn: old.titleEn, titleHi: old.titleHi, bodyEn: old.bodyEn, bodyHi: old.bodyHi, at: old.updated, reason: p.reason }] : [];
      return [['set', 'constitution', d.artId, { titleEn: d.titleEn, titleHi: d.titleHi, bodyEn: d.bodyEn, bodyHi: d.bodyHi, removed: d.op === 'remove', updated: now, history, via }]];
    }
    default: return [];
  }
}
