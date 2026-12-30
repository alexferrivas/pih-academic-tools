# Empaqueta la extensión «Guardar en PIH» (Chrome/Edge y Firefox, Manifest V3) desde fuente_ext/. Uso: python3 empaquetar.py
import json, os, zipfile
AQUI = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(AQUI, "fuente_ext")
base = json.load(open(os.path.join(SRC, "manifest.json"))); V = base["version"]
for nav in ("chrome", "firefox"):
    m = json.loads(json.dumps(base))
    if nav == "chrome": m.pop("browser_specific_settings", None); m["background"] = {"service_worker": "fondo.js"}
    else: m["background"] = {"scripts": ["pih.js", "fondo.js"]}
    z = os.path.join(AQUI, "pih_guardar_%s_%s.zip" % (nav, V))
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zz:
        for raiz, _, archivos in os.walk(SRC):
            for a in sorted(archivos):
                p = os.path.join(raiz, a); r = os.path.relpath(p, SRC)
                if r == "manifest.json": zz.writestr(r, json.dumps(m, ensure_ascii=False, indent=1))
                else: zz.write(p, r)
    print(z, os.path.getsize(z))
