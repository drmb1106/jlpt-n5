"""例句讀音：data/n5/*.json 的日文句子 → data/n5/readings.json（分詞假名，助詞は/へ寫成わ/え）
需要 fugashi、unidic-lite。斷詞工具唸錯的寫在 FIX。執行後會列出和單字庫對不上的句子，要人工確認。"""
import json, re, sys, fugashi
base = sys.argv[1] if len(sys.argv) > 1 else '.'
J = lambda f: json.load(open(f'{base}/data/n5/{f}.json', encoding='utf-8'))
tagger = fugashi.Tagger()
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
FIX = dict(l.split('=') for l in open(f'{base}/data/src/readings-fix.txt', encoding='utf-8').read().split('\n') if '=' in l and not l.startswith('#'))
KANJI = re.compile('[一-鿿々0-9０-９]')
unknown, review, NEW = {}, {}, []
# 單字庫裡兩個字以上、含漢字的詞直接用確認過的讀音（同形多讀的只在該單字自己的例句使用）
multi = {}
for w in J('vocab')['words']: multi.setdefault(w['w'], set()).add(hira(w['r']))
VOC = {w: next(iter(r)) for w, r in multi.items() if len(r) == 1 and len(w) > 1 and KANJI.search(w) and w not in ('一人', '何')}
def pattern(own):
    d = {**VOC, **FIX, **own}
    return d, re.compile('|'.join(map(re.escape, sorted(d, key=len, reverse=True))))
def chunk(text):
    out, glue = [], False
    for w in tagger(text):
        s, f = w.surface, w.feature
        if re.fullmatch(r'[、。！？「」（）・：…〜～【】※,.!?\s→／/]+', s):
            out.append((s, 'p')); glue = False; continue
        r = hira(f.kana) if KANJI.search(s) and f.kana else hira(s)
        if KANJI.search(s): review.setdefault(s + '=' + r, text)
        if KANJI.search(r): unknown.setdefault(s, text)
        pos = 'part' if f.pos1 == '助詞' and f.pos2 not in ('接続助詞',) else f.pos1
        if pos == 'part': r = {'は': 'わ', 'へ': 'え'}.get(r, r)
        join = out and out[-1][1] not in ('p', 'part') and (f.pos1 in ('助動詞', '接尾辞') and s not in ('です', 'でしょう', 'でし') or f.pos2 == '接続助詞' and s in ('て', 'で', 'ば') or s in ('た',))
        if out and s == 'た' and out[-1][0].endswith(('でし', 'まし')): join = True
        if (join or glue) and out: out[-1] = (out[-1][0] + r, 'w')
        else: out.append((r, 'part' if pos == 'part' else 'w'))
        glue = f.pos1 == '接頭辞'
    return out
# 沒有漢字的部分不靠斷詞工具：原句本來就有空格，只把後面的助詞、です 分開
WORDS = {x for w in J('vocab')['words'] for x in (hira(w['w']), hira(w['r']))} | {'でも', 'とても', 'いつも', 'もっと', 'ちょっと', 'きっと', 'だれも', 'なにも', 'どれも', 'ぷれぜんと', 'ぱすぽーと', 'ひと', 'あるばいと', 'えーりんさん', 'かも', 'すぽーつ', 'ようこそ', 'いっしょに', 'なんと', 'ますく', 'こんびに'}
PART = ['から', 'まで', 'より', 'には', 'では', 'とは', 'へは', 'へも', 'にも', 'でも', 'ので', 'は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の', 'や']
def kana_part(text):
    out = []; text = text.replace('A-Lin', 'エーリン').replace('MRT', 'エムアールティー')
    for seg in re.split(r'([、。！？「」（）…→]+)', text):
        if not seg: continue
        if re.match(r'[、。！？「」（）…→]', seg): out.append((seg, 'p')); continue
        h, tail = hira(seg), []
        if h in ('は', 'へ', 'では', 'には'): out += [(x, 'w') for x in {'は': ['わ'], 'へ': ['え'], 'では': ['で', 'わ'], 'には': ['に', 'わ']}[h]]; continue  # 緊接在（　）後面的助詞
        while h and h not in WORDS:
            m = re.match(r'(.*?)(です|でした|でしょう)(か|ね|よ|が|から)?$', h)
            if m and m[1]: tail = [x for x in m.groups()[1:] if x] + tail; h = m[1]; continue
            m = re.match(r'(.+(?:ます|ました|ません|ましょう))(か|ね|よ|が|から)$', h)
            if m: tail = [m[2]] + tail; h = m[1]; continue
            q = next((x for x in PART if h.endswith(x) and h[:-len(x)] in WORDS), None) or next((x for x in PART if h.endswith(x) and len(h) - len(x) >= 2 and not h.endswith(('んで', 'いで'))), None)
            if not q: break
            tail = ({'には': ['に', 'わ'], 'では': ['で', 'わ'], 'とは': ['と', 'わ'], 'へは': ['え', 'わ'], 'へも': ['え', 'も'], 'にも': ['に', 'も'], 'でも': ['で', 'も'], 'は': ['わ'], 'へ': ['え']}.get(q, [q])) + tail
            h = h[:-len(q)]
        if h in ('では', 'それでは'): h = h[:-1] + 'わ'
        out += [(x, 'w') for x in [h] + tail if x]
    return out
# 斷詞被切碎的地方接回去
TIDY = [(r'\b(うみ|みせ|くるま|こえ|ひがしぐち|ひ)で(?= )', r'\1 で'), (r'\bせが ', 'せ が '), (r'(こたえ|くもり|やすみ) (ました|ます|ましょう)', r'\1\2'), (r'(きれい|しずか|いろいろ|あめ)な ', r'\1 な '),
        (r'(?<=\S)じゃ ありません', ' じゃ ありません'), (r'\bどう も\b', 'どうも'), (r'こんび に', 'こんびに'), (r'ますくで', 'ますく で'), (r'いっしょ に', 'いっしょに'), (r'よう こそ', 'ようこそ'), (r'か も しれません', 'かもしれません'), (r'(へや|にほん|れすとらん|ふゆ) で も', r'\1 でも'), (r'^お さきに', 'おさき に'), (r'^お げんき で', 'おげんき で'), (r'ちからなり', 'ちから なり'), (r'(^|。 )で も、', r'\1でも、'), (r'^で わ、', 'でわ、'), (r'つけてね', 'つけて ね'), (r'おめでとうございます', 'おめでとう ございます'), (r'こども たち', 'こどもたち'), (r'おげんきですか', 'おげんき です か'), (r'で す か', 'です か'), (r' ま で(?= |。|$)', ' まで'), (r' で す(?= |。|$)', ' です'), (r'\bね ます', 'ねます'), (r'やすみ ました', 'やすみました'), (r' の で、', ' ので、'), (r'いち にち', 'いちにち'),
        (r'いち ど ', 'いちど '), (r'いち ねんで', 'いちねん で'), (r'さん ねん', 'さんねん'), (r'どう して', 'どうして'), (r'いつ も', 'いつも'), (r'ぼーる ぺん', 'ぼーるぺん'), (r'(えき|した|えれべーたー)で(?= )', r'\1 で'), (r'^お たんじょうび', 'おたんじょうび')]
def read(sent, own={}):
    sent = re.sub(r'（[^）\s　]+）', '', sent) if re.search(r'（[一-鿿]+）', sent) else sent  # 題目裡的中文提示不唸
    toks = []; d, rx = pattern(own)
    for part in re.split(r'([\s　]+)', sent):
        if '\n' in part: toks.append(('\n', 'p')); continue
        if not part.strip(): continue
        if part == '十' and '十' not in own: toks.append(('とお', 'w')); continue  # 單獨的「十」是「十個」
        if part == '地': toks.append(('じ', 'w')); continue
        if not KANJI.search(part): toks += kana_part(part); continue
        i = 0
        for m in rx.finditer(part):
            toks += chunk(part[i:m.start()]) if m.start() > i else []; toks.append((d[m.group()], 'w')); i = m.end()
        if i < len(part): toks += chunk(part[i:])
    s = ''
    for t, k in toks: s += t if k == 'p' or not s or s[-1] in '「（\n' else ' ' + t
    for a, b in TIDY: s = re.sub(a, b, s)
    return s.strip()
sents = {}
for w in J('vocab')['words']:
    if w.get('ex'): sents[w['ex']] = w
for g in J('grammar'):
    for e in g['ex']: sents.setdefault(e['j'], None)
for l in J('listening'):
    for x in l['lines']: sents.setdefault(x['t'], None)
for d in J('daily'): sents.setdefault(d['j'], ('daily', d['r']))
# 測驗的題目和選項（含中文的不處理）
ZH = re.compile('[的是嗎請我你這個們還沒會說過來從讓對於與為唸]|不[^思便]|意思')
def q(t):
    t = t.replace('＿', '').replace('★', '').strip() if '＿＿' not in t else ''
    if t and re.search('[ぁ-ゖァ-ヺ]', t) and not ZH.search(t) and not re.fullmatch('[一-鿿]+', t) and t not in sents: sents[t] = 'quiz'
for g in J('grammar'):
    for x in g['quiz']: [q(y) for y in [x['q']] + x['opts']]
Q = J('questions')
for x in Q['context'] + Q['paraphrase']: [q(y) for y in [x['q']] + x['opts']]
for p_ in J('reading'):
    for x in p_['qs']:
        for y in [x['q']] + x['opts']:
            if y not in sents: sents[y] = 'quiz'
for l in J('listening'): [q(y) for y in [l['q']] + l['opts']]
out = {}
for s, w in sents.items():
    r = out[s] = read(s, {w['w']: hira(w['r'])} if isinstance(w, dict) and KANJI.search(w['w']) else {}); flat = re.sub(r'\s', '', r)
    if isinstance(w, dict):
        want = hira(w['r'])
        if w['w'] in s and KANJI.search(w['w']) and want not in flat: print('單字', w['w'], want, '|', s, '→', r)
    elif w == 'quiz': NEW.append(f'{s} → {r}')
    elif w:
        a = re.sub(r'[\s、。]', '', hira(w[1])); b = re.sub(r'[\s、。]', '', r)
        if a.replace('は', 'わ').replace('へ', 'え') != b.replace('は', 'わ').replace('へ', 'え'): print('每日', s, w[1], '→', r)
print('斷詞工具判斷的讀音：', ' '.join(sorted(review)))
for k, v in unknown.items(): print('沒讀音', k, '|', v)
json.dump(out, open(f'{base}/data/n5/readings.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(' | '.join(NEW)); print(len(out), '句')
