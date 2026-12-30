const d = document.getElementById("d"), b = document.getElementById("b"), m = document.getElementById("m"), a = document.getElementById("a");
const PERM = {origins: ["<all_urls>"]};
chrome.storage.sync.get({destino: "", biblioteca: "", auto: false}).then(async r => { d.value = r.destino; b.value = r.biblioteca; a.checked = r.auto && await chrome.permissions.contains(PERM); });
// El permiso se pide al marcar la casilla (el navegador solo lo deja pedir justo cuando pulsas).
a.onchange = async () => {
  if (a.checked) {
    let ok = false; try { ok = await chrome.permissions.request(PERM); } catch(e) {}
    a.checked = ok; await chrome.storage.sync.set({auto: ok});
    m.textContent = ok ? (d.value.trim() ? "✓ Activado: verás ✓ en el botón en los artículos que ya tengas." : "Activado, pero necesitas poner la dirección de tu PIH personal (punto 1).") : "No se ha dado el permiso: la casilla queda desactivada.";
  } else { await chrome.storage.sync.set({auto: false}); try { await chrome.permissions.remove(PERM); } catch(e) {} m.textContent = "Desactivado: la extensión ya no lee las páginas por su cuenta."; }
};
document.getElementById("g").onclick = async () => {
  const v = d.value.trim(), bi = b.value.trim();
  if (v && !/^https:\/\/script\.google\.com\/(a\/[\w.-]+\/)?macros\/s\/[\w-]+\/exec$/.test(v)) { m.textContent = "Esa dirección no parece la de una web de Apps Script (debe acabar en /exec)."; return; }
  if (bi && !/^https?:\/\//.test(bi)) { m.textContent = "La dirección de la biblioteca debe empezar por https://"; return; }
  await chrome.storage.sync.set({destino: v, biblioteca: bi});
  if (!v) { m.textContent = "Guardado: se usará el modo rápido."; return; }
  m.textContent = "Guardado. Comprobando que tu PIH abre…";
  const j = await llamarPIH(v, "consultar=" + encodeURIComponent("10.1000/182"));
  m.textContent = j && j.ok ? "✓ Guardado y comprobado: tu PIH personal responde. Los artículos irán a él."
    : j && j.msg ? "Guardado, pero tu PIH dice: " + j.msg
    : "Guardado, pero no consigo abrir tu PIH con esa dirección. Comprueba que es la de «Implementar» (acaba en /exec), que has iniciado sesión en Google en este navegador y que has puesto la versión nueva del código (la 1.4 de la extensión necesita la versión actual de tu PIH).";
};
