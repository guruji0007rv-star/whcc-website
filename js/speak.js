// "Page sunein": phone ki text-to-speech se khula hua page padhkar sunana.
// Apne aap kabhi nahi bolta, sirf button dabane par.
import { getLang } from './i18n.js';

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
let run = 0, active = false, changed = () => {};
export const speaking = () => active;
export const onSpeakChange = fn => { changed = fn; };

// Screen par dikhne wala text, upar se neeche. Dropdown ka sirf chuna hua option.
function textOf(el) {
  if (el.nodeType === 3) return el.textContent;
  if (el.nodeType !== 1 || el.hidden || getComputedStyle(el).display === 'none') return '';
  if (el.tagName === 'SELECT') return ` ${el.selectedOptions[0]?.textContent || ''}\n`;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return el.type === 'password' || el.type === 'hidden' || el.type === 'file' ? '' : ` ${el.value}\n`;
  const kids = el.tagName === 'DETAILS' && !el.open ? [...el.children].filter(c => c.tagName === 'SUMMARY') : [...el.childNodes];
  const inner = kids.map(textOf).join('');
  return /^(H[1-6]|P|LI|DIV|BR|LABEL|BUTTON|A|TR|CAPTION|DT|DD|LEGEND|SUMMARY|SECTION)$/.test(el.tagName) ? `${inner}\n` : /^(TD|TH)$/.test(el.tagName) ? `${inner}, ` : inner;
}

// Lambe text ko chhote tukdon mein, warna kuch phone beech mein ruk jaate hain.
function pieces(text) {
  const out = [];
  for (const line of text.split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    let rest = line;
    while (rest.length > 180) {
      let cut = Math.max(rest.lastIndexOf('. ', 180), rest.lastIndexOf('। ', 180), rest.lastIndexOf(', ', 180));
      if (cut < 60) cut = rest.lastIndexOf(' ', 180);
      if (cut < 1) cut = 180;
      out.push(rest.slice(0, cut + 1)); rest = rest.slice(cut + 1);
    }
    out.push(rest);
  }
  return out;
}

export function stopSpeaking() {
  if (!active) return;
  run++; active = false;
  speechSynthesis.cancel();
  changed();
}

export function speakPage(el, onFail) {
  if (active) return stopSpeaking();
  const parts = pieces(textOf(el)), lang = getLang() === 'hi' ? 'hi-IN' : 'en-IN', mine = ++run;
  if (!parts.length) return;
  speechSynthesis.cancel();
  const voices = speechSynthesis.getVoices();
  const norm = v => v.lang.replace('_', '-');
  const voice = voices.find(v => norm(v) === lang) || voices.find(v => norm(v).startsWith(lang.slice(0, 2)));
  active = true; changed();
  parts.forEach((text, i) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    if (voice) u.voice = voice;
    u.onend = () => { if (mine === run && i === parts.length - 1) { active = false; changed(); } };
    u.onerror = () => { if (mine === run) { stopSpeaking(); onFail(); } };
    speechSynthesis.speak(u);
  });
}
