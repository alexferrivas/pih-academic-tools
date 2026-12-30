/**
 * PIH Academic · modo automático (prototipo)
 * Sirve la web, guarda tus datos en un espacio privado de tu Google Drive
 * (la carpeta oculta de la aplicación) y hace la búsqueda diaria aunque la web esté cerrada.
 * No hace falta tocar nada de este archivo.
 */
const ARCHIVO_DATOS = "pih_academic_datos.json";

// ---------- La web ----------
function doGet(e) {
  if (e && e.parameter && e.parameter.consultar) return ContentService.createTextOutput(JSON.stringify(consultarDesdeExtension_(e.parameter.consultar))).setMimeType(ContentService.MimeType.JSON);
  if (e && e.parameter && e.parameter.guardar) return ContentService.createTextOutput(JSON.stringify(guardarDesdeExtension_(e.parameter.guardar, e.parameter.estado, e.parameter.cap))).setMimeType(ContentService.MimeType.JSON);
  const tpl = HtmlService.createTemplateFromFile("Index");
  const q = (e && e.parameter) || {};
  // Los datos no van dentro de la página (con muchas publicaciones Google tardaría minutos en prepararla): la página los pide al abrirse con estadoInicial().
  tpl.datos = JSON.stringify({aparte: true, estado: null, rev: 0, auto: infoAuto_(), url: ScriptApp.getService().getUrl(),
    mcode: q.mendeley_code ? String(q.mendeley_code).slice(0, 500) : null, mstate: q.state ? String(q.state).slice(0, 500) : null,
    mtoken: q.mendeley_token ? String(q.mendeley_token).slice(0, 4000) : null, mexp: q.mendeley_exp ? String(q.mendeley_exp).slice(0, 10) : null,
    add: q.add && /^10\.\d{4,9}\/[^\s"<>]{1,200}$/.test(String(q.add)) ? String(q.add) : null})
    .replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return tpl.evaluate().setTitle("PIH Academic").setFaviconUrl("https://pihacademic.org/app/icon-512.png").addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);   // para abrirla dentro de la app del móvil (pihacademic.org/automatico/)
}

// La página pide aquí tus datos nada más abrirse.
function estadoInicial() {
  const s = leerEstado_();
  return {estado: s.estado ? JSON.stringify(s.estado) : null, rev: s.rev};
}

// La web llama aquí para guardar. Si la búsqueda automática ha cambiado los datos mientras tanto, devuelve «conflicto» y la web los junta.
function guardarEstado(json, rev) {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(30000)) throw new Error("Ocupado, se vuelve a intentar.");
  try {
    const cur = leerEstado_();
    if (cur.estado && cur.rev !== rev) return {conflicto: true, estado: JSON.stringify(cur.estado), rev: cur.rev};
    escribir_(json, cur.rev + 1);
    return {rev: cur.rev + 1};
  } finally { lock.releaseLock(); }
}

// Igual que guardarEstado, pero los datos llegan comprimidos (gzip en base64): subir decenas de MB sin comprimir tardaba minutos.
function guardarEstadoGz(b64, rev) {
  const json = Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(b64), "application/x-gzip", "e.gz")).getDataAsString("UTF-8");
  return guardarEstado(json, rev);
}

// Guardado por cambios: la web envía solo lo que ha cambiado (publicaciones tocadas o nuevas, ajustes tocados). Se aplica sobre lo que haya ahora en Drive,
// así no se pisa lo que haya hecho la búsqueda automática mientras tanto. Devuelve solo el número de versión (no los datos).
function guardarCambios(b64, rev) {
  const d = JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(b64), "application/x-gzip", "d.gz")).getDataAsString("UTF-8"));
  const lock = LockService.getUserLock();
  if (!lock.tryLock(30000)) throw new Error("Ocupado, se vuelve a intentar.");
  try {
    const cur = leerEstado_();
    if (!cur.estado) return {sinBase: true};
    const E = cur.estado, campos = d.campos || {}, FUSION = ["congresos", "congBorrados", "extraccion", "revistasDesde", "reposOADesde", "novedades", "ultimaBusqueda", "ultimaSemanal"];
    const R = {pubs: []};
    Object.keys(campos).forEach(k => { if (FUSION.indexOf(k) >= 0) R[k] = campos[k]; else E[k] = campos[k]; });   // lo que también cambia Google se junta, no se pisa
    (d.quitar || []).forEach(k => { delete E[k]; });
    E.pubs = E.pubs || [];
    if (Object.keys(R).length > 1) fusionar(E, R, true);
    const idx = new Map(E.pubs.map((p, i) => [p.id, i])), nuevas = [];
    (d.pubs || []).forEach(p => { if (idx.has(p.id)) E.pubs[idx.get(p.id)] = p; else nuevas.push(p); });
    if ((d.borradas || []).length) { const b = new Set(d.borradas); E.pubs = E.pubs.filter(p => !b.has(p.id)); }
    if (nuevas.length) E.pubs = nuevas.concat(E.pubs);
    escribir_(JSON.stringify(E), cur.rev + 1);
    return {rev: cur.rev + 1};
  } finally { lock.releaseLock(); }
}

function borrarTodo() {
  desactivarAuto();
  const id = idArchivo_();
  if (id) UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + id, {method: "delete", headers: cab_(), muteHttpExceptions: true});
  try { listarCopias_().forEach(f => UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + f.id, {method: "delete", headers: cab_(), muteHttpExceptions: true})); } catch (e) {}
  PropertiesService.getUserProperties().deleteAllProperties();
  return true;
}

// ---------- Búsqueda automática ----------
function infoAuto_() {
  const p = PropertiesService.getUserProperties();
  const activo = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "radarAutomatico");
  return {activo: activo, hora: Number(p.getProperty("hora") || 7), ultima: JSON.parse(p.getProperty("ultimaAuto") || "null")};
}
function activarAuto(hora, zona) {
  quitarDisparadores_();
  let b = ScriptApp.newTrigger("radarAutomatico").timeBased().everyDays(1).atHour(Number(hora) || 7);
  if (zona) b = b.inTimezone(zona);
  b.create();
  asegurarFuentes_();
  PropertiesService.getUserProperties().setProperty("hora", String(Number(hora) || 7));
  return infoAuto_();
}
function desactivarAuto() { quitarDisparadores_(); return infoAuto_(); }
function quitarDisparadores_() {
  ScriptApp.getProjectTriggers().filter(t => ["radarAutomatico", "fuentesAutomatico"].includes(t.getHandlerFunction())).forEach(t => ScriptApp.deleteTrigger(t));
}
// Fuentes primarias y repositorios abiertos: cada 3 horas (cada pasada dura como mucho 4 minutos).
function asegurarFuentes_() {
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "fuentesAutomatico"))
    ScriptApp.newTrigger("fuentesAutomatico").timeBased().everyHours(3).create();
}

// La ejecuta Google cada día a la hora elegida. Usa exactamente las mismas funciones que la web (Nucleo.gs).
class TiempoError extends Error {}
async function radarAutomatico() {
  const inicio = Date.now(), p = PropertiesService.getUserProperties();
  const s = leerEstado_();
  if (!s.estado || !s.estado.perfil) return;
  D = Object.assign(datosBase_(), s.estado); REV = s.rev; LANG = D.idioma && I18N[D.idioma] ? D.idioma : "es";
  D.claves = D.claves || {};   // las claves son opcionales: sin IA se usa la «Puntuación rápida»
  try { asegurarFuentes_(); } catch (e) {}
  const prog = () => { if (Date.now() - inicio > 4.5 * 60 * 1000) throw new TiempoError("tiempo"); };
  try { copiaDiaria_(); } catch (e) { console.log("Copia: " + (e.message || e)); }   // copia con fecha ANTES de cambiar nada
  let nuevas = [], error = "", resumido = false;
  regInicio("auto"); REG.oaAntes = await cuotaOpenAlex();
  try {
    const b = await buscar(prog); nuevas = b.nuevas; (b.errores || []).forEach(regError);
    const c = await clasificar(prog); REG.puntuadas = c.hechas || 0;
    resumenBusqueda(nuevas); resumido = true;
    const sem = await tareasSemanales(prog, false);
    if (sem && sem.autores) await clasificar(prog);
    const h = await pasoHistorico(prog);
    if (h && h.enviadas) await clasificar(prog);
    await completarMetodologia(prog);
    await rellenarExtraccion(prog, 40);
    if (p.getProperty("mendeleyAuto") === "1" && p.getProperty("mendeleyRefresh") && D.mendeleyIniciado) await mendeleyEnviar_();
  } catch (e) {
    if (!resumido) resumenBusqueda(nuevas);
    if (!(e instanceof TiempoError)) { error = String(e.message || e); regError(error); }   // si se acaba el tiempo, lo que falta se hace la próxima vez
    else if (REG) REG.cortado = true;
  }
  if (REG) REG.nuevas = nuevas.length;
  await regFin();
  guardar();
  p.setProperty("ultimaAuto", JSON.stringify({fecha: new Date().toISOString(), nuevas: nuevas.length, error: error}));
}

// ---------- Datos en tu Google Drive (carpeta privada de la aplicación) ----------
function cab_() { return {Authorization: "Bearer " + ScriptApp.getOAuthToken()}; }
function idArchivo_() {
  const p = PropertiesService.getUserProperties();
  const id = p.getProperty("archivo"); if (id) return id;
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id)&q=" +
    encodeURIComponent("name='" + ARCHIVO_DATOS + "' and trashed=false"), {headers: cab_()});
  const f = JSON.parse(r.getContentText()).files || [];
  if (!f.length) return null;
  p.setProperty("archivo", f[0].id); return f[0].id;
}
function leerEstado_() {
  const id = idArchivo_(); if (!id) return {estado: null, rev: 0};
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + id + "?alt=media", {headers: cab_(), muteHttpExceptions: true});
  if (r.getResponseCode() === 404) { PropertiesService.getUserProperties().deleteProperty("archivo"); return {estado: null, rev: 0}; }
  if (r.getResponseCode() !== 200) throw new Error("Google Drive HTTP " + r.getResponseCode());
  const x = JSON.parse(r.getContentText());
  return {estado: x.estado, rev: x.rev || 0};
}
function escribir_(jsonEstado, rev) {
  const cuerpo = '{"rev":' + rev + ',"estado":' + jsonEstado + '}';
  const id = idArchivo_();
  if (id) {
    UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files/" + id + "?uploadType=media",
      {method: "patch", contentType: "application/json", payload: cuerpo, headers: cab_()});
    return;
  }
  const lim = "pih" + Date.now();
  const meta = JSON.stringify({name: ARCHIVO_DATOS, parents: ["appDataFolder"], mimeType: "application/json"});
  const multi = "--" + lim + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta + "\r\n--" + lim +
    "\r\nContent-Type: application/json\r\n\r\n" + cuerpo + "\r\n--" + lim + "--";
  const r = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
    {method: "post", contentType: "multipart/related; boundary=" + lim, payload: Utilities.newBlob(multi).getBytes(), headers: cab_()});
  PropertiesService.getUserProperties().setProperty("archivo", JSON.parse(r.getContentText()).id);
}

// ---------- Copias de seguridad con fecha (en la misma carpeta privada de tu Drive) ----------
// Cada día, antes de la búsqueda automática (o al abrir la web), se guarda una copia «pih_copia_AAAA-MM-DD.json».
// Se conservan las de los 14 últimos días, la primera de cada uno de los 6 últimos meses y las 5 últimas hechas a mano.
const PREFIJO_COPIA = "pih_copia_", DIARIA_ = /^pih_copia_\d{4}-\d\d-\d\d\.json$/;
function listarCopias_() {
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=200&orderBy=name%20desc&fields=files(id,name,size,createdTime)&q=" +
    encodeURIComponent("name contains '" + PREFIJO_COPIA + "' and trashed=false"), {headers: cab_()});
  return (JSON.parse(r.getContentText()).files || []).filter(f => f.name.indexOf(PREFIJO_COPIA) === 0);
}
function copiaDiaria_(motivo) {
  const id = idArchivo_(); if (!id) return null;
  const zona = Session.getScriptTimeZone(), ahora = new Date();
  const nombre = PREFIJO_COPIA + Utilities.formatDate(ahora, zona, "yyyy-MM-dd") + (motivo ? "_" + motivo + "_" + Utilities.formatDate(ahora, zona, "HHmmss") : "") + ".json";
  if (!motivo && listarCopias_().some(f => f.name === nombre)) return null;   // la de hoy ya está hecha
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + id + "/copy?fields=id,name",
    {method: "post", contentType: "application/json", payload: JSON.stringify({name: nombre, parents: ["appDataFolder"]}), headers: cab_(), muteHttpExceptions: true});
  if (r.getResponseCode() !== 200) throw new Error("Google Drive HTTP " + r.getResponseCode() + " al copiar");
  limpiarCopias_();
  return JSON.parse(r.getContentText());
}
function limpiarCopias_() {
  const l = listarCopias_();   // de la más nueva a la más antigua
  const diarias = l.filter(f => DIARIA_.test(f.name)), otras = l.filter(f => !DIARIA_.test(f.name));
  const quedan = new Set(diarias.slice(0, 14).map(f => f.id));
  const meses = {}; diarias.slice().reverse().forEach(f => { const m = f.name.slice(10, 17); if (!meses[m]) meses[m] = f.id; });
  Object.keys(meses).sort().reverse().slice(0, 6).forEach(m => quedan.add(meses[m]));
  otras.slice(0, 5).forEach(f => quedan.add(f.id));
  l.filter(f => !quedan.has(f.id)).forEach(f => UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + f.id, {method: "delete", headers: cab_(), muteHttpExceptions: true}));
}
// Lo llama la web: la lista para «Volver a esta copia», hacer una copia a mano, restaurar y la copia del día al abrir.
function listarCopias() { return listarCopias_().map(f => ({id: f.id, nombre: f.name, fecha: f.createdTime, tam: Number(f.size || 0)})); }
function copiaAhora() { copiaDiaria_("manual"); return listarCopias(); }
function copiaSiToca() { try { copiaDiaria_(); } catch (e) {} return true; }
function restaurarCopia(idCopia) {
  idCopia = String(idCopia || "");
  if (!listarCopias_().some(f => f.id === idCopia)) throw new Error("No se encuentra esa copia.");
  const r = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + idCopia + "?alt=media", {headers: cab_()});
  const x = JSON.parse(r.getContentText());
  if (!x.estado || !x.estado.perfil) throw new Error("Esa copia está vacía.");
  const lock = LockService.getUserLock();
  if (!lock.tryLock(30000)) throw new Error("Ocupado, inténtalo de nuevo en un momento.");
  try {
    copiaDiaria_("antes_de_restaurar");
    const cur = leerEstado_();
    escribir_(JSON.stringify(x.estado), cur.rev + 1);
    return {rev: cur.rev + 1};
  } finally { lock.releaseLock(); }
}

// ---------- Fuentes primarias y repositorios abiertos ----------
// Leer otras webs solo lo puede hacer Google (el navegador no deja), así que se hace aquí con las funciones de Nucleo.gs.
function cargarParaFuentes_() {
  const s = leerEstado_();
  if (!s.estado || !s.estado.perfil) return false;
  D = Object.assign(datosBase_(), s.estado); REV = s.rev; LANG = D.idioma && I18N[D.idioma] ? D.idioma : "es";
  return true;
}
async function fuentesAutomatico() {
  if (!cargarParaFuentes_()) return;
  const limite = Date.now() + 4 * 60 * 1000, nada = () => {};
  try {
    if (!D.vigUltima || (Date.now() - new Date(D.vigUltima)) / 864e5 >= 7) await vigilarFuentes(nada);
    await cosecharAbiertas(limite);
  } catch (e) { console.log("Fuentes: " + (e.message || e)); }
  guardar();
}
// Botones «ahora» de la web. El resultado se deja apuntado y la web lo recoge con leerEstadoWeb().
async function fuentesAhora(que) {
  const p = PropertiesService.getUserProperties();
  p.deleteProperty("resFuentes");
  if (!cargarParaFuentes_()) return;
  let res = {};
  try { res = que === "fp" ? await vigilarFuentes(() => {}) : await cosecharAbiertas(Date.now() + 4 * 60 * 1000); }
  catch (e) { res = {error: String(e.message || e)}; }
  guardar();
  p.setProperty("resFuentes", JSON.stringify(res));
}
function leerEstadoWeb() {
  const s = leerEstado_();
  return {estado: JSON.stringify(s.estado), rev: s.rev, res: JSON.parse(PropertiesService.getUserProperties().getProperty("resFuentes") || "null")};
}

// ---------- Mendeley directo (modo automático) ----------
// Mendeley vuelve a pihacademic.org/app/, que reenvía el código a esta web (doGet con ?mendeley_code=…).
// El secreto de la aplicación de Mendeley va en las propiedades del proyecto (MENDELEY_SECRET); la conexión de cada persona, en sus propiedades de usuario.
const MENDELEY_APP = "28500", MENDELEY_VUELTA = "https://pihacademic.org/app/";
function mendeleyInfo() {
  const p = PropertiesService.getUserProperties(), listo = !!PropertiesService.getScriptProperties().getProperty("MENDELEY_SECRET");
  const conectado = !!p.getProperty("mendeleyRefresh");
  let url = null;
  if (listo && !conectado) {
    const n = Utilities.getUuid().replace(/-/g, "");
    CacheService.getUserCache().put("mendeleyNonce", n, 1800);
    const st = "auto." + n + "." + Utilities.base64EncodeWebSafe(ScriptApp.getService().getUrl()).replace(/=+$/, "");
    url = "https://api.mendeley.com/oauth/authorize?client_id=" + MENDELEY_APP + "&redirect_uri=" + encodeURIComponent(MENDELEY_VUELTA) +
      "&response_type=code&scope=all&state=" + encodeURIComponent(st);
  }
  return {listo: listo, conectado: conectado, auto: p.getProperty("mendeleyAuto") === "1", url: url};
}
function mendeleyCanjear(code, state) {
  const c = CacheService.getUserCache(), n = c.get("mendeleyNonce");
  if (!n || String(state || "").split(".")[1] !== n) throw new Error("Mendeley: la conexión ha caducado. Pulsa «Conectar con Mendeley» otra vez.");
  c.remove("mendeleyNonce");
  tokenMendeley_({grant_type: "authorization_code", code: String(code), redirect_uri: MENDELEY_VUELTA});
  return mendeleyInfo();
}
function tokenMendeley_(datos) {
  const sec = String(PropertiesService.getScriptProperties().getProperty("MENDELEY_SECRET") || "").replace(/^[\s"']+|[\s"']+$/g, "");
  if (!sec) throw new Error("Mendeley: falta MENDELEY_SECRET en las propiedades del proyecto.");
  datos.client_id = MENDELEY_APP; datos.client_secret = sec;
  const r = UrlFetchApp.fetch("https://api.mendeley.com/oauth/token", {method: "post", payload: datos, muteHttpExceptions: true,
    headers: {Authorization: "Basic " + Utilities.base64Encode(MENDELEY_APP + ":" + sec)}});
  const p = PropertiesService.getUserProperties();
  if (r.getResponseCode() !== 200) {
    if (datos.grant_type === "refresh_token" && r.getResponseCode() < 500) { p.deleteProperty("mendeleyRefresh"); p.deleteProperty("mendeleyToken"); }
    let det = r.getContentText().replace(/\s+/g, " ").slice(0, 160); try { const e = JSON.parse(r.getContentText()); det = e.error_description || e.error || e.message || ""; } catch (x) {}
    throw new Error("Mendeley HTTP " + r.getResponseCode() + (det ? " (" + String(det).slice(0, 160) + ")" : ""));
  }
  const j = JSON.parse(r.getContentText());
  if (j.refresh_token) p.setProperty("mendeleyRefresh", j.refresh_token);
  p.setProperty("mendeleyToken", JSON.stringify({token: j.access_token, exp: Date.now() + 1000 * (j.expires_in || 3600) - 120000}));
  return j.access_token;
}
function tokenMendeleyVivo_() {
  const p = PropertiesService.getUserProperties(), x = JSON.parse(p.getProperty("mendeleyToken") || "null");
  if (x && x.exp > Date.now()) return x.token;
  const rt = p.getProperty("mendeleyRefresh");
  if (!rt) throw new Error(t("m055"));
  return tokenMendeley_({grant_type: "refresh_token", refresh_token: rt, redirect_uri: MENDELEY_VUELTA});
}
async function mendeleyEnviar_() {
  const p = PropertiesService.getUserProperties();
  D.mendeley = {token: tokenMendeleyVivo_(), exp: Date.now() + 3e6, carpeta: p.getProperty("mendeleyCarpeta") || null};
  try { return await enviarMendeley(); }
  finally { if (D.mendeley && D.mendeley.carpeta) p.setProperty("mendeleyCarpeta", D.mendeley.carpeta); else p.deleteProperty("mendeleyCarpeta"); delete D.mendeley; }
}
async function mendeleyAhora(soloNuevas) {
  if (!cargarParaFuentes_()) return {total: 0, n: 0};
  if (soloNuevas) { const n = marcarPreviasMendeley(); guardar(); return {total: 0, n: 0, previas: n}; }
  D.mendeleyIniciado = true;
  try { const r = await mendeleyEnviar_(); guardar(); return r; }
  catch (e) { guardar(); return {total: 0, n: e.enviadas || 0, error: String(e.message || e)}; }
}
function mendeleyAutomatico(si) {
  const p = PropertiesService.getUserProperties();
  if (si) p.setProperty("mendeleyAuto", "1"); else p.deleteProperty("mendeleyAuto");
  return mendeleyInfo();
}
function mendeleyDesconectar() {
  const p = PropertiesService.getUserProperties();
  ["mendeleyRefresh", "mendeleyToken", "mendeleyAuto", "mendeleyCarpeta"].forEach(k => p.deleteProperty(k));
  return mendeleyInfo();
}

// ---------- Guardar un DOI desde la extensión del navegador (sin abrir PIH) ----------
const ESTADOS_EXT_ = ["Pendiente", "Para leer", "Leído"];
const normDoiExt_ = v => String(v || "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().toLowerCase();
const doiValidoExt_ = d => /^10\.\d{4,9}\/[^\s"<>|]{1,200}$/.test(d);
// Varios DOI separados por «|» (hasta 25). Devuelve la lista limpia y sin repetidos.
function listaDoisExt_(bruto) {
  const v = [], vistos = {};
  String(bruto || "").split("|").map(normDoiExt_).forEach(d => { if (doiValidoExt_(d) && !vistos[d]) { vistos[d] = 1; v.push(d); } });
  return v.slice(0, 25);
}
// ¿Cuáles de estos DOI están ya en tu PIH? Devuelve {ok, en: {doi: estado}}. Lo usa la extensión para poner el tick.
function consultarDesdeExtension_(doiBruto) {
  const dois = listaDoisExt_(doiBruto);
  try {
    const s = leerEstado_();
    if (!s.estado) return {ok: false, msg: "Abre tu PIH y termina la configuración."};
    const mapa = {};
    (s.estado.pubs || []).forEach(p => { const d = normDoiExt_(p.doi); if (d) mapa[d] = p.estado || "Pendiente"; });
    const en = {}; dois.forEach(d => { if (mapa[d] != null) en[d] = mapa[d]; });
    return {ok: true, en: en};
  } catch (e) { return {ok: false, msg: String(e.message || e)}; }
}
// Guarda uno o varios DOI (separados por «|») con el estado y el capítulo que elijas. Si ya estaban, no los duplica.
function guardarDesdeExtension_(doiBruto, estado, cap) {
  const dois = listaDoisExt_(doiBruto);
  if (!dois.length) return {ok: false, msg: "DOI no válido."};
  const est = ESTADOS_EXT_.indexOf(estado) >= 0 ? estado : "Para leer", capitulo = String(cap || "").trim().slice(0, 80);
  const lock = LockService.getUserLock();
  if (!lock.tryLock(20000)) return {ok: false, msg: "PIH está ocupado. Inténtalo de nuevo en unos segundos."};
  try {
    const s = leerEstado_();
    if (!s.estado || !s.estado.perfil) return {ok: false, msg: "Abre tu PIH y termina la configuración antes de guardar desde la extensión."};
    D = Object.assign(datosBase_(), s.estado); REV = s.rev; LANG = D.idioma && I18N[D.idioma] ? D.idioma : "es";
    const clave = D.claves && D.claves.openalex;
    const r = UrlFetchApp.fetch("https://api.openalex.org/works?filter=doi:" + dois.map(encodeURIComponent).join("|") + "&per_page=50&select=" + SEL_FICHA + (clave ? "&api_key=" + encodeURIComponent(clave) : ""), {muteHttpExceptions: true});
    if (r.getResponseCode() !== 200) return {ok: false, msg: "OpenAlex no responde ahora (HTTP " + r.getResponseCode() + ")."};
    const obras = JSON.parse(r.getContentText()).results || [];
    const porDoi = {}; obras.forEach(o => { porDoi[normDoiExt_(o.doi)] = o; });
    const nuevas = [], ya = [], faltan = [], enRad = enRadar();
    dois.forEach(d => { const o = porDoi[d]; if (!o) { faltan.push(d); return; } if (enRad(o)) { ya.push(o.title); return; }
      const p = pubDeObra(o, "Guardado desde la web", "Guardado desde la extensión", new Date().toISOString()); p.estado = est; if (capitulo) p.cap = capitulo; p.cambio = Date.now(); nuevas.push(p); });
    if (nuevas.length) escribir_(JSON.stringify(Object.assign(s.estado, {pubs: nuevas.concat(s.estado.pubs || [])})), s.rev + 1);
    const partes = [];
    if (nuevas.length === 1 && dois.length === 1) partes.push("Guardado en «" + est + "»: " + nuevas[0].titulo);
    else if (nuevas.length) partes.push("Guardados " + nuevas.length + " en «" + est + "»" + (capitulo ? " (capítulo " + capitulo + ")" : "") + ".");
    if (ya.length) partes.push(ya.length === 1 && dois.length === 1 ? "Ya estaba en tu PIH: " + ya[0] : ya.length + " ya estaban en tu PIH.");
    if (faltan.length) partes.push(faltan.length === 1 && dois.length === 1 ? "No he encontrado ese DOI en OpenAlex: " + faltan[0] : faltan.length + " no están en OpenAlex.");
    return {ok: nuevas.length > 0 || ya.length > 0, ya: !nuevas.length && ya.length > 0, nuevas: nuevas.length, msg: partes.join(" ")};
  } catch (e) { return {ok: false, msg: String(e.message || e)}; }
  finally { lock.releaseLock(); }
}


// Web of Science Starter API: Clarivate no admite llamadas desde el navegador (CORS), así que se hacen desde aquí, con la clave de cada persona.
function wosConsultar(clave, q) {
  clave = String(clave || "").trim(); q = String(q || "");
  if (!clave || clave.length > 200 || q.length > 4000) return {status: 400, cuerpo: ""};
  const r = UrlFetchApp.fetch("https://api.clarivate.com/apis/wos-starter/v1/documents?db=WOS&limit=50&q=" + encodeURIComponent(q), {headers: {"X-ApiKey": clave, "Accept": "application/json"}, muteHttpExceptions: true});
  return {status: r.getResponseCode(), cuerpo: r.getContentText().slice(0, 900000)};
}
