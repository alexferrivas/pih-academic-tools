# Construye la app de la WEB con idiomas bajo demanda: es+en dentro de la página; el resto en idiomas/xx.js (se carga solo el que se usa).
# Uso: python3 build_split.py <carpeta_app>   (escribe index.html e idiomas/*.js)
import base64,sys,json,glob,os
D=os.path.dirname(os.path.abspath(__file__)); out=sys.argv[1]; os.makedirs(os.path.join(out,'idiomas'),exist_ok=True)
s=open(os.path.join(D,'app.html'),encoding='utf-8').read()
for k in ['gemini_p2','gemini_p3','gemini_p4','openalex_p2','openalex_p3']:
    b=base64.b64encode(open(os.path.join(D,'img',k+'.jpg'),'rb').read()).decode()
    s=s.replace('{{'+k+'}}','data:image/jpeg;base64,'+b)
es=json.load(open(os.path.join(D,'tx','es.json'),encoding='utf-8'))
I={}
for f in sorted(glob.glob(os.path.join(D,'tx','*.json'))):
    l=os.path.basename(f)[:-5]; d=json.load(open(f,encoding='utf-8')); I[l]={k:d[k] for k in es if k in d}
dentro={l:I[l] for l in ('es','en')}; otros=[l for l in I if l not in dentro]
for l in otros:
    open(os.path.join(out,'idiomas',l+'.js'),'w',encoding='utf-8').write('(window.__I18N=window.__I18N||{})["%s"]=%s;'%(l,json.dumps(I[l],ensure_ascii=False,separators=(',',':')).replace('</','<\\/')))
CARGA=('<script>window.__IDS=%s;(function(){var ok=window.__IDS,k="";try{var q=new URLSearchParams(location.search).get("lang");if(q&&ok.indexOf(q)>=0)k=q}catch(e){}'
 'if(!k){try{var g=JSON.parse(localStorage.getItem("pihAcademic.modoRapido.v1")||"{}").idioma;if(g&&ok.indexOf(g)>=0)k=g}catch(e){}}'
 'if(!k){var L=navigator.languages||[navigator.language||"es"];for(var i=0;i<L.length&&!k;i++){var l=String(L[i]).toLowerCase();if(l==="nl-be"){k="nlbe";break}var c=l.split("-")[0];c={nb:"no",nn:"no",iw:"he","in":"id"}[c]||c;if(ok.indexOf(c)>=0)k=c}}'
 'if(k&&k!=="es"&&k!=="en")document.write(\'<script src="idiomas/\'+k+\'.js"><\\/script>\')})();</script>\n')%json.dumps(['es','en']+otros)
PRE=('<script>(function(){var go=function(){window.__arrancar()},ok=false,fin=function(){if(!ok){ok=true;go()}};if(!window.indexedDB){go();return}setTimeout(fin,8000);'
 'try{var r=indexedDB.open("pihAcademic",1);r.onupgradeneeded=function(){r.result.createObjectStore("kv")};r.onerror=fin;r.onblocked=fin;'
 'r.onsuccess=function(){try{var g=r.result.transaction("kv").objectStore("kv").get("estado");g.onsuccess=function(){window.__IDB_ESTADO=g.result||null;fin()};g.onerror=fin}catch(e){fin()}}}catch(e){fin()}})();</script>\n')
i=s.index('<script>\n{\n'); s=s[:i]+CARGA+s[i:]
# Arranque tras leer IndexedDB (guardado sin el límite de 5 MB de localStorage)
j=s.index('<script>\n{\n')+len('<script>\n{\n'); s=s[:j]+'window.__arrancar=function(){\n'+s[j:]
k=s.rindex('}\n</script>'); s=s[:k]+'};\n}\n</script>\n'+PRE+s[k+len('}\n</script>\n'):]
s=s.replace('/*__I18N__*/{}',json.dumps(dentro,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
dm=os.path.join(D,'demos','demos.json')
if os.path.exists(dm): s=s.replace('/*__DEMOS__*/{}',open(dm,encoding='utf-8').read().replace('</','<\\/'))
assert '{{' not in s
# Enlace fijo al manifest para que las tiendas (PWABuilder) lo vean sin esperar al JavaScript
s=s.replace('<meta charset="utf-8">','<meta charset="utf-8">\n<link rel="manifest" href="/app/manifest.webmanifest">',1)
open(os.path.join(out,'index.html'),'w',encoding='utf-8').write(s)
print('index.html',len(s),'bytes;',len(otros),'idiomas aparte')
# Archivos de la app instalable (manifest, service worker, iconos): sin ellos «Instalar» da 404
import shutil
_pwa=os.path.join(D,'..','pwa')
for _f in ('manifest.webmanifest','sw.js','icon-192.png','icon-512.png','icon-maskable-512.png'):
    if os.path.exists(os.path.join(_pwa,_f)): shutil.copy(os.path.join(_pwa,_f),os.path.join(out,_f))

shutil.copy(os.path.join(D,'estilos-csl.json'),os.path.join(out,'estilos-csl.json'))
