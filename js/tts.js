// 日語語音：使用裝置內建的語音合成（不需付費 API）
import { S } from './store.js';

let jaVoices = [];
let ready = false;
const listeners = new Set();

export const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

function refresh() {
  if (!supported()) return;
  jaVoices = speechSynthesis.getVoices().filter(v => /^ja([-_]|$)/i.test(v.lang));
  ready = true;
  listeners.forEach(f => f());
}
export function initTTS() {
  if (!supported()) return;
  refresh();
  speechSynthesis.addEventListener?.('voiceschanged', refresh);
  setTimeout(refresh, 800);
}
export const onVoices = f => { listeners.add(f); return () => listeners.delete(f); };
// 給設定頁用：有自然聲音時不列出機械音效聲
export const voices = () => { const l = jaVoices.filter(v => !NOVELTY.test(v.name)); return l.length ? l : jaVoices; };
export const currentVoice = () => pick('N');
export const hasJa = () => jaVoices.length > 0;
export const voicesReady = () => ready;

// iOS／Mac 內建的 Eddy、Grandma 等是機械音效聲，聽力練習優先用自然的日語聲音
const NOVELTY = /eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i;
const MALE = /otoya|hattori|ichiro|keita/i;
const score = v => (NOVELTY.test(v.name) ? -10 : 0) + (/premium|高品質|プレミアム/i.test(v.name) ? 3 : /enhanced|增強|加強|拡張/i.test(v.name) ? 2 : 0) + (/kyoko|o-?ren/i.test(v.name) ? 1 : 0) + (v.localService ? .5 : 0);
function pick(role) {
  const main = jaVoices.find(v => v.voiceURI === S().settings.voiceURI) || [...jaVoices].sort((x, y) => score(y) - score(x))[0] || null;
  if (role === 'M') return jaVoices.find(v => v !== main && MALE.test(v.name)) || main;
  return main;
}

export function stop() { if (supported()) speechSynthesis.cancel(); }

// lines: 字串，或 [{s:'M'|'F'|'N', t:'...'}]
export function speak(lines, opts = {}) {
  return new Promise(resolve => {
    if (!supported()) { resolve(false); return; }
    stop();
    const arr = typeof lines === 'string' ? [{ s: 'N', t: lines }] : lines;
    const rate = (opts.rate ?? S().settings.rate ?? 1);
    let left = arr.length;
    if (!left) { resolve(true); return; }
    arr.forEach(l => {
      const u = new SpeechSynthesisUtterance(l.t);
      u.lang = 'ja-JP';
      const v = pick(l.s);
      if (v) u.voice = v;
      u.rate = rate * 0.95;
      // 沒有男聲可用時，用音高區分角色
      const twoVoices = pick('M') !== pick('F');
      u.pitch = twoVoices ? 1 : (l.s === 'M' ? 0.75 : l.s === 'F' ? 1.15 : 1);
      const done = () => { if (--left === 0) resolve(true); };
      u.onend = done; u.onerror = done;
      speechSynthesis.speak(u);
    });
  });
}
