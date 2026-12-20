"""data/src/grammar-news.txt（例句與練習題）併進 data/n5/grammar.json；在專案資料夾執行"""
import json, re
# 例句出現這些詞就標上相關新聞（代號見 news-topics.txt），順序在前的優先
NEWS=[('t','タンユエン|冬至'),('p','ペンギン'),('y','漢字'),('s','初日の出|花蓮'),('x','クリスマス|カナヘイ|気球|板橋'),('i','いちご'),('b','ドラゴンズ|野球'),('m','三鶯線'),('h','新幹線|切符'),('u','マスク|病院'),('w','給料'),('l','お正月|過年'),('f','花火|台北101|A-Lin'),('k','夜市'),('j','日本人'),('c','寒|冷た|上着|暖か')]
g={x['id']:x for x in json.load(open('data/n5/grammar.json'))}
cur=None;new={}
for i,l in enumerate(open('data/src/grammar-news.txt',encoding='utf-8'),1):
  l=l.rstrip('\n')
  if not l or l[0]=='#': continue
  if l[0]=='@': cur=new[l[1:]]={'ex':[],'quiz':[]};continue
  p=l.split('|')
  if l[0]=='?':
    assert len(p)==4,(i,l); o=p[1].split('/'); assert len(set(o))==4,(i,l)
    cur['quiz'].append({'q':p[0][1:],'opts':o,'a':int(p[2]),'exp':p[3]})
  else: assert len(p)==2,(i,l); cur['ex'].append({'j':p[0],'z':p[1],**({'news':k} if (k:=next((k for k,x in NEWS if re.search(x,p[0])),None)) else {})})
assert set(new)==set(g)
for k,v in new.items():
  assert len(v['ex'])==3==len(v['quiz']),k
  for q in v['quiz']:
    if q['a']>=4: raise SystemExit(k)
  g[k].update(v)
json.dump(list(g.values()),open('data/n5/grammar.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('文法 42 課 OK')
