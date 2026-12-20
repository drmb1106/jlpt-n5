// data/src/stories.txt ＋ lexicon.txt → data/n5/stories.json（逐詞附讀音、辭書形、意思；缺字會報錯）
import fs from 'node:fs';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const vocab = JSON.parse(read('data/n5/vocab.json')).words;
const lex = new Map();
read('data/src/lexicon.txt').split('\n').forEach((l, i) => {
  if (!l.trim() || l.startsWith('#')) return;
  const [s, b, br, m, pos, note] = l.split('|');
  if (!m || !pos) throw new Error(`lexicon 第 ${i + 1} 行格式錯誤：${l}`);
  if (lex.has(s)) throw new Error(`lexicon 重複：${s}`);
  lex.set(s, { b: b || s, br: br || (/[一-鿿]/.test(b || s) ? '' : b || s), m, p: pos, ...(note ? { n: note } : {}) });
});
const PUNCT = /^[、。！？「」【】（）〜：…・※]$/, KANJI = /[一-鿿々0-9]/;
const missing = new Set(), bad = [], stories = [], used = new Set(); let cur = null;
function parse(tok, i) {
  if (PUNCT.test(tok)) return { w: tok };
  const [w, r = tok] = tok.split('/');
  if (KANJI.test(w) && KANJI.test(r)) bad.push(`第 ${i + 1} 行「${w}」沒有讀音`);
  let e = lex.get(w);
  if (!e) { const v = vocab.find(x => x.w === w && x.r === r) || (!KANJI.test(w) && vocab.find(x => x.r === w)); if (v) e = { b: v.w, br: v.r, m: v.m, p: v.pos, ...(v.note ? { n: v.note } : {}) }; }
  if (!e) { missing.add(tok); return { w, r }; }
  if (lex.has(w)) used.add(w);
  const br = e.br || r;
  if (e.b === w && br !== r && w !== '何') bad.push(`第 ${i + 1} 行「${w}」讀音 ${r} 和詞典 ${br} 不同`);
  const v = vocab.find(x => x.w === e.b && x.r === br);
  return { w, ...(r !== w ? { r } : {}), ...(e.b !== w ? { b: e.b } : {}), ...(br !== e.b ? { br } : {}), m: e.m, p: e.p, ...(e.n ? { n: e.n } : {}), ...(v ? { v: v.id } : {}) };
}
const passages = {}, plain = {}, zhs = {};
// 題目用的純文字：去掉讀音和「_」，標點不留前面的空格
const flat = ja => ja.trim().replace(/\/[^\s_]+/g, '').replace(/_/g, '').replace(/ ([、。！？」】：〜])/g, '$1').replace(/([「【：〜、。]) (?=[^」】])/g, '$1').replace(/^(【.+?】)$/, '$1');
const tokens = (ja, i) => ja.trim().split(/[\s_]+/).map(tok => parse(tok, i));
read('data/src/stories.txt').split('\n').forEach((raw, i) => {
  const l = raw.trim(); if (!l || l.startsWith('#')) return;
  if (l.startsWith('@')) {
    const [date, tag, zh, ja, scene, src, url] = l.slice(1).split('|');
    cur = { id: date, date, tag, zh, ja, scene, ...(src ? { src, url } : {}), s: [] }; stories.push(cur); return;
  }
  const [ja, zh] = l.split('｜');
  if (!zh) throw new Error(`stories 第 ${i + 1} 行沒有中文`);
  cur.s.push({ zh, t: tokens(ja, i) });
});
// 閱讀練習的文章共用同一份詞典
read('data/src/reading.txt').split('\n').forEach((raw, i) => {
  const l = raw.trim(); if (!l || l.startsWith('#')) return;
  if (l.startsWith('@')) { cur = passages[l.slice(1)] = []; plain[l.slice(1)] = cur.text = []; zhs[l.slice(1)] = cur.zh = []; return; }
  const [ja, zh] = l.split('｜'); if (!zh) throw new Error(`reading 第 ${i + 1} 行沒有中文`);
  cur.push({ zh, t: tokens(ja, i) }); cur.text.push(flat(ja)); cur.zh.push(zh);
});
const dates = stories.map(s => s.date); if (new Set(dates).size !== dates.length) bad.push('日期重複');
if (missing.size || bad.length) { console.error('缺詞：', [...missing].join(' '), '\n問題：\n' + bad.join('\n')); process.exit(1); }
stories.sort((a, b) => a.date.localeCompare(b.date));
fs.writeFileSync(new URL('../data/n5/stories.json', import.meta.url), JSON.stringify(stories));
const rp = new URL('../data/n5/reading.json', import.meta.url), reading = JSON.parse(fs.readFileSync(rp, 'utf8'));
reading.forEach(r => { if (!passages[r.id]) throw new Error('reading.txt 少了 ' + r.id); r.s = [...passages[r.id]]; r.text = plain[r.id].join('\n'); r.zh = zhs[r.id].join('\n'); });
fs.writeFileSync(rp, JSON.stringify(reading));
console.log(`短篇 ${stories.length} 篇（${stories[0].date}～${stories.at(-1).date}），沒用到的詞：${[...lex.keys()].filter(k => !used.has(k)).join(' ')}`);
