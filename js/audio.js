// 播放預先錄好的日文音檔（VOICEVOX）。用一般的 <audio>，不靠手機的語音功能
import { D } from './data.js';

// 和 tools/build-audio.py 相同的檔名算法
export function clipId(s) {
  let a = 0x811c9dc5, b = 0x1000193;
  const step = c => { a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x01000197) >>> 0; };
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); step(c & 255); step(c >> 8); }
  return (a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')).slice(0, 12);
}
export const hasClip = key => !!key && D.clips.has(clipId(key));

let el = null, finish = null;
function player() {
  if (el) return el;
  el = new Audio(); el.preload = 'auto';
  el.addEventListener('ended', () => finish?.(true));
  el.addEventListener('error', () => finish?.(false));
  return el;
}
// iPhone：當成播放音樂，側邊開關切到靜音時也要有聲音；錄音時改回自動
export function audioMode(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* ignore */ } }

export function playClip(key, rate = 1) {
  const a = player();
  finish?.(null);
  return new Promise(resolve => {
    let done = false;
    const end = ok => { if (done) return; done = true; if (finish === end) finish = null; resolve(ok); };
    finish = end;
    audioMode('playback');
    a.src = `audio/${clipId(key)}.mp3`;
    a.defaultPlaybackRate = rate; a.playbackRate = rate;
    a.play().catch(e => { if (e.name !== 'AbortError') end(false); });
  });
}
export function stopClip() { const f = finish; finish = null; if (el && !el.paused) el.pause(); f?.(null); }
// 先下載，按下去就能馬上播（也會存進離線快取）
export function preload(keys) { for (const k of new Set(keys)) if (hasClip(k)) fetch(`audio/${clipId(k)}.mp3`).catch(() => {}); }
