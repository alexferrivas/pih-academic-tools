/* PIH Academic para Obsidian: una nota por publicación, sincronizada con la copia de PIH (.json) que guardas en tu bóveda.
   Sin servidor y sin internet: lee el archivo de copia de PIH y escribe notas en tu bóveda. Lo que escribes fuera del bloque de PIH no se toca. */
const { Plugin, PluginSettingTab, Setting, Notice, normalizePath, TFile, moment } = require("obsidian");

const TX = {
  es: { sync: "Sincronizar con PIH", noArchivo: "PIH: no encuentro la copia en «{0}». Revisa los ajustes del plugin.", malArchivo: "PIH: «{0}» no es una copia de PIH Academic.",
    hecho: "PIH: {0} notas nuevas, {1} actualizadas, {2} sin cambios.", ajTit: "PIH Academic", ajArchivo: "Copia de PIH (.json) dentro de la bóveda",
    ajArchivoD: "Lo más cómodo: en PIH, Claves y copia › «Copia automática en una carpeta de tu ordenador», elige una carpeta de esta bóveda y pon aquí la ruta de PIH_Academic_copia_automatica.json. También vale una copia descargada a mano.",
    ajCarpeta: "Carpeta de las notas", ajCarpetaD: "Donde se crean las notas, una por publicación (la misma que usa el ZIP de Exportar › Obsidian).",
    ajQue: "Qué publicaciones", q1: "Las marcadas «Para leer» o «Leído»", q2: "Relevancia 4 o 5", q3: "Todas menos las descartadas", ajAuto: "Sincronizar sola", ajAutoD: "Cada vez que cambia la copia de PIH (y cada 10 minutos).",
    autores: "Autores", publicado: "Publicado en", enlace: "Enlace", rel: "Relevancia", estado: "Estado", cap: "Capítulo", codigos: "Códigos", resumen: "Resumen (IA)", porque: "Por qué es relevante (IA)",
    misPIH: "Mis notas en PIH", citas: "Citas textuales", pag: "p.", misObs: "Mis notas en Obsidian", inicio: "PIH-INICIO: esta parte la actualiza PIH Academic. Escribe fuera de ella.", fin: "PIH-FIN" },
  en: { sync: "Sync with PIH", noArchivo: "PIH: I cannot find the backup at “{0}”. Check the plugin settings.", malArchivo: "PIH: “{0}” is not a PIH Academic backup.",
    hecho: "PIH: {0} new notes, {1} updated, {2} unchanged.", ajTit: "PIH Academic", ajArchivo: "PIH backup (.json) inside the vault",
    ajArchivoD: "Easiest: in PIH, Keys and backup › “Automatic backup to a folder on your computer”, choose a folder in this vault and enter the path of PIH_Academic_copia_automatica.json here. A manually downloaded backup also works.",
    ajCarpeta: "Notes folder", ajCarpetaD: "Where notes are created, one per publication (the same one used by the Export › Obsidian ZIP).",
    ajQue: "Which publications", q1: "Marked “To read” or “Read”", q2: "Relevance 4 or 5", q3: "All except discarded", ajAuto: "Sync automatically", ajAutoD: "Whenever the PIH backup changes (and every 10 minutes).",
    autores: "Authors", publicado: "Published in", enlace: "Link", rel: "Relevance", estado: "Status", cap: "Chapter", codigos: "Codes", resumen: "Summary (AI)", porque: "Why it is relevant (AI)",
    misPIH: "My notes in PIH", citas: "Quotes", pag: "p.", misObs: "My notes in Obsidian", inicio: "PIH-START: PIH Academic updates this part. Write outside it.", fin: "PIH-END" }
};
const L = () => (String((moment && moment.locale && moment.locale()) || "es").startsWith("es") ? TX.es : TX.en);
const f = (s, ...a) => String(s).replace(/\{(\d+)\}/g, (m, i) => a[i] ?? "");
const DEF = { archivo: "PIH/PIH_Academic_copia_automatica.json", carpeta: "PIH Academic/Publicaciones", que: "leer", auto: true };
const nombreNota = (t, us) => { const b = String(t || "Sin título").replace(/[\\\/:*?"<>|#^\[\]\n\r\t]+/g, " ").replace(/\s+/g, " ").trim().substring(0, 90).trim() || "Sin título"; let n = b, i = 2; while (us[n.toLowerCase()]) n = b + " (" + (i++) + ")"; us[n.toLowerCase()] = 1; return n; };
const etiqueta = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

module.exports = class PIHAcademic extends Plugin {
  async onload() {
    this.ajustes = Object.assign({}, DEF, await this.loadData());
    this.addCommand({ id: "sincronizar", name: L().sync, callback: () => this.sincronizar(true) });
    this.addRibbonIcon("book-open", L().sync, () => this.sincronizar(true));
    this.addSettingTab(new Ajustes(this.app, this));
    this.ultimoMtime = 0;
    this.registerEvent(this.app.vault.on("modify", fi => { if (this.ajustes.auto && fi.path === normalizePath(this.ajustes.archivo)) this.programar(); }));
    this.registerInterval(window.setInterval(() => { if (this.ajustes.auto) this.sincronizar(false); }, 10 * 60 * 1000));
    this.app.workspace.onLayoutReady(() => { if (this.ajustes.auto) this.sincronizar(false); });
  }
  programar() { window.clearTimeout(this.t); this.t = window.setTimeout(() => this.sincronizar(false), 3000); }
  async guardarAjustes() { await this.saveData(this.ajustes); }

  async sincronizar(manual) {
    if (this.ocupado) return; this.ocupado = true;
    const T = L(), ruta = normalizePath(this.ajustes.archivo), ad = this.app.vault.adapter;
    try {
      if (!(await ad.exists(ruta))) { if (manual) new Notice(f(T.noArchivo, ruta)); return; }
      const st = await ad.stat(ruta); if (!manual && st && st.mtime === this.ultimoMtime) return; this.ultimoMtime = st ? st.mtime : 0;
      let D; try { D = JSON.parse(await ad.read(ruta)); } catch (e) { D = null; }
      if (!D || !Array.isArray(D.pubs)) { if (manual) new Notice(f(T.malArchivo, ruta)); return; }
      const q = this.ajustes.que;
      const l = D.pubs.filter(p => p && p.titulo && p.estado !== "Descartado").filter(p => q === "todo" ? true : q === "4" ? (p.clasificada && p.relevancia >= 4) : (p.estado === "Para leer" || p.estado === "Leído"));
      const carpeta = normalizePath(this.ajustes.carpeta); await this.asegurarCarpeta(carpeta);
      // Notas ya creadas por este plugin: se reconocen por pih_id aunque las hayas renombrado o movido.
      const porId = {}; this.app.vault.getMarkdownFiles().forEach(fi => { const fm = (this.app.metadataCache.getFileCache(fi) || {}).frontmatter; if (fm && fm.pih_id) porId[fm.pih_id] = fi; });
      const us = {}; this.app.vault.getMarkdownFiles().filter(fi => fi.parent && fi.parent.path === carpeta && !Object.values(porId).includes(fi)).forEach(fi => {});
      let nuevas = 0, cambiadas = 0, iguales = 0;
      for (const p of l) {
        const bloque = this.bloque(p, T);
        let fi = porId[p.id];
        if (!fi) { const n = nombreNota(p.titulo, us), r = normalizePath(carpeta + "/" + n + ".md"), ex = this.app.vault.getAbstractFileByPath(r); fi = ex instanceof TFile ? ex : null;
          if (!fi) { fi = await this.app.vault.create(r, bloque + "\n\n## " + T.misObs + "\n\n"); nuevas++; await this.frontmatter(fi, p); continue; } }
        const viejo = await this.app.vault.read(fi), ini = viejo.indexOf("%% " + T.inicio.split(":")[0]), finI = viejo.indexOf("%% " + T.fin + " %%");
        let nuevo;
        if (ini >= 0 && finI > ini) nuevo = viejo.slice(0, ini) + bloque + viejo.slice(finI + ("%% " + T.fin + " %%").length);
        else { const cuerpo = viejo.replace(/^---\n[\s\S]*?\n---\n?/, ""); nuevo = bloque + "\n\n" + cuerpo.trim() + "\n"; }   // nota del ZIP: se conserva todo lo que había, debajo
        if (nuevo !== viejo) { await this.app.vault.modify(fi, nuevo); cambiadas++; } else iguales++;
        await this.frontmatter(fi, p);
      }
      if (manual || nuevas || cambiadas) new Notice(f(T.hecho, nuevas, cambiadas, iguales));
    } catch (e) { new Notice("PIH: " + (e && e.message || e)); }
    finally { this.ocupado = false; }
  }
  async asegurarCarpeta(c) { const partes = c.split("/"); let r = ""; for (const x of partes) { r = r ? r + "/" + x : x; if (!this.app.vault.getAbstractFileByPath(r)) { try { await this.app.vault.createFolder(r); } catch (e) {} } } }
  async frontmatter(fi, p) {
    const au = String(p.autores || "").split(";").map(a => a.trim()).filter(Boolean);
    await this.app.fileManager.processFrontMatter(fi, fm => {
      Object.assign(fm, { titulo: p.titulo, autores: au, "año": p.ano || "", revista: p.revista || "", doi: p.doi || "", enlace: p.url || "", relevancia: p.relevancia ?? "", estado: p.estado || "", capitulo: p.cap || "", pih_id: p.id });
      const tags = new Set([].concat(fm.tags || []).filter(t => !/^(relevancia-|c-)/.test(String(t))));
      tags.add("pih"); if (p.relevancia != null) tags.add("relevancia-" + p.relevancia); (p.codigos || []).forEach(c => tags.add("c-" + etiqueta(c)));
      fm.tags = [...tags];
    });
  }
  bloque(p, T) {
    const au = String(p.autores || "").split(";").map(a => a.trim()).filter(Boolean), s = [];
    s.push("%% " + T.inicio + " %%", "# " + p.titulo, "");
    if (au.length) s.push("**" + T.autores + ":** " + au.join("; "));
    if (p.revista || p.ano) s.push("**" + T.publicado + ":** " + [p.revista, p.ano].filter(Boolean).join(", "));
    if (p.url) s.push("**" + T.enlace + ":** " + p.url);
    s.push([p.relevancia != null ? "**" + T.rel + ":** " + p.relevancia + "/5" : "", p.estado ? "**" + T.estado + ":** " + p.estado : "", p.cap ? "**" + T.cap + ":** " + p.cap : ""].filter(Boolean).join(" · "));
    if ((p.codigos || []).length) s.push("**" + T.codigos + ":** " + p.codigos.map(c => "#c-" + etiqueta(c)).join(" "));
    if (p.resumen) s.push("", "## " + T.resumen, p.resumen);
    if (p.justificacion) s.push("", "## " + T.porque, p.justificacion);
    if (p.abstract) s.push("", "## Abstract", p.abstract);
    if (p.nota) s.push("", "## " + T.misPIH, p.nota);
    if ((p.frag || []).length) { s.push("", "## " + T.citas); p.frag.forEach(q => { s.push("> " + String(q.texto || "").replace(/\n+/g, " ") + (q.pag ? " (" + T.pag + " " + q.pag + ")" : "") + ((q.codigos || []).length ? " " + q.codigos.map(c => "#c-" + etiqueta(c)).join(" ") : ""), ""); }); }
    s.push("%% " + T.fin + " %%");
    return s.join("\n");
  }
};

class Ajustes extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const T = L(), c = this.containerEl, a = this.plugin.ajustes; c.empty(); c.createEl("h2", { text: T.ajTit });
    new Setting(c).setName(T.ajArchivo).setDesc(T.ajArchivoD).addText(x => x.setValue(a.archivo).onChange(async v => { a.archivo = v.trim(); await this.plugin.guardarAjustes(); }));
    new Setting(c).setName(T.ajCarpeta).setDesc(T.ajCarpetaD).addText(x => x.setValue(a.carpeta).onChange(async v => { a.carpeta = v.trim() || DEF.carpeta; await this.plugin.guardarAjustes(); }));
    new Setting(c).setName(T.ajQue).addDropdown(x => x.addOption("leer", T.q1).addOption("4", T.q2).addOption("todo", T.q3).setValue(a.que).onChange(async v => { a.que = v; await this.plugin.guardarAjustes(); }));
    new Setting(c).setName(T.ajAuto).setDesc(T.ajAutoD).addToggle(x => x.setValue(a.auto).onChange(async v => { a.auto = v; await this.plugin.guardarAjustes(); }));
    new Setting(c).addButton(x => x.setButtonText(T.sync).setCta().onClick(() => this.plugin.sincronizar(true)));
  }
}
