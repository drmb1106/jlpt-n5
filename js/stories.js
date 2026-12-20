// 每日短篇：選出今天的文章、記錄完成、把短篇裡的字加入單字卡
import { S, save, day } from './store.js';
import { D } from './data.js';
import { todayKey, addDays } from './util.js';

export const prog = id => S().stories[id] || { sents: {} };
export const isDone = id => !!S().stories[id]?.done;
// 只顯示已經到日期的短篇；最新的在最前面
export const available = () => { const t = todayKey(); const l = D.stories.filter(s => s.date <= t).reverse(); return l.length ? l : D.stories.slice(0, 1); };
export function todayStory() {
  const l = available(), t = todayKey();
  if (!l.length || l[0].date === t) return l[0];
  return l.find(s => !isDone(s.id)) || l[[...t].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % l.length];
}
export function passSentence(id, i) {
  const p = S().stories[id] || (S().stories[id] = { sents: {} });
  p.sents[i] = 1; save();
  return D.stories.find(s => s.id === id).s.every((_, k) => p.sents[k]);
}
export function finish(id) { const p = S().stories[id]; const first = !p.done; p.done = todayKey(); day().done.story = true; save(); return first; }

// 字卡：單字庫有的用原本的卡，沒有的存成「我的單字」
export const wordKey = t => t.v ? `v:${t.v}` : `v:my:${t.b || t.w}_${t.br || t.b || t.r || t.w}`;
export function addWord(t, sent) {
  const key = wordKey(t), s = S();
  if (s.srs[key]) return false;
  if (!t.v) s.mywords[key] = { key, type: 'vocab', w: t.b || t.w, r: t.br || (t.b ? t.b : t.r || t.w), m: t.m, pos: t.p, ...(t.n ? { tip: t.n } : {}), ex: sent.t.map(x => x.w).join(''), exm: sent.zh };
  s.srs[key] = { reps: 0, interval: 0, ease: 2.5, lapses: 0, first: todayKey(), last: todayKey(), due: addDays(todayKey(), 1), g: 1 };
  day().learned++; save();
  return true;
}

// 朗讀比對：聽寫結果和原句（漢字或假名）相似度
const norm = s => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s、。！？!?「」,.・]/g, '');
function lcs(a, b) { let p = new Array(b.length + 1).fill(0); for (const x of a) { const n = [0]; for (let j = 0; j < b.length; j++) n[j + 1] = x === b[j] ? p[j] + 1 : Math.max(n[j], p[j + 1]); p = n; } return p[b.length]; }
export function similarity(heard, sent) {
  const h = [...norm(heard)]; if (!h.length) return 0;
  return Math.max(...[sent.t.map(x => x.w).join(''), sent.t.map(x => x.r || x.w).join('')].map(x => { const t = [...norm(x)]; return 2 * lcs(h, t) / (h.length + t.length); }));
}
