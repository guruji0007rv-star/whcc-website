import { createStore, DEMO } from './store.js';
import { t, getLang, setLang } from './i18n.js';
import { parseMatch, matchId } from './csv.js';
import { playerStats, teamTable, MIN_INNINGS } from './stats.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let store, user = null, owner = false, role = {}, showTest = false, draft = null;
const sel = { fmt: 'overall', cat: 'points', tid: '' };
const can = p => owner || !!role[p];
const admin = () => owner || !!role.president;
const say = m => { $('#status').textContent = ''; setTimeout(() => { $('#status').textContent = m; }, 60); };
const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
const btn = (act, label, data = {}, cls = '', aria = '') =>
  `<button type="button" class="${cls}" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}${aria ? ` aria-label="${esc(aria)}"` : ''}>${esc(label)}</button>`;
const table = (caption, heads, rows) => rows.length
  ? `<div class="scroll" role="region" tabindex="0" aria-label="${esc(caption)}"><table><caption>${esc(caption)}</caption><thead><tr>${heads.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i === 1 ? `<th scope="row">${c}</th>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : `<p class="note">${esc(t('none'))}</p>`;
const card = (title, body) => `<section class="card"><h2>${esc(title)}</h2>${body}</section>`;
const log = (what) => ['set', 'log', `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, { by: user.uid, name: user.name, what, at: Date.now() }];

const loadTeams = () => store.list('teams');
const loadMatches = async () => (await store.list('matches')).filter(m => showTest || !m.test).sort((a, b) => b.uploadedAt - a.uploadedAt);
const tname = (teams, id) => teams.find(x => x.id === id)?.name || '?';

function chrome(route) {
  document.documentElement.lang = getLang();
  $('#skip').textContent = t('skip');
  const links = ['home', 'rankings', 'tournaments', 'matches', 'teams', 'board', 'me'];
  if (user && (admin() || can('match') || can('team') || can('md'))) links.push('manage');
  $('#nav').innerHTML = links.map(l => `<a href="#${l}"${route === l ? ' aria-current="page"' : ''}>${esc(t(l))}</a>`).join('');
  const lang = `<label class="row" for="lang">${esc(t('language'))} <select id="lang">${opt('en', 'English', getLang())}${opt('hi', 'हिन्दी', getLang())}</select></label>`;
  let auth;
  if (DEMO) auth = `<label class="row" for="demo">${esc(t('demoAs'))} <select id="demo">${opt('', '-', user?.uid || '')}${Object.values(store.people).map(p => opt(p.uid, p.name, user?.uid)).join('')}</select></label>`;
  else auth = user ? `<span>${esc(user.name)}</span>${btn('signout', t('signout'))}` : btn('signin', t('signin'), {}, 'go');
  $('#top').innerHTML = lang + auth + (owner ? `<label class="check"><input type="checkbox" id="showTest"${showTest ? ' checked' : ''}> ${esc(t('showTest'))}</label>` : '');
}

const matchCard = (m, teams, del) => `<article class="card"><h3>${esc(tname(teams, m.teamIds[0]))} v ${esc(tname(teams, m.teamIds[1]))}${m.test ? ` (${esc(t('testTag'))})` : ''}</h3>
<p>${esc(m.result || t(m.outcome === 'draw' ? 'resDraw' : 'resTie'))}<br><span class="note">${esc(m.tournamentName)}, ${esc(m.stage)}, ${esc(t(m.format))}. ${esc(m.playedOn)}. ID ${esc(m.id)}</span></p>
<div class="row"><a class="btn" href="#match/${esc(m.id)}">${esc(t('view'))}</a>${del ? btn('delMatch', t('remove'), { id: m.id }, 'bad', `${t('remove')} ${m.id}`) : ''}</div></article>`;

const pages = {
  async home() {
    const [ms, teams] = [await loadMatches(), await loadTeams()];
    return `<h1>${esc(t('home'))}</h1><p>${esc(t('welcome'))}</p><h2>${esc(t('latest'))}</h2>${ms.slice(0, 5).map(m => matchCard(m, teams)).join('') || `<p>${esc(t('none'))}</p>`}`;
  },
  async rankings() {
    const all = await loadMatches(), teams = await loadTeams(), ts = await store.list('tournaments');
    const ms = all.filter(m => (sel.fmt === 'overall' || m.format === sel.fmt) && (!sel.tid || m.tournamentId === sel.tid));
    const cats = ['points', 'runs', 'wkts', 'sixes', 'batAvg', 'bowlAvg', 'fifties', 'hundreds', 'teams'];
    const pick = (id, label, html) => `<label for="${id}">${esc(t(label))}</label><select id="${id}">${html}</select>`;
    let out;
    const title = `${t('c_' + sel.cat)}, ${t(sel.fmt)}`;
    if (sel.cat === 'teams') {
      out = table(title, [t('rank'), t('team'), t('mt'), t('won'), t('lost'), t('shared'), t('pts'), 'NRR'],
        teamTable(ms).map((r, i) => [i + 1, esc(tname(teams, r.id)), r.played, r.won, r.lost, r.shared, r.points, r.nrr.toFixed(2)]));
    } else {
      const c = sel.cat;
      let list = playerStats(ms);
      if (c === 'batAvg') list = list.filter(p => p.inns >= MIN_INNINGS);
      else if (c === 'bowlAvg') list = list.filter(p => p.bowlInns >= MIN_INNINGS && p.wkts);
      else list = list.filter(p => p[c] > 0);
      list.sort((a, b) => c === 'bowlAvg' ? a[c] - b[c] : b[c] - a[c]);
      out = table(title, [t('rank'), t('player'), t('value'), t('mt')],
        list.slice(0, 100).map((p, i) => [i + 1, esc(p.name), c.endsWith('Avg') ? p[c].toFixed(2) : p[c], p.matches]));
    }
    return `<h1>${esc(t('rankings'))}</h1>${pick('fFmt', 'format', ['overall', 'T10', 'OD', 'TEST'].map(f => opt(f, t(f), sel.fmt)).join(''))}
${pick('fCat', 'category', cats.map(c => opt(c, t('c_' + c), sel.cat)).join(''))}
${pick('fTid', 'tournament', opt('', t('all'), sel.tid) + ts.filter(x => showTest || !x.test).map(x => opt(x.id, x.name, sel.tid)).join(''))}
${sel.cat.endsWith('Avg') ? `<p class="note">${esc(t('minInns'))}</p>` : ''}${out}`;
  },
  async tournaments() {
    const ts = (await store.list('tournaments')).filter(x => showTest || !x.test), ms = await loadMatches(), teams = await loadTeams();
    return `<h1>${esc(t('tournaments'))}</h1>` + (ts.map(x => card(`${x.name}${x.test ? ` (${t('testTag')})` : ''}`,
      `<p>${esc(t(x.format))}. ${esc(x.stages.join(', '))}</p>` + table(`${x.name}: ${t('c_teams')}`, [t('rank'), t('team'), t('mt'), t('won'), t('lost'), t('shared'), t('pts'), 'NRR'],
        teamTable(ms.filter(m => m.tournamentId === x.id)).map((r, i) => [i + 1, esc(tname(teams, r.id)), r.played, r.won, r.lost, r.shared, r.points, r.nrr.toFixed(2)])))).join('') || `<p>${esc(t('none'))}</p>`);
  },
  async matches(id) {
    const ms = await loadMatches(), teams = await loadTeams();
    return `<h1>${esc(t('matches'))}</h1>${ms.map(m => matchCard(m, teams, can('match'))).join('') || `<p>${esc(t('none'))}</p>`}`;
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
  async teams() {
    const teams = (await loadTeams()).filter(x => x.status === 'approved'), players = await store.list('players');
    return `<h1>${esc(t('teams'))}</h1>` + (teams.map(x => card(x.name, `<p>${esc(t('md'))}: ${esc(x.mdName)}<br><span class="note">ID ${esc(x.id)}</span></p><h3>${esc(t('players'))}</h3><ul>${players.filter(p => p.teamId === x.id).map(p => `<li>${esc(p.name)}</li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul>`)).join('') || `<p>${esc(t('none'))}</p>`);
  },
  async board() {
    const roles = await store.list('roles'), teams = (await loadTeams()).filter(x => x.status === 'approved');
    const group = (title, list) => card(title, `<ul>${list.map(x => `<li>${esc(x)}</li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul>`);
    return `<h1>${esc(t('board'))}</h1>` + group(t('president'), roles.filter(r => r.president).map(r => r.name)) +
      group(t('md'), teams.map(x => `${x.mdName} (${x.name})`)) +
      group(t('pMatch'), roles.filter(r => r.match).map(r => r.name)) + group(t('pTeam'), roles.filter(r => r.team).map(r => r.name));
  },
  async me() {
    if (!user) return `<h1>${esc(t('me'))}</h1><p>${esc(t('needSign'))}</p>`;
    const req = await store.get('requests', user.uid);
    let body = '';
    if (req) body += `<p><strong>${esc(t(req.stage === 'removal' ? 's_removal' : 's_' + req.stage))}</strong><br>ID ${esc(req.playerId)}</p>`;
    if (req?.stage === 'member') {
      const me = playerStats(await loadMatches()).find(p => p.id === req.playerId);
      if (me) body += `<ul><li>${esc(t('mt'))}: ${me.matches}</li><li>${esc(t('runs'))}: ${me.runs}</li><li>${esc(t('wkts'))}: ${me.wkts}</li><li>${esc(t('pts'))}: ${me.points}</li></ul>`;
    }
    if (!req || ['rejected', 'removed'].includes(req.stage)) {
      const teams = (await loadTeams()).filter(x => x.status === 'approved');
      body += `<form data-form="register"><h2>${esc(t('register'))}</h2>
<label for="rName">${esc(t('fullName'))}</label><input id="rName" name="name" required maxlength="60" value="${esc(user.name)}">
<label for="rId">${esc(t('playerId'))}</label><input id="rId" name="playerId" required maxlength="40" autocapitalize="off" autocomplete="off" spellcheck="false">
<label for="rTeam">${esc(t('chooseTeam'))}</label><select id="rTeam" name="teamId" required>${opt('', '-', '')}${teams.map(x => opt(x.id, x.name)).join('')}</select>
<label for="rAbout">${esc(t('about'))}</label><textarea id="rAbout" name="about" maxlength="500"></textarea>
<div class="row"><button class="go">${esc(t('submit'))}</button></div></form>`;
    }
    return `<h1>${esc(t('me'))}</h1><p>${esc(user.name)}<br><span class="note">${esc(user.email)}</span></p>${body}`;
  },
  async manage() {
    if (!user || !(admin() || can('match') || can('team') || can('md'))) return `<h1>${esc(t('manage'))}</h1><p>${esc(t('noAccess'))}</p>`;
    let out = `<h1>${esc(t('manage'))}</h1>`;
    const teams = await loadTeams();
    const reqLine = (r, ok, no) => `<li><strong>${esc(r.name)}</strong>, ID ${esc(r.playerId)}, ${esc(tname(teams, r.teamId))}${r.about ? `<br>${esc(r.about)}` : ''}<div class="row">${ok}${no}</div></li>`;
    const act = (r, to, label, cls) => btn('stage', label, { id: r.id, to }, cls, `${label}: ${r.name}`);
    if (can('md')) {
      const mine = teams.filter(x => x.mdUid === user.uid);
      let body = '';
      for (const team of mine) {
        body += `<h3>${esc(team.name)}${team.status === 'approved' ? '' : ` (${esc(t('pending'))})`}</h3>`;
        const rs = await store.list('requests', 'teamId', team.id);
        body += `<ul>${rs.filter(r => r.stage === 'md').map(r => reqLine(r, act(r, 'committee', t('approve'), 'go'), act(r, 'rejected', t('reject'), 'bad'))).join('')}
${rs.filter(r => r.stage === 'member').map(r => reqLine(r, act(r, 'removal', t('askRemove'), 'bad'), '')).join('')}</ul>`;
      }
      body += `<form data-form="team"><label for="tn">${esc(t('teamName'))}</label><input id="tn" name="name" required maxlength="40"><div class="row"><button class="go">${esc(t('createTeam'))}</button></div></form>`;
      out += card(t('myTeam'), body);
    }
    if (can('team')) {
      const rs = await store.list('requests');
      out += card(t('teamReq'), `<ul>${teams.filter(x => x.status === 'pending').map(x => `<li><strong>${esc(x.name)}</strong>, ${esc(t('md'))}: ${esc(x.mdName)}<div class="row">${btn('teamOk', t('approve'), { id: x.id }, 'go', `${t('approve')}: ${x.name}`)}${btn('teamNo', t('reject'), { id: x.id }, 'bad', `${t('reject')}: ${x.name}`)}</div></li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul>`);
      out += card(t('joinReq'), `<ul>${rs.filter(r => r.stage === 'committee').map(r => reqLine(r, act(r, 'member', t('approve'), 'go'), act(r, 'rejected', t('reject'), 'bad'))).join('')}
${rs.filter(r => r.stage === 'removal').map(r => reqLine(r, act(r, 'removed', `${t('approve')} (${t('askRemove')})`, 'bad'), act(r, 'member', t('reject'), ''))).join('') || (rs.some(r => r.stage === 'committee') ? '' : `<li>${esc(t('none'))}</li>`)}</ul>`);
    }
    if (can('match')) out += await matchTools(teams);
    if (admin()) {
      const users = await store.list('users'), roles = await store.list('roles');
      const forms = users.filter(u => owner || u.id !== user.uid).map(u => {
        const r = roles.find(x => x.id === u.id) || {};
        const box = (k, label) => `<label class="check"><input type="checkbox" name="${k}"${r[k] ? ' checked' : ''}> ${esc(t(label))}</label>`;
        return `<form data-form="role" data-uid="${esc(u.id)}" data-name="${esc(u.name)}"><fieldset><legend>${esc(u.name)} (${esc(u.email)})</legend>${owner ? box('president', 'president') : ''}${box('md', 'md')}${box('match', 'pMatch')}${box('team', 'pTeam')}<div class="row"><button aria-label="${esc(`${t('save')}: ${u.name}`)}">${esc(t('save'))}</button></div></fieldset></form>`;
      }).join('');
      const logs = (await store.list('log')).sort((a, b) => b.at - a.at).slice(0, 50);
      out += card(t('roles'), `<p class="note">${esc(t('rolesNote'))}</p>${forms}`);
      out += card(t('logT'), `<ul>${logs.map(l => `<li>${esc(new Date(l.at).toLocaleString())}: ${esc(l.name)}, ${esc(l.what)}</li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul>`);
    }
    return out;
  }
};

async function matchTools(teams) {
  const ts = (await store.list('tournaments')).filter(x => owner || !x.test);
  const approved = teams.filter(x => x.status === 'approved');
  let out = card(t('newT'), `<form data-form="tournament"><label for="nName">${esc(t('tName'))}</label><input id="nName" name="name" required maxlength="60">
<label for="nFmt">${esc(t('format'))}</label><select id="nFmt" name="format">${['T10', 'OD', 'TEST'].map(f => opt(f, t(f))).join('')}</select>
<label for="nStages">${esc(t('stages'))}</label><input id="nStages" name="stages" required value="${esc(t('stageDefault'))}">
<fieldset><legend>${esc(t('pickTeams'))}</legend>${approved.map(x => `<label class="check"><input type="checkbox" name="team" value="${esc(x.id)}"> ${esc(x.name)}</label>`).join('') || esc(t('none'))}</fieldset>
${owner ? `<label class="check"><input type="checkbox" name="test"> ${esc(t('testT'))}</label>` : ''}<div class="row"><button class="go">${esc(t('create'))}</button></div></form>`);
  let body = `<form data-form="read"><label for="uT">${esc(t('tournament'))}</label><select id="uT" name="tid" required>${opt('', '-', draft?.t.id || '')}${ts.map(x => opt(x.id, `${x.name} (${t(x.format)})`, draft?.t.id)).join('')}</select>
<label for="uF">${esc(t('file'))}</label><input id="uF" name="file" type="file" accept=".csv,text/csv" required><div class="row"><button>${esc(t('readFile'))}</button></div></form>`;
  if (draft) {
    const { m, t: tour } = draft;
    const choices = tour.teamIds.map(id => ({ id, name: tname(teams, id) }));
    const expect = { T10: 10, OD: 18, TEST: 50 }[tour.format];
    body += `<form data-form="saveMatch"><h3 id="checkH" tabindex="-1">${esc(t('check'))}</h3>
<ul>${m.innings.map(i => `<li>${esc(i.team)}: ${i.runs}/${i.wkts}</li>`).join('')}</ul><p>${esc(m.result)} ${esc(m.playedOn)}</p>
${m.overs !== expect ? `<p><strong>${esc(t('oversWarn'))}</strong></p>` : ''}
${m.teamNames.map((n, i) => `<label for="ct${i}">${esc(t('csvTeam'))} "${esc(n)}" = ${esc(t('team'))}</label><select id="ct${i}" name="team${i}" required>${opt('', '-', '')}${choices.map(c => opt(c.id, c.name, choices.find(k => k.name.toLowerCase() === n.toLowerCase())?.id)).join('')}</select>`).join('')}
<label for="sg">${esc(t('stage'))}</label><select id="sg" name="stage">${tour.stages.map(s => opt(s, s)).join('')}</select>
${m.outcome === 'unknown' ? `<label for="rs">${esc(t('resultL'))}</label><select id="rs" name="outcome" required>${opt('', '-', '')}${opt('0', `${m.teamNames[0]}: ${t('won')}`)}${opt('1', `${m.teamNames[1]}: ${t('won')}`)}${opt('draw', t('resDraw'))}${opt('tie', t('resTie'))}</select>` : ''}
<div class="row"><button class="go">${esc(t('saveMatch'))}</button></div></form>`;
  }
  return out + card(t('upload'), body);
}

let seq = 0;
async function render(focus) {
  const [route, arg] = (location.hash.slice(1) || 'home').split('/');
  const page = pages[route] ? route : 'home', mine = ++seq;
  const keep = document.activeElement?.id;
  chrome(page);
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

async function write(ops, what) {
  await store.batch(what ? [...ops, log(what)] : ops);
  say(t('done'));
}
const fail = e => { console.error(e); say(t(e.code === 'permission-denied' ? 'denied' : 'failed')); };

document.addEventListener('click', async e => {
  if (e.target.id === 'skip') { e.preventDefault(); $('#main').focus(); return; }
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const { act, id, to } = b.dataset;
  try {
    if (act === 'signin') return await store.signIn();
    if (act === 'signout') return await store.signOut();
    if (['teamNo', 'delMatch'].includes(act) || ['removed', 'rejected'].includes(to)) if (!confirm(t('sure'))) return;
    b.disabled = true;
    if (act === 'teamOk') await write([['update', 'teams', id, { status: 'approved' }]], `team approved ${id}`);
    if (act === 'teamNo') await write([['del', 'teams', id]], `team rejected ${id}`);
    if (act === 'delMatch') await write([['del', 'matches', id]], `match deleted ${id}`);
    if (act === 'stage') {
      const r = await store.get('requests', id);
      const taken = to === 'member' && await store.get('players', r.playerId);
      if (taken && taken.uid !== id) { b.disabled = false; return say(t('denied')); }
      const ops = [['update', 'requests', id, { stage: to }]];
      if (to === 'member' && r.stage === 'committee') ops.push(['create', 'players', r.playerId, { uid: id, name: r.name, teamId: r.teamId }]);
      if (to === 'removed') ops.push(['del', 'players', r.playerId]);
      await write(ops, `player ${r.name}: ${to}`);
    }
    await render('action');
  } catch (err) { b.disabled = false; fail(err); }
});

document.addEventListener('change', async e => {
  const { id, value } = e.target;
  if (id === 'lang') { setLang(value); await render(); }
  else if (id === 'demo') { value ? await store.signIn(value) : await store.signOut(); }
  else if (id === 'showTest') { showTest = e.target.checked; await render(); }
  else if (id === 'fFmt') { sel.fmt = value; await render(); }
  else if (id === 'fCat') { sel.cat = value; await render(); }
  else if (id === 'fTid') { sel.tid = value; await render(); }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, d = new FormData(f), kind = f.dataset.form;
  const val = k => String(d.get(k) || '').trim();
  const button = f.querySelector('button'); button.disabled = true;
  let focus = 'action';
  try {
    if (kind === 'register') {
      if (!/^[A-Za-z0-9]{4,40}$/.test(val('playerId'))) { say(t('idBad')); button.disabled = false; return; }
      await write([['set', 'requests', user.uid, { name: val('name'), email: user.email, playerId: val('playerId'), teamId: val('teamId'), about: val('about'), stage: 'md' }]]);
    } else if (kind === 'team') {
      const id = 'T' + Math.random().toString(36).slice(2, 8).toUpperCase();
      await write([['set', 'teams', id, { name: val('name'), mdUid: user.uid, mdName: user.name, status: 'pending' }]], `team created ${val('name')}`);
    } else if (kind === 'role') {
      const uid = f.dataset.uid, old = await store.get('roles', uid);
      const data = { name: f.dataset.name, md: d.has('md'), match: d.has('match'), team: d.has('team'), president: owner ? d.has('president') : !!old?.president };
      const ops = [['set', 'roles', uid, data]];
      // Ek hi President: purane se power apne aap hat jati hai.
      if (owner && data.president) for (const r of await store.list('roles', 'president', true)) if (r.id !== uid) ops.push(['update', 'roles', r.id, { president: false }]);
      await write(ops, `roles changed for ${data.name}`);
    } else if (kind === 'tournament') {
      const teamIds = d.getAll('team'), stages = val('stages').split(',').map(s => s.trim()).filter(Boolean);
      if (teamIds.length < 2 || !stages.length) { say(t('twoTeams')); button.disabled = false; return; }
      await write([['set', 'tournaments', 'R' + Date.now().toString(36).toUpperCase(), { name: val('name'), format: val('format'), stages, teamIds, test: d.has('test') }]], `tournament created ${val('name')}`);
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
      await write([['create', 'matches', id, { ...m, teamIds, stage: val('stage'), tournamentId: tour.id, tournamentName: tour.name, format: tour.format, test: tour.test, uploadedAt: Date.now() }]], `match uploaded ${id}`);
      draft = null;
    }
    await render(focus);
  } catch (err) { button.disabled = false; fail(err); }
});

window.addEventListener('hashchange', () => render('page'));

(async () => {
  try {
    store = await createStore();
    await store.init(async u => {
      try {
        user = u; owner = false; role = {}; showTest = false; draft = null;
        if (u) {
          owner = await store.isOwner();
          await store.batch([['set', 'users', u.uid, { name: u.name, email: u.email }]]);
          role = (await store.get('roles', u.uid)) || {};
        }
        if (DEMO) $('#status').textContent = t('demo');
        await render();
      } catch (e) { fail(e); await render(); }
    });
  } catch (e) { console.error(e); $('#main').innerHTML = `<h1>${esc(t('failed'))}</h1>`; }
})();
