// PIH Academic · Guardar en PIH 1.5: funciones comunes (las usan el botón de la barra y el menú del botón derecho).
const APP = "https://pihacademic.org/app/";
const RE_DOI = /10\.\d{4,9}\/[^\s"<>?#&|]+/;
const limpiarDOI = x => { try { x = decodeURIComponent(x); } catch(e) {} x = String(x).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().replace(/[.,;:\]»”'’]+$/, ""); if (!/\(/.test(x)) x = x.replace(/\)+$/, ""); return x.toLowerCase(); };
async function leerOpciones() {
  let r = {destino: "", biblioteca: "", auto: false};
  try { r = await chrome.storage.sync.get({destino: "", biblioteca: "", auto: false}); } catch(e) {}
  r.personal = /^https:\/\/script\.google\.com\//.test(r.destino || "") ? r.destino.split("#")[0].split("?")[0] : "";
  return r;
}
// Devuelve {ok, msg, ...} del PIH personal, o null si la dirección no abre o no responde como PIH.
async function llamarPIH(base, params) {
  try {
    const r = await fetch(base + "?" + params, {credentials: "include"});
    const j = await r.json();
    return j && typeof j === "object" ? j : null;
  } catch(e) { return null; }
}
const consultarPIH = (base, dois) => llamarPIH(base, "consultar=" + encodeURIComponent(dois.join("|")));
const guardarPIH = (base, dois, estado, cap) => llamarPIH(base, "guardar=" + encodeURIComponent(dois.join("|")) + "&estado=" + encodeURIComponent(estado || "Para leer") + "&cap=" + encodeURIComponent(cap || ""));
// Modo rápido: abre la app con #add=DOI&add=DOI&estado=…&cap=…
function urlModoRapido(dois, estado, cap) {
  const h = new URLSearchParams(); dois.forEach(d => h.append("add", d)); if (estado) h.set("estado", estado); if (cap) h.set("cap", cap);
  return APP + "#" + h.toString();
}
// Quita el nombre de la acentuación para la biblioteca: proxy (acaba en «url=») o resolvedor OpenURL.
function urlBiblioteca(base, doi, titulo) {
  base = String(base || "").trim(); if (!base) return "";
  if (/url=$/i.test(base)) return base + "https://doi.org/" + doi;
  const q = new URLSearchParams([["url_ver", "Z39.88-2004"], ["ctx_ver", "Z39.88-2004"], ["rfr_id", "info:sid/pihacademic.org"], ["rft_val_fmt", "info:ofi/fmt:kev:mtx:journal"], ["rft.genre", "article"], ["rft_id", "info:doi/" + doi]].concat(titulo ? [["rft.atitle", titulo]] : []));
  return base + (base.includes("?") ? "&" : "?") + q.toString();
}
// Se ejecuta DENTRO de la página: devuelve el DOI principal y los demás DOI que aparecen (enlaces a doi.org, referencias, texto).
function buscarDOIs() {
  var d = document, re = /10\.\d{4,9}\/[^\s"<>?#&|]+/g, lista = [], vistos = {};
  function limpia(x) { try { x = decodeURIComponent(x); } catch(e) {} x = String(x).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().replace(/[.,;:\]»”'’]+$/, ""); if (!/\(/.test(x)) x = x.replace(/\)+$/, ""); return x.toLowerCase(); }
  function mete(x, tit) { x = limpia(x); if (!/^10\.\d{4,9}\/\S+$/.test(x) || vistos[x]) return; vistos[x] = 1; lista.push({doi: x, titulo: String(tit || "").replace(/\s+/g, " ").trim().slice(0, 140)}); }
  var principal = null;
  var m = d.querySelector('meta[name="citation_doi"],meta[name="prism.doi"],meta[name="dc.identifier"],meta[name="DC.identifier"],meta[name="DC.Identifier"],meta[property="citation_doi"]');
  var titulo = (d.querySelector('meta[name="citation_title"],meta[property="og:title"]') || {}).content || d.title;
  var cand = [m && m.content, location.href];
  for (var i = 0; i < cand.length && !principal; i++) { if (!cand[i]) continue; var r; try { r = decodeURIComponent(cand[i]).match(/10\.\d{4,9}\/[^\s"<>?#&|]+/); } catch(e) { r = String(cand[i]).match(/10\.\d{4,9}\/[^\s"<>?#&|]+/); } if (r) principal = limpia(r[0]); }
  if (principal) mete(principal, titulo);
  var l = d.querySelector('a[href*="doi.org/10."]');
  if (!principal && l) { var r2 = (l.href).match(/10\.\d{4,9}\/[^\s"<>?#&|]+/); if (r2) { principal = limpia(r2[0]); mete(principal, titulo); } }
  d.querySelectorAll('meta[name="citation_reference"]').forEach(function (e) { var r3 = String(e.content || "").match(/citation_doi=(10\.[^;\s]+)/) || String(e.content || "").match(re); if (r3) mete(r3[1] || r3[0], String(e.content).match(/citation_title=([^;]+)/) ? RegExp.$1 : ""); });
  d.querySelectorAll('a[href*="doi.org/10."]').forEach(function (a) { var r4 = a.href.match(/10\.\d{4,9}\/[^\s"<>?#&|]+/); if (r4 && lista.length < 60) mete(r4[0], a.textContent); });
  var txt = (d.body && d.body.innerText || "").slice(0, 60000), x;
  while ((x = re.exec(txt)) && lista.length < 60) mete(x[0], "");
  if (!principal && lista.length) principal = lista[0].doi;
  return {principal: principal, lista: lista};
}
// PDF abierto: busca un DOI en los primeros bytes del archivo (la ficha interna del PDF suele llevarlo escrito). Puede no funcionar en todos los PDF.
async function doiDePDF(url) {
  try {
    const m = url.match(RE_DOI); if (m) return limpiarDOI(m[0]);
    const r = await fetch(url, {headers: {Range: "bytes=0-1500000"}}); if (!r.ok && r.status !== 206) return null;
    const rd = r.body.getReader(), partes = []; let n = 0;
    while (n < 1500000) { const x = await rd.read(); if (x.done) break; partes.push(x.value); n += x.value.length; }
    try { rd.cancel(); } catch(e) {}
    const buf = new Uint8Array(n); let o = 0; partes.forEach(p => { buf.set(p, o); o += p.length; });
    const txt = new TextDecoder("latin1").decode(buf);
    const pref = txt.match(/(?:prism:doi|<doi>|\/doi\s*\(|doi:|doi\.org\/)\s*(10\.\d{4,9}\/[^\s"<>)\\]+)/i) || txt.match(/10\.\d{4,9}\/[^\s"<>)\\]{4,}/);
    return pref ? limpiarDOI(pref[1] || pref[0]) : null;
  } catch(e) { return null; }
}
const esPDF = tab => /\.pdf($|[?#])/i.test(tab.url || "") || /\/pdf\//i.test(tab.url || "");
