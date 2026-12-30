# PIH Academic tools

Herramientas para [PIH Academic](https://pihacademic.org). Licencia AGPL-3.0. / Companion tools for PIH Academic.

## Installation (Obsidian plugin)
In Obsidian: Settings › Community plugins › Browse › search “PIH Academic” › Install › Enable. Manual install: copy `manifest.json` and `main.js` from the latest release into `.obsidian/plugins/pih-academic-sync/`.

## Usage (Obsidian plugin)
1. In PIH Academic, turn on the automatic backup to a folder inside your vault (Keys and backup).
2. In the plugin settings, check the path of `PIH_Academic_copia_automatica.json` and choose which publications to sync.
3. Click the book icon or run “Sync with PIH”. One note per publication is created or updated; anything you write outside the PIH block is kept.

## Código de la app / App source
`app/` (la aplicación web y sus idiomas), `pwa/` y `extension/` (extensión de navegador). Se construye con / Build with `python3 app/build_split.py salida/`.

## Obsidian
Una nota por publicación, sincronizada con tu copia de PIH. / One note per publication, synced with your PIH backup (`manifest.json`, `main.js`).

1. En PIH, activa la copia automática en una carpeta dentro de tu bóveda.
2. Copia `manifest.json` y `main.js` en `.obsidian/plugins/pih-academic-sync/` y activa el complemento.

## Zotero
Clic derecho: añadir a PIH, ver citas, ver en PubPeer. / Right click: add to PIH, citing works, PubPeer (`zotero/`).

## LibreOffice Writer
Citas y bibliografía. / Citations and bibliography (`libreoffice/`).

## Google Colab
| Cuaderno | |
|---|---|
| Radar histórico profundo | [Abrir en Colab](https://colab.research.google.com/github/alexferrivas/pih-academic-tools/blob/main/colab/radar_historico.ipynb) |
| Mapa temático y red de citas | [Abrir en Colab](https://colab.research.google.com/github/alexferrivas/pih-academic-tools/blob/main/colab/mapas_y_redes.ipynb) |
| PDF a texto con OCR | [Abrir en Colab](https://colab.research.google.com/github/alexferrivas/pih-academic-tools/blob/main/colab/pdf_a_texto.ipynb) |
| Lugares, instituciones y personas | [Abrir en Colab](https://colab.research.google.com/github/alexferrivas/pih-academic-tools/blob/main/colab/entidades.ipynb) |
