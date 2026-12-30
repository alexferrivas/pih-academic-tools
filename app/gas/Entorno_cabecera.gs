/**
 * Entorno.gs: hace que las funciones de la web (Nucleo.gs) funcionen dentro de Google.
 * Se genera solo. No hace falta tocarlo.
 */
var D = null, REV = 0, LANG = "es", vistaActual = "";
function datosBase_() {
  return {claves: {}, perfil: null, pubs: [], novedades: [], ultimaBusqueda: null, ultimaSemanal: null, visitaAnterior: null, ultimaCopia: null,
    cfgNov: {resumen: true, citas: true, autores: true, retractadas: true, congresos: true, min: 4}, ventanaInicial: 90};
}
// En la web «guardar» escribe en el navegador; aquí escribe en tu Drive y junta los cambios que hayas hecho en la web mientras tanto.
function guardar() {
  for (let i = 0; i < 5; i++) {
    const r = guardarEstado(JSON.stringify(D), REV);
    if (r.conflicto) { fusionar(D, JSON.parse(r.estado), false); REV = r.rev; continue; }
    REV = r.rev; return;
  }
}
function pintarRadar() {} function pintarBadge() {}
function setTimeout(f, ms) { Utilities.sleep(Math.min(ms, 60000)); f(); return 0; }
// «fetch» como en el navegador, hecho con UrlFetchApp.
async function fetch(url, o) {
  o = o || {};
  const h = Object.assign({}, o.headers || {}); let ct;
  Object.keys(h).forEach(k => { if (k.toLowerCase() === "content-type") { ct = h[k]; delete h[k]; } });
  const r = UrlFetchApp.fetch(url, {method: (o.method || "get").toLowerCase(), headers: h, contentType: ct, payload: o.body, muteHttpExceptions: true});
  const txt = r.getContentText(), st = r.getResponseCode();
  return {status: st, ok: st >= 200 && st < 300, json: async () => JSON.parse(txt), text: async () => txt};
}
