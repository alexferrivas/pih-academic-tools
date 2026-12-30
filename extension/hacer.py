# Construye la extensión «Guardar en PIH» (Chrome y Firefox, Manifest V3) desde los textos de la app.
import json, os, shutil, zipfile
from PIL import Image
AQUI = os.path.dirname(os.path.abspath(__file__)); APP = os.path.join(AQUI, "..", "fuente", "tx"); SITIO = os.path.join(AQUI, "..", "web-principal")
OUT = os.path.join(AQUI, "fuente_ext"); shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
VERSION = "1.1.0"
# Idiomas que admiten Chrome y Firefox (_locales); el resto usa el inglés.
LOC = {"ar":"ar","bg":"bg","bn":"bn","ca":"ca","cs":"cs","da":"da","de":"de","el":"el","en":"en","es":"es","et":"et","fa":"fa","fi":"fi","fr":"fr","he":"he","hi":"hi","hr":"hr","hu":"hu","id":"id","it":"it","ja":"ja","ko":"ko","lt":"lt","lv":"lv","ms":"ms","nl":"nl","no":"nb","pl":"pl","pt":"pt_PT","ro":"ro","ru":"ru","sk":"sk","sl":"sl","sr":"sr","sv":"sv","sw":"sw","th":"th","tr":"tr","uk":"uk","vi":"vi","zh":"zh_CN"}
for l, carpeta in LOC.items():
    t = json.load(open(os.path.join(APP, l + ".json")))
    m = {"nombre": {"message": "PIH Academic"},
         "descripcion": {"message": t["m039"]},
         "boton": {"message": t["m041"]},
         "sinDoi": {"message": t["m043"]}}
    os.makedirs(os.path.join(OUT, "_locales", carpeta)); json.dump(m, open(os.path.join(OUT, "_locales", carpeta, "messages.json"), "w"), ensure_ascii=False, indent=1)
# Iconos a partir del icono de la web
os.makedirs(os.path.join(OUT, "iconos"))
src = Image.open("/tmp/pv/apple-touch-icon.png").convert("RGBA")
for n in (16, 32, 48, 128): src.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, "iconos", "i%d.png" % n))
manifest = {
 "manifest_version": 3, "name": "__MSG_nombre__", "description": "__MSG_descripcion__", "version": VERSION, "default_locale": "es",
 "homepage_url": "https://pihacademic.org/",
 "icons": {str(n): "iconos/i%d.png" % n for n in (16, 32, 48, 128)},
 "action": {"default_title": "__MSG_boton__", "default_icon": {str(n): "iconos/i%d.png" % n for n in (16, 32)}},
 "permissions": ["activeTab", "scripting", "contextMenus"],
 "background": {"service_worker": "fondo.js", "scripts": ["fondo.js"]},
 "browser_specific_settings": {"gecko": {"id": "guardar@pihacademic.org", "strict_min_version": "128.0", "data_collection_permissions": {"required": ["none"]}}}
}
json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), ensure_ascii=False, indent=1)
shutil.copy(os.path.join(AQUI, "fondo.js"), OUT)
for f in ("chrome", "firefox"):
    m = dict(manifest)
    if f == "chrome": m.pop("browser_specific_settings"); m["background"] = {"service_worker": "fondo.js"}
    else: m["background"] = {"scripts": ["fondo.js"]}
    z = os.path.join(AQUI, "pih_guardar_%s_%s.zip" % (f, VERSION))
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zz:
        for raiz, _, archivos in os.walk(OUT):
            for a in archivos:
                p = os.path.join(raiz, a); r = os.path.relpath(p, OUT)
                if r == "manifest.json": zz.writestr(r, json.dumps(m, ensure_ascii=False, indent=1))
                else: zz.write(p, r)
    print(z, os.path.getsize(z))
