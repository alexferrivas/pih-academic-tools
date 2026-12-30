// PIH Academic · Guardar en PIH: al pulsar el botón, busca el DOI de la página abierta y abre PIH con #add=DOI.
const APP = "https://pihacademic.org/app/";
// Destino: tu PIH personal (la dirección de tu web de Apps Script) si la has puesto en Opciones; si no, el modo rápido.
function toastEnPagina(msg, ok) {
  const d = document.createElement("div"); d.setAttribute("role", "status");
  d.style.cssText = "position:fixed;top:16px;right:16px;z-index:2147483647;max-width:380px;padding:14px 18px;border-radius:12px;color:#fff;font:600 15px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);background:" + (ok ? "#0f766e" : "#92400e");
  d.textContent = "PIH Academic: " + msg; document.body.appendChild(d); setTimeout(() => d.remove(), 8000);
}
async function avisar(tab, msg, ok) {
  try { await chrome.scripting.executeScript({target: {tabId: tab.id}, func: toastEnPagina, args: [msg, ok]}); }
  catch(e) { chrome.action.setBadgeText({tabId: tab.id, text: ok ? "✓" : "!"}); chrome.action.setTitle({tabId: tab.id, title: msg}); }
}
// Si tu PIH personal está configurado, guarda directamente (sin abrir PIH) y avisa en la misma página. Si algo falla, abre PIH como antes.
async function guardarDOI(doi, tab) {
  let dest = APP;
  try { const r = await chrome.storage.sync.get({destino: APP}); if (/^https:\/\/script\.google\.com\//.test(r.destino || "")) dest = r.destino; } catch(e) {}
  if (dest !== APP) {
    try {
      const r = await fetch(dest.split("#")[0].split("?")[0] + "?guardar=" + encodeURIComponent(doi), {credentials: "include"});
      const j = await r.json();
      if (j && typeof j.msg === "string") { await avisar(tab, j.msg, !!j.ok); return; }
    } catch(e) {}
  }
  chrome.tabs.create({url: await urlGuardar(doi), index: tab.index + 1});
}
async function urlGuardar(doi) {
  let dest = APP;
  try { const r = await chrome.storage.sync.get({destino: APP}); if (/^https:\/\/script\.google\.com\//.test(r.destino || "")) dest = r.destino; } catch(e) {}
  if (dest === APP) return APP + "#add=" + encodeURIComponent(doi);
  return dest.split("#")[0].split("?")[0] + "?add=" + encodeURIComponent(doi);
}
function buscarDOI(){
  var d = document, re = /10\.\d{4,9}\/[^\s"<>?#&]+/;
  var m = d.querySelector('meta[name="citation_doi"],meta[name="prism.doi"],meta[name="dc.identifier"],meta[name="DC.identifier"],meta[name="DC.Identifier"],meta[property="citation_doi"]');
  var l = d.querySelector('a[href*="doi.org/10."]'), s = [m && m.content, location.href, l && l.href, (d.body && d.body.innerText || "").slice(0, 20000)];
  for (var i = 0; i < s.length; i++) { if (!s[i]) continue; var r; try { r = decodeURIComponent(s[i]).match(re); } catch(e) { r = s[i].match(re); } if (r) return r[0].replace(/[.,;)\]]+$/, ""); }
  return null;
}
async function guardarDesde(tab) {
  let doi = null;
  try { const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, func: buscarDOI}); doi = r && r.result; } catch(e) {}
  if (doi) { await guardarDOI(doi, tab); return; }
  const aviso = chrome.i18n.getMessage("sinDoi");
  try { await chrome.scripting.executeScript({target: {tabId: tab.id}, func: (t) => alert(t), args: [aviso]}); }
  catch(e) { chrome.action.setBadgeText({tabId: tab.id, text: "?"}); chrome.action.setTitle({tabId: tab.id, title: aviso}); }
}
chrome.action.onClicked.addListener(guardarDesde);

// Menú del botón derecho: sobre un enlace, sobre un texto seleccionado o sobre la página.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => { chrome.contextMenus.create({id: "pih", title: chrome.i18n.getMessage("boton"), contexts: ["link", "selection", "page"]}); });
});
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "pih") return;
  const re = /10\.\d{4,9}\/[^\s"<>?#&]+/;
  const fuente = [info.linkUrl, info.selectionText].filter(Boolean);
  for (const f of fuente) { let m; try { m = decodeURIComponent(f).match(re); } catch(e) { m = f.match(re); } if (m) { await guardarDOI(m[0].replace(/[.,;)\]]+$/, ""), tab); return; } }
  if (tab) guardarDesde(tab);
});
