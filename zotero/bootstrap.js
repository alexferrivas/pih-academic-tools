/* PIH Academic para Zotero. AGPL-3.0. Solo lee el DOI de lo seleccionado y abre una página. */
const IDS = ["pih-sep", "pih-menu"];

function textos() {
  return String(Zotero.locale || "").startsWith("es")
    ? { menu: "PIH Academic", add: "Añadir a mi PIH", pub: "Ver en PubPeer", cit: "Ver trabajos que lo citan", sin: "Lo seleccionado no tiene DOI." }
    : { menu: "PIH Academic", add: "Add to my PIH", pub: "Check on PubPeer", cit: "See citing works", sin: "The selection has no DOI." };
}

function dois(win) {
  return win.ZoteroPane.getSelectedItems()
    .filter(i => i.isRegularItem())
    .map(i => String(i.getField("DOI") || "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, ""))
    .filter(d => d.startsWith("10."));
}

async function accion(win, tipo) {
  const lista = dois(win);
  if (!lista.length) { Zotero.alert(win, "PIH Academic", textos().sin); return; }
  if (tipo === "add") {
    // PIH admite hasta 25 de una vez
    Zotero.launchURL("https://pihacademic.org/app/#" + lista.slice(0, 25).map(d => "add=" + encodeURIComponent(d)).join("&"));
  } else if (tipo === "pub") {
    Zotero.launchURL("https://pubpeer.com/search?q=" + encodeURIComponent(lista[0]));
  } else {
    try {
      const r = await Zotero.HTTP.request("GET", "https://api.openalex.org/works/doi:" + encodeURIComponent(lista[0]) + "?select=id", { responseType: "json" });
      const id = r.response.id.split("/").pop();
      Zotero.launchURL("https://openalex.org/works?filter=cites:" + id);
    } catch (e) {
      Zotero.launchURL("https://openalex.org/works?search=" + encodeURIComponent(lista[0]));
    }
  }
}

function poner(win) {
  const doc = win.document, popup = doc.getElementById("zotero-itemmenu");
  if (!popup || doc.getElementById("pih-menu")) return;
  const t = textos();
  const sep = doc.createXULElement("menuseparator"); sep.id = "pih-sep";
  const menu = doc.createXULElement("menu"); menu.id = "pih-menu"; menu.setAttribute("label", t.menu);
  const sub = doc.createXULElement("menupopup");
  for (const tipo of ["add", "cit", "pub"]) {
    const m = doc.createXULElement("menuitem"); m.setAttribute("label", t[tipo]);
    m.addEventListener("command", () => accion(win, tipo));
    sub.appendChild(m);
  }
  menu.appendChild(sub); popup.appendChild(sep); popup.appendChild(menu);
}

function quitar(win) { for (const id of IDS) win.document.getElementById(id)?.remove(); }

function install() {}
function uninstall() {}
function startup() { Zotero.getMainWindows().forEach(poner); }
function shutdown() { Zotero.getMainWindows().forEach(quitar); }
function onMainWindowLoad({ window }) { poner(window); }
function onMainWindowUnload({ window }) { quitar(window); }
