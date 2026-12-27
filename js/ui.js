// Saanjhi cheezein: state, chhote HTML helpers, likhne aur bolne wale functions.
import { t, getLang } from './i18n.js';

export const S = { store: null, user: null, owner: false, me: null, board: null };
export const L = (en, hi) => getLang() === 'hi' ? hi : en;
export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label === '-' ? L('Choose', 'चुनें') : label)}</option>`;
export const btn = (act, label, data = {}, cls = '', aria = '') =>
  `<button type="button" class="${cls}" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}${aria ? ` aria-label="${esc(aria)}"` : ''}>${esc(label)}</button>`;
export const card = (title, body) => `<section class="card"><h2>${esc(title)}</h2>${body}</section>`;
export const list = items => items.length ? `<ul class="ranks">${items.join('')}</ul>` : `<p>${esc(t('none'))}</p>`;
export const field = (id, label, name, attrs = '', value = '') => `<label for="${id}">${esc(label)}</label><input id="${id}" name="${name}" value="${esc(value)}" ${attrs}>`;
export const area = (id, label, name, attrs = '', value = '') => `<label for="${id}">${esc(label)}</label><textarea id="${id}" name="${name}" rows="4" ${attrs}>${esc(value)}</textarea>`;
export const select = (id, label, name, options, attrs = 'data-req') => `<label for="${id}">${esc(label)}</label><select id="${id}" name="${name}" ${attrs}>${options}</select>`;
export const submit = (label, cls = 'go', aria = '') => `<div class="row"><button class="${cls}"${aria ? ` aria-label="${esc(aria)}"` : ''}>${esc(label)}</button></div>`;
export const when = ms => ms ? new Date(ms).toLocaleDateString(getLang() === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
export const say = m => { $('#status').textContent = ''; setTimeout(() => { $('#status').textContent = m; }, 60); };
export const newId = prefix => prefix + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
export const log = what => ['set', 'log', `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, { by: S.user.uid, name: S.user.name, what, at: Date.now() }];
export async function write(ops, what) {
  await S.store.batch(what ? [...ops, log(what)] : ops);
  say(t('done'));
}

export const emptyBoard = () => ({ mds: {}, president: '', vp: '', presidentEnds: 0, vpEnds: 0, registration: [], match: [], complaint: [], constitution: [] });
export const uid = () => S.user?.uid || '';
export const isMember = () => S.owner || S.me?.status === 'member';
export const inC = name => !!S.user && S.board[name]?.includes(S.user.uid);
export const canC = name => S.owner || inC(name);
export const isPres = () => !!S.user && (S.board.president === uid() || (!S.board.president && S.board.vp === uid()));
export const myTeam = () => S.board.mds[uid()] || '';
export const isStaff = () => S.owner || isPres() || !!myTeam() || ['registration', 'match', 'complaint', 'constitution'].some(inC);
export const suspended = m => !!m?.until && m.until > Date.now();
