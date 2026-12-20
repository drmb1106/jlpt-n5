// 滑字看字卡：每日短篇和閱讀練習共用
import { S } from './store.js';
import { esc } from './util.js';
import { speak, sayKey } from './tts.js';
import { ICON, toast } from './ui.js';
import { romaji, particle } from './romaji.js';
import { addWord, wordKey } from './stories.js';

// 漢字上方標假名：前後相同的假名不重複標
export function ruby(w, r) {
  if (!r || r === w) return esc(w);
  let a = 0, b = 0;
  while (a < w.length && a < r.length && w[a] === r[a]) a++;
  while (b < w.length - a && b < r.length - a && w[w.length - 1 - b] === r[r.length - 1 - b]) b++;
  return `${esc(w.slice(0, a))}<ruby>${esc(w.slice(a, w.length - b))}<rt>${esc(r.slice(a, r.length - b))}</rt></ruby>${esc(w.slice(w.length - b))}`;
}
const part = t => /助詞/.test(t.p) && particle[t.w];
export const tokRoma = t => part(t) || romaji(t.r || t.w);
const tokSay = t => part(t) ? { は: 'わ', へ: 'え', を: 'お' }[t.w] : sayKey(t.w, t.r || t.w);
export const plain = s => s.t.map(t => t.w).join('');

// i：第幾句
export const wordsHTML = (s, i, { kana = true, roma = true } = {}) => `<div class="words ${roma ? 'has-roma' : ''}" lang="ja">${s.t.map((t, k) => {
  if (!t.m) return `<span class="pu">${esc(t.w)}</span>`;
  const jp = kana ? ruby(t.w, t.r) : esc(t.w);
  return `<span class="w" data-t="${i}:${k}">${roma ? `<span class="jp">${jp}</span><span class="ro" lang="ja-Latn">${esc(tokRoma(t))}</span>` : jp}</span>`;
}).join('')}</div>`;

let card = null, cur = null;
function box() {
  if (card) return card;
  card = document.createElement('div'); card.className = 'wcard'; card.hidden = true;
  document.body.appendChild(card);
  card.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !cur) return;
    if (b.matches('[data-say1]')) speak(tokSay(cur.t));
    if (b.matches('[data-add]') && addWord(cur.t, cur.s)) { b.disabled = true; b.textContent = '已在單字卡 ✓'; toast('已加入，明天會出現在複習'); }
  });
  return card;
}
export function closeCard() { if (card) card.hidden = true; document.querySelectorAll('.w.sel').forEach(x => x.classList.remove('sel')); }
let dragging = false;
addEventListener('scroll', () => { if (!dragging) closeCard(); }, { passive: true });
addEventListener('hashchange', closeCard);

// sents：取得目前句子陣列的函式；beforeSay：發音前要先停掉的東西
export function attachWords(el, sents, beforeSay) {
  let drag = null, liftAt = 0;
  function open(w) {
    const c = box();
    closeCard(); w.classList.add('sel');
    const [i, k] = w.dataset.t.split(':').map(Number), s = sents()[i], t = s.t[k];
    cur = { s, t };
    const has = !!S().srs[wordKey(t)], isWord = !/助詞|助動詞|句型/.test(t.p);
    c.innerHTML = `<div class="top"><button data-say1 aria-label="播放發音">${ICON.speaker}</button><span class="big" lang="ja">${ruby(t.w, t.r)}</span></div><div class="roma" lang="ja-Latn">${esc(tokRoma(t))}</div>
      ${t.b ? `<div class="small muted">辭書形：<span lang="ja">${esc(t.b)}${t.br && t.br !== t.b ? `（${esc(t.br)}）` : ''}</span></div>` : ''}
      <div class="mean">${esc(t.m)}</div>${t.n ? `<div class="tiny muted">${esc(t.n)}</div>` : ''}
      <div class="foot"><span>${esc(t.p)}</span>${isWord ? `<button data-add ${has ? 'disabled' : ''}>${has ? '已在單字卡 ✓' : '加入單字卡'}</button>` : ''}</div>`;
    c.hidden = false;
    const r = w.getClientRects()[0], cw = c.offsetWidth, ch = c.offsetHeight, bw = document.documentElement.clientWidth;
    const x = Math.max(10, Math.min(bw - cw - 10, r.left + r.width / 2 - cw / 2)), up = r.top - ch - 14 > 4;
    c.style.left = x + 'px'; c.style.top = (up ? r.top - ch - 12 : r.bottom + 12) + 'px';
    c.classList.toggle('below', !up); c.style.setProperty('--ax', Math.max(18, Math.min(cw - 18, r.left + r.width / 2 - x)) + 'px');
  }
  el.onpointerdown = e => { const w = e.target.closest?.('.w'); if (!w || !e.isPrimary) return; w.releasePointerCapture?.(e.pointerId); drag = { w }; dragging = true; w.classList.add('sel'); };
  el.onpointermove = e => {
    if (!drag || !e.isPrimary) return;
    const w = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.w');
    if (w && el.contains(w) && (w !== drag.w || box().hidden)) { drag.w = w; open(w); }
  };
  el.onpointerup = () => { if (!drag) return; const { w } = drag; drag = null; dragging = false; liftAt = Date.now(); if (!w.isConnected) return; open(w); if (S().settings.autoplay) { beforeSay?.(); speak(tokSay(cur.t)); } };
  el.onpointercancel = () => { drag = null; dragging = false; closeCard(); };
  // 點擊事件先問這裡：回傳 true 表示是在點字，不用再處理（滑動放開後瀏覽器會多送一次點擊）
  return e => { if (e.target.closest('.w') || Date.now() - liftAt < 350) return true; closeCard(); return false; };
}
export function detachWords(el) { closeCard(); el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = null; }
