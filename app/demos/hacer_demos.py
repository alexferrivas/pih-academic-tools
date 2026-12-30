# Junta los datos reales de OpenAlex con la clasificación de ejemplo y escribe demos.json (lo usa build.py).
import json,os,sys
D=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,D)
from clasificacion_es import PERFIL, C
import clasificacion_en as EN
from clasificacion_extra import X
from clasificacion_extra2 import X2
X=dict(X, **X2)
for _i,_x in X.items():
    C[_i]=dict(relevancia=_x['relevancia'],estado=_x['estado'],metodologia=_x['metodologia'],confianza=_x['confianza'],tematica=_x['es'][0],resumen=_x['es'][1],justificacion=_x['es'][2],vinculo=_x['es'][3])
    EN.C[_i]=_x['en']
DESCARGA="2026-12-09T08:00:00.000Z"
out={}
for k in ["hum","sci"]:
    pubs=[]
    for o in json.load(open(os.path.join(D,k+"_openalex.json"))):
        c=C[o["id"].split("/")[-1]]
        p=dict(o); p["url"]="https://doi.org/"+o["doi"] if o["doi"] else o["id"]
        p.update(detectada=DESCARGA, clasificada=True, puntuada=DESCARGA, nivel="Abstract disponible" if o["abstract"] else "Solo metadatos",
                 relevancia=c["relevancia"], estado=c["estado"], tematica=c["tematica"], resumen=c["resumen"], justificacion=c["justificacion"],
                 vinculo=c["vinculo"], metodologia=c["metodologia"], confianza=c["confianza"])
        assert len(c["resumen"].split())<=90, (o["id"], len(c["resumen"].split()))
        pubs.append(p)
    # Versión en inglés (para los idiomas que no son de España): mismas notas, textos traducidos.
    pe=dict(PERFIL[k]); E=EN.PERFIL[k]
    for c2 in ["titulo","disciplina","resumen","palabras_clave","casos","contexto_tesis","rasgos_casos"]: pe[c2]=E[c2]
    pe["idioma_local"]="Spanish"
    pe["bloques_mapa"]=[dict(b,nombre=n) for b,n in zip(PERFIL[k]["bloques_mapa"],E["bloques"])]
    pubs_en=[]
    for p in pubs:
        tm,rs,ju,vi=EN.C[p["id"].split("/")[-1]]
        assert len(rs.split())<=90, p["id"]
        pubs_en.append(dict(p,tematica=tm,resumen=rs,justificacion=ju,vinculo=vi))
    out[k]={"perfil":PERFIL[k],"pubs":pubs,"descarga":DESCARGA,"en":{"perfil":pe,"pubs":pubs_en}}
json.dump(out,open(os.path.join(D,"demos.json"),"w"),ensure_ascii=False,separators=(",",":"))
print({k:len(v["pubs"]) for k,v in out.items()})

# Textos de ejemplo traducidos a otros idiomas (lista de líneas por demo, mismo orden que traducciones_2026-12/demos/extraer.py)
import glob
TXD=os.path.join(os.path.dirname(os.path.dirname(D)),"traducciones_2026-12","demos","demos_tx")
if os.path.isdir(TXD):
    for k in out: out[k]["tx"]={}
    for f in sorted(glob.glob(os.path.join(TXD,"*.json"))):
        lang=os.path.basename(f)[:-5]; L=json.load(open(f,encoding="utf-8"))
        assert len(L)==430, (lang,len(L))
        out["hum"]["tx"][lang]=L[:215]; out["sci"]["tx"][lang]=L[215:]
    json.dump(out,open(os.path.join(D,"demos.json"),"w"),ensure_ascii=False,separators=(",",":"))
    print("idiomas con notas de demo:",sorted(out["hum"]["tx"]))
