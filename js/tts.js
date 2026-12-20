// 日語發音：優先播放錄好的音檔，沒有音檔才用裝置的語音合成
import { S } from './store.js';
import { hasClip, playClip, stopClip } from './audio.js';
import { toHira } from './romaji.js';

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

// 單字的播放代號：寫法《讀音》，同音字才分得出語調（橋／箸）
export const sayKey = (w, r) => r && w !== r ? `${w}《${r}》` : w;

let run = 0, hold = null; // hold：避免瀏覽器把播到一半的語音回收掉
export function stop() { run++; stopClip(); if (supported() && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); }

// 沒有音檔時才用裝置的語音
function synth(l, rate) {
  return new Promise(resolve => {
    if (!supported()) { resolve(false); return; }
    const u = hold = new SpeechSynthesisUtterance(l.t.replace(/.*《(.+)》$/, '$1'));
    u.lang = 'ja-JP';
    const v = pick(l.s); if (v) u.voice = v;
    u.rate = rate * 0.9;
    u.pitch = pick('M') !== pick('F') ? 1 : (l.s === 'M' ? 0.75 : l.s === 'F' ? 1.15 : 1);
    u.onend = () => resolve(true); u.onerror = () => resolve(false);
    speechSynthesis.resume?.();
    speechSynthesis.speak(u);
  });
}
const clipKey = l => [l.s === 'M' || l.s === 'F' ? `${l.s}:${l.t}` : l.t, l.t, l.t.length <= 2 ? toHira(l.t) : ''].find(hasClip);

// lines: 字串，或 [{s:'M'|'F'|'N', t:'...'}]。回傳 false 表示完全播不出來
export async function speak(lines, opts = {}) {
  stop();
  const my = run, rate = opts.rate ?? S().settings.rate ?? 1;
  let ok = true;
  for (const l of typeof lines === 'string' ? [{ s: 'N', t: lines }] : lines) {
    const k = clipKey(l);
    let r = k ? await playClip(k, rate) : await synth(l, rate);
    if (my !== run) return null;
    if (r === false && k) { r = await synth(l, rate); if (my !== run) return null; }
    if (r === false) ok = false;
    if (Array.isArray(lines)) { await new Promise(x => setTimeout(x, 250)); if (my !== run) return null; }
  }
  if (!ok) onSilent();
  return ok;
}
let onSilent = () => {};
export const setSilentHandler = f => { onSilent = f; };
