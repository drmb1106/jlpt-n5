// 每日短篇：逐句聽、滑字看字卡、自己唸完算成功
import { S, save } from '../store.js';
import { D } from '../data.js';
import { esc, fmtMD, weekday } from '../util.js';
import { speak, stop } from '../tts.js';
import { ICON, toast, petals, romaOn } from '../ui.js';
import { wordsHTML, plain, attachWords, detachWords } from '../wordcard.js';
import { preload, audioMode } from '../audio.js';
import { sceneSVG } from '../scenes.js';
import { available, isDone, prog, passSentence, finish, similarity } from '../stories.js';

const MIC = '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
const PASS = 0.6;

export function storyList(el) {
  const list = available();
  el.innerHTML = `<a class="back-btn" href="#/home">首頁</a><div class="page-head"><h1>每日短篇</h1><span class="sub">唸完 ${list.filter(s => isDone(s.id)).length}/${list.length}</span></div>
    <div class="stack">${list.map(s => `<a class="story-row" href="#/story/${s.id}"><div class="pic">${sceneSVG(s.scene)}</div><div class="grow"><div class="tiny faint">${fmtMD(s.date)}（${weekday(s.date)}）・${esc(s.tag)}</div><div style="font-weight:700">${esc(s.zh)}</div><div class="small muted" lang="ja">${esc(s.ja)}</div></div>${isDone(s.id) ? '<span class="chip green">已唸完</span>' : ''}</a>`).join('')}</div>`;
}

export function storyView(el, id) {
  const st = D.stories.find(s => s.id === id);
  if (!st || !available().includes(st)) { location.replace('#/story'); return; }
  const set = S().settings;
  const showKana = () => set.furigana !== false;
  let playing = -1, playAll = false, run = 0, panel = null, rec = null, media = null, clipURL = null, timer = null;

  // ---------- 畫面 ----------
  function render() {
    const p = prog(id), n = Object.keys(p.sents).length;
    el.innerHTML = `<div class="story">
      <div class="story-bar"><button class="close-btn" data-back aria-label="回首頁">×</button><span class="grow"></span>
        <button class="chip ${showKana() ? 'pink' : ''}" data-kana aria-pressed="${showKana()}">假名</button>
        <button class="chip ${romaOn() ? 'pink' : ''}" data-roma aria-pressed="${romaOn()}">拼音</button>
        <button class="chip" data-rate aria-label="切換語速">${set.rate < 1 ? '慢速' : '正常速'}</button></div>
      <div class="story-pic">${sceneSVG(st.scene)}<span class="badge-n5">${fmtMD(st.date)}・${esc(st.tag)}</span>${isDone(id) ? '<span class="read-stamp" lang="ja">読めた</span>' : ''}</div>
      <h1 class="story-zh">${esc(st.zh)}</h1><div class="story-ja" lang="ja">${esc(st.ja)}</div>
      <p class="small faint center" style="margin:8px 0 4px">手指在字上左右滑動，就會出現字卡</p>
      <div class="sents">${st.s.map((s, i) => `<section class="sent ${playing === i ? 'on' : ''} ${p.sents[i] ? 'ok' : ''}" data-i="${i}">
        ${wordsHTML(s, i, { kana: showKana(), roma: romaOn() })}
        <div class="zh">${esc(s.zh)}</div>
        <div class="acts"><button data-play="${i}">${ICON.speaker}<span>聽</span></button>
          <button class="mic ${p.sents[i] ? 'done' : ''}" data-mic="${i}">${MIC}<span>${p.sents[i] ? '唸過了 ✓' : '換我唸'}</span></button></div>
        ${panel?.i === i ? panelHTML() : ''}</section>`).join('')}</div>
      ${st.src ? `<p class="tiny faint" style="margin-top:14px">依新聞自行改寫成 N5 程度。資料來源：<a href="${esc(st.url)}" target="_blank" rel="noopener">${esc(st.src)}</a></p>` : ''}
      <div class="story-foot"><button class="play-btn" data-all aria-label="${playAll ? '停止' : '播放全文'}">${playAll ? '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>' : ICON.play}</button>
        <div class="grow"><div style="font-weight:700">${isDone(id) ? '這篇唸完了 🌸' : n ? `已經唸完 ${n}／${st.s.length} 句` : `唸完 ${st.s.length} 句就成功`}</div><div class="bar thin" style="margin-top:6px"><i style="width:${n / st.s.length * 100}%"></i></div></div></div>
    </div>`;
  }
  function panelHTML() {
    const p = panel, ok = '<button class="btn soft sm" data-self>我唸完了</button>';
    if (p.st === 'listen') return `<div class="mic-panel live"><b><i class="pulse"></i>正在聽，請唸出這一句</b><div class="row wrap"><button class="btn sm" data-recstop>唸完了</button></div></div>`;
    if (p.st === 'wait') return '<div class="mic-panel"><b>判斷中…</b></div>';
    if (p.st === 'miss') return `<div class="mic-panel"><b>差一點，再試一次！</b>${p.heard ? `<div class="small muted">聽到的是：<span lang="ja">${esc(p.heard)}</span></div>` : '<div class="small muted">沒有聽到聲音，靠近手機一點再唸。</div>'}<div class="row wrap"><button class="btn sm" data-mic="${p.i}">再唸一次</button>${ok}</div></div>`;
    if (p.st === 'record') return `<div class="mic-panel live"><b><i class="pulse"></i>錄音中，請唸出這一句</b><div class="row wrap"><button class="btn sm" data-recstop>唸完了</button></div></div>`;
    if (p.st === 'check') return `<div class="mic-panel"><b>和示範比一比，唸得像嗎？</b><div class="row wrap"><button class="btn ghost sm" data-play="${p.i}">聽示範</button><button class="btn ghost sm" data-mine>聽自己的</button></div><div class="row wrap"><button class="btn sm" data-self>唸對了 ✓</button><button class="btn ghost sm" data-mic="${p.i}">重錄</button></div>${p.why ? `<div class="tiny faint">${esc(p.why)}</div>` : ''}${canListen() ? '<button class="tiny linkish" data-auto>改回自動判斷</button>' : ''}</div>`;
    return `<div class="mic-panel"><b>請大聲唸出這一句</b><div class="small muted">${esc(p.why || '')}</div><div class="row wrap">${ok}</div></div>`;
  }

  // ---------- 播放 ----------
  async function play(i, all = false) {
    const my = ++run; playAll = all;
    for (let k = i; k < (all ? st.s.length : i + 1); k++) {
      playing = k; mark();
      if (all) el.querySelector(`.sent[data-i="${k}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await speak(plain(st.s[k]));
      if (my !== run) return;
      if (all) await new Promise(r => setTimeout(r, 450));
      if (my !== run) return;
    }
    playing = -1; playAll = false; render();
  }
  function halt() { run++; playing = -1; playAll = false; stop(); }
  const mark = () => { const y = scrollY; render(); scrollTo(0, y); };

  // ---------- 朗讀 ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const canListen = () => !!SR;
  function quiet() {
    clearTimeout(timer);
    if (rec) { const r = rec; rec = null; r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch (e) { /* ignore */ } }
    if (media) { const m = media; media = null; m.off = true; try { if (m.state !== 'inactive') m.stop(); } catch (e) { /* ignore */ } m.stream.getTracks().forEach(t => t.stop()); }
  }
  function show(i, st2, more = {}) { panel = { i, st: st2, ...more }; mark(); }
  function readAloud(i) {
    halt(); quiet(); audioMode('auto');
    canListen() && !set.selfRead ? listen(i) : record(i);
  }
  function giveUp(i) { quiet(); set.selfRead = true; save(); panel = null; toast('這支手機收不到語音判斷，改用錄音跟示範比對', 3500); mark(); }
  function listen(i) {
    const r = rec = new SR(); let heard = '', best = 0;
    r.lang = 'ja-JP'; r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
    const judge = () => { if (rec !== r) return; quiet(); best >= PASS ? passed(i) : show(i, 'miss', { heard }); };
    r.onresult = e => {
      const alts = [...e.results].reduce((acc, res) => acc.flatMap(a => [...res].map(x => a + x.transcript)).slice(0, 9), ['']);
      alts.forEach(a => { const v = similarity(a, st.s[i]); if (v >= best) { best = v; heard = a; } });
      clearTimeout(timer);
      if (best >= .92) judge(); else timer = setTimeout(judge, e.results[e.results.length - 1].isFinal ? 900 : 5000);
    };
    r.onerror = e => {
      if (rec !== r) return;
      if (e.error === 'no-speech') { quiet(); show(i, 'miss'); }
      else if (e.error === 'not-allowed' && !isStandalone()) { quiet(); show(i, 'noMic', { why: '沒有麥克風權限。可以在瀏覽器設定允許，或唸完後自己按完成。' }); }
      else giveUp(i);
    };
    r.onend = () => { if (rec === r) { clearTimeout(timer); heard ? judge() : timer = setTimeout(() => rec === r && (quiet(), show(i, 'miss')), 1500); } };
    try { r.start(); } catch (e) { giveUp(i); return; }
    show(i, 'listen');
    // 有些 iPhone 從主畫面開啟時，語音判斷完全不回應
    timer = setTimeout(() => { if (rec === r && !heard) giveUp(i); }, 15000);
  }
  const isStandalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  async function record(i) {
    const none = why => show(i, 'noMic', { why });
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return none('這支手機不能錄音，唸完後自己按完成。');
    let stream;
    const at = location.hash;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return none('沒有麥克風權限，唸完後自己按完成。'); }
    if (location.hash !== at || media) { stream.getTracks().forEach(t => t.stop()); return; }
    const m = media = new MediaRecorder(stream), parts = [];
    m.ondataavailable = e => e.data.size && parts.push(e.data);
    m.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (m.off) return;
      media = null;
      if (clipURL) URL.revokeObjectURL(clipURL);
      clipURL = URL.createObjectURL(new Blob(parts, { type: m.mimeType }));
      show(i, 'check', { why: '錄音只留在這個畫面，離開就會刪除。' });
    };
    m.start(); show(i, 'record');
    timer = setTimeout(() => { if (media === m) m.stop(); }, 30000);
  }
  function passed(i) {
    quiet(); panel = null;
    const all = passSentence(id, i);
    navigator.vibrate?.(20);
    if (!all) { toast('唸對了！'); mark(); const next = st.s.findIndex((_, k) => !prog(id).sents[k]); el.querySelector(`.sent[data-i="${next}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    finish(id) ? celebrate() : (toast('唸對了！'), mark());
  }
  function celebrate() {
    halt(); petals(40);
    el.innerHTML = `<div class="center pop" style="padding-top:34px"><div class="story-pic" style="max-width:340px;margin:0 auto">${sceneSVG(st.scene)}<span class="read-stamp" lang="ja">読めた</span></div>
      <h1 style="font-size:26px;margin-top:18px" lang="ja">よく読めました！</h1><p class="muted">「${esc(st.zh)}」全部唸完了，今天成功！</p>
      <a class="btn block" style="margin-top:24px" href="#/home">回首頁</a><button class="btn ghost block" style="margin-top:10px" data-again>再看一次文章</button></div>`;
    scrollTo(0, 0);
  }

  const onWord = attachWords(el, () => st.s, halt);
  preload(st.s.map(plain));
  el.onclick = e => {
    const b = e.target.closest('button');
    if (onWord(e)) return;
    if (!b) return;
    const d = b.dataset;
    if ('back' in d) { location.hash = '#/home'; return; }
    if ('kana' in d) { set.furigana = !showKana(); save(); mark(); return; }
    if ('roma' in d) { set.romaji = !romaOn(); save(); mark(); return; }
    if ('rate' in d) { set.rate = set.rate < 1 ? 1 : 0.7; save(); mark(); return; }
    if ('play' in d) { if (panel?.st !== 'check') { quiet(); panel = null; } if (playing === +d.play && !playAll) { halt(); mark(); } else play(+d.play); return; }
    if ('all' in d) { if (playAll) { halt(); mark(); } else { quiet(); panel = null; play(0, true); } return; }
    if ('mic' in d) { readAloud(+d.mic); return; }
    if ('recstop' in d) { clearTimeout(timer); if (media) media.stop(); else if (rec) { const i = panel.i, r = rec; show(i, 'wait'); try { r.stop(); } catch (er) { /* ignore */ } timer = setTimeout(() => rec === r && giveUp(i), 5000); } return; }
    if ('mine' in d) { halt(); new Audio(clipURL).play().catch(() => toast('錄音無法播放')); return; }
    if ('self' in d) { passed(panel.i); return; }
    if ('auto' in d) { const i = panel.i; set.selfRead = false; save(); readAloud(i); return; }
    if ('again' in d) { mark(); scrollTo(0, 0); }
  };
  addEventListener('hashchange', () => { run++; quiet(); if (clipURL) URL.revokeObjectURL(clipURL); }, { once: true });
  render();
}

