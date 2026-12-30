// Citar en Overleaf: biblioteca de PIH (CSL-JSON) guardada en la extensión; inserta \cite{clave} en el editor.
const OL_ES = (chrome.i18n.getUILanguage ? chrome.i18n.getUILanguage() : "es").startsWith("es");
const OL = OL_ES
  ? {tit:"Citar en Overleaf", carga:"Carga tu biblioteca: en PIH, Exportar › CSL-JSON.", otra:"Cambiar biblioteca", busca:"Buscar por autor, título o año", cita:"Citar", bib:"Copiar para tu .bib", ok:"Cita insertada.", copiado:"Copiado. Pégalo en tu archivo .bib.", noed:"Haz clic primero en el texto del editor.", mal:"El archivo no es un CSL-JSON válido.", n:"referencias"}
  : {tit:"Cite in Overleaf", carga:"Load your library: in PIH, Export › CSL-JSON.", otra:"Change library", busca:"Search by author, title or year", cita:"Cite", bib:"Copy for your .bib", ok:"Citation inserted.", copiado:"Copied. Paste it into your .bib file.", noed:"Click inside the editor text first.", mal:"The file is not valid CSL-JSON.", n:"references"};

const olNorm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ");
const olAno = o => o.issued && o.issued["date-parts"] && o.issued["date-parts"][0] ? String(o.issued["date-parts"][0][0] || "") : "";
const olAutor = a => a.family || a.literal || "";

// Misma regla de claves que la exportación BibTeX de PIH: autor + año + primera palabra larga del título.
function olClaves(lista) {
  const us = {};
  return lista.map(o => {
    let k = (olNorm(olAutor((o.author || [])[0] || {literal: "anon"})).replace(/\s+/g, "") || "anon") + olAno(o) + (olNorm(o.title).split(/\s+/).find(w => w.length > 3) || "");
    while (us[k]) k += "b"; us[k] = 1;
    return {...o, clave: k};
  });
}

function olBib(o) {
  const tipo = {"book":"book", "chapter":"incollection", "thesis":"phdthesis", "report":"techreport", "paper-conference":"inproceedings", "article-journal":"article"}[o.type] || "misc";
  const esc = s => String(s).replace(/([&%#_$])/g, "\\$1");
  const c = [["title", o.title], ["author", (o.author || []).map(a => a.family ? a.family + (a.given ? ", " + a.given : "") : "{" + olAutor(a) + "}").join(" and ")],
    [tipo === "article" ? "journal" : "howpublished", o["container-title"]], ["year", olAno(o)], ["doi", o.DOI], ["url", o.URL]].filter(x => x[1]);
  return "@" + tipo + "{" + o.clave + ",\n" + c.map(x => "  " + x[0] + " = {" + (x[0] === "doi" || x[0] === "url" ? x[1] : esc(x[1])) + "}").join(",\n") + "\n}\n";
}

// Se ejecuta dentro de la página de Overleaf.
function olInsertar(texto) {
  const ed = document.querySelector(".cm-content");
  if (!ed) return false;
  ed.focus();
  return document.execCommand("insertText", false, texto);
}

const esOverleaf = tab => /^https:\/\/([a-z0-9-]+\.)?overleaf\.com\/project\//.test((tab && tab.url) || "");

async function iniciarOverleaf(tab) {
  const caja = document.getElementById("overleaf");
  caja.hidden = false;
  caja.innerHTML = '<b></b><div id="ol-carga"><p class="nota"></p><input type="file" id="ol-file" accept=".json,application/json"></div>' +
    '<div id="ol-lib"><input type="text" id="ol-q"><div id="ol-lista"></div><button id="ol-otra"></button></div><div id="ol-msg" role="status"></div>';
  const q = s => caja.querySelector(s), msg = (t, c) => { q("#ol-msg").textContent = t; q("#ol-msg").className = c; };
  q("b").textContent = OL.tit; q("#ol-carga p").textContent = OL.carga; q("#ol-q").placeholder = OL.busca; q("#ol-otra").textContent = OL.otra;
  let lib = olClaves((await chrome.storage.local.get({olLib: []})).olLib);

  function pintar() {
    q("#ol-carga").hidden = !!lib.length; q("#ol-lib").hidden = !lib.length;
    const palabras = olNorm(q("#ol-q").value).split(/\s+/).filter(Boolean);
    const vistas = lib.filter(o => { const t = olNorm([o.title, olAno(o), ...(o.author || []).map(olAutor), o.clave].join(" ")); return palabras.every(p => t.includes(p)); }).slice(0, 20);
    q("#ol-lista").textContent = "";
    for (const o of vistas) {
      const d = document.createElement("div"); d.className = "doi";
      const s = document.createElement("span"); s.style.flex = "1";
      const t = document.createElement("span"); t.className = "t"; t.textContent = o.title || o.clave;
      const m = document.createElement("small"); m.textContent = [olAutor((o.author || [])[0] || {}), olAno(o), o.clave].filter(Boolean).join(" · ");
      s.append(t, m);
      const a = document.createElement("button"); a.className = "prim"; a.textContent = OL.cita;
      a.onclick = async () => {
        let ok = false;
        try { const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, world: "MAIN", func: olInsertar, args: ["\\cite{" + o.clave + "}"]}); ok = r && r.result; } catch (e) {}
        msg(ok ? OL.ok : OL.noed, ok ? "ok" : "aviso");
      };
      const b = document.createElement("button"); b.textContent = OL.bib;
      b.onclick = async () => { await navigator.clipboard.writeText(olBib(o)); msg(OL.copiado, "ok"); };
      const f = document.createElement("span"); f.style.cssText = "display:flex;flex-direction:column;gap:4px"; f.append(a, b);
      d.append(s, f); q("#ol-lista").append(d);
    }
  }
  q("#ol-q").oninput = pintar;
  q("#ol-otra").onclick = async () => { lib = []; await chrome.storage.local.remove("olLib"); pintar(); };
  q("#ol-file").onchange = async e => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(j) || !j.length || !j.every(o => o && o.title)) throw 0;
      const corta = j.map(o => ({type: o.type, title: o.title, author: o.author, issued: o.issued, "container-title": o["container-title"], DOI: o.DOI, URL: o.URL}));
      await chrome.storage.local.set({olLib: corta}); lib = olClaves(corta); msg(lib.length + " " + OL.n, "ok"); pintar();
    } catch (x) { msg(OL.mal, "aviso"); }
  };
  pintar();
}
