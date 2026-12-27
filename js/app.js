import { createStore, DEMO } from './store.js';
import { t, getLang, setLang } from './i18n.js';
import { parseMatch, matchId } from './csv.js';
import { STAGES, isKO, linkResults, nextRound, champion } from './schedule.js';
import { playerStats, teamTable, POINTS, MIN_INNINGS } from './stats.js';
import * as gov from './gov.js';
import { canSpeak, speaking, speakPage, stopSpeaking, onSpeakChange } from './speak.js';
import { S, L, $, esc, opt, btn, card, say, write, log, newId, emptyBoard, list, submit, uid, isMember, canC, isPres, myTeam, isStaff, suspended } from './ui.js';

let store, user = null, owner = false, showTest = false, draft = null;
const sel = { scope: 'overall', tid: '', cat: 'player', fmt: 'overall', type: 'points' };
let copies = [];
const NA = () => t('na');
const num = v => v === null || v === undefined ? null : Number.isInteger(v) ? String(v) : v.toFixed(2);
const copyBtn = (text, aria, label = t('copy')) => btn('copy', label, { i: copies.push(text) - 1 }, '', aria);
async function rulesFor(tid) {
  const official = { ...POINTS, ...(await store.get('settings', 'official')) };
  return tid ? { ...official, ...(await store.get('settings', tid)) } : official;
}
// Chune hue filter ke hisab se data: list aur profile dono yahi use karte hain.
async function view() {
  const teams = await loadTeams(), ts = (await store.list('tournaments')).filter(x => showTest || !x.test);
  if (sel.scope !== 'tournament' || !ts.some(x => x.id === sel.tid)) sel.tid = sel.scope === 'tournament' ? ts[0]?.id || '' : '';
  const ms = (await loadMatches()).filter(m => (sel.fmt === 'overall' || m.format === sel.fmt) && (sel.scope === 'overall' || m.tournamentId === sel.tid));
  const rules = await rulesFor(sel.tid);
  const tour = ts.find(x => x.id === sel.tid);
  const title = `${t('official')}: ${tour ? tour.name : t('overallR')}, ${t(sel.fmt)}`;
  const names = await linkedNames();
  const stats = list => playerStats(list, rules).map(p => ({ ...p, name: names.get(p.id) || p.name }));
  return { teams, ts, ms, rules, title, stats };
}
function playerList(all, type) {
  let list = all;
  if (type === 'batAvg') list = list.filter(p => p.inns >= MIN_INNINGS && p.batAvg !== null);
  else if (type === 'bowlAvg') list = list.filter(p => p.bowlInns >= MIN_INNINGS && p.bowlAvg !== null);
  else if (type !== 'points') list = list.filter(p => p[type] > 0);
  return list.sort((a, b) => (type === 'bowlAvg' ? a[type] - b[type] : b[type] - a[type]) || a.name.localeCompare(b.name));
}
const fields = p => [
  ['fantasy', num(p.points)], ['oRuns', num(p.runs)], ['oWkts', num(p.wkts)], ['oSixes', num(p.sixes)], ['oFours', num(p.fours)],
  ['cent', num(p.hundreds)], ['half', num(p.fifties)], ['c_batAvg', num(p.batAvg)], ['c_bowlAvg', num(p.bowlAvg)],
  ['sr', num(p.strikeRate)], ['econ', num(p.economy)], ['totalM', num(p.matches)], ['totalI', num(p.inns)], ['notOuts', num(p.notOuts)],
  ['highest', p.best === null ? null : p.best + (p.bestNotOut ? '*' : '')]
];
const teamFields = (r, team, rank) => [
  ['rank', num(rank)], ['team', team?.name ?? null], ['totalPts', num(r?.points ?? null)],
  ['played', num(r?.played ?? null)], ['won', num(r?.won ?? null)], ['lost', num(r?.lost ?? null)], ['shared', num(r?.shared ?? null)],
  ['winPct', r?.played ? (r.won * 100 / r.played).toFixed(1) + '%' : null]
];
const copyText = (title, list) => [title, '', ...list.map(([k, v]) => `${t(k)}: ${v ?? NA()}`)].join('\n');
const statList = (name, list) => `<ul class="stats">${list.map(([k, v]) => `<li><span>${esc(t(k))}: <strong>${esc(v ?? NA())}</strong></span>${v === null ? '' : copyBtn(v, `${t('copy')} ${name} ${t(k)}`)}</li>`).join('')}</ul>`;
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select();
    const ok = document.execCommand('copy'); a.remove();
    if (!ok) return say(t('failed'));
  }
  say(t('copied'));
}
const table = (caption, heads, rows) => rows.length
  ? `<div class="scroll" role="region" tabindex="0" aria-label="${esc(caption)}"><table><caption>${esc(caption)}</caption><thead><tr>${heads.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i === 1 ? `<th scope="row">${c}</th>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : `<p class="note">${esc(t('none'))}</p>`;
const loadTeams = gov.teamsAll;
const loadMatches = async (pending = false) => (await store.list('matches')).filter(m => (showTest || !m.test) && (pending || m.status !== 'pending')).sort((a, b) => b.uploadedAt - a.uploadedAt);
const tname = (teams, id) => teams.find(x => x.id === id)?.name || '?';

const listenText = () => speaking() ? L('Stop listening', 'सुनाना बंद करें') : L('Listen to this page', 'यह page सुनें');
onSpeakChange(() => { const b = $('[data-act=listen]'); if (b) b.textContent = listenText(); });

function chrome(route, waiting = 0) {
  document.documentElement.lang = getLang();
  $('#skip').textContent = t('skip');
  const links = ['home'];
  if (user) links.push(...(isMember() ? ['rankings', 'tournaments', 'matches', 'teams', 'registered', 'board', 'elections', 'complaints', 'constitution', 'requests', 'me'] : ['constitution', 'me']));
  if (user && isStaff()) links.push('manage');
  const names = { registered: L('Members', 'सदस्य'), elections: L('Election', 'चुनाव'), complaints: L('Complaints', 'शिकायतें'), constitution: L('Constitution', 'संविधान'), requests: L('Requests', 'Requests') };
  $('#nav').innerHTML = links.map(l => `<a href="#${l}"${route === l ? ' aria-current="page"' : ''}>${esc(names[l] || t(l))}${l === 'requests' && waiting ? ` (${waiting})` : ''}</a>`).join('');
  const lang = `<label class="row" for="lang">${esc(t('language'))} <select id="lang">${opt('en', 'English', getLang())}${opt('hi', 'हिन्दी', getLang())}</select></label>`;
  let auth;
  if (DEMO) auth = `<label class="row" for="demo">${esc(t('demoAs'))} <select id="demo">${opt('', '-', user?.uid || '')}${Object.values(store.people).map(p => opt(p.uid, p.name, user?.uid)).join('')}</select></label>`;
  else auth = user ? `<span>${esc(user.name)}</span>${btn('signout', t('signout'))}` : btn('signin', t('signin'), {}, 'go');
  $('#top').innerHTML = lang + auth + (canSpeak ? btn('listen', listenText()) : '') + (owner ? `<label class="check"><input type="checkbox" id="showTest"${showTest ? ' checked' : ''}> ${esc(t('showTest'))}</label>` : '');
}

const matchCard = (m, teams, del) => `<article class="card"><h3>${esc(tname(teams, m.teamIds[0]))} v ${esc(tname(teams, m.teamIds[1]))}${m.test ? ` (${esc(t('testTag'))})` : ''}</h3>
<p>${esc(m.result || t(m.outcome === 'draw' ? 'resDraw' : 'resTie'))}<br><span class="note">${esc(m.tournamentName)}, ${esc(m.stage)}, ${esc(t(m.format))}. ${esc(m.playedOn)}. ID ${esc(m.id)}</span></p>
<div class="row"><a class="btn" href="#match/${esc(m.id)}">${esc(t('view'))}</a>${del ? btn('delMatch', t('remove'), { id: m.id }, 'bad', `${t('remove')} ${m.id}`) : ''}</div></article>`;

const pages = {
  async home() {
    const intro = `<h1>${esc(t('home'))}</h1><p>${esc(t('welcome'))}</p>`;
    if (!user) return `${intro}<p>${esc(L('Sign in with Google to read the constitution and become a member.', 'संविधान पढ़ने और सदस्य बनने के लिए Google से साइन इन करें।'))}</p>`;
    if (!isMember()) return `${intro}<p><a class="btn" href="#constitution">${esc(L('Read the constitution', 'संविधान पढ़ें'))}</a></p><p><a class="btn" href="#me">${esc(S.me ? t('me') : L('Membership form', 'सदस्यता form'))}</a></p>`;
    let notes = '';
    const n = await gov.pendingCount();
    if (n) notes += `<p class="card"><a href="#requests">${esc(L(`${n} requests are waiting for your approval`, `${n} requests आपकी मंज़ूरी के इंतज़ार में हैं`))}</a></p>`;
    const soon = S.board.presidentEnds && S.board.presidentEnds - Date.now() < 7 * 864e5;
    if (soon) notes += `<p class="card"><a href="#elections">${esc(L('The President’s term is ending. Election time.', 'प्रेसिडेंट का समय पूरा हो रहा है। चुनाव का समय।'))}</a></p>`;
    for (const a of (await store.list('constitution')).filter(a => Date.now() - a.updated < 14 * 864e5)) notes += `<p class="card"><a href="#constitution">${esc(L('Constitution changed', 'संविधान बदला गया'))}: ${esc(L(a.titleEn, a.titleHi || a.titleEn))}</a></p>`;
    const [ms, teams] = [await loadMatches(), await loadTeams()];
    return `${intro}${notes}<h2>${esc(t('latest'))}</h2>${ms.slice(0, 5).map(m => matchCard(m, teams)).join('') || `<p>${esc(t('none'))}</p>`}`;
  },
  async rankings() {
    const { teams, ts, ms, rules, title, stats } = await view();
    const pick = (id, label, options) => `<label for="${id}">${esc(t(label))}</label><select id="${id}">${options}</select>`;
    const types = ['points', 'runs', 'wkts', 'sixes', 'batAvg', 'bowlAvg', 'fifties', 'hundreds'];
    let rows;
    if (sel.cat === 'team') {
      rows = teamTable(sel.scope === 'tournament' ? ms.filter(m => !isKO(m.stage)) : ms, rules).map((r, i) => {
        const team = teams.find(x => x.id === r.id), name = team?.name || '?';
        return `<li class="card"><p class="pos">${esc(t('rank'))} ${i + 1}</p><h3><a href="#team/${esc(r.id)}">${esc(name)}</a></h3>
<p>${esc(t('totalPts'))}: <strong>${r.points}</strong></p>${statList(name, teamFields(r, team, i + 1).slice(2).filter(f => f[0] !== 'totalPts'))}
<div class="row">${copyBtn(copyText(title, teamFields(r, team, i + 1)), `${t('copy')} ${name} ${t('complete')}`)}</div></li>`;
      });
    } else {
      rows = playerList(stats(ms), sel.type).slice(0, 100).map((p, i) => {
        const team = teams.find(x => x.id === p.teamId)?.name;
        const value = sel.type === 'points' ? `${p.points} ${t('pts')}` : `${t('c_' + sel.type)}: ${num(p[sel.type])}`;
        const full = copyText(title, [['rank', i + 1], ['player', p.name], ['team', team ?? null], ...fields(p)]);
        return `<li class="card"><p class="pos">${esc(t('rank'))} ${i + 1}</p><h3><a href="#player/${encodeURIComponent(p.id)}">${esc(p.name)}</a></h3>
<p>${team ? esc(team) + '<br>' : ''}<strong>${esc(value)}</strong></p><div class="row">${copyBtn(full, `${t('copy')} ${p.name} ${t('complete')}`)}</div></li>`;
      });
    }
    return `<h1>${esc(t('rankings'))}</h1>${pick('fAuth', 'authority', opt('whcc', t('official'), 'whcc'))}
${pick('fScope', 'scope', opt('overall', t('overallR'), sel.scope) + opt('tournament', t('tourR'), sel.scope))}
${sel.scope === 'tournament' ? pick('fTid', 'tournament', ts.map(x => opt(x.id, x.name, sel.tid)).join('') || opt('', t('none'), '')) : ''}
${pick('fCat', 'rankCat', opt('player', t('player'), sel.cat) + opt('team', t('team'), sel.cat))}
${pick('fFmt', 'format', ['overall', 'T10', 'OD', 'TEST'].map(f => opt(f, t(f), sel.fmt)).join(''))}
${sel.cat === 'player' ? pick('fType', 'category', types.map(c => opt(c, t('c_' + c), sel.type)).join('')) : ''}
<h2>${esc(title)}</h2>${sel.cat === 'player' && sel.type.endsWith('Avg') ? `<p class="note">${esc(t('minInns'))}</p>` : ''}
${rows.length ? `<ol class="ranks">${rows.join('')}</ol>` : `<p>${esc(t('noRank'))}</p>`}`;
  },
  async player(id) {
    const { teams, ms, title, stats } = await view();
    const p = stats(ms).find(x => x.id === decodeURIComponent(id || ''));
    if (!p) return `<h1>${esc(t('player'))}</h1><p>${esc(t('noRank'))}</p><p><a class="btn" href="#rankings">${esc(t('back'))}</a></p>`;
    const team = teams.find(x => x.id === p.teamId)?.name;
    return `<p><a class="btn" href="#rankings">${esc(t('back'))}</a></p><h1>${esc(p.name)}</h1><p>${esc(title)}${team ? `<br>${esc(team)}` : ''}</p>
<div class="row">${copyBtn(copyText(title, [['player', p.name], ['team', team ?? null], ...fields(p)]), `${t('copyAll')}: ${p.name}`, t('copyAll'))}</div>${statList(p.name, fields(p))}`;
  },
  async team(id) {
    const { teams, ts, ms, rules, title } = await view();
    const team = teams.find(x => x.id === id);
    if (!team) return `<h1>${esc(t('none'))}</h1>`;
    const table_ = teamTable(sel.scope === 'tournament' ? ms.filter(m => !isKO(m.stage)) : ms, rules), i = table_.findIndex(r => r.id === id);
    const list = teamFields(table_[i], team, i < 0 ? null : i + 1);
    const squad = (await gov.members()).filter(m => m.teamId === id).sort((a, b) => a.name.localeCompare(b.name));
    const playersHtml = `<h2>${esc(t('players'))}</h2><p>${esc(t('md'))}: ${esc(team.mdName)}</p><ul>${squad.map(m => `<li>${esc(m.name)}${m.position ? `, ${esc(gov.posName(m.position))}` : ''}${suspended(m) ? ` (${esc(L('suspended', 'निलंबित'))})` : ''}</li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul>`;
    const history = [];
    for (const x of ts) {
      const tm = ms.filter(m => m.tournamentId === x.id);
      const tt = teamTable(tm.filter(m => !isKO(m.stage)), await rulesFor(x.id)), k = tt.findIndex(r => r.id === id);
      if (k >= 0) history.push([k + 1, esc(x.name), tt[k].played, tt[k].won, tt[k].points]);
    }
    return `<p><a class="btn" href="#rankings">${esc(t('back'))}</a></p><h1>${esc(team.name)}</h1>${playersHtml}<p>${esc(title)}</p>
<div class="row">${copyBtn(copyText(title, list), `${t('copyAll')}: ${team.name}`, t('copyAll'))}</div>${statList(team.name, list)}
<h2>${esc(t('history'))}</h2>${table(`${team.name}: ${t('history')}`, [t('rank'), t('tournament'), t('mt'), t('won'), t('pts')], history)}
<h2>${esc(t('matches'))}</h2>${ms.filter(m => m.teamIds.includes(id)).map(m => matchCard(m, teams)).join('') || `<p>${esc(t('none'))}</p>`}`;
  },
  async tournaments() {
    const ts = (await store.list('tournaments')).filter(x => showTest || !x.test);
    return `<h1>${esc(t('tournaments'))}</h1>` + (ts.map(x => `<section class="card"><h2><a href="#tournament/${esc(x.id)}">${esc(x.name)}${x.test ? ` (${esc(t('testTag'))})` : ''}</a></h2><p>${esc(t(x.format))}. ${esc(t('ty_' + (x.type || 'league')))}</p></section>`).join('') || `<p>${esc(t('none'))}</p>`);
  },
  async tournament(id) {
    const x = await store.get('tournaments', id);
    if (!x || (x.test && !showTest)) return `<h1>${esc(t('none'))}</h1>`;
    const teams = await loadTeams(), ms = (await loadMatches()).filter(m => m.tournamentId === id);
    const fixtures = await fixturesOf(id), squads = await store.list('squads', 'tid', id);
    const rows = teamTable(ms.filter(m => !isKO(m.stage)), await rulesFor(id));
    const win = champion(x.type || 'league', fixtures, ms, rows);
    const items = linkResults(fixtures, ms).map(f => `<li class="card"><h3>${esc(f.stage)}: ${esc(fxName(teams, f))}</h3><p>${f.bye ? '' : esc(f.at ? new Date(f.at).toLocaleString() : t('noTime'))}${f.venue ? `, ${esc(f.venue)}` : ''}${f.match ? `<br>${esc(f.match.result)} <a href="#match/${esc(f.match.id)}">${esc(t('view'))}</a>` : ''}</p></li>`).join('');
    return `<p><a class="btn" href="#tournaments">${esc(t('tournaments'))}</a></p><h1>${esc(x.name)}${x.test ? ` (${esc(t('testTag'))})` : ''}</h1><p>${esc(t(x.format))}. ${esc(t('ty_' + (x.type || 'league')))}</p>
${win ? `<p class="card"><strong>${esc(t('champion'))}: ${esc(tname(teams, win))}</strong></p>` : ''}
<h2>${esc(t('ptable'))}</h2>${table(`${x.name}: ${t('ptable')}`, [t('rank'), t('team'), t('mt'), t('won'), t('lost'), t('shared'), t('pts'), 'NRR'], rows.map((r, i) => [i + 1, esc(tname(teams, r.id)), r.played, r.won, r.lost, r.shared, r.points, r.nrr.toFixed(2)]))}
<h2>${esc(t('schedule'))}</h2>${items ? `<ul class="ranks">${items}</ul>` : `<p>${esc(t('none'))}</p>`}
<h2>${esc(t('squads'))}</h2>${squads.map(q => `<h3>${esc(tname(teams, q.teamId))}</h3><ul>${q.players.map(pl => `<li>${esc(pl.name)}${pl.id === q.captain ? ` (${esc(t('captain'))})` : ''}</li>`).join('')}</ul>`).join('') || `<p>${esc(t('none'))}</p>`}`;
  },
  async matches() {
    const all = await loadMatches(true), teams = await loadTeams(), staff = canC('match');
    const waiting = staff ? all.filter(m => m.status === 'pending') : [];
    return `<h1>${esc(t('matches'))}</h1>${waiting.length ? `<h2>${esc(L('Waiting for second check', 'दूसरी जाँच के इंतज़ार में'))}</h2>${(await Promise.all(waiting.map(async m => matchCard(m, teams, true) + `<details><summary>${esc(L('Show full calculation', 'पूरा हिसाब देखें'))}: ${esc(m.id)}</summary>${await breakdown(m, m.tournamentId)}</details>` + (owner || m.by !== uid() ? `<div class="row">${btn('confirmMatch', L('Correct, add to rankings', 'सही है, रैंकिंग में जोड़ें'), { id: m.id }, 'go', `${L('Confirm match', 'मैच पक्का करें')} ${m.id}`)}</div>` : `<p class="note">${esc(L('Another match committee member must confirm it.', 'मैच कमेटी का दूसरा सदस्य इसे पक्का करेगा।'))}</p>`)))).join('')}<h2>${esc(t('matches'))}</h2>` : ''}${all.filter(m => m.status !== 'pending').map(m => matchCard(m, teams, staff)).join('') || `<p>${esc(t('none'))}</p>`}`;
  },
  async match(id) {
    const m = await store.get('matches', id), teams = await loadTeams();
    if (!m) return `<h1>${esc(t('none'))}</h1>`;
    return `<h1>${esc(tname(teams, m.teamIds[0]))} v ${esc(tname(teams, m.teamIds[1]))}</h1><p>${esc(m.result)}${m.potm ? `<br>${esc(t('potm'))}: ${esc(m.potm)}` : ''}</p>` +
      m.innings.map((inn, n) => `<h2>${n + 1}. ${esc(inn.team)} ${esc(t('batting'))}: ${inn.runs}/${inn.wkts}</h2>` +
        table(`${inn.team} ${t('batting')}`, ['#', t('player'), t('runs'), t('balls'), t('fours'), t('sixes')],
          inn.bat.map((b, i) => [i + 1, esc(b.name) + (b.out ? '' : ` (${esc(t('notout'))})`), b.runs, b.balls, b.fours, b.sixes])) +
        table(`${inn.team}: ${t('bowling')}`, ['#', t('player'), t('overs'), t('runs'), t('wkts')],
          inn.bowl.map((b, i) => [i + 1, esc(b.name), `${Math.floor(b.balls / 6)}.${b.balls % 6}`, b.runs, b.wkts]))).join('');
  },
  ...gov.pages,
  async manage(part) {
    let out = await gov.pages.manage(part);
    if (!user || !isStaff() || !part) return out;
    const teams = await loadTeams();
    if (part === 'team' && myTeam()) out += await squadTools(teams.filter(x => x.id === myTeam()));
    if (part === 'registration' && canC('registration')) out += await squadTools(teams);
    if (part === 'match' && gov.canSee('match')) out += canC('match') ? await matchTools(teams) + await linkTools(teams) + await rulesTool() : await matchView(teams) + await linkTools(teams, true);
    return out;
  }
};

const RULE_KEYS = ['run', 'ball', 'wicket', 'bowled', 'conceded', 'out', 'four', 'six', 'teamWin', 'potm', 'tableWin', 'tableShared'];
let ruleTarget = 'official';
async function rulesTool() {
  const ts = (await store.list('tournaments')).filter(x => owner || !x.test);
  const cur = await rulesFor(ruleTarget === 'official' ? '' : ruleTarget);
  return card(t('rulesT'), `<label for="ruleFor">${esc(t('rulesFor'))}</label><select id="ruleFor">${opt('official', t('official'), ruleTarget)}${ts.map(x => opt(x.id, x.name, ruleTarget)).join('')}</select>
<form data-form="rules">${RULE_KEYS.map(k => `<label for="p-${k}">${esc(t('r_' + k))}</label><input id="p-${k}" name="${k}" type="number" inputmode="decimal" step="any" min="0" max="1000" data-req value="${cur[k]}">`).join('')}<div class="row"><button class="go">${esc(t('save'))}</button></div></form>`);
}

const fixturesOf = async tid => (await store.list('fixtures', 'tid', tid)).sort((a, b) => (a.round || 1) - (b.round || 1) || String(a.at).localeCompare(String(b.at)) || a.id.localeCompare(b.id));
const fxName = (teams, f) => f.bye ? `${tname(teams, f.a)}: ${t('bye')}` : `${tname(teams, f.a)} v ${tname(teams, f.b)}`;
let manageTid = '';
function download(name, data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `${name}.json`; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function backup(tid) {
  const data = { savedAt: new Date().toISOString(), tournament: await store.get('tournaments', tid), fixtures: await fixturesOf(tid),
    squads: await store.list('squads', 'tid', tid), matches: await store.list('matches', 'tournamentId', tid), rules: await rulesFor(tid) };
  download(`WHCC backup ${tid}`, data);
  return data;
}
async function scheduleTools(teams) {
  const ts = (await store.list('tournaments')).filter(x => owner || !x.test);
  if (!ts.some(x => x.id === manageTid)) manageTid = ts[0]?.id || '';
  const x = ts.find(k => k.id === manageTid);
  if (!x) return '';
  const fixtures = await fixturesOf(x.id), stages = x.stages;
  const teamOpts = opt('', '-', '') + x.teamIds.map(id => opt(id, tname(teams, id))).join('');
  const rows = fixtures.map(f => {
    const name = `${f.stage}: ${fxName(teams, f)}`;
    return `<form data-form="fixtureTime" data-id="${esc(f.id)}"><fieldset><legend>${esc(name)}</legend>${f.bye ? '' : `<label for="at-${esc(f.id)}">${esc(t('when'))}</label><input id="at-${esc(f.id)}" name="at" type="datetime-local" value="${esc(f.at)}"><label for="ve-${esc(f.id)}">${esc(t('venue'))}</label><input id="ve-${esc(f.id)}" name="venue" maxlength="60" value="${esc(f.venue)}">`}
<div class="row">${f.bye ? '' : `<button aria-label="${esc(`${t('save')}: ${name}`)}">${esc(t('save'))}</button>`}${btn('delFixture', t('remove'), { id: f.id }, 'bad', `${t('remove')}: ${name}`)}</div></fieldset></form>`;
  }).join('');
  return card(t('schedule'), `<label for="manageT">${esc(t('tournament'))}</label><select id="manageT">${ts.map(k => opt(k.id, k.name, manageTid)).join('')}</select>
<div class="row">${btn('autoFixtures', t(fixtures.length ? 'nextRound' : 'autoSchedule'), { id: x.id }, 'go')}</div>${rows}
<form data-form="fixture"><h3>${esc(t('addMatch'))}</h3><label for="xs">${esc(t('stage'))}</label><select id="xs" name="stage">${stages.map(k => opt(k, k)).join('')}</select>
<label for="xa">${esc(t('team'))} 1</label><select id="xa" name="a" data-req>${teamOpts}</select><label for="xb">${esc(t('team'))} 2</label><select id="xb" name="b" data-req>${teamOpts}</select>
<div class="row"><button>${esc(t('addMatch'))}</button></div></form>
<h3>${esc(t('backup'))}</h3><div class="row">${btn('backup', t('backup'), { id: x.id }, '', `${t('backup')}: ${x.name}`)}${btn('delTour', t('delTour'), { id: x.id }, 'bad', `${t('delTour')}: ${x.name}`)}</div>`);
}
async function squadTools(teams) {
  const ts = (await store.list('tournaments')).filter(x => owner || !x.test), players = (await gov.members()).filter(m => m.status === 'member' && !suspended(m)).map(m => ({ id: m.id, name: m.name, teamId: m.teamId }));
  const mine = teams.filter(x => x.status === 'active' && (canC('registration') || x.mdUid === user.uid));
  let out = '';
  for (const x of ts) for (const team of mine.filter(k => x.teamIds.includes(k.id))) {
    const id = `${x.id}_${team.id}`, old = await store.get('squads', id);
    const list = players.filter(p => p.teamId === team.id);
    out += `<form data-form="squad" data-tid="${esc(x.id)}" data-team="${esc(team.id)}"><fieldset><legend>${esc(x.name)}: ${esc(team.name)}</legend>
${list.map(p => `<label class="check"><input type="checkbox" name="p" value="${esc(p.id)}" data-name="${esc(p.name)}"${old?.players.some(k => k.id === p.id) ? ' checked' : ''}> ${esc(p.name)}</label>`).join('') || `<p>${esc(t('noPlayers'))}</p>`}
<label for="cap-${esc(id)}">${esc(t('captain'))}</label><select id="cap-${esc(id)}" name="captain" data-req>${opt('', '-', '')}${list.map(p => opt(p.id, p.name, old?.captain)).join('')}</select>
<div class="row"><button aria-label="${esc(`${t('save')}: ${x.name}, ${team.name}`)}">${esc(t('save'))}</button></div></fieldset></form>`;
  }
  return out ? card(t('squads'), `<p class="note">${esc(t('squadNote'))}</p>${out}`) : '';
}

const links = async () => new Map((await store.list('gamers')).map(g => [g.id, g.uid]));
async function linkedNames() {
  const ms = await gov.members(), map = new Map();
  for (const [gid, who] of await links()) { const x = ms.find(k => k.id === who); if (x) map.set(gid, x.name); }
  return map;
}
const overs = b => `${Math.floor(b / 6)}.${b % 6}`;
const playerIds = m => new Map(m.innings.flatMap(i => [...i.bat, ...i.bowl]).map(p => [p.id, p.name]));
// Poora hisaab: save aur confirm se pehle committee isi ko jaanchti hai.
async function breakdown(m, tid) {
  const rules = await rulesFor(tid), names = await linkedNames();
  const rows = playerStats([m], rules).sort((a, b) => b.points - a.points);
  const items = rows.map(p => {
    const name = names.get(p.id) || p.name;
    const bits = [];
    if (p.inns) bits.push(`${t('runs')}: ${p.runs}, ${t('balls')}: ${p.balls}, ${t('fours')}: ${p.fours}, ${t('sixes')}: ${p.sixes}${p.outs ? '' : `, ${t('notout')}`}`);
    if (p.bowlInns) bits.push(`${t('bowling')}: ${t('overs')} ${overs(p.bowlBalls)}, ${t('runs')} ${p.conceded}, ${t('wkts')} ${p.wkts}`);
    return `<li class="card"><h4>${esc(name)}</h4><p>${bits.map(esc).join('<br>')}<br><strong>${esc(L('Fantasy points', 'Fantasy points'))}: ${p.points}</strong></p></li>`;
  });
  const teamPts = m.teamNames.map(n => `${n}: ${m.outcome === 'win' ? (m.winner === n ? rules.tableWin : 0) : m.outcome === 'unknown' ? '?' : rules.tableShared} ${t('pts')}`);
  return `<h3>${esc(L('Full calculation', 'पूरा हिसाब'))}</h3><ul>${m.innings.map(i => `<li>${esc(i.team)}: ${i.runs}/${i.wkts}</li>`).join('')}</ul><p>${esc(m.result)} ${esc(m.playedOn)}</p><p>${esc(L('Team table points', 'टीम के अंक'))}: ${esc(teamPts.join(', '))}</p><ul class="ranks">${items.join('')}</ul>`;
}
const freeMembers = async () => {
  const used = new Set((await links()).values());
  return (await gov.members()).filter(m => m.status === 'member' && !used.has(m.id)).sort((a, b) => a.name.localeCompare(b.name));
};
const memberPick = (id, name, label, members, guess) => `<label for="${esc(id)}">${esc(label)}</label><select id="${esc(id)}" name="${esc(name)}">${opt('', L('Not a member yet', 'अभी member नहीं'), '')}${members.map(x => opt(x.id, x.name, members.find(k => k.name.toLowerCase() === guess?.toLowerCase())?.id)).join('')}</select>`;
// Upload ke waqt: bina jude IDs ke liye member chunne ke option.
async function linkPickers(m) {
  const linked = await links(), names = await linkedNames(), ms = await gov.members(), free = await freeMembers();
  const out = [...playerIds(m)].map(([gid, name]) => {
    const x = ms.find(k => k.id === linked.get(gid));
    if (!linked.has(gid)) return memberPick(`ln-${gid}`, `link_${gid}`, `${name}: ${L('which member?', 'कौन सा member?')}`, free);
    const flag = x?.status === 'banned' ? L('banned', 'बैन') : suspended(x) ? L('suspended', 'निलंबित') : '';
    return `<p>${esc(name)} = ${esc(names.get(gid) || '?')}${flag ? ` <strong>(${esc(flag)})</strong>` : ''}</p>`;
  });
  return `<h3>${esc(L('Players and members', 'खिलाड़ी और members'))}</h3>${out.join('')}`;
}
// Sirf match committee aur owner: bina jude khiladi, aur jude hue.
async function linkTools(teams, readOnly) {
  const linked = await links(), names = await linkedNames(), free = await freeMembers();
  const all = await loadMatches(true);
  const stats = playerStats(all).map(p => ({ ...p, csv: p.name, last: all.find(m => playerIds(m).has(p.id))?.playedOn || '' }));
  const open = stats.filter(p => !linked.has(p.id)).sort((a, b) => a.csv.localeCompare(b.csv));
  const unlinked = list(open.map(p => `<li class="card"><h3>${esc(p.csv)}</h3><p>${esc(t('team'))}: ${esc(teams.find(x => x.id === p.teamId)?.name || '?')}<br>${esc(t('mt'))}: ${p.matches}, ${esc(t('runs'))}: ${p.runs}, ${esc(t('wkts'))}: ${p.wkts}<br>${esc(L('Last match', 'आख़िरी मैच'))}: ${esc(p.last)}</p>${readOnly ? '' : `<form data-form="link" data-id="${esc(p.id)}">${memberPick(`lk-${p.id}`, 'uid', L('Member', 'सदस्य'), free)}${submit(L('Link', 'जोड़ें'), 'go', `${L('Link', 'जोड़ें')}: ${p.csv}`)}</form>`}</li>`));
  const done = [...linked.keys()].map(gid => {
    const label = `${stats.find(p => p.id === gid)?.csv || gid} = ${names.get(gid) || '?'}`;
    return `<li><p>${esc(label)}</p>${readOnly ? '' : btn('unlink', L('Remove link', 'जोड़ हटाएँ'), { id: gid }, 'bad', `${L('Remove link', 'जोड़ हटाएँ')}: ${label}`)}</li>`;
  });
  return card(`${L('Players not linked to a member', 'बिना जुड़े खिलाड़ी')}: ${open.length}`, unlinked) +
    card(L('Linked players', 'जुड़े हुए खिलाड़ी'), `<details><summary>${esc(L('Show the list', 'सूची दिखाएँ'))}: ${done.length}</summary><ul>${done.join('')}</ul></details>`);
}
// President aur MD ke liye: sirf dekhna.
async function matchView(teams) {
  const ts = (await store.list('tournaments')).filter(x => !x.test), ms = await gov.members();
  const who = id => ms.find(k => k.id === id)?.name || L('Owner', 'Owner');
  const matches = (await loadMatches(true)).slice(0, 20);
  return card(t('tournaments'), list(ts.map(x => `<li class="card"><p><a href="#tournament/${esc(x.id)}">${esc(x.name)}</a> (${esc(t(x.format))})</p></li>`))) +
    card(L('Match uploads and checks', 'Match upload और जाँच'), list(matches.map(m => `<li class="card"><h3>${esc(tname(teams, m.teamIds[0]))} v ${esc(tname(teams, m.teamIds[1]))}</h3><p>${esc(m.playedOn)}<br>${esc(L('Uploaded by', 'Upload किया'))}: ${esc(who(m.by))}<br>${m.status === 'pending' ? esc(L('Waiting for second check', 'दूसरी जाँच के इंतज़ार में')) : m.confirmedBy ? `${esc(L('Checked by', 'जाँचा'))}: ${esc(who(m.confirmedBy))}` : ''}</p></li>`)));
}
async function matchTools(teams) {
  const ts = (await store.list('tournaments')).filter(x => owner || !x.test);
  const approved = teams.filter(x => x.status === 'active');
  let out = card(t('newT'), `<form data-form="tournament"><label for="nName">${esc(t('tName'))}</label><input id="nName" name="name" data-req maxlength="60">
<label for="nFmt">${esc(t('format'))}</label><select id="nFmt" name="format">${['T10', 'OD', 'TEST'].map(f => opt(f, t(f))).join('')}</select>
<label for="nType">${esc(t('ttype'))}</label><select id="nType" name="type">${['both', 'league', 'knockout'].map(k => opt(k, t('ty_' + k))).join('')}</select>
<fieldset><legend>${esc(t('pickTeams'))}</legend>${approved.map(x => `<label class="check"><input type="checkbox" name="team" value="${esc(x.id)}"> ${esc(x.name)}</label>`).join('') || esc(t('none'))}</fieldset>
${owner ? `<label class="check"><input type="checkbox" name="test"> ${esc(t('testT'))}</label>` : ''}<div class="row"><button class="go">${esc(t('create'))}</button></div></form>`);
  let body = `<form data-form="read"><label for="uT">${esc(t('tournament'))}</label><select id="uT" name="tid" data-req>${opt('', '-', draft?.t.id || '')}${ts.map(x => opt(x.id, `${x.name} (${t(x.format)})`, draft?.t.id)).join('')}</select>
<label for="uF">${esc(t('file'))}</label><input id="uF" name="file" type="file" accept=".csv,text/csv" data-req><div class="row"><button>${esc(t('readFile'))}</button></div></form>`;
  if (draft) {
    const { m, t: tour } = draft;
    const choices = tour.teamIds.map(id => ({ id, name: tname(teams, id) }));
    const expect = { T10: 10, OD: 18, TEST: 50 }[tour.format];
    body += `<form data-form="saveMatch"><h3 id="checkH" tabindex="-1">${esc(t('check'))}</h3>
${await breakdown(m, tour.id)}${await linkPickers(m)}
${m.overs !== expect ? `<p><strong>${esc(t('oversWarn'))}</strong></p>` : ''}
${m.teamNames.map((n, i) => `<label for="ct${i}">${esc(t('csvTeam'))} "${esc(n)}" = ${esc(t('team'))}</label><select id="ct${i}" name="team${i}" data-req>${opt('', '-', '')}${choices.map(c => opt(c.id, c.name, choices.find(k => k.name.toLowerCase() === n.toLowerCase())?.id)).join('')}</select>`).join('')}
<label for="sg">${esc(t('stage'))}</label><select id="sg" name="stage">${tour.stages.map(s => opt(s, s)).join('')}</select>
${m.outcome === 'unknown' ? `<label for="rs">${esc(t('resultL'))}</label><select id="rs" name="outcome" data-req>${opt('', '-', '')}${opt('0', `${m.teamNames[0]}: ${t('won')}`)}${opt('1', `${m.teamNames[1]}: ${t('won')}`)}${opt('draw', t('resDraw'))}${opt('tie', t('resTie'))}</select>` : ''}
<div class="row"><button class="go">${esc(t('saveMatch'))}</button>${btn('cancelDraft', L('Cancel', 'रद्द करें'))}</div></form>`;
  }
  return out + await scheduleTools(teams) + card(t('upload'), body);
}

async function refresh() {
  S.me = await store.get('members', user.uid);
  const { id, ...board } = (await store.get('meta', 'board')) || {};
  S.board = { ...emptyBoard(), ...board };
}
S.board = emptyBoard();
let seq = 0;
async function render(focus) {
  const [route, ...rest] = (location.hash.slice(1) || 'home').split('/');
  const arg = rest.join('/') || undefined;
  let page = pages[route] ? route : 'home';
  const mine = ++seq;
  if (user) await refresh();
  // Bina sign-in kuch nahi; non-member sirf constitution aur apna form.
  if (!user) page = page === 'constitution' || page === 'me' ? page : 'home';
  else if (!isMember() && !['home', 'constitution', 'me'].includes(page)) page = 'me';
  const keep = document.activeElement?.id;
  const waiting = user && isMember() ? await gov.pendingCount().catch(() => 0) : 0;
  if (mine !== seq) return;
  chrome(['player', 'team'].includes(page) ? 'rankings' : page === 'tournament' ? 'tournaments' : page, waiting);
  copies = [];
  let html;
  try { html = await pages[page](arg); }
  catch (e) { console.error(e); html = `<h1>${esc(t('failed'))}</h1>`; }
  if (mine !== seq) return;
  $('#main').innerHTML = html;
  // TalkBack focus kabhi gayab na ho.
  if (focus === 'page') $('#main').focus();
  else if (focus === 'check') $('#checkH')?.focus();
  else if (keep && document.getElementById(keep)) document.getElementById(keep).focus();
  else if (focus === 'action') $('#main').focus();
}

// Sign in ki aam dikkatein saaf shabdon mein; baaki error ka code saath dikhao taaki wajah pata chale.
const AUTH_HELP = {
  'auth/popup-blocked': ['The browser blocked the sign-in window. Allow pop-ups for this site and try again.', 'Browser ने sign in वाली window रोक दी। इस site के लिए pop-up चालू करके दोबारा कोशिश करें।'],
  'auth/popup-closed-by-user': ['The sign-in window closed before sign-in finished. Try again.', 'Sign in पूरा होने से पहले window बंद हो गई। दोबारा कोशिश करें।'],
  'auth/network-request-failed': ['Network problem. Check the internet and try again.', 'Network की दिक्कत। Internet जाँचकर दोबारा कोशिश करें।'],
  'auth/internal-error': ['Sign in could not open. Close the site and open it again, then sign in.', 'Sign in nahi khul paya. Site band karke dobara kholo, phir sign in karo.'],
  'auth/unauthorized-domain': ['This address is not allowed for sign in yet. Add it in Firebase Authentication settings.', 'Ye address sign in ke liye allowed nahi hai. Firebase Authentication ki settings mein jodo.']
};
const fail = e => {
  console.error(e);
  if (e.code === 'permission-denied') return say(t('denied'));
  const code = e.code || e.message || '';
  say(`${AUTH_HELP[code] ? L(...AUTH_HELP[code]) : t('failed')} (${code})`);
};

document.addEventListener('click', async e => {
  if (e.target.id === 'skip') { e.preventDefault(); $('#main').focus(); return; }
  const jump = e.target.closest('a[data-jump]');
  if (jump) { e.preventDefault(); document.getElementById(jump.dataset.jump)?.focus(); return; }
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const { act, id } = b.dataset;
  try {
    if (act === 'listen') return speakPage($('#main'), () => say(L('Could not speak. Check text-to-speech in your phone settings.', 'आवाज़ नहीं चल पाई। Phone की settings में text-to-speech जाँचें।')));
    if (act === 'signin') return await store.signIn();
    if (act === 'signout') return await store.signOut();
    if (act === 'copy') return await copy(copies[b.dataset.i]);
    if (act === 'backup') { await backup(id); return say(t('backedUp')); }
    if (['delMatch', 'delFixture', 'delTour', 'ownerDrop', 'declare', 'unlink'].includes(act)) if (!confirm(t('sure'))) return;
    // Ye buttons page dobara nahi banate, warna likha hua text, recording aur khuli jankari mit jati hai.
    if (['who', 'voiceRec', 'voicePlay'].includes(act)) return await gov.actions[act](b.dataset);
    b.disabled = true;
    if (gov.actions[act]) await gov.actions[act](b.dataset);
    if (act === 'cancelDraft') draft = null;
    if (act === 'unlink') await write([['del', 'gamers', id]], `player link removed ${id}`);
    if (act === 'confirmMatch') await write([['update', 'matches', id, { status: 'final', confirmedBy: uid() }]], `match confirmed ${id}`);
    if (act === 'delMatch') { download(`WHCC match ${id}`, await store.get('matches', id)); await write([['del', 'matches', id]], `match deleted ${id}`); }
    if (act === 'delFixture') await write([['del', 'fixtures', id]], `fixture deleted ${id}`);
    if (act === 'delTour') {
      const d = await backup(id);
      const ops = [...d.matches.map(m => ['del', 'matches', m.id]), ...d.fixtures.map(f => ['del', 'fixtures', f.id]), ...d.squads.map(q => ['del', 'squads', q.id]), ['del', 'tournaments', id]];
      for (let i = 0; i < ops.length; i += 400) await store.batch(ops.slice(i, i + 400));
      await write([], `tournament deleted ${id}`);
    }
    if (act === 'autoFixtures') {
      const x = await store.get('tournaments', id), ms = (await store.list('matches', 'tournamentId', id));
      const next = nextRound(x.type || 'league', x.teamIds, await fixturesOf(id), ms, teamTable(ms.filter(m => !isKO(m.stage)), await rulesFor(id)));
      if (next.why) { b.disabled = false; return say(t(next.why)); }
      await write(next.list.map(f => ['set', 'fixtures', newId('F'), { ...f, tid: id }]), `schedule made ${id}`);
    }
    await render('action');
  } catch (err) { b.disabled = false; fail(err); }
});

document.addEventListener('change', async e => {
  const { id, value } = e.target;
  if (id === 'lang') { stopSpeaking(); setLang(value); await render(); }
  else if (id === 'demo') { value ? await store.signIn(value) : await store.signOut(); }
  else if (id === 'showTest') { showTest = e.target.checked; await render(); }
  else if (id === 'ruleFor') { ruleTarget = value; await render(); }
  else if (id === 'manageT') { manageTid = value; await render(); }
  else {
    const key = { fScope: 'scope', fTid: 'tid', fCat: 'cat', fFmt: 'fmt', fType: 'type' }[id];
    if (key) { sel[key] = value; await render(); }
  }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, d = new FormData(f), kind = f.dataset.form;
  const val = k => String(d.get(k) || '').trim();
  const pressed = e.submitter?.value || '';
  if (['force', 'kill'].includes(pressed) && !confirm(t('sure'))) return;
  // Browser ka "required" TalkBack par har khali field ko "Invalid entry" bulwata hai, isliye jaanch yahan.
  const empty = [...f.querySelectorAll('[data-req]')].find(x => x.type === 'checkbox' ? !x.checked : x.type === 'file' ? !x.files.length : !x.value.trim());
  if (empty) { say(`${L('Please fill this', 'यह भरें')}: ${empty.labels?.[0]?.textContent.trim() || empty.name}`); empty.focus(); return; }
  const button = e.submitter || f.querySelector('button'); button.disabled = true;
  let focus = 'action';
  try {
    if (gov.forms[kind]) {
      if (await gov.forms[kind]({ f, d, val, pressed }) === false) { button.disabled = false; return; }
    } else if (kind === 'link') {
      const who = val('uid');
      if (!who) { say(L('Choose a member.', 'सदस्य चुनें।')); button.disabled = false; return; }
      await write([['set', 'gamers', f.dataset.id, { uid: who, by: uid(), at: Date.now() }]], `player linked ${f.dataset.id}`);
    } else if (kind === 'fixtureTime') {
      await write([['update', 'fixtures', f.dataset.id, { at: val('at'), venue: val('venue') }]], `fixture time set ${f.dataset.id}`);
    } else if (kind === 'fixture') {
      if (val('a') === val('b')) { say(t('twoTeams')); button.disabled = false; return; }
      const old = await fixturesOf(manageTid), stage = val('stage');
      const round = old.find(k => k.stage === stage)?.round || Math.max(0, ...old.map(k => k.round || 1)) + (isKO(stage) ? 1 : 0) || 1;
      await write([['set', 'fixtures', newId('F'), { tid: manageTid, stage, a: val('a'), b: val('b'), bye: false, round, at: '', venue: '' }]], `fixture added ${manageTid}`);
    } else if (kind === 'squad') {
      const players = [...f.querySelectorAll('input[name=p]:checked')].map(c => ({ id: c.value, name: c.dataset.name }));
      if (players.length < 2 || players.length > 15 || !players.some(k => k.id === val('captain'))) { say(t('squadBad')); button.disabled = false; return; }
      const { tid, team } = f.dataset;
      await write([['set', 'squads', `${tid}_${team}`, { tid, teamId: team, players, captain: val('captain') }]], `squad saved ${tid} ${team}`);
    } else if (kind === 'rules') {
      await write([['set', 'settings', ruleTarget, Object.fromEntries(RULE_KEYS.map(k => [k, Number(val(k))]))]], `point rules changed ${ruleTarget}`);
    } else if (kind === 'tournament') {
      const teamIds = d.getAll('team'), type = val('type');
      if (teamIds.length < 2) { say(t('twoTeams')); button.disabled = false; return; }
      await write([['set', 'tournaments', 'R' + Date.now().toString(36).toUpperCase(), { name: val('name'), format: val('format'), type, stages: STAGES[type], teamIds, test: d.has('test') }]], `tournament created ${val('name')}`);
    } else if (kind === 'read') {
      const tour = await store.get('tournaments', val('tid'));
      let m;
      try { const file = d.get('file'); if (file.size > 200000) throw 0; m = parseMatch(await file.text()); }
      catch { say(t('badCsv')); button.disabled = false; return; }
      draft = { m, t: tour }; focus = 'check';
    } else if (kind === 'saveMatch') {
      const { m, t: tour } = draft;
      const teamIds = [val('team0'), val('team1')];
      if (teamIds[0] === teamIds[1]) { say(t('twoTeams')); button.disabled = false; return; }
      const pick = val('outcome');
      if (pick) { if (pick === '0' || pick === '1') { m.outcome = 'win'; m.winner = m.teamNames[+pick]; } else m.outcome = pick; }
      const id = await matchId(m);
      if (await store.get('matches', id)) { say(t('dup')); button.disabled = false; return; }
      const picks = [...playerIds(m).keys()].map(gid => [gid, val(`link_${gid}`)]).filter(x => x[1]);
      if (new Set(picks.map(x => x[1])).size !== picks.length) { say(L('One member is chosen for two players.', 'एक ही member दो खिलाड़ियों के लिए चुना गया है।')); button.disabled = false; return; }
      await write([['create', 'matches', id, { ...m, teamIds, stage: val('stage'), tournamentId: tour.id, tournamentName: tour.name, format: tour.format, test: tour.test, uploadedAt: Date.now(), status: 'pending', by: uid() }]], `match uploaded ${id}`);
      draft = null;
      // Ek-ek karke: Firestore rules ek batch mein zyada members check nahin karne dete.
      for (const [gid, who] of picks) await store.batch([['set', 'gamers', gid, { uid: who, by: uid(), at: Date.now() }]]);
    }
    await render(focus);
  } catch (err) { button.disabled = false; fail(err); }
});

window.addEventListener('hashchange', () => { stopSpeaking(); render('page'); });
window.addEventListener('pagehide', stopSpeaking);

(async () => {
  try {
    store = S.store = await createStore();
    await store.init(async u => {
      try {
        user = S.user = u; owner = S.owner = false; S.me = null; S.board = emptyBoard(); showTest = false; draft = null;
        if (u) owner = S.owner = await store.isOwner();
        if (DEMO) $('#status').textContent = t('demo');
        await render();
      } catch (e) { fail(e); await render(); }
    });
  } catch (e) { console.error(e); $('#main').innerHTML = `<h1>${esc(t('failed'))}</h1>`; }
})();
