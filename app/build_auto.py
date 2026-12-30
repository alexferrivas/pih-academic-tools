# Genera los archivos del proyecto de Apps Script (modo automático) a partir de app.html.
import re,sys,json,os
D=os.path.dirname(os.path.abspath(__file__)); out=sys.argv[1]; os.makedirs(out,exist_ok=True)
s=open(os.path.join(D,'app.html')).read()
IDI=['es','en']  # prototipo: castellano e inglés
es=json.load(open(os.path.join(D,'tx','es.json')))
I={l:json.load(open(os.path.join(D,'tx',l+'.json'))) for l in IDI}
# ---- Index.html
h=re.sub(r'\s*<details><summary data-th="h025">.*?</details>','',s,flags=re.S)
assert '{{' not in h, 'quedan capturas'
h=h.replace('/*__I18N__*/{}',json.dumps(I,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
i=h.index('<script>\n{\n')
CARGA=('<script>var DATOS_SERVIDOR = <?!= datos ?>;</script>\n'
 '<style>html.pih-cargando body>*:not(#pih-cargando){visibility:hidden}#pih-cargando{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font:16px system-ui,sans-serif;color:#555}</style>\n'
 '<div id="pih-cargando"></div>\n'
 '<script>(function(){var T='+json.dumps(json.load(open(os.path.join(D,'carga.json'),encoding='utf-8')),ensure_ascii=False,separators=(',',':'))+';var n=(navigator.language||"en").toLowerCase(),k=n.indexOf("nl-be")===0?"nlbe":n.slice(0,2);if(k==="nb"||k==="nn")k="no";if(k==="iw")k="he";var tx=T[k]||T.en;var c=document.getElementById("pih-cargando");document.documentElement.classList.add("pih-cargando");\n'
 'c.textContent=tx[0];\n'
 'google.script.run.withSuccessHandler(function(r){DATOS_SERVIDOR.estado=r.estado?JSON.parse(r.estado):null;DATOS_SERVIDOR.rev=r.rev;c.remove();document.documentElement.classList.remove("pih-cargando");\n'
 'var s=document.createElement("script");s.textContent=document.getElementById("pih-app").textContent;document.body.appendChild(s);})\n'
 '.withFailureHandler(function(e){c.textContent=tx[1]+" "+((e&&e.message)||"");}).estadoInicial();})();</script>\n')
h=h[:i]+CARGA+'<script type="text/plain" id="pih-app">'+h[i+len('<script>'):]
assert h.count('<?')==1
open(os.path.join(out,'Index.html'),'w').write(h)
# ---- Nucleo.gs
lin=[l for l in s.split('\n') if re.match(r'(const (IDIOMAS|fila_|LOCALE|LANG_IA) |function t\()',l)]
assert len(lin)==5,lin
Is={l:{k:v for k,v in I[l].items() if k.startswith(('j_','a','m0','m240','m241','m242','m243','m292'))} for l in IDI}
bloques=re.findall(r'//#nucleo\n(.*?)\n//#/nucleo',s,re.S)
n='/**\n * Nucleo.gs: las mismas funciones que usa la web (búsqueda, puntuación con la IA y NOVEDADES).\n * Se genera solo a partir de la web. No hace falta tocarlo.\n */\n'
n+='const I18N = '+json.dumps(Is,ensure_ascii=False,separators=(',',':'))+';\n'+'\n'.join(lin)+'\n'
n+='const SIN_CONEXION = srv => t("j_sinconex", srv) + " " + t("j_sinconex_red");\n\n'+'\n\n'.join(bloques)+'\n'
open(os.path.join(out,'Nucleo.gs'),'w').write(n)
open(os.path.join(out,'Entorno.gs'),'w').write(open(os.path.join(D,'gas','Entorno_cabecera.gs')).read())
open(os.path.join(out,'Codigo.gs'),'w').write(open(os.path.join(D,'gas','Codigo.gs')).read())
json.dump({"timeZone":"Europe/Madrid","runtimeVersion":"V8","exceptionLogging":"STACKDRIVER",
 "oauthScopes":["https://www.googleapis.com/auth/script.external_request","https://www.googleapis.com/auth/drive.appdata","https://www.googleapis.com/auth/script.scriptapp"],
 "dependencies":{"enabledAdvancedServices":[{"userSymbol":"Drive","version":"v3","serviceId":"drive"}]},
 "webapp":{"executeAs":"USER_ACCESSING","access":"MYSELF"}},open(os.path.join(out,'appsscript.json'),'w'),indent=2)
for f in sorted(os.listdir(out)): print(f, os.path.getsize(os.path.join(out,f)))
