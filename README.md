# BlaBla — Editor Documenti

Editor di documenti **offline-first**, in **HTML/CSS/JavaScript vanilla** (nessun
framework, nessun build step). Interfaccia in **italiano e inglese** stile suite per ufficio:
ribbon con icone vettoriali, pagine A4 multi-pagina con reflow automatico, salvataggio automatico,
"Salva come" in **.blab** (formato nativo) o **PDF con testo vero**, import da DOCX/DOC/RTF/PDF/TXT,
**OCR** di PDF scansionati con correzione assistita.

![BlaBla in azione](docs/demo.gif)

| | |
|---|---|
| ![Relazione con sommario](docs/03-relazione.png) | ![Interfaccia in inglese](docs/04-english.png) |
| ![Galleria modelli](docs/02-modelli.png) | ![PDF con originale accanto](docs/05-confronto-pdf.png) |

## Download (Windows)
Scarica da [Releases](https://github.com/Huawetto/BlaBla/releases) **`BlaBla-<versione>-portable.zip`**: si scompatta
dove vuoi e si avvia `BlaBla.exe`, senza installazione né permessi di amministratore. Per aggiornare basta sostituire
la cartella: documenti e font stanno in `%LOCALAPPDATA%\BlaBla` e restano. `SHA256SUMS.txt` contiene l'impronta per
verificare il file. Windows SmartScreen può mostrare «Editore sconosciuto» finché gli eseguibili non sono firmati:
vedi [docs/SIGNING.md](docs/SIGNING.md). L'app controlla una volta al giorno se c'è una versione nuova (solo un
avviso, niente si scarica da solo; si spegne da **Aggiornamenti**).

## Avvio dal browser
Fai **doppio clic su `blabla.html`**. Si apre nel browser e funziona anche
offline (`file://`). Nessuna installazione.

In alternativa, vedi **[App desktop](#app-desktop-blablaexe)** sotto per un
vero eseguibile `.exe` con finestra propria, senza aprire il browser.

## Struttura del progetto
```
blabla.html               File principale (apri questo). Contiene tutto:
                           markup, CSS e JavaScript in un unico file, così
                           funziona con un doppio clic senza server (i moduli
                           ES e le richieste fetch verso file:// sono bloccati
                           dal browser; uno script unico non ha questo limite).
fonts/
  fonts.js                 Elenco dei font locali (rigenerato da tools/update-fonts.*)
                            usato per il caricamento automatico all'avvio.
  *.ttf / *.otf / *.woff*  I tuoi font: aggiungili qui e rilancia lo script update-fonts.
tools/
  update-fonts.ps1/.bat    Rigenera fonts/fonts.js scansionando la cartella fonts/.
  fetch-new-fonts.py       Scarica in blocco altre famiglie da Google Fonts (licenza
                           OFL), saltando quelle già presenti.
  launcher.py              Punto d'ingresso dell'app desktop (vedi sotto).
  build_exe.py/.bat        Crea il programma e lo zip portatile (vedi sotto).
  make_screenshots.py      Rigenera gli screenshot e la GIF in docs/.
modules/                   Funzioni aggiunte sopra l'API pubblica `window.BB`: intestazioni/piè di pagina,
                           sommario e note, cronologia versioni, stili e modelli, lingua, immagini,
                           bottoni, presentazione, Impagina foto, Riordina pagine, revisione PDF,
                           aggiornamenti, interfaccia inglese.
docs/                      Screenshot, GIF e guida alla firma digitale.
engine/pdfengine.js        Motore di analisi layout dei PDF (tabelle, colonne, figure, OCR).
vendor/                    Librerie di terze parti, TUTTE locali (nessun CDN; vedi vendor/README.txt
                           e THIRD_PARTY_NOTICES.md).
assets/                    Icona dell'app (icon.svg/png/ico, usata anche dall'exe).
tests/e2e/               Test automatici (Playwright + Edge): vedi sotto.
LICENSE, CHANGELOG.md, THIRD_PARTY_NOTICES.md
```

## Sviluppo, test e rilascio
```
pip install -r requirements-dev.txt        (solo per i test)
python -m http.server 8743                 (in un terminale, nella cartella del progetto)
python tests/e2e/audit.py                  (feature principali)
python tests/e2e/audit3.py                 (conferme, annulla/ripeti, esportazione con tema scuro)
python tests/e2e/tables.py                 (righe di tabella mai oltre il bordo pagina)
python tests/e2e/xss.py                    (file ostili)
python tests/e2e/crosspage.py              (selezione col mouse e Ctrl+A tra più pagine)
python tests/e2e/notes.py                  (sommario e note a piè di pagina)
python tests/e2e/versions.py               (cronologia versioni)
python tests/e2e/features2.py              (intestazioni, stili, modelli, correttore)
python tests/e2e/images.py                 (disposizione, didascalie, ritaglio)
python tests/e2e/pdf_review.py             (confronto PDF, parole dubbie dell'OCR, più PDF insieme)
python tests/e2e/i18n.py                   (interfaccia inglese senza testi italiani residui)
python tests/e2e/update.py                 (controllo aggiornamenti, con GitHub simulato)
python tests/e2e/overlays.py               (barre e maniglie dell'immagine dentro l'area di scrittura)
python tests/e2e/reorder.py                (Riordina pagine: sposta, unisci, duplica, elimina)
python tests/e2e/fontlabel.py             (menu font: il font scelto resta cambiando stile)
python tests/e2e/floating.py              (immagini libere: sposta, ruota, un solo asse, tra le pagine; margini)
python tests/e2e/buttons.py               (componente Bottone: forme, colori, testo, pagina di destinazione)
python tests/e2e/present.py               (presentazione: Spazio, Maiusc/Tab, Esc/Canc, clic sui bottoni)
python tests/e2e/toggle.py                (bottoni a 2 stati: elementi, testi ripuliti, stato, transizioni)
python tests/e2e/hf.py                    (intestazione/piè/numeri: interruttore per tutte le pagine)
python tests/e2e/pdfimage.py                (immagine di un PDF: il testo sotto non sale)
python tests/e2e/pagebg.py                  (sfondo pagina: colore/sfumatura, intensità, salvataggio, annulla; selezione foto vicino al testo)
python tests/e2e/maps.py                    (Mappe Semplici: blocchi, simboli, collegamenti, pannello, salvataggio, presentazione)
python tests/e2e/pdfgrad.py                 (PDF con sfondo sfumato: sfondo pagina, figure senza riquadro, OCR su fondo colorato)
python tests/e2e/pdfbtn.py                  (PDF senza bottoni: opzione in «Salva come» e stato di stampa)
python tests/e2e/roundtrip.py               (apri PDF, salva .blab, «Nuovo», riapri: documento identico)
python tests/e2e/slides.py                  (PDF di diapositive 16:9: blocchi alle coordinate originali, sfondo, nulla fuori foglio)
python tests/e2e/scroll.py                  (niente scorrimento a vuoto sotto l'ultima pagina, a ogni zoom)
python tests/e2e/photos.py                 (Impagina foto: selezione, disposizioni, creazione delle pagine)
python tests/e2e/score.py                  (spartiti: sistemi musicali come immagini, testo fuori dai sistemi)
python tests/e2e/perf.py                   (tempi e memoria con CPU rallentata: documento di 56 pagine)

pip install -r requirements-build.txt      (solo per creare l'exe)
python tools/build_exe.py                  -> dist/BlaBla/ (programma), BlaBla-<ver>-portable.zip,
                                              SHA256SUMS.txt
python tools/make_screenshots.py           (rigenera docs/*.png e docs/demo.gif)
```
**Pubblicare su GitHub:** il repository contiene il sorgente (circa 60 MB tra `vendor/` e `fonts/`); gli
eseguibili (`dist/`) NON vanno nel repository ma come file allegati di una **Release**. Pubblicando un tag
`vX.Y.Z` il workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) costruisce e allega
lo zip portatile e le impronte.
La versione dell'app sta in un solo posto: [`modules/version.js`](modules/version.js).

## Licenza
MIT (vedi `LICENSE`). Componenti e font di terze parti: `THIRD_PARTY_NOTICES.md`.

## App desktop (BlaBla.exe)
BlaBla può anche essere impacchettato in un eseguibile standalone che si apre
in una **vera finestra desktop nativa** — niente barra degli indirizzi, niente
schede, nessuna interfaccia da browser — e che **non richiede Python, altre
installazioni né connessione a internet** sul PC di destinazione.

**Per creare i pacchetti** (serve Python e internet solo per questo passaggio,
una tantum): doppio clic su [`tools/build_exe.bat`](tools/build_exe.bat), oppure
```
python tools/build_exe.py               (bundla anche i modelli OCR offline, più lento)
python tools/build_exe.py --skip-ocr-data  (più veloce; l'OCR scarica i modelli alla prima esecuzione)
```
Il programma è una **cartella** (`dist/BlaBla/`), non un unico file: parte in 2-3 secondi perché non deve
scompattare ogni volta qualche centinaio di MB come faceva il vecchio `BlaBla.exe` "tutto in uno". Funziona anche
senza internet.

**Come funziona:** `tools/launcher.py` (compilato nell'exe da PyInstaller) apre
la pagina `blabla.html` dentro una finestra [pywebview](https://pywebview.flowrl.com/)
appoggiata al motore WebView2 già incluso in Windows 10/11 — un vero programma
desktop, non una scheda di Edge/Chrome. Dietro le quinte gira comunque un
piccolo server web locale (raggiungibile solo da 127.0.0.1, mai da altri PC in
rete), necessario perché alcune funzioni (anteprima PDF, librerie in `vendor/`,
modelli lingua dell'OCR) richiedono una vera origine `http://` per funzionare
in modo affidabile. Se il PC non ha il runtime WebView2 (raro, solo su Windows
molto datati), l'app ricade automaticamente sul browser predefinito.

**Esportazione PDF:** nell'app desktop il PDF lo crea il motore di stampa di WebView2 (lo stesso di Edge), quindi ha
testo vero, selezionabile e ricercabile, caratteri incorporati e pesa poco. Nel browser resta la scelta tra la
finestra di stampa («Salva come PDF») e un PDF-immagine.

Il documento viene salvato automaticamente su un file nella cartella stabile
dell'app (`%LOCALAPPDATA%\BlaBla`), scritto direttamente da Python — non nel
localStorage del browser, che nei test si è rivelato inaffidabile nel
persistere su disco alla chiusura della finestra.

## Font: caricamento automatico
Tutti i font (`.ttf .otf .woff .woff2 .ttc`) presenti nella cartella `fonts/`
vengono caricati **automaticamente all'avvio**, con qualsiasi estensione valida,
senza alcuna azione dell'utente — anche aprendo `blabla.html` con un doppio clic
(`file://`), dove il browser normalmente non permette di leggere il contenuto di
una cartella.

Il trucco: `fonts/fonts.js` è un piccolo script che elenca i nomi dei file (non il
loro contenuto) ed è incluso con un normale `<script src="fonts/fonts.js">`,
cosa che funziona anche su `file://` (a differenza di `fetch()`/XHR verso una
cartella, che i browser bloccano per sicurezza).

**Se aggiungi o rimuovi font dalla cartella `fonts/`**, rigenera l'elenco con un
doppio clic su [`tools/update-fonts.bat`](tools/update-fonts.bat) (Windows), poi
ricarica `blabla.html`. Il pannello del menu font si estende automaticamente
fino in fondo alla finestra (non resta più compresso sotto la barra in alto),
per scorrere comodamente l'intero elenco. Ogni voce mostra il nome sempre in un
font leggibile dell'interfaccia più una piccola anteprima "Ag" nel font reale.

La cartella include oltre 370 font di testo pronti all'uso, tra cui un
centinaio di famiglie Google Fonts (licenza OFL, liberamente ridistribuibili)
aggiunte con [`tools/fetch-new-fonts.py`](tools/fetch-new-fonts.py) —
rilancialo (serve internet) per scaricarne altre, modificando l'elenco
`FAMILIES` in cima al file. I font simbolo/icone (Wingdings, Segoe MDL2,
Fluent Icons e simili, che non contengono lettere vere e proprie) non sono
inclusi, per evitare di offrire font che produrrebbero testo incomprensibile.

## Pagine: formato reale e reflow automatico
Ogni pagina ha l'altezza **fissa** del formato scelto (A4/Letter/A5/A3, verticale
od orizzontale) — un foglio digitale corrisponde sempre a un foglio fisico
reale, indipendentemente da quanto testo o quante immagini contiene.

Quando il contenuto supera lo spazio della pagina, l'ultimo blocco (paragrafo,
immagine — mai testo tagliato a metà) passa **automaticamente** alla
pagina successiva, creandola se serve; cancellando testo e liberando spazio, il
contenuto risale dalla pagina dopo, e le pagine rimaste vuote vengono rimosse.
Il blocco su cui si sta scrivendo in quel momento non viene mai spostato, per
non far "saltare" la scrittura da sotto le dita. Risultato: si scrive su più
pagine come in un elaboratore testi vero, il documento resta sempre impaginato
correttamente, ed è già pronto per la stampa (ogni pagina video corrisponde a
un foglio stampato).

## Novità della 1.1
- **Intestazioni, piè di pagina e numeri di pagina** (con segnaposto Pagina / Totale / Titolo / Data), attivabili e
  disattivabili per tutte le pagine senza perdere i testi.
- **Sommario automatico** dai titoli e **note a piè di pagina**.
- **Selezione col mouse attraverso più pagine**, anche con Maiusc+clic.
- **Stili di paragrafo personalizzati** e **modelli di documento** (lettera, relazione, CV, verbale, avviso).
- **Immagini**: disposizione del testo (a fianco, sopra/sotto, libera), testo alternativo, didascalie numerate, ritaglio.
- **Cronologia versioni** (automatica ogni 10 minuti e prima di operazioni rischiose) con ripristino.
- **Correttore ortografico** attivabile e disattivabile.
- **PDF**: pannello con la pagina originale accanto al testo, parole dubbie dell'OCR evidenziate (F8 per scorrerle),
  apertura di più PDF insieme.
- **Riordina pagine** (1.3): sposta le pagine o incolla il contenuto di una pagina dentro un'altra (spostandolo o copiandolo).
- **Impagina foto** (1.3): organizza le foto in pagine (1, 2, 3, 4 per pagina o righe×colonne a scelta), con anteprima, e le salva in PDF.
- **Spartiti** (1.2): i PDF di musica diventano immagini nitide dei sistemi musicali, con titolo e note come testo.
- **Interfaccia in inglese** (pulsante IT/EN nella barra in alto).
- **Controllo aggiornamenti** e avvio rapido (programma a cartella).

## Funzionalità principali
- **Seleziona tutto (Ctrl+A)** vale per l'INTERO documento: Ctrl+C/Ctrl+X copiano/tagliano tutte le pagine,
  Canc/scrittura/Ctrl+V sostituiscono, la formattazione si applica a ogni pagina. **Interruzione di pagina**
  (Inserisci, o Ctrl+Invio) divide il testo al cursore su una pagina nuova subito dopo; Backspace all'inizio
  della pagina la rimuove.
- Documento multi-pagina con **reflow automatico** del testo tra le pagine (vedi sopra).
- **Conferme chiare invece degli alert del browser**: eliminare o svuotare una
  pagina con del contenuto (anche solo poche lettere) chiede sempre conferma con
  un pannello dedicato — bottone verde "Sì" per procedere, rosso "No" per annullare.
- **Navigatore con miniature aggiornate in tempo reale** mentre si scrive, con un
  breve ritardo per non ricalcolare ad ogni carattere (aggiorna solo la pagina
  attiva, non l'intero elenco).
- Formattazione completa: grassetto/corsivo/sottolineato, colori, evidenziazione,
  dimensione font esatta (pt/px), interlinea, spaziatura, stili rapidi, liste,
  allineamenti, blocchi (titoli, citazione, codice).
- **Immagini**: ridimensionabili con il cursore (4 maniglie d'angolo che
  mantengono le proporzioni, 4 sui bordi per un solo asse alla volta) e
  spostabili liberamente per tutta la pagina (floating). Tabelle e
  inserimento link non sono più funzionalità dell'editor.
- **Font locali illimitati**, rilevati automaticamente da `fonts/` con qualsiasi
  estensione valida (vedi sopra). Il pacchetto include solo font con licenza libera
  (vedi THIRD_PARTY_NOTICES.md); aggiungi qui i tuoi, ma non distribuire font proprietari.
- **Trova & Sostituisci** con evidenziazione e navigazione risultati.
- **Zoom**, **navigatore** con miniature reali, **tema chiaro/scuro/automatico**.
- **Salvataggio automatico** locale (localStorage) con indicatore di stato.
- **"Salva come…"** con pannello dedicato: nome file (2-140 caratteri, validato) e
  scelta del formato tra **.blab** (formato nativo di BlaBla: lo stesso JSON usato da
  autosave/undo, scritto su file — riaprirlo riproduce ESATTAMENTE formattazione,
  stile, font, testo e immagini, senza alcuna conversione) e **PDF**. Non esporta più
  in DOCX/TXT/Markdown/HTML.
- **Tabelle**: non più creabili dall'interfaccia (nessun bottone "Inserisci tabella"),
  ma se arrivano da un file importato (DOCX/DOC/RTF) o da un incolla da un'altra app
  restano pienamente modificabili — cliccando in una cella si scrive come in
  qualunque altro testo, e una mini-barra permette di aggiungere/togliere righe e
  colonne o eliminare l'intera tabella. Una tabella nidificata dentro un'altra viene
  comunque appiattita (un paragrafo per riga): niente tabelle annidate.
- **Link**: rimosso del tutto, anche in importazione/incolla — diventa testo semplice.
- **Import universale con rilevamento automatico**: **DOCX** (formato pagina e margini
  letti direttamente dal file sorgente e applicati al documento), **DOC** legacy
  (Word 97-2003: estrazione testo offline, senza dipendenze esterne — solo testo,
  niente formattazione, essendo un formato binario), **RTF** (parser dedicato:
  grassetto/corsivo/sottolineato e caratteri accentati/Unicode preservati), **PDF**
  e **TXT**.
- **Import PDF e OCR (ita+eng) con motore di layout** (`engine/pdfengine.js`): un PDF
  non contiene tabelle né paragrafi, solo glifi e tracciati posizionati; il motore li
  ricostruisce e li rende come contenuto modificabile che **sta sempre dentro la pagina**
  (formato, margini e scala vengono scelti perché ogni pagina sorgente entri nel foglio
  dell'editor — niente più contenuto deformato o tagliato).
  - **Tabelle vere**: righe di griglia da PDF vettoriale (operator list di pdf.js) e,
    per le pagine scansionate/immagine, direttamente dai pixel; celle unite
    (`rowspan`/`colspan`), bordi per lato con il loro spessore, colori di sfondo,
    intestazioni di riga/colonna fuori dalla griglia (es. giorni e orari di un orario
    scolastico). Supporta anche tabelle senza cornice (solo filetti verticali) e tabelle
    "senza bordi" riconosciute dall'allineamento del testo.
  - **Testo**: righe → paragrafi (rientri, a capo forzati, sillabazione), titoli
    (`h1–h3`) dal corpo, grassetto/corsivo, allineamento (sinistra/centro/destra),
    interlinea e spaziature; ordine di lettura a **colonne** (taglio XY) e righe con più
    parti (piè di pagina con "Pag. 1/36" a destra).
  - **Figure**: immagini incorporate e grafica vettoriale (loghi, icone, forme) come
    immagini affiancate al testo; il testo scritto sopra una foto/forma piena resta
    nell'immagine invece di duplicarsi.
  - **OCR (Tesseract ita+eng, offline)** per le pagine senza testo: la scala di
    rasterizzazione si calibra sull'altezza reale dei caratteri; le celle di tabella
    si leggono una per una (in parallelo su più worker) con le righe di griglia
    cancellate; il resto della pagina è segmentato in righe/blocchi (le zone non
    testuali diventano figure). Parole a bassa confidenza o rumore di scansione
    vengono scartate.
  - **Scansioni storte**: pagine inclinate (fino a ±6°) o girate di 90°/180° vengono
    raddrizzate prima dell'analisi; ogni fascia di pagina (es. ogni tabella
    fotocopiata a modo suo) ha la sua inclinazione. Bordi di celle sfalsati tra una
    colonna e l'altra (tabelle "storte") vengono riallineati in un'unica griglia, le righe
    doppie/sottilissime fuse, e se una scansione ha già un livello di testo OCR scadente
    viene rifatta la lettura da zero. Le celle poco leggibili (testo sfocato o in
    grassetto impastato) hanno un secondo tentativo a scala ridotta e contrasto esteso.
  - **Robustezza**: se l'analisi di una pagina fallisce, la pagina viene inserita come
    immagine (nessuna perdita di contenuto); pagine con testo verticale idem.
  - **Tabelle alte più di una pagina** si dividono automaticamente per righe tra le
    pagine dell'editor (senza spezzare celle unite in verticale), e le operazioni
    aggiungi/elimina riga/colonna rispettano le celle unite.
  *Limiti noti*: è comunque ricostruzione euristica (un PDF non dichiara le tabelle);
  l'OCR può sbagliare qualche carattere nei documenti a bassa risoluzione (es. `V`/`W`,
  `.`/`,`) e non distingue grassetto/corsivo; il testo sovrapposto a più livelli
  grafici complessi può finire dentro l'immagine; tabelle con soli filetti orizzontali
  non sono ancora riconosciute come tabelle vere.
  **Sia "Apri" che "OCR PDF" analizzano ogni pagina**: quelle con testo vero sono lette
  senza rasterizzare; l'OCR scatta solo dove manca il testo (o dove il testo è solo
  l'intestazione di una pagina-immagine).
- **Immagini e testo su livelli separati**: allineare un'immagine (sinistra/centro/
  destra) o trascinarla non sposta più il testo circostante — possono sovrapporsi,
  sta a chi scrive deciderlo.
- **Stampa** fedele: formato pagina (`@page`) sincronizzato con quello del documento
  (A4/Letter/A5/A3, verticale/orizzontale), CSS dedicato che rimuove l'interfaccia e
  azzera lo zoom.
- Finestra **"Scorciatoie da tastiera"** richiamabile in ogni momento (icona ⌨
  in alto a destra, o tasto `F1`).

## Scorciatoie
| Tasti | Azione |
|---|---|
| `Ctrl/Cmd + N` | Nuovo documento |
| `Ctrl/Cmd + O` | Apri file |
| `Ctrl/Cmd + S` | Salva ora |
| `Ctrl/Cmd + P` | Stampa |
| `Ctrl/Cmd + Z` / `Y` (o `Shift+Z`) | Annulla / Ripeti |
| `Ctrl/Cmd + F` | Trova & Sostituisci |
| `Ctrl/Cmd + K` | Inserisci link |
| `Ctrl/Cmd + B/I/U` | Grassetto / Corsivo / Sottolineato |
| `Ctrl/Cmd + +/−/0` | Zoom avanti / indietro / reimposta 100% |
| `F1` | Scorciatoie da tastiera |

## Note offline
Le funzioni avanzate (import DOCX/PDF, export PDF, OCR) scaricano le librerie da
CDN alla prima esecuzione. Per il **100% offline** copia i file indicati in
`vendor/README.txt` dentro la cartella `vendor/`. L'import **DOC** e **RTF** non
scarica nulla: sono implementati con codice proprio, sempre disponibili anche
offline dal primo avvio.
