const $ = id => document.getElementById(id), M = k => chrome.i18n.getMessage(k) || k;
let OPC = {}, FILAS = [], TAB = null;
$("opc").textContent = M("popupOpciones"); $("opc").onclick = e => { e.preventDefault(); chrome.runtime.openOptionsPage(); };
$("l-est").textContent = M("popupEstado"); $("l-cap").textContent = M("popupCap"); $("gu").textContent = M("popupGuardar"); $("todos").textContent = M("popupMarcarTodos"); $("bib").textContent = M("popupBiblioteca");
[...$("est").options].forEach((o, i) => o.textContent = M(["estParaLeer", "estLeido", "estPendiente"][i]));
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]);
const caja = (txt, cls) => { $("estado").innerHTML = txt ? '<div class="' + cls + '">' + esc(txt) + '</div>' : ""; };
function pintar(ya) {
  $("lista").innerHTML = FILAS.map((f, i) => '<label class="doi" style="font-weight:400;margin:0"><input type="checkbox" data-i="' + i + '"' + (f.marcado ? " checked" : "") + (ya && ya[f.doi] != null ? " disabled" : "") + '><span><span class="t">' + esc(f.titulo || f.doi) + '</span>' +
    (ya && ya[f.doi] != null ? ' <span class="ya">✓ ' + esc(M("popupYa")) + ' (' + esc(ya[f.doi]) + ')</span>' : '') + '<small>' + esc(f.doi) + '</small></span></label>').join("");
  $("lista").querySelectorAll("input").forEach(c => c.onchange = () => { FILAS[Number(c.dataset.i)].marcado = c.checked; });
}
async function iniciar() {
  OPC = await leerOpciones();
  const g = await chrome.storage.local.get({est: "Para leer", cap: ""}); $("est").value = g.est; $("cap").value = g.cap;
  [TAB] = await chrome.tabs.query({active: true, currentWindow: true});
  if (esOverleaf(TAB)) return iniciarOverleaf(TAB);
  $("nota").textContent = OPC.personal ? "" : M("popupNotaRapido");
  caja(M("popupBuscando"), "ok");
  let res = {principal: null, lista: []};
  if (esPDF(TAB)) { const d = await doiDePDF(TAB.url); if (d) res = {principal: d, lista: [{doi: d, titulo: TAB.title || ""}]}; }
  else { try { const [r] = await chrome.scripting.executeScript({target: {tabId: TAB.id}, func: buscarDOIs}); if (r && r.result) res = r.result; } catch(e) {} }
  if (!res.lista.length) { caja(M("sinDoi"), "aviso"); return; }
  FILAS = res.lista.map(x => ({doi: x.doi, titulo: x.titulo, marcado: x.doi === res.principal}));
  if (!FILAS.some(f => f.marcado)) FILAS[0].marcado = true;
  caja("", ""); $("form").hidden = false; pintar(null);
  $("bib").hidden = !OPC.biblioteca;
  if (OPC.personal) {
    const j = await consultarPIH(OPC.personal, FILAS.map(f => f.doi));
    if (!j || !j.ok) { caja(j && j.msg ? j.msg : M("avisoDireccion"), "aviso"); return; }
    FILAS.forEach(f => { if (j.en[f.doi] != null) f.marcado = false; }); pintar(j.en);
  }
}
$("todos").onclick = () => { const act = $("lista").querySelectorAll("input:not(:disabled)"), todos = [...act].every(c => c.checked); act.forEach(c => { c.checked = !todos; FILAS[Number(c.dataset.i)].marcado = !todos; }); };
$("bib").onclick = () => { const f = FILAS.find(x => x.marcado) || FILAS[0]; if (f) chrome.tabs.create({url: urlBiblioteca(OPC.biblioteca, f.doi, f.titulo)}); };
$("gu").onclick = async () => {
  const dois = FILAS.filter(f => f.marcado).map(f => f.doi); if (!dois.length) { $("msg").innerHTML = '<div class="aviso">' + esc(M("popupNinguno")) + '</div>'; return; }
  const est = $("est").value, cap = $("cap").value.trim(); chrome.storage.local.set({est, cap});
  $("gu").disabled = true; $("msg").innerHTML = '<div class="ok">…</div>';
  if (OPC.personal) {
    const j = await guardarPIH(OPC.personal, dois.slice(0, 25), est, cap);
    if (j && j.ok) { try { chrome.runtime.sendMessage({tipo: "guardados", dois, estado: est}); chrome.action.setBadgeBackgroundColor({tabId: TAB.id, color: "#0f766e"}); chrome.action.setBadgeText({tabId: TAB.id, text: "✓"}); } catch(e) {} }
    if (j && typeof j.msg === "string") { $("msg").innerHTML = '<div class="' + (j.ok ? "ok" : "aviso") + '">' + esc(j.msg) + '</div>'; $("gu").disabled = false; return; }
    $("msg").innerHTML = '<div class="aviso">' + esc(M("avisoDireccion")) + '</div>';
  }
  chrome.tabs.create({url: urlModoRapido(dois, est, cap), index: TAB.index + 1}); $("gu").disabled = false;
};
iniciar();
