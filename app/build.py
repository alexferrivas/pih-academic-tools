import base64,sys,json,glob,os
D=os.path.dirname(os.path.abspath(__file__))
s=open(os.path.join(D,'app.html')).read()
for k in ['gemini_p2','gemini_p3','gemini_p4','openalex_p2','openalex_p3']:
    b=base64.b64encode(open(os.path.join(D,'img',k+'.jpg'),'rb').read()).decode()
    s=s.replace('{{'+k+'}}','data:image/jpeg;base64,'+b)
es=json.load(open(os.path.join(D,'tx','es.json')))
I={}
for f in sorted(glob.glob(os.path.join(D,'tx','*.json'))):
    l=os.path.basename(f)[:-5]; d=json.load(open(f))
    falta=[k for k in es if k not in d]
    if falta: print('AVISO',l,'faltan',len(falta),falta[:5])
    I[l]={k:d[k] for k in es if k in d}
s=s.replace('/*__I18N__*/{}',json.dumps(I,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
dm=os.path.join(D,'demos','demos.json')
if os.path.exists(dm): s=s.replace('/*__DEMOS__*/{}',open(dm).read().replace('</','<\\/'))
assert '{{' not in s
open(sys.argv[1],'w').write(s)
print('idiomas:',len(I))
