// 假名 → 羅馬拼音（平文式，長音照假名拼：とうきょう＝toukyou，和五十音表一致）
const ROWS = { あいうえお: 'a i u e o', かきくけこ: 'ka ki ku ke ko', さしすせそ: 'sa shi su se so', たちつてと: 'ta chi tsu te to', なにぬねの: 'na ni nu ne no', はひふへほ: 'ha hi fu he ho', まみむめも: 'ma mi mu me mo', やゆよ: 'ya yu yo', らりるれろ: 'ra ri ru re ro', わをん: 'wa o n', がぎぐげご: 'ga gi gu ge go', ざじずぜぞ: 'za ji zu ze zo', だぢづでど: 'da ji zu de do', ばびぶべぼ: 'ba bi bu be bo', ぱぴぷぺぽ: 'pa pi pu pe po', ぁぃぅぇぉ: 'a i u e o', ゔ: 'vu' };
const M = {};
for (const [k, v] of Object.entries(ROWS)) [...k].forEach((c, i) => { M[c] = v.split(' ')[i]; });
for (const [c, b] of Object.entries({ き: 'ky', し: 'sh', ち: 'ch', に: 'ny', ひ: 'hy', み: 'my', り: 'ry', ぎ: 'gy', じ: 'j', ぢ: 'j', び: 'by', ぴ: 'py' })) { M[c + 'ゃ'] = b + 'a'; M[c + 'ゅ'] = b + 'u'; M[c + 'ょ'] = b + 'o'; }
Object.assign(M, { しぇ: 'she', ちぇ: 'che', じぇ: 'je', てぃ: 'ti', でぃ: 'di', ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', うぃ: 'wi', うぇ: 'we', うぉ: 'wo' });

export const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
export function romaji(kana) {
  // こんにちは、では 的「は」也唸 wa
  const s = toHira(kana).replace(/(こんにち|こんばん)は/g, '$1わ').replace(/(^|\s)(それ)?では(?=\s|、|$)/g, '$1$2でわ'); let out = '', dbl = false;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === 'っ') { dbl = true; continue; }
    if (s[i] === 'ー') { out += out.match(/[aiueo]$/)?.[0] || ''; continue; }
    let r = M[s.slice(i, i + 2)]; if (r && s.length > i + 1) i++; else r = M[s[i]];
    if (r === undefined) { out += s[i]; continue; }
    if (s[i] === 'ん' && /[あいうえおやゆよ]/.test(s[i + 1] || '')) r = "n'";
    if (dbl) { out += r.startsWith('ch') ? 't' : r[0]; dbl = false; }
    out += r;
  }
  return out;
}
// 助詞的特殊唸法
export const particle = { は: 'wa', へ: 'e', を: 'o' };

// 整句：reading 是 data/n5/readings.json 裡分好詞的假名
export const sentenceRomaji = reading => romaji(reading).replace(/[、]/g, ', ').replace(/。/g, '. ').replace(/？/g, '? ').replace(/！/g, '! ').replace(/「/g, ' “').replace(/」/g, '” ').replace(/（/g, ' (').replace(/）/g, ') ').replace(/\(\)/g, '(　)').replace(/…+/g, '…').replace(/ +/g, ' ').replace(/ ([,.?!”])/g, '$1').trim();
