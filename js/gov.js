// WHCC ka kaam-kaaj: membership, requests, committees, teams, shikayat, chunav, constitution.
import { t } from './i18n.js';
import { FIRST, voted, canVote, stageCommittee, need, effects } from './flow.js';
import { S, L, $, esc, opt, btn, card, list, field, area, select, submit, when, say, write, log, newId, uid, isMember, canC, inC, isPres, myTeam, isStaff, suspended } from './ui.js';

const COUNTRIES = [['India', '91', 'भारत'], ['Pakistan', '92', 'पाकिस्तान'], ['Bangladesh', '880', 'बांग्लादेश'], ['Nepal', '977', 'नेपाल'], ['Afghanistan', '93', 'अफ़ग़ानिस्तान']];
const countryOpts = cur => COUNTRIES.map(([n, c, h]) => opt(n, `${L(n, h)} (+${c})`, cur)).join('');
const COMMITTEES = { registration: ['Registration Managing Committee', 'पंजीकरण मैनेजिंग कमेटी'], match: ['Stats Managing Committee', 'आँकड़े (Stats) मैनेजिंग कमेटी'], constitution: ['Constitution Drafting Managing Committee', 'संविधान मसौदा मैनेजिंग कमेटी'], complaint: ['Queries, Complaints and Discipline Managing Committee', 'सवाल, शिकायत और अनुशासन मैनेजिंग कमेटी'] };
const DUTIES = {
  registration: ['New members, WhatsApp number check, teams, team join requests and elections.', 'नए सदस्य, WhatsApp नंबर की जाँच, टीमें, टीम में आने की requests और चुनाव।'],
  match: ['Tournaments, schedules, match CSV upload and second check, linking players to members, point rules.', 'Tournament, schedule, match CSV upload और दूसरी जाँच, खिलाड़ियों को members से जोड़ना, point के नियम।'],
  constitution: ['Writes and changes constitution articles. MDs and then the President approve them.', 'संविधान के article लिखती और बदलती है। MD और फिर प्रेसिडेंट मंज़ूरी देते हैं।'],
  complaint: ['Reads complaints and suggests a decision, and approves action on players and ban appeals. The President gives the final decision.', 'शिकायतें पढ़कर फ़ैसला सुझाती है, और खिलाड़ी पर कार्रवाई व बैन की अपील को मंज़ूरी देती है। आख़िरी फ़ैसला प्रेसिडेंट देते हैं।']
};
// President, MD aur owner sab committees dekh sakte hain; kaam sirf us committee ke member aur owner.
export const seesAll = () => S.owner || isPres() || !!myTeam();
export const canSee = k => seesAll() || inC(k);
export const cname = k => L(...COMMITTEES[k]);
export const POSITIONS = { captain: ['Captain', 'कप्तान'], vice: ['Vice captain', 'उप-कप्तान'], bat: ['Batsman', 'बल्लेबाज़'], bowl: ['Bowler', 'गेंदबाज़'], all: ['All-rounder', 'ऑलराउंडर'] };
export const posName = k => POSITIONS[k] ? L(...POSITIONS[k]) : '';
const TYPES = {
  membership: ['WHCC membership', 'WHCC सदस्यता'], teamAdd: ['New team', 'नई टीम'], teamClose: ['Close team', 'टीम बंद करना'], join: ['Join team', 'टीम में शामिल होना'],
  resign: ['Resignation from team', 'टीम से इस्तीफ़ा'], discipline: ['Action on player', 'खिलाड़ी पर कार्रवाई'], appeal: ['Appeal against ban', 'बैन के ख़िलाफ़ अपील'],
  committee: ['Committee member', 'कमेटी सदस्य'], mdChange: ['Change Managing Director', 'मैनेजिंग डायरेक्टर बदलना'], vp: ['Vice President', 'वाइस प्रेसिडेंट'],
  removeOfficer: ['Remove office holder', 'पद से हटाना'], article: ['Constitution change', 'संविधान में बदलाव']
};
const tn = k => L(...TYPES[k]);
const ACTIONS = { suspend: ['Suspend', 'निलंबित करें'], remove: ['Remove from team', 'टीम से निकालें'], ban: ['Ban from WHCC', 'WHCC से बैन करें'] };

export const members = () => isMember() ? S.store.list('members') : Promise.resolve([]);
export const teamsAll = () => isMember() ? S.store.list('teams') : Promise.resolve([]);
const nameOf = (ms, id) => ms.find(m => m.id === id)?.name || '?';
const memberOpts = (ms, filter = () => true) => opt('', '-', '') + ms.filter(m => m.status === 'member' && filter(m)).sort((a, b) => a.name.localeCompare(b.name)).map(m => opt(m.id, m.name)).join('');
const wa = (text, number = '') => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
const siteLink = () => location.origin + location.pathname + '#requests';
const tellCommittee = what => `<p><a class="btn" href="${esc(wa(`WHCC: ${what}. ${siteLink()}`))}" target="_blank" rel="noopener">${esc(L('Tell the committee on WhatsApp', 'कमेटी को WhatsApp पर बताएँ'))}</a></p>`;

export async function proposals() {
  if (isStaff()) return S.store.list('proposals');
  const own = await S.store.list('proposals', 'subject', uid()), sent = await S.store.list('proposals', 'by', uid());
  return [...new Map([...own, ...sent].map(p => [p.id, p])).values()];
}
export async function pendingCount() {
  if (!S.user || !isStaff()) return 0;
  return (await proposals()).filter(p => p.status === 'open' && (S.owner || canVote(p, S.board, uid()))).length;
}
export function newProposal(type, extra) {
  return { type, by: uid(), byName: S.me?.name || S.user.name, subject: '', subjectName: '', team: '', data: {}, reason: '', note: '', reply: '',
    stage: FIRST[type], status: 'open', yes: {}, no: {}, mdYes: {}, mdNo: {}, at: Date.now(), ends: 0, ...extra };
}
function statusText(p) {
  if (p.status === 'done') return L('Approved', 'मंज़ूर');
  if (p.status === 'rejected') return L('Rejected', 'नामंज़ूर');
  if (p.ends && Date.now() > p.ends && p.stage === 'mds') return L('Time over, not approved', 'समय ख़त्म, मंज़ूर नहीं हुआ');
  const n = need(p.type, p.stage, Object.keys(S.board.mds).length);
  if (p.stage === 'reg') return L(`With ${cname(stageCommittee(p.type))}: ${Object.keys(p.yes).length} of ${n} approvals`, `${cname(stageCommittee(p.type))} के पास: ${n} में से ${Object.keys(p.yes).length} मंज़ूरी`);
  if (p.stage === 'md') return L('With the team MD', 'टीम के MD के पास');
  if (p.stage === 'mds') return L(`With all MDs: ${Object.keys(p.mdYes).length} of ${n} approvals`, `सभी MD के पास: ${n} में से ${Object.keys(p.mdYes).length} मंज़ूरी`);
  return L('With the President', 'प्रेसिडेंट के पास');
}
async function details(p, ms, teams) {
  const d = p.data, team = teams.find(x => x.id === p.team)?.name || (p.type === 'teamAdd' || p.type === 'teamClose' ? d.name : '') || '';
  const lines = [];
  if (p.subjectName) lines.push(p.subjectName);
  if (team) lines.push(`${t('team')}: ${team}`);
  if (p.type === 'teamAdd') lines.push(`${t('country')}: ${d.country}`);
  if (p.type === 'discipline') lines.push(L(...ACTIONS[d.action]) + (d.until ? ` (${when(d.until)} ${L('till', 'तक')})` : ''));
  if (p.type === 'committee') lines.push(`${cname(d.committee)}: ${d.name}, ${d.op === 'add' ? L('add', 'जोड़ना') : L('remove', 'हटाना')}`);
  if (p.type === 'mdChange') lines.push(`${L('New MD', 'नया MD')}: ${d.mdName}`);
  if (p.type === 'vp') lines.push(d.name);
  if (p.type === 'removeOfficer') lines.push(d.office === 'president' ? t('president') : L('Vice President', 'वाइस प्रेसिडेंट'));
  let body = lines.length ? `<p>${lines.map(esc).join('<br>')}</p>` : '';
  if (p.reason) body += `<p>${esc(L('Reason', 'वजह'))}: ${esc(p.reason)}</p>`;
  if (p.reply) body += `<p>${esc(L('Player reply', 'खिलाड़ी का जवाब'))}: ${esc(p.reply)}</p>`;
  if (p.note) body += `<p>${esc(L('Note', 'टिप्पणी'))}: ${esc(p.note)}</p>`;
  if (p.type === 'membership' && p.status === 'open' && (canC('registration') || isPres())) {
    const x = await S.store.get('private', p.subject);
    if (x) body += `<dl><dt>${esc(t('fullName'))}</dt><dd>${esc(x.name)}</dd><dt>${esc(L('City and country', 'शहर और देश'))}</dt><dd>${esc(x.city)}, ${esc(x.country)}</dd><dt>${esc(L('WhatsApp number', 'WhatsApp नंबर'))}</dt><dd>+${esc(x.phone)}</dd></dl>${p.codeOk ? '' : `<p>${esc(L('Check that the code came from this WhatsApp number.', 'देख लें कि कोड इसी WhatsApp नंबर से आया है।'))}</p>`}`;
  }
  if (p.type === 'membership' && p.codeOk) body += `<p><strong>${esc(L('WhatsApp number is verified.', 'WhatsApp नंबर verify हो चुका है।'))}</strong></p>`;
  if (p.type === 'resign' && p.status === 'open') {
    if ((await S.store.list('squads')).some(q => q.players.some(k => k.id === p.subject))) body += `<p><strong>${esc(L('Warning: this player is in a tournament squad.', 'ध्यान दें: यह खिलाड़ी किसी टूर्नामेंट के स्क्वॉड में है।'))}</strong></p>`;
  }
  if (p.type === 'article') {
    const old = await S.store.get('constitution', d.artId);
    const art = a => `<p><strong>${esc(L(a.titleEn, a.titleHi || a.titleEn))}</strong></p><p class="pre">${esc(L(a.bodyEn, a.bodyHi || a.bodyEn))}</p>`;
    if (p.status === 'open' && old) body += `<h4>${esc(L('Old rule', 'पुराना नियम'))}</h4>${art(old)}`;
    body += `<h4>${esc(d.op === 'remove' ? L('To be removed', 'हटाया जाएगा') : L('New rule', 'नया नियम'))}</h4>${art(d)}`;
  }
  return body;
}
async function proposalCard(p, ms, teams) {
  const label = `${tn(p.type)} ${p.subjectName || p.data.name || p.data.titleEn || ''}`;
  let actions = '';
  const force = S.owner && p.status === 'open', mine = !force && canVote(p, S.board, uid());
  if (mine || force) {
    let pick = '';
    if (p.type === 'teamAdd' && (force || p.stage === 'pres')) pick = select(`md-${p.id}`, L('Managing Director of this team', 'इस टीम का मैनेजिंग डायरेक्टर'), 'md', memberOpts(ms, m => !S.board.mds[m.id]), '');
    if (mine && p.type === 'membership' && !p.codeOk) {
      const old = (await S.store.get('private', p.subject))?.code || '';
      pick += field(`cd-${p.id}`, L(`Code sent by ${p.subjectName}`, `${p.subjectName} का भेजा कोड`), 'code', `${/\D/.test(old) ? 'autocapitalize="characters"' : 'inputmode="numeric"'} maxlength="10" autocomplete="off" spellcheck="false"`);
    }
    actions = `<form data-form="vote" data-id="${esc(p.id)}">${pick}
<div class="row"><button class="go" value="${force ? 'force' : 'yes'}" aria-label="${esc(`${t('approve')}: ${label}`)}">${esc(t('approve'))}</button></div>
${field(`n-${p.id}`, L('Reason, only if rejecting', 'वजह, सिर्फ़ मना करने पर'), 'note', 'maxlength="300"')}
<div class="row"><button class="bad" value="${force ? 'kill' : 'no'}" aria-label="${esc(`${t('reject')}: ${label}`)}">${esc(t('reject'))}</button></div></form>`;
  }
  if (p.subject === uid() && p.type === 'discipline' && p.status === 'open') actions += `<form data-form="reply" data-id="${esc(p.id)}">${area(`r-${p.id}`, L('Your reply', 'आपका जवाब'), 'reply', 'data-req maxlength="500"', p.reply)}${submit(L('Send reply', 'जवाब भेजें'))}</form>`;
  return `<li class="card"><h3>${esc(tn(p.type))}${p.subjectName ? `: ${esc(p.subjectName)}` : ''}</h3><p><strong>${esc(statusText(p))}</strong><br><span class="note">${esc(L('Sent by', 'भेजने वाला'))}: ${esc(p.byName)}, ${esc(when(p.at))}</span></p>${await details(p, ms, teams)}${actions}</li>`;
}
const cards = async (ps, ms, teams) => list(await Promise.all(ps.map(p => proposalCard(p, ms, teams))));

// Naye members ko badhaai: WhatsApp khulta hai, Send committee wala dabata hai.
async function congratsLink(id) {
  const x = await S.store.get('private', id);
  if (!x) return '';
  const text = `Mubarak ho ${x.name}! Aap WHCC (World Hand Cricket Control Board) ke official member ban gaye hain. Congratulations, you are now an official WHCC member. ${location.origin + location.pathname}`;
  return `<a class="btn" href="${esc(wa(text, x.phone))}" target="_blank" rel="noopener">${esc(L(`Send congratulations to ${x.name} on WhatsApp`, `${x.name} को WhatsApp पर बधाई भेजें`))}</a>`;
}
async function welcome(all) {
  if (!canC('registration')) return '';
  const done = all.filter(p => p.type === 'membership' && p.status === 'done').slice(0, 10), items = [];
  for (const p of done) {
    const link = await congratsLink(p.subject);
    if (link) items.push(`<li>${link}</li>`);
  }
  return items.length ? card(L('New members: send congratulations', 'नए सदस्य: बधाई भेजें'), `<ul class="ranks">${items.join('')}</ul>`) : '';
}
// Abhi-abhi approve hua member: badhaai button wahin, taaki dhoondhna na pade.
let justApproved = null;
async function approvedNow() {
  if (!justApproved || justApproved.by !== uid() || !canC('registration')) return '';
  return `<section class="card"><h2 id="justDone" tabindex="-1">${esc(L(`${justApproved.name} is now a member`, `${justApproved.name} अब सदस्य हैं`))}</h2><p>${await congratsLink(justApproved.id)}</p></section>`;
}
async function membershipPage() {
  const req = await S.store.get('proposals', `membership_${uid()}`), x = await S.store.get('private', uid());
  const receivers = (await S.store.get('settings', 'verifiers'))?.list || [];
  let out = '';
  if (req?.status === 'open' && x) {
    const msg = `WHCC code ${x.code}. ${L('Name', 'नाम')}: ${x.name}. ${siteLink()}`;
    out += card(L('Your membership request', 'आपकी सदस्यता की request'), `<p><strong>${esc(statusText(req))}</strong></p>
<p>${esc(L(`Now verify your number: send the code from WhatsApp number +${x.phone}.`, `अब नंबर verify करें: WhatsApp नंबर +${x.phone} से कोड भेजें।`))} ${esc(L('Code', 'कोड'))}: <strong>${esc(x.code)}</strong></p>
<h3>${esc(L('Send the code to one of these', 'इनमें से किसी एक को कोड भेजें'))}</h3>${(receivers.length ? receivers : [{ name: '', number: '' }]).map(r => `<p><a class="btn" href="${esc(wa(msg, r.number))}" target="_blank" rel="noopener">${esc(r.name ? L(`Send code to ${r.name} on WhatsApp`, `${r.name} को WhatsApp पर कोड भेजें`) : L('Send code on WhatsApp', 'WhatsApp पर कोड भेजें'))}</a></p>`).join('')}`);
  } else {
    if (req?.status === 'rejected') out += card(L('Request rejected', 'Request नामंज़ूर'), `<p>${esc(req.note)}</p>`);
    const dial = x?.dial || 'India', code = COUNTRIES.find(c => c[0] === dial)[1];
    out += `<form data-form="apply" class="card"><h2>${esc(L('Become a WHCC member', 'WHCC के सदस्य बनें'))}</h2>
${field('aName', t('fullName'), 'name', 'data-req maxlength="60" autocomplete="name"', x?.name || S.user.name)}
${field('aCity', L('City', 'शहर'), 'city', 'data-req maxlength="40"', x?.city)}
${field('aCountry', L('Country', 'देश'), 'country', 'data-req maxlength="40" autocomplete="country-name"', x?.country || L('India', 'भारत'))}
${select('aDial', L('Phone country code', 'फ़ोन का देश कोड'), 'dial', countryOpts(dial))}
${field('aPhone', L('WhatsApp number (without country code)', 'WhatsApp नंबर (देश कोड के बिना)'), 'phone', 'data-req inputmode="numeric" maxlength="11" autocomplete="tel-national"', x?.phone?.slice(code.length))}
<p><a href="#constitution">${esc(L('Read the rules and privacy', 'नियम और privacy पढ़ें'))}</a></p>
<p class="note">${esc(L('Your number and city are shown to you, the President, the registration committee and your team MD. The site owner can see the database.', 'आपका नंबर और शहर आपको, प्रेसिडेंट, पंजीकरण कमेटी और आपकी टीम के MD को दिखते हैं। साइट का मालिक database देख सकता है।'))}</p>
<label class="check"><input type="checkbox" name="agree" data-req> ${esc(L('I have read and agree to all WHCC rules, regulations and the privacy policy. If I am under 18, I have my parent’s permission.', 'मैंने WHCC के सारे rules, regulations और privacy policy पढ़ ली है और सहमत हूँ। 18 से कम हूँ तो माता-पिता की इजाज़त से।'))}</label>
${submit(t('submit'))}</form>`;
  }
  return out;
}

// Jo shikayatein is user ko dikh sakti hain: apni, committee ki, President ko sab, MD ko apne khilaaf wali chhodkar.
async function complaintList() {
  let all = await S.store.list('complaints', 'by', uid());
  if (isPres() || S.owner) all = await S.store.list('complaints');
  else {
    if (inC('complaint')) all = [...all, ...await S.store.list('complaints', 'kind', 'normal')];
    if (myTeam()) try { all = [...all, ...await S.store.list('complaints', 'againstUid', uid(), '!=')]; } catch (e) { console.error(e); }
  }
  return [...new Map(all.map(c => [c.id, c])).values()].sort((a, b) => b.at - a.at);
}

const REG_LISTS = { new: ['open', ['New requests', 'नई requests']], approved: ['done', ['Approved list', 'मंज़ूर सूची']], rejected: ['rejected', ['Rejected list', 'नामंज़ूर सूची']] };
const regRequests = async () => (await proposals()).filter(p => ['membership', 'join', 'resign', 'teamAdd', 'teamClose'].includes(p.type)).sort((a, b) => b.at - a.at);
function summary(p, ms, teams) {
  const who = o => Object.keys(o || {}).map(id => nameOf(ms, id)).join(', ');
  const name = p.subjectName || p.data?.name || teams.find(x => x.id === p.team)?.name || '';
  return `<li class="card"><h3>${esc(tn(p.type))}: ${esc(name)}</h3><p>${esc(statusText(p))}<br>${esc(when(p.at))}${who(p.yes) ? `<br>${esc(L('Approved by committee member', 'कमेटी सदस्य की मंज़ूरी'))}: ${esc(who(p.yes))}` : ''}${who(p.no) ? `<br>${esc(L('Rejected by', 'नामंज़ूर किया'))}: ${esc(who(p.no))}` : ''}${p.note ? `<br>${esc(L('Note', 'टिप्पणी'))}: ${esc(p.note)}` : ''}</p></li>`;
}
async function regListPage(key) {
  const [status, label] = REG_LISTS[key];
  const ms = await members(), teams = await teamsAll(), all = await regRequests(), found = all.filter(p => p.status === status);
  return `<p><a href="#manage/registration">${esc(L('Back to Registration committee', 'Registration committee पर वापस'))}</a></p><h1>${esc(L(...label))}: ${found.length}</h1>` +
    (key === 'approved' ? await welcome(all) : '') + (key === 'new' ? await approvedNow() : '') +
    (key === 'new' ? await cards(found, ms, teams) : list(found.map(p => summary(p, ms, teams))));
}

// Har committee ka haal: kaun member hai aur kya kaam chal raha hai. Isme koi badlav nahi hota.
async function overview(k, ms, teams) {
  const holders = S.board[k].map(id => `<li>${esc(nameOf(ms, id))}</li>`).join('') || `<li>${esc(t('none'))}</li>`;
  let out = `<p>${esc(L(...DUTIES[k]))}</p>${canC(k) ? '' : `<p class="note">${esc(L('You can only view. Only members of this committee can make changes.', 'आप सिर्फ़ देख सकते हैं। बदलाव सिर्फ़ इस कमेटी के सदस्य कर सकते हैं।'))}</p>`}` +
    card(L('Members of this committee', 'इस कमेटी के सदस्य'), `<ul>${holders}</ul>`);
  const requests = async types => card(L('Requests and their status', 'Requests और उनकी हालत'),
    list((await proposals()).filter(p => types.includes(p.type)).sort((a, b) => b.at - a.at).slice(0, 20).map(p => summary(p, ms, teams))));
  const open = (href, label) => `<p><a class="btn" href="#${href}">${esc(label)}</a></p>`;
  if (k === 'registration') {
    const all = await regRequests(), n = status => all.filter(p => p.status === status).length;
    out += card(L('Requests', 'Requests'), `<ul class="ranks">${Object.entries(REG_LISTS).map(([key, [status, label]]) => `<li><a class="btn" href="#manage/registration/${key}">${esc(L(...label))}: ${n(status)}</a></li>`).join('')}</ul>`);
  }
  if (k === 'constitution') {
    out += open('constitution', canC(k) ? L('Write or change articles', 'article लिखें या बदलें') : L('Read the constitution', 'संविधान पढ़ें'));
    out += await requests(['article']);
  }
  if (k === 'complaint') {
    if (canC(k) || seesAll()) {
      const all = await complaintList(), n = stage => all.filter(c => c.stage === stage).length;
      out += card(L('Complaints now', 'अभी की शिकायतें'), `<p>${esc(L('With the committee', 'कमेटी के पास'))}: ${n('committee')}<br>${esc(L('With the President', 'प्रेसिडेंट के पास'))}: ${n('pres')}<br>${esc(L('Decided', 'फ़ैसला हो गया'))}: ${n('closed')}</p>${open('complaints', L('Open complaints', 'शिकायतें खोलें'))}`);
    }
    if (canC(k)) out += open('requests', L('Open requests to approve', 'मंज़ूरी के लिए requests खोलें'));
    out += await requests(['discipline', 'appeal']);
  }
  return out;
}

export const pages = {
  async me() {
    if (!S.user) return `<h1>${esc(t('me'))}</h1><p>${esc(t('needSign'))}</p>`;
    let out = `<h1>${esc(t('me'))}</h1><p>${esc(S.user.name)}<br><span class="note">${esc(S.user.email)}</span></p>`;
    const m = S.me;
    if (!m) return out + await membershipPage();
    if (m.status === 'banned') {
      const appeal = await S.store.get('proposals', `appeal_${uid()}`);
      return out + `<p><strong>${esc(L('You are banned from WHCC.', 'आपको WHCC से बैन किया गया है।'))}</strong></p>` + (appeal ? `<p>${esc(L('Appeal', 'अपील'))}: ${esc(statusText(appeal))}</p>` : `<form data-form="appeal" class="card">${area('ap', L('Appeal (only once)', 'अपील (सिर्फ़ एक बार)'), 'reason', 'data-req maxlength="500"')}${submit(t('submit'))}</form>`);
    }
    const teams = await teamsAll(), team = teams.find(x => x.id === m.teamId), mine = (await proposals()).filter(p => p.subject === uid() || p.by === uid()).sort((a, b) => b.at - a.at);
    out += `<p><strong>${esc(L('Official WHCC member', 'WHCC के official सदस्य'))}</strong><br>${esc(t('team'))}: ${esc(team?.name || L('No team', 'कोई टीम नहीं'))}${m.position ? `<br>${esc(posName(m.position))}` : ''}${suspended(m) ? `<br><strong>${esc(L('Suspended till', 'निलंबित, तारीख़ तक'))} ${esc(when(m.until))}</strong>` : ''}</p>`;
    const busy = type => mine.some(p => p.type === type && p.status === 'open');
    if (!m.teamId && !suspended(m) && !busy('join')) out += `<form data-form="join" class="card"><h2>${esc(L('Join a team', 'टीम में शामिल हों'))}</h2>${select('jt', t('team'), 'team', opt('', '-', '') + teams.filter(x => x.status === 'active').map(x => opt(x.id, x.name)).join(''))}${submit(L('Send request', 'Request भेजें'))}</form>`;
    if (m.teamId && !myTeam() && !busy('resign')) out += `<form data-form="resign" class="card"><h2>${esc(L('Resign from team', 'टीम से इस्तीफ़ा'))}</h2>${area('rs', L('Reason', 'वजह'), 'reason', 'data-req maxlength="500"')}${submit(L('Send resignation', 'इस्तीफ़ा भेजें'), 'bad')}</form>`;
    if (mine.some(p => p.status === 'open')) out += tellCommittee(`${S.user.name}: ${tn(mine.find(p => p.status === 'open').type)}`);
    return out + `<h2>${esc(L('My requests', 'मेरी requests'))}</h2>${await cards(mine, await members(), teams)}`;
  },

  async registered() {
    if (!S.user || !isMember()) return `<h1>${esc(L('Registered members', 'रजिस्टर्ड सदस्य'))}</h1><p>${esc(t('noAccess'))}</p>`;
    const everyone = await members();
    const all = everyone.filter(m => m.status === 'member').sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const banned = everyone.filter(m => m.status === 'banned').sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const teams = await teamsAll();
    const teamName = id => teams.find(x => x.id === id)?.name || '';
    const full = () => S.owner || isPres() || inC('registration') || !!myTeam();
    const committeeOf = id => Object.keys(COMMITTEES).filter(k => S.board[k].includes(id)).map(k => cname(k)).join(', ');
    const posOf = m => {
      const bits = [];
      if (S.board.president === m.id) bits.push(L('President', 'प्रेसिडेंट'));
      else if (S.board.vp === m.id) bits.push(L('Vice President', 'उप-प्रेसिडेंट'));
      if (S.board.mds[m.id]) bits.push(L('MD', 'MD'));
      const c = committeeOf(m.id);
      if (c) bits.push(c);
      if (m.position) bits.push(posName(m.position));
      return bits.join(', ');
    };
    const items = all.map(m => {
      const team = teamName(m.teamId), pos = posOf(m);
      const sus = suspended(m) ? `<br><strong>${esc(L('Suspended till', 'निलंबित, तारीख़ तक'))}: ${esc(when(m.until))}</strong>` : '';
      const line = `<strong>${esc(m.name)}</strong><br>${esc(m.city || '-')}, ${esc(m.country || '-')}${team ? `<br>${esc(L('Team', 'टीम'))}: ${esc(team)}` : ''}${pos ? `<br>${esc(pos)}` : ''}${sus}`;
      if (!full()) return `<li class="card"><p>${line}</p></li>`;
      return `<li class="card"><p>${line}</p><div class="row">${btn('who', L('Full detail', 'पूरी जानकारी'), { id: m.id }, 'go', `${L('Full detail', 'पूरी जानकारी')}: ${m.name}`)}</div><div class="note" id="who-${esc(m.id)}" role="region" aria-label="${esc(m.name)}" tabindex="-1"></div></li>`;
    });
    return `<h1>${esc(L('Registered members', 'रजिस्टर्ड सदस्य'))}</h1><p class="note">${esc(L('Every registered member can see this list. Full detail is only for the President, MDs, the registration committee and the owner.', 'यह सूची हर रजिस्टर्ड सदस्य देख सकता है। पूरी जानकारी सिर्फ़ प्रेसिडेंट, MD, registration committee और owner देख सकते हैं।'))}</p><p>${esc(L('Members', 'सदस्य'))}: ${all.length}</p>${list(items)}${banned.length ? `<h2>${esc(L('Banned', 'बैन'))}</h2><p>${esc(banned.map(m => m.name).join(', '))}</p>` : ''}`;
  },

  async requests() {
    const ms = await members(), teams = await teamsAll(), all = (await proposals()).sort((a, b) => b.at - a.at);
    const open = all.filter(p => p.status === 'open' && (canVote(p, S.board, uid()) || S.owner));
    const other = all.filter(p => !open.includes(p)).slice(0, 30);
    return `<h1>${esc(L('Requests', 'Requests'))}</h1>${await approvedNow()}<h2>${esc(L('Waiting for you', 'आपकी मंज़ूरी के इंतज़ार में'))}: ${open.length}</h2>${await cards(open, ms, teams)}<h2>${esc(L('Others and finished', 'बाकी और पूरी हो चुकी'))}</h2>${await cards(other, ms, teams)}`;
  },

  async manage(part) {
    if (!S.user || !isStaff()) return `<h1>${esc(t('manage'))}</h1><p>${esc(t('noAccess'))}</p>`;
    const [base, view] = (part || '').split('/');
    if (base === 'registration' && REG_LISTS[view] && canSee('registration')) return regListPage(view);
    const mine = Object.keys(COMMITTEES).filter(canSee);
    const extra = {};
    if (myTeam()) extra.team = L('MD work: my team', 'MD का काम: मेरी टीम');
    if (isPres() || S.owner) extra.president = L('President’s work', 'प्रेसिडेंट का काम');
    if (S.owner) extra.owner = L('Owner tools', 'Owner के औज़ार');
    const link = (k, label) => `<li><a class="btn" href="#manage/${k}">${esc(label)}</a></li>`;
    if (!part) return `<h1>${esc(t('manage'))}</h1><p><a class="btn" href="#requests">${esc(L('Requests', 'Requests'))}: ${await pendingCount()}</a></p>
<h2>${esc(L('Committees', 'कमेटियाँ'))}</h2><ul class="ranks">${mine.map(k => link(k, cname(k))).join('')}</ul>
${Object.keys(extra).length ? `<h2>${esc(L('Other work', 'दूसरे काम'))}</h2><ul class="ranks">${Object.entries(extra).map(([k, v]) => link(k, v)).join('')}</ul>` : ''}`;
    const committee = mine.includes(part);
    if (!committee && !extra[part]) return `<h1>${esc(t('manage'))}</h1><p>${esc(t('noAccess'))}</p>`;
    const ms = await members(), teams = await teamsAll(), active = teams.filter(x => x.status === 'active');
    let out = `<p><a href="#manage">${esc(L('Back to Manage', 'Manage पर वापस'))}</a></p><h1>${esc(committee ? cname(part) : extra[part])}</h1>`;
    const teamOpts = opt('', '-', '') + active.map(x => opt(x.id, x.name)).join('');
    const teamForm = (kind, title, more = '') => `<form data-form="${kind}"><h3>${esc(title)}</h3>${field(`${kind}-n`, t('teamName'), 'name', 'data-req maxlength="40"')}${more}${submit(title)}</form>`;
    if (committee) out += await overview(part, ms, teams);
    if (part === 'owner') {
      const founding = active.filter(x => x.founding).length;
      out += card(L('Owner: founding teams', 'Owner: शुरुआती टीमें'), `<p>${esc(L(`${founding} of 10 added.`, `10 में से ${founding} जुड़ीं।`))}</p>${founding < 10 ? teamForm('founding', L('Add founding team', 'शुरुआती टीम जोड़ें'), select('fmd', t('md'), 'md', memberOpts(ms, m => !S.board.mds[m.id]))) : ''}`);
      const holders = Object.keys(COMMITTEES).map(k => `<form data-form="ownerCommittee" data-committee="${k}"><fieldset><legend>${esc(cname(k))}</legend>${S.board[k].map(id => `<p>${esc(nameOf(ms, id))} ${btn('ownerDrop', t('remove'), { id, committee: k }, 'bad', `${t('remove')}: ${nameOf(ms, id)}, ${cname(k)}`)}</p>`).join('')}${S.board[k].length < 3 ? select(`oc-${k}`, L('Add member', 'सदस्य जोड़ें'), 'uid', memberOpts(ms, m => !S.board[k].includes(m.id))) + submit(t('save'), 'go', `${t('save')}: ${cname(k)}`) : ''}</fieldset></form>`).join('');
      out += card(L('Owner: committees (testing and start)', 'Owner: कमेटियाँ (testing और शुरुआत)'), holders);
    }
    if (part === 'registration' && canC('registration')) {
      const receivers = (await S.store.get('settings', 'verifiers'))?.list || [];
      out += card(L('Committee work', 'कमेटी का काम'), `${teamForm('teamAdd', L('Propose new team', 'नई टीम का प्रस्ताव'))}
<form data-form="teamClose"><h3>${esc(L('Close a team', 'टीम बंद करें'))}</h3>${select('tc', t('team'), 'team', teamOpts)}${area('tcr', L('Reason', 'वजह'), 'reason', 'data-req maxlength="300"')}${submit(L('Propose closing', 'बंद करने का प्रस्ताव'), 'bad')}</form>
<form data-form="verifiers"><h3>${esc(L('Committee names and WhatsApp numbers for codes', 'कोड पाने वाले कमेटी सदस्यों के नाम और WhatsApp नंबर'))}</h3>${[0, 1, 2].map(i => `<fieldset><legend>${esc(L(`Person ${i + 1}`, `सदस्य ${i + 1}`))}</legend>${field(`vn${i}`, L('Name', 'नाम'), `name${i}`, 'maxlength="40"', receivers[i]?.name || '')}${field(`vp${i}`, L('WhatsApp number (10 digits means India)', 'WhatsApp नंबर (10 अंक यानी भारत)'), `number${i}`, 'inputmode="numeric" maxlength="14"', receivers[i]?.number || '')}</fieldset>`).join('')}${submit(t('save'), 'go', L('Save names and numbers', 'नाम और नंबर सेव करें'))}</form>`);
    }
    if (part === 'team') {
      const squad = ms.filter(m => m.teamId === myTeam());
      let body = '';
      for (const m of squad) {
        const x = await S.store.get('private', m.id);
        const req = await S.store.get('proposals', `discipline_${m.id}`);
        body += `<fieldset><legend>${esc(m.name)}</legend>${x ? `<p>${esc(L('City and country', 'शहर और देश'))}: ${esc(x.city)}, ${esc(x.country)}<br>WhatsApp: +${esc(x.phone)}</p>` : ''}
<form data-form="position" data-id="${esc(m.id)}">${select(`po-${m.id}`, L('Position', 'पोज़िशन'), 'position', opt('', '-', m.position) + Object.keys(POSITIONS).map(k => opt(k, posName(k), m.position)).join(''), '')}${submit(t('save'), 'go', `${t('save')}: ${m.name}`)}</form>
${m.id === uid() ? '' : req?.status === 'open' ? `<p>${esc(tn('discipline'))}: ${esc(statusText(req))}</p>` : `<form data-form="discipline" data-id="${esc(m.id)}" data-name="${esc(m.name)}">${select(`da-${m.id}`, L('Action', 'कार्रवाई'), 'action', opt('', '-', '') + Object.entries(ACTIONS).map(([k, v]) => opt(k, L(...v))).join(''))}${field(`du-${m.id}`, L('Suspend till (only for suspension)', 'निलंबन की आख़िरी तारीख़ (सिर्फ़ निलंबन के लिए)'), 'until', 'type="date"')}${area(`dr-${m.id}`, L('Reason', 'वजह'), 'reason', 'data-req maxlength="500"')}${submit(L('Send to committee', 'कमेटी को भेजें'), 'bad', `${L('Send to committee', 'कमेटी को भेजें')}: ${m.name}`)}</form>`}</fieldset>`;
      }
      out += card(t('myTeam'), body + tellCommittee(L('New request from a team MD', 'टीम MD की नई request')));
    }
    if (part === 'president') {
      out += card(t('president'), `<form data-form="committee"><h3>${esc(L('Add or remove a committee member', 'कमेटी सदस्य जोड़ें या हटाएँ'))}</h3>${select('pc', L('Committee', 'कमेटी'), 'committee', Object.keys(COMMITTEES).map(k => opt(k, cname(k))).join(''))}${select('po', L('What to do', 'क्या करें'), 'op', opt('add', L('Add', 'जोड़ें')) + opt('remove', L('Remove', 'हटाएँ')))}${select('pu', L('Member', 'सदस्य'), 'uid', memberOpts(ms))}${submit(L('Send to MDs', 'MD को भेजें'))}</form>
<form data-form="mdChange"><h3>${esc(L('Change the MD of a team', 'टीम का MD बदलें'))}</h3>${select('mt', t('team'), 'team', teamOpts)}${select('mu', L('New MD', 'नया MD'), 'uid', memberOpts(ms, m => !S.board.mds[m.id]))}${submit(L('Send to MDs', 'MD को भेजें'))}</form>`);
    }
    if (part === 'team') out += card(L('MD decisions', 'MD के फ़ैसले'), `<form data-form="vp"><h3>${esc(L('Propose Vice President', 'वाइस प्रेसिडेंट का प्रस्ताव'))}</h3>${select('vu', L('Which MD', 'कौन सा MD'), 'uid', memberOpts(ms, m => !!S.board.mds[m.id]))}${submit(L('Send to MDs', 'MD को भेजें'))}</form>
<form data-form="removeOfficer"><h3>${esc(L('Remove President or Vice President', 'प्रेसिडेंट या वाइस प्रेसिडेंट को हटाएँ'))}</h3>${select('ro', L('Post', 'पद'), 'office', opt('president', t('president')) + opt('vp', L('Vice President', 'वाइस प्रेसिडेंट')))}${area('ror', L('Reason', 'वजह'), 'reason', 'data-req maxlength="500"')}${submit(L('Needs two-thirds of MDs', 'दो-तिहाई MD की हाँ चाहिए'), 'bad')}</form>`);
    if (part === 'president') {
      const logs = (await S.store.list('log')).sort((a, b) => b.at - a.at).slice(0, 50);
      out += card(t('logT'), `<p class="note">${esc(L('Only the President and the owner can see this.', 'यह सिर्फ़ प्रेसिडेंट और owner को दिखता है।'))}</p><details><summary>${esc(L('Show the log', 'लॉग दिखाएँ'))}</summary><ul>${logs.map(l => `<li>${esc(new Date(l.at).toLocaleString())}: ${esc(l.name)}, ${esc(l.what)}</li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul></details>`);
    }
    return out;
  },

  async teams() {
    const ms = await members(), teams = (await teamsAll()).filter(x => x.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
    return `<h1>${esc(t('teams'))}</h1>${list(teams.map(x => `<li class="card"><h2><a href="#team/${esc(x.id)}">${esc(x.name)}</a></h2><p>${esc(t('md'))}: ${esc(x.mdName)}<br>${esc(t('players'))}: ${ms.filter(m => m.teamId === x.id).length}</p></li>`))}`;
  },

  async board() {
    const ms = await members(), teams = (await teamsAll()).filter(x => x.status === 'active');
    const group = (title, names) => card(title, `<ul>${names.map(x => `<li>${esc(x)}</li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul>`);
    const post = (id, ends) => id ? [`${nameOf(ms, id)}${ends ? ` (${L('till', 'तक')} ${when(ends)})` : ''}`] : [];
    return `<h1>${esc(t('board'))}</h1>` + group(t('president'), post(S.board.president, S.board.presidentEnds)) + group(L('Vice President', 'वाइस प्रेसिडेंट'), post(S.board.vp, S.board.vpEnds)) +
      group(t('md'), teams.map(x => `${x.mdName} (${x.name})`)) + Object.keys(COMMITTEES).map(k => group(cname(k), S.board[k].map(id => nameOf(ms, id)))).join('');
  },

  async constitution() {
    if (!S.user) return `<h1>${esc(constTitle())}</h1><p>${esc(t('needSign'))}</p>`;
    const arts = (await S.store.list('constitution')).filter(a => !a.removed).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    const title = a => L(a.titleEn, a.titleHi || a.titleEn);
    let out = `<h1>${esc(constTitle())}</h1>${arts.length ? `<ol>${arts.map(a => `<li><a href="#constitution" data-jump="art-${esc(a.id)}">${esc(title(a))}</a></li>`).join('')}</ol>` : `<p>${esc(t('none'))}</p>`}`;
    out += arts.map(a => `<section class="card"><h2 id="art-${esc(a.id)}" tabindex="-1">${esc(title(a))}</h2><p class="pre">${esc(L(a.bodyEn, a.bodyHi || a.bodyEn))}</p><p class="note">${esc(L('In force from', 'लागू होने की तारीख़'))}: ${esc(when(a.updated))}</p>${(a.history || []).length ? `<details><summary>${esc(L('Old versions', 'पुराने version'))}</summary>${a.history.slice().reverse().map(h => `<p><strong>${esc(when(h.at))}</strong>: ${esc(title(h))}</p><p class="pre">${esc(L(h.bodyEn, h.bodyHi || h.bodyEn))}</p><p class="note">${esc(L('Changed because', 'बदलने की वजह'))}: ${esc(h.reason)}</p>`).join('')}</details>` : ''}</section>`).join('');
    if (canC('constitution')) {
      const form = (a, label) => `<details><summary>${esc(label)}</summary><form data-form="article" data-id="${esc(a?.id || '')}">
${field(`te-${a?.id}`, 'Title (English)', 'titleEn', 'data-req maxlength="100"', a?.titleEn)}${area(`be-${a?.id}`, 'Text (English)', 'bodyEn', 'data-req maxlength="5000"', a?.bodyEn)}
${field(`th-${a?.id}`, 'शीर्षक (हिन्दी)', 'titleHi', 'maxlength="100"', a?.titleHi)}${area(`bh-${a?.id}`, 'पाठ (हिन्दी)', 'bodyHi', 'maxlength="5000"', a?.bodyHi)}
${field(`wr-${a?.id}`, L('Why this change', 'यह बदलाव क्यों'), 'reason', 'data-req maxlength="300"')}
${a ? `<label class="check"><input type="checkbox" name="remove"> ${esc(L('Remove this article', 'यह article हटाएँ'))}</label>` : ''}${submit(L('Send to MDs', 'MD को भेजें'))}</form></details>`;
      out += card(cname('constitution'), form(null, L('Write a new article', 'नया article लिखें')) + arts.map(a => form(a, `${L('Change', 'बदलें')}: ${title(a)}`)).join(''));
    }
    return out;
  },

  async complaints() {
    const committee = canC('complaint'), pres = isPres() || S.owner;
    const all = await complaintList();
    const ms = await members();
    const state = c => c.stage === 'closed' ? L('Decided', 'फ़ैसला हो गया') : c.stage === 'pres' || Object.keys(c.yes).length ? L('Being checked', 'जाँच में') : L('Received', 'मिल गई');
    const items = all.map(c => {
      const notMe = c.againstUid !== uid();
      let act = '';
      if (notMe && c.stage === 'committee' && inC('complaint') && !c.yes[uid()]) act = `<form data-form="suggest" data-id="${esc(c.id)}">${area(`sg-${c.id}`, L('Suggested decision', 'सुझाया फ़ैसला'), 'text', 'data-req maxlength="500"', c.suggestion)}${submit(L('I agree, send', 'मेरी सहमति भेजें'))}</form>`;
      if (notMe && c.stage !== 'closed' && (isPres() || S.owner) && (c.stage === 'pres' || S.owner)) act += `<form data-form="decide" data-id="${esc(c.id)}">${area(`dc-${c.id}`, L('Final decision', 'आख़िरी फ़ैसला'), 'text', 'data-req maxlength="500"', c.suggestion)}${submit(L('Give decision', 'फ़ैसला दें'))}</form>`;
      return `<li class="card"><h3>${esc(L('Against', 'किसके ख़िलाफ़'))}: ${esc(c.against)}</h3><p><strong>${esc(state(c))}</strong><br><span class="note">${esc(c.byName)}, ${esc(when(c.at))}</span></p><p class="pre">${esc(c.text)}</p>${c.suggestion && (committee || pres || myTeam()) ? `<p>${esc(L('Suggested', 'सुझाव'))}: ${esc(c.suggestion)}</p>` : ''}${c.decision ? `<p>${esc(L('Decision', 'फ़ैसला'))}: ${esc(c.decision)}</p>` : ''}${c.voice ? `<div class="row">${btn('voicePlay', L('Play voice message', 'Voice message suno'), { id: c.id }, 'go', L('Play voice message', 'Voice message suno'))}</div>` : ''}${act}</li>`;
    });
    return `<h1>${esc(L('Complaints', 'शिकायतें'))}</h1><form data-form="complaint" class="card"><h2>${esc(L('New complaint', 'नई शिकायत'))}</h2>
${select('cu', L('Against whom', 'किसके ख़िलाफ़'), 'uid', opt('other', L('Something else', 'कोई और बात')) + ms.filter(m => m.id !== uid()).map(m => opt(m.id, m.name)).join(''))}
${area('ct', L('What happened', 'क्या हुआ'), 'text', 'data-req maxlength="1000"')}
<label for="cv">${esc(L('Voice message (not needed)', 'Voice message (zaroori nahi)'))}</label>
<input id="cv" name="voice" type="hidden">
<div class="row"><button type="button" class="go" data-act="voiceRec" data-target="cv" aria-label="${esc(L('Record a voice message', 'Voice message record karein'))}">${esc(L('Record voice', 'Voice record karein'))}</button></div>
<p class="note" id="cvNote" role="status" aria-live="polite"></p>
${submit(t('submit'))}</form><h2>${esc(L('Complaints list', 'शिकायतों की सूची'))}</h2>${list(items)}`;
  },

  async elections() {
    const all = (await S.store.list('elections')).sort((a, b) => b.from - a.from), ms = await members(), now = Date.now();
    let out = `<h1>${esc(L('President election', 'प्रेसिडेंट का चुनाव'))}</h1>`;
    for (const e of all.slice(0, 5)) {
      const ids = Object.keys(e.candidates);
      let body = `<p>${esc(L('Names open till', 'नाम देने की आख़िरी तारीख़'))}: ${esc(when(e.from))}<br>${esc(L('Voting ends', 'मतदान ख़त्म'))}: ${esc(when(e.ends))}</p><p>${esc(L('Candidates', 'उम्मीदवार'))}: ${esc(ids.map(i => e.candidates[i]).join(', ') || t('none'))}</p>`;
      if (now < e.from && myTeam() && !e.candidates[uid()]) body += `<div class="row">${btn('stand', L('I want to stand', 'मैं खड़ा होना चाहता हूँ'), { id: e.id }, 'go')}</div>`;
      if (now >= e.from && now < e.ends && S.me?.status === 'member') {
        body += await S.store.get('voted', `${e.id}_${uid()}`) ? `<p>${esc(L('You have voted.', 'आप वोट दे चुके हैं।'))}</p>` : `<form data-form="ballot" data-id="${esc(e.id)}">${select(`bl-${e.id}`, L('Your secret vote', 'आपका गुप्त वोट'), 'choice', opt('', '-', '') + ids.map(i => opt(i, e.candidates[i])).join(''))}${submit(L('Vote', 'वोट दें'))}</form>`;
      }
      if (now >= e.ends) {
        const bs = await S.store.list('ballots', 'eid', e.id);
        const count = ids.map(i => [i, bs.filter(b => b.choice === i).length]).sort((a, b) => b[1] - a[1]);
        body += `<ul>${count.map(([i, n]) => `<li>${esc(e.candidates[i])}: ${n}</li>`).join('')}</ul>`;
        if (!e.declared && canC('registration')) body += count.length && count[0][1] > (count[1]?.[1] || 0) ? `<div class="row">${btn('declare', L('Declare result', 'नतीजा घोषित करें'), { id: e.id }, 'go')}</div>` : `<p>${esc(L('No clear winner. Start a new election.', 'कोई साफ़ विजेता नहीं। नया चुनाव शुरू करें।'))}</p>`;
      }
      if (S.owner && now < e.ends) body += `<div class="row">${now < e.from ? btn('openVote', L('Owner: open voting now', 'Owner: मतदान अभी खोलें'), { id: e.id }) : btn('endVote', L('Owner: end voting now', 'Owner: मतदान अभी ख़त्म करें'), { id: e.id })}</div>`;
      out += card(`${L('Election', 'चुनाव')} ${when(e.from)}`, body);
    }
    if (!all.length) out += `<p>${esc(t('none'))}</p>`;
    if (canC('registration') && !all.some(e => now < e.ends)) out += `<div class="row">${btn('newElection', L('Start a new election', 'नया चुनाव शुरू करें'), {}, 'go')}</div><p class="note">${esc(L('2 days for names, then voting. 7 days in total.', '2 दिन नाम देने के, फिर मतदान। कुल 7 दिन।'))}</p>`;
    return out;
  }
};
const constTitle = () => L('Constitution', 'संविधान');

// Manzoori par badlav lagane ke liye zaroori data.
async function finalOps(p) {
  const ctx = { board: S.board, members: p.type === 'teamClose' ? await members() : [], article: p.type === 'article' ? await S.store.get('constitution', p.data.artId) : null };
  return effects(p, ctx);
}
async function send(id, type, extra) {
  await write([['set', 'proposals', id, newProposal(type, extra)]], `request sent ${type} ${extra.subjectName || extra.data?.name || ''}`);
}

let voiceRecorder = null, voiceTimer = null, voiceAudio = null;
export const actions = {
  async who({ id }) {
    const box = document.getElementById('who-' + id);
    if (!box) return;
    const ms = await members(), m = ms.find(x => x.id === id);
    if (!m) return say(L('Member not found.', 'सदस्य नहीं मिला.'));
    const teams = await teamsAll(), team = teams.find(x => x.id === m.teamId);
    const committees = Object.keys(COMMITTEES).filter(k => S.board[k].includes(m.id)).map(k => cname(k)).join(', ');
    let priv = null;
    try { priv = await S.store.get('private', id); } catch { priv = null; }
    const rows = [];
    rows.push(`${L('Name', 'नाम')}: ${m.name}`);
    rows.push(`${L('City and country', 'शहर और देश')}: ${m.city || priv?.city || '-'}, ${m.country || priv?.country || '-'}`);
    rows.push(`${L('Team', 'टीम')}: ${team ? team.name : L('No team', 'कोई टीम नहीं')}`);
    if (S.board.mds[m.id]) rows.push(`${L('Managing Director of', 'MD')}: ${team ? team.name : '-'}`);
    if (S.board.president === m.id) rows.push(L('President of WHCC', 'WHCC के प्रेसिडेंट'));
    if (S.board.vp === m.id) rows.push(L('Vice President of WHCC', 'WHCC के उप-प्रेसिडेंट'));
    if (committees) rows.push(`${L('Committee', 'कमेटी')}: ${committees}`);
    if (m.position) rows.push(`${L('Position in team', 'टीम में पोज़िशन')}: ${posName(m.position)}`);
    if (suspended(m)) rows.push(`${L('Suspended till', 'निलंबित, तारीख़ तक')}: ${when(m.until)}`);
    if (priv?.phone) rows.push(`${L('WhatsApp number', 'WhatsApp नंबर')}: +${priv.phone}`);
    if (priv?.email) rows.push(`Email: ${priv.email}`);
    box.innerHTML = `<h3 tabindex="-1">${esc(m.name)}</h3><p>${rows.map(r => esc(r)).join('<br>')}</p>`;
    box.focus();
    say(L('Full detail opened.', 'पूरी जानकारी खुल गई.'));
  },
  async voiceRec({ target }) {
    const input = document.getElementById(target), note = document.getElementById(target + 'Note');
    const tell = m => { if (note) { note.textContent = ''; setTimeout(() => { note.textContent = m; }, 60); } };
    if (voiceRecorder && voiceRecorder.state === 'recording') { voiceRecorder.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return tell(L('This browser cannot record. Type your complaint instead.', 'Is browser mein recording nahi hoti. Shikayat likh dein.'));
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return tell(L('Microphone permission is needed to record.', 'Record karne ke liye microphone ki ijazat chahiye.')); }
    const parts = [];
    voiceRecorder = new MediaRecorder(stream);
    voiceRecorder.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    const label = on => {
      const b = document.querySelector('[data-act=voiceRec]');
      if (!b) return;
      b.textContent = on ? L('Stop recording', 'Recording roko') : L('Record voice', 'Voice record karein');
      b.setAttribute('aria-label', b.textContent);
    };
    voiceRecorder.onstop = () => {
      label(false);
      stream.getTracks().forEach(tr => tr.stop());
      clearTimeout(voiceTimer);
      const blob = new Blob(parts, { type: voiceRecorder.mimeType || 'audio/webm' });
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result);
        if (url.length > 800000) { input.value = ''; return tell(L('Voice is too long. Keep it under one minute.', 'Voice bahut lambi hai. Ek minute se kam rakhein.')); }
        input.value = url;
        tell(L('Voice added, ', 'Voice jud gayi, ') + Math.max(1, Math.round(blob.size / 1024)) + ' KB');
      };
      reader.readAsDataURL(blob);
    };
    voiceRecorder.start();
    label(true);
    tell(L('Recording. Press Stop when you finish.', 'Recording chal rahi hai. Ho jaye to Stop dabayein.'));
    voiceTimer = setTimeout(() => { if (voiceRecorder?.state === 'recording') voiceRecorder.stop(); }, 60000);
  },
  async voicePlay({ id }) {
    const c = await S.store.get('complaints', id);
    if (!c?.voice) return say(L('No voice message on this complaint.', 'Is shikayat mein voice message nahi hai.'));
    if (voiceAudio) { voiceAudio.pause(); voiceAudio = null; }
    voiceAudio = new Audio(c.voice);
    voiceAudio.onended = () => say(L('Voice message ended.', 'Voice message khatam.'));
    try { await voiceAudio.play(); say(L('Playing voice message.', 'Voice message chal rahi hai.')); }
    catch { say(L('Could not play the voice message.', 'Voice message nahi chal payi.')); }
  },
  async ownerDrop({ id, committee }) { await write([['set', 'meta', 'board', { ...S.board, [committee]: S.board[committee].filter(x => x !== id), via: 'owner' }]], `owner removed ${id} from ${committee}`); },
  async stand({ id }) {
    const e = await S.store.get('elections', id);
    await write([['update', 'elections', id, { candidates: { ...e.candidates, [uid()]: S.me?.name || S.user.name } }]], 'candidate added');
  },
  async newElection() {
    const now = Date.now();
    await write([['set', 'elections', newId('E'), { office: 'president', from: now + 2 * 864e5, ends: now + 7 * 864e5, candidates: {}, declared: false }]], 'election started');
  },
  async openVote({ id }) { await write([['update', 'elections', id, { from: Date.now() - 1000 }]], 'voting opened'); },
  async endVote({ id }) { await write([['update', 'elections', id, { ends: Date.now() - 1000 }]], 'voting ended'); },
  async declare({ id }) {
    const bs = await S.store.list('ballots', 'eid', id), n = {};
    for (const b of bs) n[b.choice] = (n[b.choice] || 0) + 1;
    const [winner] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    await write([['set', 'meta', 'board', { ...S.board, president: winner, presidentEnds: Date.now() + 90 * 864e5, via: id }], ['update', 'elections', id, { declared: true }]], `election result declared ${id}`);
  }
};

const fail = m => { say(m); return false; };
export const forms = {
  async apply({ val, d }) {
    const c = COUNTRIES.find(x => x[0] === val('dial')), phone = val('phone');
    if (!c || !/^[0-9]{7,11}$/.test(phone) || !d.has('agree')) return fail(L('Check the country, number and tick box.', 'देश, नंबर और tick box जाँचें।'));
    const code = String(Math.floor(Math.random() * 900) + 100);
    await write([['set', 'private', uid(), { name: val('name'), city: val('city'), country: val('country'), dial: c[0], phone: c[1] + phone, email: S.user.email, code, agreedAt: Date.now() }],
      ['set', 'proposals', `membership_${uid()}`, newProposal('membership', { subject: uid(), subjectName: val('name'), data: { city: val('city'), country: val('country') } })]], 'membership applied');
    setTimeout(() => say(L('Request sent. Now send your code on WhatsApp.', 'Request भेज दी गई। अब WhatsApp पर अपना कोड भेजें।')), 200);
  },
  async vote({ f, val, pressed }) {
    let p = await S.store.get('proposals', f.dataset.id);
    const note = val('note'), mdUid = val('md');
    if (p.status !== 'open') return fail(L('Already finished.', 'यह पहले ही पूरी हो चुकी है।'));
    if ((pressed === 'no' || pressed === 'kill') && !note) return fail(L('Write the reason in the note.', 'टिप्पणी में वजह लिखें।'));
    if (p.type === 'teamAdd' && mdUid) p = { ...p, data: { ...p.data, mdUid, mdName: nameOf(await members(), mdUid) } };
    const change = pressed === 'force' ? { status: 'done' } : pressed === 'kill' ? { status: 'rejected', note } : voted(p, uid(), pressed === 'yes', S.board, note);
    if (change.status === 'done' && p.type === 'teamAdd' && !p.data.mdUid) return fail(L('Choose the Managing Director first.', 'पहले मैनेजिंग डायरेक्टर चुनें।'));
    if (mdUid) change.data = p.data;
    if (pressed === 'yes' && p.type === 'membership' && !p.codeOk) {
      const box = $(`#cd-${p.id}`);
      if (!val('code')) { box?.focus(); return fail(L('First type the code that came on WhatsApp.', 'पहले WhatsApp पर आया कोड लिखें।')); }
      const x = await S.store.get('private', p.subject), code = val('code').toUpperCase();
      if (code !== x?.code) return box?.focus(), fail(L('The code does not match. Type the code that came on WhatsApp.', 'कोड मेल नहीं खाता। WhatsApp पर आया कोड लिखें।'));
      change.codeOk = code;
    }
    const ops = [['update', 'proposals', p.id, change]];
    if (change.status === 'done') ops.push(...await finalOps(p));
    await write(ops, `${pressed} ${p.type} ${p.subjectName || p.data.name || ''}`);
    if (p.type === 'membership' && change.status === 'done') {
      justApproved = { id: p.subject, name: p.subjectName, by: uid() };
      setTimeout(() => { $('#justDone')?.focus(); say(L(`Approved: ${p.subjectName} is now a member.`, `मंज़ूर: ${p.subjectName} अब सदस्य हैं।`)); }, 350);
    }
  },
  async reply({ f, val }) { await write([['update', 'proposals', f.dataset.id, { reply: val('reply') }]], 'player replied'); },
  async appeal({ val }) { await send(`appeal_${uid()}`, 'appeal', { subject: uid(), subjectName: S.user.name, reason: val('reason') }); },
  async join({ val }) { await send(`join_${uid()}`, 'join', { subject: uid(), subjectName: S.me.name, team: val('team') }); },
  async resign({ val }) { await send(`resign_${uid()}`, 'resign', { subject: uid(), subjectName: S.me.name, team: S.me.teamId, reason: val('reason') }); },
  async discipline({ f, val }) {
    const action = val('action'), until = action === 'suspend' ? Date.parse(`${val('until')}T23:59:59`) : 0;
    if (action === 'suspend' && !(until > Date.now())) return fail(L('Choose a future end date.', 'आगे की आख़िरी तारीख़ चुनें।'));
    await send(`discipline_${f.dataset.id}`, 'discipline', { subject: f.dataset.id, subjectName: f.dataset.name, team: myTeam(), reason: val('reason'), data: { action, until } });
  },
  async position({ f, val }) { await write([['update', 'members', f.dataset.id, { position: val('position') }]], `position set ${f.dataset.id}`); },
  async founding({ val }) {
    const ms = await members(), md = val('md'), id = newId('T');
    await write([['set', 'teams', id, { name: val('name'), country: val('name'), mdUid: md, mdName: nameOf(ms, md), status: 'active', founding: true, via: 'owner' }],
      ['update', 'members', md, { teamId: id, position: '' }], ['set', 'meta', 'board', { ...S.board, mds: { ...S.board.mds, [md]: id }, via: 'owner' }]], `founding team added ${val('name')}`);
  },
  async ownerCommittee({ f, val }) {
    const k = f.dataset.committee;
    await write([['set', 'meta', 'board', { ...S.board, [k]: [...S.board[k], val('uid')].slice(0, 3), via: 'owner' }]], `owner added member to ${k}`);
  },
  async teamAdd({ val }) {
    const name = val('name');
    if ((await teamsAll()).some(x => x.status === 'active' && x.name.toLowerCase() === name.toLowerCase())) return fail(L('A team with this name exists.', 'इस नाम की टीम पहले से है।'));
    await send(newId('P'), 'teamAdd', { team: newId('T'), data: { name, country: name }, yes: inC('registration') ? { [uid()]: true } : {} });
  },
  async teamClose({ val }) {
    const team = (await teamsAll()).find(x => x.id === val('team'));
    await send(newId('P'), 'teamClose', { team: team.id, data: { name: team.name }, reason: val('reason'), yes: inC('registration') ? { [uid()]: true } : {} });
  },
  async verifiers({ val }) {
    const list = [];
    for (const i of [0, 1, 2]) {
      const name = val(`name${i}`), digits = val(`number${i}`).replace(/\D/g, '');
      if (!name && !digits) continue;
      if (!name || digits.length < 10 || digits.length > 14) return fail(L(`Person ${i + 1}: write both name and a correct number.`, `सदस्य ${i + 1}: नाम और सही नंबर दोनों लिखें।`));
      list.push({ name, number: digits.length === 10 ? '91' + digits : digits });
    }
    await write([['set', 'settings', 'verifiers', { list }]], 'code receivers changed');
  },
  async committee({ val }) {
    const committee = val('committee'), op = val('op'), who = val('uid'), has = S.board[committee].includes(who);
    if (op === 'add' && (has || S.board[committee].length >= 3)) return fail(L('Already a member, or 3 members are full.', 'पहले से सदस्य है, या 3 सदस्य पूरे हैं।'));
    if (op === 'remove' && !has) return fail(L('Not a member of this committee.', 'वह इस कमेटी का सदस्य नहीं है।'));
    await send(newId('P'), 'committee', { subject: who, data: { committee, op, uid: who, name: nameOf(await members(), who) } });
  },
  async mdChange({ val }) {
    const team = val('team'), who = val('uid');
    await send(newId('P'), 'mdChange', { team, subject: who, data: { mdUid: who, mdName: nameOf(await members(), who) } });
  },
  async vp({ val }) { const who = val('uid'); await send(newId('P'), 'vp', { data: { uid: who, name: nameOf(await members(), who) } }); },
  async removeOfficer({ val }) { await send(newId('P'), 'removeOfficer', { data: { office: val('office') }, reason: val('reason') }); },
  async article({ f, val, d }) {
    const arts = await S.store.list('constitution');
    const artId = f.dataset.id || String(arts.length + 1).padStart(3, '0');
    await send(newId('P'), 'article', { ends: Date.now() + 7 * 864e5, reason: val('reason'), data: { artId, op: d.has('remove') ? 'remove' : 'save', titleEn: val('titleEn'), titleHi: val('titleHi'), bodyEn: val('bodyEn'), bodyHi: val('bodyHi') } });
  },
  async complaint({ val }) {
    if (voiceRecorder?.state === 'recording') return say(L('Stop the recording first, then submit.', 'Pehle recording rokein, phir Submit karein.'));
    const who = val('uid'), ms = await members();
    const officer = who !== 'other' && (S.board.mds[who] || ['registration', 'match', 'complaint', 'constitution'].some(k => S.board[k].includes(who)));
    await write([['set', 'complaints', newId('C'), { by: uid(), byName: S.me?.name || S.user.name, againstUid: who === 'other' ? '' : who, against: who === 'other' ? L('Something else', 'कोई और बात') : nameOf(ms, who),
      text: val('text'), voice: val('voice') || '', kind: officer ? 'officer' : 'normal', stage: officer ? 'pres' : 'committee', yes: {}, suggestion: '', decision: '', at: Date.now() }]], 'complaint sent');
  },
  async suggest({ f, val }) {
    const c = await S.store.get('complaints', f.dataset.id), yes = { ...c.yes, [uid()]: true };
    await write([['update', 'complaints', c.id, { yes, suggestion: val('text'), stage: Object.keys(yes).length >= 2 ? 'pres' : 'committee' }]], 'complaint checked');
  },
  async decide({ f, val }) { await write([['update', 'complaints', f.dataset.id, { decision: val('text'), stage: 'closed' }]], 'complaint decided'); },
  async ballot({ f, val }) {
    const eid = f.dataset.id, ballot = newId('B') + Math.random().toString(36).slice(2, 8);
    await S.store.batch([['set', 'voted', `${eid}_${uid()}`, { eid, ballot }], ['set', 'ballots', ballot, { eid, choice: val('choice') }]]);
    say(t('done'));
  }
};
