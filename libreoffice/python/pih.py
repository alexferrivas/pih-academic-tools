# -*- coding: utf-8 -*-
"""PIH Academic para LibreOffice Writer.
Cita tu biblioteca de PIH (CSL-JSON) sin salir del documento: buscar y citar, apoyo bibliográfico para una frase
y bibliografía en APA 7, Chicago autor-fecha, ISO 690 o Vancouver. No hay servidor: todo ocurre en tu ordenador.
La biblioteca se guarda en ~/.pih_academic_libreoffice.json; las citas de cada documento, en sus propiedades."""
import json, math, os, re, unicodedata
import uno, unohelper
from com.sun.star.awt import XActionListener, XTextListener, XItemListener

CFG = os.path.join(os.path.expanduser("~"), ".pih_academic_libreoffice.json")
TX = {
 "es": dict(t="PIH Academic", cargada="{0} referencias cargadas.", error="No he podido leer la biblioteca. Debe ser el CSL-JSON que exporta PIH (Exportar › CSL-JSON, o «Copiar para Word, Docs o LibreOffice»).",
   sinbib="Primero carga tu biblioteca: menú PIH Academic › Cargar biblioteca.", portapapeles="He encontrado tu biblioteca en el portapapeles.", elegir="Elige el archivo CSL-JSON que exporta PIH.",
   buscar="Buscar por autor, título, código o nota", estilo="Estilo", citar="Citar", cerrar="Cerrar", citado="Citado.", sinres="Sin resultados.",
   bib="Bibliografía", nada="Aún no has citado nada en este documento.", bibok="Bibliografía insertada.", apoyo="Apoyo bibliográfico para una frase",
   selecciona="Selecciona primero una frase de tu texto (o deja el cursor en un párrafo).", sinapoyo="No he encontrado publicaciones de tu biblioteca que compartan palabras clave con esa frase.",
   coincide="coincide en", aviso_apoyo="Sugerencias por palabras compartidas, sin IA. Revisa que la publicación dice lo que afirmas.", sf="s. f.", y="y", etal="et al."),
 "en": dict(t="PIH Academic", cargada="{0} references loaded.", error="I could not read the library. It must be the CSL-JSON exported by PIH (Export › CSL-JSON, or “Copy for Word, Docs or LibreOffice”).",
   sinbib="Load your library first: menu PIH Academic › Load library.", portapapeles="I found your library on the clipboard.", elegir="Choose the CSL-JSON file exported by PIH.",
   buscar="Search by author, title, code or note", estilo="Style", citar="Cite", cerrar="Close", citado="Cited.", sinres="No results.",
   bib="Bibliography", nada="You have not cited anything in this document yet.", bibok="Bibliography inserted.", apoyo="Supporting references for a sentence",
   selecciona="First select a sentence in your text (or leave the cursor in a paragraph).", sinapoyo="I found no publications in your library sharing key words with that sentence.",
   coincide="matches", aviso_apoyo="Suggestions by shared words, no AI. Check that the publication says what you claim.", sf="n.d.", y="and", etal="et al."),
}
ESTILOS = [("apa", "APA 7"), ("chicago", "Chicago (autor-fecha)"), ("iso", "ISO 690 [1]"), ("vancouver", "Vancouver [1]")]

# ---------------- Ajustes y biblioteca ----------------
def leer_cfg():
    try:
        with open(CFG, encoding="utf-8") as f: return json.load(f)
    except Exception: return {"lib": [], "estilo": "apa"}
def guardar_cfg(c):
    with open(CFG, "w", encoding="utf-8") as f: json.dump(c, f, ensure_ascii=False)
def idioma():
    try:
        cp = uno.getComponentContext().ServiceManager.createInstanceWithContext("com.sun.star.configuration.ConfigurationProvider", uno.getComponentContext())
        a = uno.createUnoStruct("com.sun.star.beans.PropertyValue"); a.Name = "nodepath"; a.Value = "/org.openoffice.Setup/L10N"
        loc = cp.createInstanceWithArguments("com.sun.star.configuration.ConfigurationAccess", (a,)).getByName("ooLocale") or "es"
        return "en" if loc.lower().startswith("en") else "es"
    except Exception: return "es"
def T(): return TX[idioma()]

def items(txt):
    j = json.loads(txt)
    if not isinstance(j, list): raise ValueError("no es una lista")
    out = []
    for x in j:
        if not isinstance(x, dict) or not x.get("title") or not x.get("id"): continue
        au = [{"ap": str(a.get("family") or a.get("literal") or "").strip(), "no": str(a.get("given") or "").strip()} for a in (x.get("author") or []) if isinstance(a, dict)]
        dp = ((x.get("issued") or {}).get("date-parts") or [[None]])[0]
        out.append({"id": str(x["id"]), "titulo": str(x["title"]), "autores": [a for a in au if a["ap"]], "ano": dp[0] if dp and dp[0] else "",
                    "revista": x.get("container-title") or "", "doi": x.get("DOI") or "", "url": x.get("URL") or "", "clave": x.get("keyword") or "",
                    "nota": x.get("note") or "", "resumen": x.get("abstract") or ""})
    if not out: raise ValueError("vacía")
    return out

def norm(s): return "".join(c for c in unicodedata.normalize("NFD", str(s or "").lower()) if unicodedata.category(c) != "Mn")

def buscar(lista, q):
    q = norm(q).strip()
    if not q: return lista[:60]
    ps = q.split()
    return [p for p in lista if all(w in norm(" ".join([p["titulo"], " ".join(a["ap"] + " " + a["no"] for a in p["autores"]), p["revista"], p["clave"], p["nota"], str(p["ano"])])) for w in ps)][:60]

# ---------------- Formato de citas (igual que los complementos de Word y Docs) ----------------
def ini(no, punto): return (" " if punto else "").join(w[0].upper() + ("." if punto else "") for w in re.split(r"[\s-]+", no) if w)
def autores_ref(p, est, l):
    a, t = p["autores"], TX[l]
    if not a: return p["revista"] or ""
    if est == "apa":
        f = lambda x: x["ap"] + (", " + ini(x["no"], True) if x["no"] else "")
        v = [f(x) for x in a[:20]]
        if len(a) == 1: return v[0]
        if len(a) > 20: return ", ".join(v[:19]) + ", … " + f(a[-1])
        return ", ".join(v[:-1]) + ", " + ("y" if l == "es" else "&") + " " + v[-1]
    if est == "chicago":
        w = [x["ap"] + (", " + x["no"] if x["no"] else "") if i == 0 else (x["no"] + " " if x["no"] else "") + x["ap"] for i, x in enumerate(a[:10])]
        if len(a) > 10: return ", ".join(w[:7]) + ", " + t["etal"]
        return w[0] if len(w) == 1 else ", ".join(w[:-1]) + ", " + t["y"] + " " + w[-1]
    if est == "iso":
        return "; ".join(x["ap"].upper() + (", " + x["no"] if x["no"] else "") for x in a[:3]) + (" " + t["etal"] if len(a) > 3 else "")
    return ", ".join(x["ap"] + (" " + ini(x["no"], False) if x["no"] else "") for x in a[:6]) + (", " + t["etal"] if len(a) > 6 else "")
def referencia(p, est, l):
    au, ti, re_, an = autores_ref(p, est, l), p["titulo"].rstrip("."), p["revista"], p["ano"] or TX[l]["sf"]
    doi = "https://doi.org/" + p["doi"] if p["doi"] else p["url"]
    fin = lambda: (("." + (" " + doi if doi else "")) if re_ else doi)
    if est == "apa": return (au + " (" + str(an) + "). " + ti + ". ", re_, fin())
    if est == "chicago": return (au + ". " + str(an) + ". “" + ti + ".” ", re_, fin())
    if est == "iso": return (au + ". " + ti + ". ", re_, ((" [en línea]. " if l == "es" else " [online]. ") if re_ else "") + str(an) + ". " + (("Disponible en: " if l == "es" else "Available at: ") + doi if doi else ""))
    return (au + ". " + ti + ". " + (re_ + ". " if re_ else "") + str(an) + ". " + ("doi:" + p["doi"] if p["doi"] else doi), "", "")
def en_texto(p, est, l, n):
    t, a, an = TX[l], p["autores"], p["ano"] or TX[l]["sf"]
    if est in ("iso", "vancouver"): return "[" + str(n) + "]"
    if not a: ap = " ".join(p["titulo"].split()[:3]) + "…"
    elif len(a) == 1: ap = a[0]["ap"]
    elif len(a) == 2: ap = a[0]["ap"] + ((" y " if l == "es" else " & ") if est == "apa" else " " + t["y"] + " ") + a[1]["ap"]
    else: ap = a[0]["ap"] + " " + t["etal"]
    return "(" + ap + ", " + str(an) + ")" if est == "apa" else "(" + ap + " " + str(an) + ")"
def ordenar(lista, est):
    if est in ("iso", "vancouver"): return list(lista)
    return sorted(lista, key=lambda x: (norm(x["autores"][0]["ap"] if x["autores"] else x["titulo"]), str(x["ano"])))

# ---------------- Apoyo para una frase (BM25 sencillo, sin IA) ----------------
VAC = set("the and for with from that this these those into which their there were been have about also than such more most other between within over under los las del por para con una unos unas que como sobre entre sus más pero sin este esta estos estas desde hasta cuando donde porque también".split())
def toks(s): return [w for w in re.sub(r"[^a-z0-9À-ɏЀ-ӿ ]+", " ", norm(s)).split() if len(w) >= 4 and w not in VAC]
def raiz(w): return w[:5] if len(w) > 5 else w
def apoyo(lista, frase, n=5):
    orig, q = {}, []
    for w in toks(frase):
        r = raiz(w)
        if r not in orig: orig[r] = w; q.append(r)
    if not q or not lista: return []
    docs = []
    for p in lista:
        tx = [raiz(w) for w in toks(" ".join([p["titulo"], p["titulo"], p["clave"], p["nota"], p["resumen"]]))]
        tf = {}
        for w in tx: tf[w] = tf.get(w, 0) + 1
        docs.append((p, tf, len(tx)))
    N = len(docs); avg = sum(d[2] for d in docs) / N or 1
    df = {w: sum(1 for d in docs if w in d[1]) for w in q}
    res = []
    for p, tf, ln in docs:
        s, hits = 0.0, []
        for w in q:
            f = tf.get(w)
            if not f: continue
            hits.append(orig[w]); s += math.log(1 + (N - df[w] + .5) / (df[w] + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * ln / avg))
        if s > 0 and len(hits) >= min(2, len(q)): res.append((s, p, hits))
    res.sort(key=lambda x: -x[0])
    return [(p, hits) for s, p, hits in res[:n]]

# ---------------- Documento ----------------
def citadas_doc(doc):
    ud = doc.getDocumentProperties().getUserDefinedProperties()
    try: return json.loads(ud.getPropertyValue("PIH_citadas"))
    except Exception: return []
def guardar_citadas(doc, l):
    ud = doc.getDocumentProperties().getUserDefinedProperties()
    v = json.dumps(l)
    try: ud.setPropertyValue("PIH_citadas", v)
    except Exception: ud.addProperty("PIH_citadas", 128, v)   # 128 = REMOVABLE
def insertar_cita(doc, p, est, l):
    cit = citadas_doc(doc)
    if p["id"] not in cit: cit.append(p["id"]); guardar_citadas(doc, cit)
    vc = doc.getCurrentController().getViewCursor()
    vc.getText().insertString(vc.getEnd(), (" " if est in ("apa", "chicago") else "") + en_texto(p, est, l, cit.index(p["id"]) + 1), False)
def seleccion(doc):
    try:
        s = doc.getCurrentController().getSelection()
        tx = " ".join(s.getByIndex(i).getString() for i in range(s.getCount())).strip()
        if tx: return tx
        vc = doc.getCurrentController().getViewCursor()
        c = vc.getText().createTextCursorByRange(vc.getStart()); c.gotoStartOfParagraph(False); c.gotoEndOfParagraph(True)
        return c.getString()
    except Exception: return ""
def insertar_bibliografia(doc, lib, est, l):
    from com.sun.star.awt.FontSlant import ITALIC, NONE
    from com.sun.star.text.ControlCharacter import PARAGRAPH_BREAK
    cit = citadas_doc(doc); idx = {p["id"]: p for p in lib}
    l_ = ordenar([idx[i] for i in cit if i in idx], est)
    if not l_: return 0
    vc = doc.getCurrentController().getViewCursor(); txt = vc.getText(); c = txt.createTextCursorByRange(vc.getEnd())
    txt.insertControlCharacter(c, PARAGRAPH_BREAK, False)
    c.setPropertyValue("ParaStyleName", "Heading 2"); txt.insertString(c, TX[l]["bib"], False)
    num = est in ("iso", "vancouver")
    for i, p in enumerate(l_):
        txt.insertControlCharacter(c, PARAGRAPH_BREAK, False)
        c.setPropertyValue("ParaStyleName", "Text Body") if _hay_estilo(doc, "Text Body") else None
        c.setPropertyValue("ParaLeftMargin", 1270); c.setPropertyValue("ParaFirstLineIndent", -1270)
        a, cur, b = referencia(p, est, l)
        c.setPropertyValue("CharPosture", NONE); txt.insertString(c, ("[" + str(i + 1) + "] " if num else "") + a, False)
        if cur: c.setPropertyValue("CharPosture", ITALIC); txt.insertString(c, cur, False); c.setPropertyValue("CharPosture", NONE)
        txt.insertString(c, b, False)
    return len(l_)
def _hay_estilo(doc, n):
    try: return doc.getStyleFamilies().getByName("ParagraphStyles").hasByName(n)
    except Exception: return False

# ---------------- Interfaz (cuadros de diálogo de LibreOffice) ----------------
def _smgr(): return uno.getComponentContext().ServiceManager
def _crear(nombre): return _smgr().createInstanceWithContext(nombre, uno.getComponentContext())
def mensaje(texto):
    tk = _crear("com.sun.star.awt.Toolkit")
    try: padre = XSCRIPTCONTEXT.getDocument().getCurrentController().getFrame().getContainerWindow()
    except Exception: padre = None
    from com.sun.star.awt.MessageBoxType import INFOBOX
    tk.createMessageBox(padre, INFOBOX, 1, "PIH Academic", texto).execute()
class _Accion(unohelper.Base, XActionListener):
    def __init__(self, f): self.f = f
    def actionPerformed(self, ev): self.f()
    def disposing(self, ev): pass
class _Texto(unohelper.Base, XTextListener):
    def __init__(self, f): self.f = f
    def textChanged(self, ev): self.f()
    def disposing(self, ev): pass
class _Item(unohelper.Base, XItemListener):
    def __init__(self, f): self.f = f
    def itemStateChanged(self, ev): self.f()
    def disposing(self, ev): pass
def _dialogo(titulo, w, h, controles):
    m = _crear("com.sun.star.awt.UnoControlDialogModel"); m.Width, m.Height, m.Title = w, h, titulo
    for (tipo, nombre, x, y, cw, ch, props) in controles:
        c = m.createInstance("com.sun.star.awt.UnoControl" + tipo + "Model"); c.PositionX, c.PositionY, c.Width, c.Height = x, y, cw, ch
        for k, v in props.items(): setattr(c, k, v)
        m.insertByName(nombre, c)
    d = _crear("com.sun.star.awt.UnoControlDialog"); d.setModel(m); d.createPeer(_crear("com.sun.star.awt.Toolkit"), None)
    return d
def _portapapeles():
    try:
        c = _crear("com.sun.star.datatransfer.clipboard.SystemClipboard").getContents()
        for f in c.getTransferDataFlavors():
            if f.MimeType.startswith("text/plain"):
                d = c.getTransferData(f)
                if isinstance(d, str): return d
    except Exception: pass
    return ""

def cargar(*args):
    t = T(); txt = _portapapeles().strip()
    if txt.startswith("["):
        try:
            lib = items(txt); cfg = leer_cfg(); cfg["lib"] = json.loads(txt); guardar_cfg(cfg); mensaje(t["portapapeles"] + " " + t["cargada"].format(len(lib))); return
        except Exception: pass
    fp = _crear("com.sun.star.ui.dialogs.FilePicker"); fp.initialize((0,)); fp.appendFilter("CSL-JSON (*.json)", "*.json"); fp.setTitle(t["elegir"])
    if fp.execute() != 1: return
    try:
        with open(uno.fileUrlToSystemPath(fp.getSelectedFiles()[0]), encoding="utf-8") as f: raw = f.read()
        lib = items(raw); cfg = leer_cfg(); cfg["lib"] = json.loads(raw); guardar_cfg(cfg); mensaje(t["cargada"].format(len(lib)))
    except Exception: mensaje(t["error"])

def _biblioteca():
    try: return items(json.dumps(leer_cfg().get("lib") or []))
    except Exception: return []

def _lista_citar(titulo, candidatos, etiquetas, con_busqueda):
    t, l, doc, cfg = T(), idioma(), XSCRIPTCONTEXT.getDocument(), leer_cfg()
    ctr = []
    y = 6
    if con_busqueda: ctr += [("FixedText", "lq", 6, y, 288, 10, {"Label": t["buscar"]}), ("Edit", "q", 6, y + 11, 288, 14, {})]; y += 30
    ctr += [("ListBox", "lista", 6, y, 288, 150, {"Dropdown": False}),
            ("FixedText", "le", 6, y + 156, 60, 12, {"Label": t["estilo"]}), ("ListBox", "estilo", 66, y + 154, 120, 14, {"Dropdown": True}),
            ("Button", "citar", 190, y + 154, 50, 15, {"Label": t["citar"], "DefaultButton": True}), ("Button", "cerrar", 244, y + 154, 50, 15, {"Label": t["cerrar"], "PushButtonType": 2}),
            ("FixedText", "msg", 6, y + 174, 288, 22, {"Label": "", "MultiLine": True})]
    d = _dialogo(titulo, 300, y + 200, ctr)
    est = d.getControl("estilo"); est.addItems(tuple(x[1] for x in ESTILOS), 0)
    est.selectItemPos(max(0, [x[0] for x in ESTILOS].index(cfg.get("estilo", "apa")) if cfg.get("estilo", "apa") in [x[0] for x in ESTILOS] else 0), True)
    estado = {"vis": candidatos}
    def pintar(lista, etq):
        lb = d.getControl("lista"); lb.removeItems(0, lb.getItemCount()); estado["vis"] = lista
        if lista: lb.addItems(tuple(etq(p) for p in lista), 0); lb.selectItemPos(0, True)
        d.getControl("msg").getModel().Label = "" if lista else t["sinres"]
    pintar(candidatos, etiquetas)
    if con_busqueda:
        lib = candidatos
        d.getControl("q").addTextListener(_Texto(lambda: pintar(buscar(lib, d.getControl("q").getText()), etiquetas)))
    def citar():
        i = d.getControl("lista").getSelectedItemPos()
        if i < 0 or i >= len(estado["vis"]): return
        e = ESTILOS[max(0, est.getSelectedItemPos())][0]; cfg["estilo"] = e; guardar_cfg(cfg)
        insertar_cita(doc, estado["vis"][i], e, l); d.getControl("msg").getModel().Label = t["citado"]
    d.getControl("citar").addActionListener(_Accion(citar))
    d.execute(); d.dispose()

def _etq(p): return (", ".join(a["ap"] for a in p["autores"][:3]) or "—") + " (" + str(p["ano"] or "s. f.") + "). " + p["titulo"][:110]

def insertar_cita_dialogo(*args):
    t, lib = T(), _biblioteca()
    if not lib: mensaje(t["sinbib"]); return
    _lista_citar("PIH Academic · " + t["citar"], lib, _etq, True)

def apoyo_dialogo(*args):
    t, lib = T(), _biblioteca()
    if not lib: mensaje(t["sinbib"]); return
    fr = seleccion(XSCRIPTCONTEXT.getDocument())
    if len(fr.split()) < 3: mensaje(t["selecciona"]); return
    r = apoyo(lib, fr, 5)
    if not r: mensaje(t["sinapoyo"]); return
    hits = {p["id"]: h for p, h in r}
    _lista_citar("PIH Academic · " + t["apoyo"], [p for p, h in r], lambda p: _etq(p) + "  [" + t["coincide"] + ": " + ", ".join(hits[p["id"]]) + "]", False)

def bibliografia(*args):
    t, lib, doc = T(), _biblioteca(), XSCRIPTCONTEXT.getDocument()
    if not lib: mensaje(t["sinbib"]); return
    n = insertar_bibliografia(doc, lib, leer_cfg().get("estilo", "apa"), idioma())
    mensaje(t["bibok"] if n else t["nada"])

g_exportedScripts = (cargar, insertar_cita_dialogo, apoyo_dialogo, bibliografia)
