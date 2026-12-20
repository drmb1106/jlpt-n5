"""產生發音音檔：audio/<雜湊>.mp3 ＋ data/n5/audio.json
用 VOICEVOX（旁白 四国めたん、女 春日部つむぎ、男 玄野武宏）。只補還沒有的檔案。
用法：python tools/build-audio.py <VOICEVOX 資料夾> <ffmpeg 路徑>"""
import json, re, sys, os, glob, subprocess, io, wave, array
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile
vv, ff = sys.argv[1:3]
J = lambda f: json.load(open(f'data/n5/{f}.json', encoding='utf-8'))
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
kata = lambda s: ''.join(chr(ord(c) + 0x60) if 'ぁ' <= c <= 'ゖ' else c for c in s)
R = J('readings')
VOWEL = {}
for row, v in {'あかさたなはまやらわがざだばぱぁゃ': 'あ', 'いきしちにひみりぎじぢびぴぃ': 'い', 'うくすつぬふむゆるぐずづぶぷぅゅ': 'う', 'えけせてねへめれげぜでべぺぇ': 'え', 'おこそとのほもよろをごぞどぼぽぉょ': 'お'}.items():
    for c in row: VOWEL[c] = v
def norm(s):  # 長音寫法統一：とうきょう＝とおきょお＝とーきょー
    s = re.sub(r"[^ぁ-ゖー]", '', hira(s)); out = ''
    for c in s:
        p = VOWEL.get(out[-1]) if out else None
        if c == 'ー' and p: c = p
        elif c == 'う' and p == 'お': c = 'お'
        elif c == 'い' and p == 'え': c = 'え'
        out += {'を': 'お', 'ぢ': 'じ', 'づ': 'ず'}.get(c, c)
    return out
items = {}  # key -> (唸的文字, 應該的讀音, 聲音)
def word(w, r):
    k = f'{w}《{r}》' if w != r else w
    items.setdefault(k, (w, re.sub('(こんにち|こんばん)は', r'\1わ', hira(r)), 2))
def sent(t, spk=2, pre=''): items.setdefault(pre + t, (t, R[t], spk))
for s in J('kana')['hiragana'].values():
    for row in s:
        for c in row:
            if c: items[c[0]] = (c[0], c[0], 2)
for w in J('vocab')['words']:
    word(w['w'], w['r'])
    if w.get('ex'): sent(w['ex'])
for k in J('kanji'):
    for w in k['words']: word(w['w'], w['r'])
for g in J('grammar'):
    for e in g['ex']: sent(e['j'])
for l in J('listening'):
    for x in l['lines']: sent(x['t'], {'M': 11, 'F': 8, 'N': 2}[x['s']], '' if x['s'] == 'N' else x['s'] + ':')
for d in J('daily'): sent(d['j'])
PART = {'は': 'わ', 'へ': 'え', 'を': 'お'}
def tokens(sents):
    for s in sents:
        txt = ''.join(t['w'] for t in s['t'])
        spoken = ''.join((PART.get(t['w']) if '助詞' in t.get('p', '') else None) or t.get('r', t['w']) for t in s['t'] if t.get('m'))
        items.setdefault(txt, (txt, spoken, 2))
        for t in s['t']:
            if not t.get('m'): continue
            p = PART.get(t['w']) if '助詞' in t['p'] else None
            if p: items.setdefault(p, (p, p, 2))
            else: word(t['w'], t.get('r', t['w']))
for s in J('stories'): tokens(s['s'])
for r in J('reading'):
    tokens(r['s'])
    for q in r['qs']:
        for t in [q['q']] + q['opts']: sent(t)
sent_fixed = 'はじめまして。どうぞ よろしく おねがいします。'
items[sent_fixed] = (sent_fixed, sent_fixed, 2)

def fnv(s):  # 和 js/audio.js 相同：兩個 32 位元 FNV-1a
    a, b = 0x811c9dc5, 0x1000193
    for c in s.encode('utf-16-le'):
        a = ((a ^ c) * 0x01000193) & 0xffffffff; b = ((b ^ c) * 0x01000197) & 0xffffffff
    return f'{a:08x}{b:08x}'[:12]
names = {k: fnv(k) for k in items}
assert len(set(names.values())) == len(items), '雜湊重複'
ort = Onnxruntime.load_once(filename=glob.glob(f'{vv}/voicevox_onnxruntime-*/lib/*.dylib')[0])
syn = Synthesizer(ort, OpenJtalk(f'{vv}/open_jtalk_dic_utf_8-1.11'), acceleration_mode='CPU', cpu_num_threads=4)
for f in ('0', '4'):
    with VoiceModelFile.open(f'{vv}/{f}.vvm') as m: syn.load_voice_model(m)
os.makedirs('audio', exist_ok=True)
bad, kana_used, n = [], [], 0
for k, (t, want, spk) in items.items():
    want = re.sub('(こんにち|こんばん)は', r'\1わ', want); want = re.sub('^(それ)?では$', r'\1でわ', want)
    path = f'audio/{names[k]}.mp3'
    if os.path.exists(path): continue
    clean = re.sub(r'[※【】]', '、', t).replace('…', '、').replace('・', '、').replace('〜', 'から' if 'から' in want else '、').replace('→', '、')
    q = None
    for cand in (re.sub(r'\s', '', clean).strip('、'), clean.strip('、 '), re.sub(r'\s', '', want), want, kata(re.sub(r'\s', '', want)), kata(want)):
        try: x = syn.create_audio_query(cand, spk)
        except Exception: continue
        if norm(x.kana) == norm(want):
            q = x
            if cand in (re.sub(r'\s', '', want), want) and cand != t: kana_used.append(k)
            break
    if q is None: bad.append((k, want, syn.create_audio_query(clean, spk).kana)); continue
    q.speed_scale = 0.85 if len(want) > 7 else 0.8
    w = wave.open(io.BytesIO(syn.synthesis(q, spk))); a = array.array('h', w.readframes(w.getnframes()))
    peak = max(1, max(map(abs, a))); a = array.array('h', (int(v * 29000 / peak) for v in a))
    subprocess.run([ff, '-loglevel', 'error', '-y', '-f', 's16le', '-ar', str(w.getframerate()), '-ac', '1', '-i', '-', '-b:a', '48k', path], input=a.tobytes(), check=True)
    n += 1
    if n % 200 == 0: print(n, flush=True)
have = [v for v in names.values() if os.path.exists(f'audio/{v}.mp3')]
for f in os.listdir('audio'):
    if f[:-4] not in set(have): os.remove(f'audio/{f}')
json.dump(sorted(have), open('data/n5/audio.json', 'w'), separators=(',', ':'))
print('共', len(items), '段，新錄', n, '；改用假名唸', len(kana_used), kana_used[:60]); print('讀音對不上、沒有錄：', len(bad)); [print('  ', b) for b in bad]
