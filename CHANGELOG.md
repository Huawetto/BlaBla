# Changelog

## 1.3.1 — 2026-12-16
**Correzione dell'app scaricata da GitHub**: lo zip scaricato da internet segna ogni file come «proveniente da internet» e Windows bloccava
la DLL di pythonnet, quindi la finestra nativa non partiva e BlaBla si apriva nel browser (con «PDF a immagini — Solo browser» in «Salva come»).
Ora all'avvio l'exe toglie il blocco ai propri file (come «Proprietà → Sblocca»): si apre sempre la finestra nativa.

## 1.3.0 — 2026-12-15
**Impagina foto** (Inserisci → Foto): nuovo sotto-strumento per organizzare le foto in pagine, poi salvabili in PDF.
- Foto da file (anche molte insieme, o trascinate) oppure dalle immagini gia' nel documento (anche gli spartiti importati).
- **Selezione multipla**: si sceglie quali foto usare (clic, Maiusc+clic per un intervallo, Tutte / Nessuna), si riordinano
  (trascinando o con le frecce), si ruotano e si tolgono dall'elenco.
- **Disposizioni**: 1, 2, 3 o 4 per pagina in varie forme (una sopra l'altra, affiancate, 1 grande + 2, griglie 2×2, 2×3,
  3×3…) e **personalizzata** con righe × colonne a scelta.
- Si personalizzano orientamento (anche **automatico**: il migliore per le foto), formato, margini, spazio tra le foto,
  adattamento (intera foto o riempi lo spazio ritagliando), didascalie (numero o nome del file), bordo e qualita'.
- L'**anteprima** mostra le pagine come verranno. «Crea le pagine» sostituisce il documento (con una copia nella
  cronologia versioni) o aggiunge in fondo; «Crea e salva PDF» fa anche l'esportazione.
- Le foto si ridimensionano alla dimensione con cui compaiono (mai oltre la loro risoluzione): documento e PDF leggeri.

**Salva come → PDF**: l'opzione **«Includi i bottoni nel PDF»** (spenta per default, ricordata). In un PDF i bottoni non si possono premere,
quindi per default non compaiono (restano al loro posto: il resto della pagina non si sposta).

**Apertura di un PDF e riapertura del .blab**: dopo l'importazione di un PDF le pagine non erano ancora «assestate» (alcuni blocchi
restavano spinti alla pagina dopo): salvando in .blab e riaprendo, l'impaginazione cambiava e il documento si vedeva diverso. Ora, dopo
ogni apertura (PDF, OCR, .blab), BlaBla aspetta le immagini e ripete il reflow finché le pagine non cambiano più: il file riaperto è
identico a quello salvato.

**PDF con sfondo sfumato** (importazione): lo sfondo sfumato della pagina (colori, trasparenza e direzione) viene riconosciuto e diventa lo
sfondo pagina di BlaBla (Layout → Sfondo pagina), anche per i PDF salvati da BlaBla/Chrome con le «intensita'», che pdf.js disegnava con
colori sbagliati (sfondo rosa e riquadro rosa attorno alle immagini): ora si leggono direttamente dal file. Le figure ritagliate non si
portano piu' dietro un riquadro del colore dello sfondo. Gli sfondi di BlaBla usano ora colori pieni (non trasparenti) cosi' i PDF che
esporta si riaprono correttamente. **OCR**: il testo su fondo colorato o sfumato si legge meglio (lo sfondo viene livellato prima della lettura).

**Mappe Semplici** (nuova scheda del ribbon): mappe concettuali fatte di blocchi e collegamenti sui **fogli** di BlaBla (niente tavola
infinita, griglia o zoom a parte: si usano pagine, zoom, annulla/ripeti, salvataggio ed elimina che BlaBla ha gia').
- **Blocchi** in 10 forme (rettangolo, cerchio, rombo, capsula, parallelogramma, nuvola, fumetto, esagono, nota, freccia):
  un clic li inserisce nella pagina, oppure si trascinano dove si vuole. Sono oggetti liberi come le immagini: si
  spostano (anche su un'altra pagina), ruotano, ridimensionano, duplicano ed eliminano. Doppio clic (o Invio) per scrivere.
- **Aspetto**: dimensione del testo, **colore del testo anche a sfumatura (da 1 a 5 colori)**, contorno del testo, ombra
  (leggera, marcata «fumetto» o nessuna), sfondo con **visibilita' 0-100**, bordo (colore, spessore, continuo o tratteggiato).
  La dimensione e' automatica (il blocco si adatta al testo) oppure, ridimensionandolo a mano, il testo si adatta al blocco.
- **Testo come nel Bottone**: si scrive dal pannello o dentro il blocco, con font, grassetto, corsivo, sottolineato e
  dimensione. Il **grassetto** ingrossa le lettere stesse: vero se il font ha il grassetto (es. Calibri), altrimenti
  (font caricati da file) simulato sulle lettere, senza il «grassetto finto» del browser che ispessiva i contorni.
- **Simboli** (fino a 4 per blocco, 23 tra ! ? cifre, forme, stelle, ✔ ✘ ✎): 9 posizioni, 4 forme, colore di sfondo,
  del testo e del contorno.
- **Collegamenti** con freccia tra due blocchi della stessa pagina: si creano col pulsante «Collega» o trascinando il cerchio +
  accanto al blocco; seguono i blocchi quando si spostano; colore, continuo o tratteggiato, **inverti direzione**; Canc
  elimina quello selezionato.
- Pannello laterale con tutte le proprieta' e **elenco dei blocchi** (un clic porta al blocco). Tutto si salva nel
  documento (.blab), in annulla/ripeti, nelle miniature, nella presentazione e nel PDF. Testi e valori ripuliti come per il Bottone.

**Bottone** (Inserisci → Componenti): nuovo componente da mettere sulla pagina, libero come un'immagine.
- **Aspetto**: 15 forme (rettangolo, arrotondato, pillola, quadrato, cerchio, ellisse, trapezio, parallelogramma, rombo,
  esagono, triangolo, freccia, stella, **nuvoletta**, nuvola), colore di **sfondo**, **bordo** con colore e spessore a scelta.
- **Testo** sopra il bottone: colore, font, grassetto/corsivo, **contorno** con colore e spessore. Il testo si adatta
  alla forma e al formato del bottone (**responsive**) e non esce mai dai bordi.
- **Logica**: «Vai alla pagina N». La destinazione e' accettata **solo se la pagina esiste davvero** (intero tra 1 e il
  numero di pagine) e si puo' cambiare quante volte si vuole; se la pagina viene eliminata il bottone smette di agire.
- Si seleziona, sposta (anche su un'altra pagina), ruota, ridimensiona, duplica ed elimina come un'immagine; doppio clic
  per le proprieta'. Ctrl+clic nell'editor porta alla pagina di destinazione.
- **Bottone a 2 stati** (Logica → Tipo): acceso/spento come un interruttore. Ogni clic nella presentazione lo cambia;
  non porta a un'altra pagina ma **mostra o nasconde elementi** collegati. Si sceglie lo **stato iniziale** (acceso di
  default) e l'**aspetto da spento** (automatico, oppure sfondo, bordo, colore e testo a scelta).
  Elementi collegabili (fino a 12 per bottone, ciascuno visibile da acceso o da spento): **finestra** (titolo, testo,
  pulsante di chiusura, oscura la pagina), **avviso** (informazione, riuscito, attenzione, errore), **popup** accanto al
  bottone, e **elementi della pagina** (un'immagine, una tabella o un altro bottone). Ognuno e' personalizzabile
  (posizione, larghezza, dimensione del testo, sfondo, colore del testo, bordo e angoli), si aggiunge, modifica, riordina
  (l'ordine e' quello di sovrapposizione) e rimuove; l'anteprima e' nel pannello e «Prova nella presentazione» la apre.
  Finestra, avviso e popup possono avere un **pulsante** (es. «Chiudi», «Procedi»): al clic chiude l'elemento e, a scelta,
  **«Chiudi e vai alla pagina N»** con la transizione voluta; la pagina vale solo se esiste davvero (altrimenti si limita a
  chiudere) e si puo' cambiare quante volte si vuole. Il clic sullo sfondo scuro chiude soltanto.
  Tutto resta **dentro la pagina e responsive**; i testi sono ripuliti da emoji, caratteri invisibili e simboli strani e
  si mostrano sempre come testo semplice (mai come HTML), anche aprendo file di altri.

**Presentazione** (Visualizza → Presenta, o **F5**; Maiusc+F5 dalla pagina corrente): le pagine a tutto schermo, una alla volta.
**Spazio** (o Invio, frecce) = avanti · **Maiusc** o **Tab** = indietro · **Esc** o **Canc** = esci · il mouse clicca i
bottoni che portano a un'altra pagina. Barra in basso con contatore, rotellina del mouse per scorrere.
**Transizioni** tra le pagine: nessuna, scorrimento, scorrimento verticale, dissolvenza, zoom, a tre velocita'
(Visualizza → Presentazione; **T** le cambia durante la presentazione). Valgono anche quando si arriva da un bottone, che
puo' avere la propria transizione. La scelta e' salvata nel documento.

**Immagini e foto fluttuanti**: le foto di «Impagina foto» sono ora immagini libere (non piu' una tabella a griglia fissa).
Ogni immagine si **sposta anche di pochi pixel** (frecce, Maiusc = 10 px), si porta **su un'altra pagina** trascinandola
(la finestra scorre da sola ai bordi), si **ruota** (maniglia tonda, Maiusc = a scatti di 15°, pulsanti ↶ ↷ o gradi esatti in
«Dimensioni…») e si **ridimensiona su un solo asse** (maniglie dei lati: solo larghezza o solo altezza; gli angoli
mantengono le proporzioni) — anche ruotata. Canc elimina l'immagine selezionata. Resta sempre dentro la pagina.

**Sfondo pagina** (Layout → Sfondo pagina): colore pieno o **sfumatura fino a 3 colori**, con **rotazione** (0–360°) e,
per ogni colore, un'**intensità da 0 a 100** (100 = colore pieno; più si abbassa più il colore e' trasparente, 0 = nessun
colore). Anteprima nella finestra; si applica a **una pagina o a tutte**; «Nessuno» lo toglie.
- E' una proprieta' della **pagina**, non un elemento del testo: «Seleziona tutto» + Canc, digitare o cancellare il contenuto non
  lo tolgono piu' (prima, nelle pagine dei PDF di diapositive, il colore tornava bianco).
- Le pagine nuove ereditano lo sfondo della precedente. Si salva nel file, segue annulla/ripeti, riordino e duplicazione
  delle pagine, compare nelle miniature, nella presentazione, in stampa e nel PDF.
- I PDF di diapositive importano il colore di fondo come sfondo della pagina (modificabile) e le decorazioni ritagliate
  (spirali, frecce, puntini) hanno il fondo trasparente: cambiando sfondo si fondono con il nuovo colore.
- I valori letti da un file (colori, intensita', rotazione) vengono controllati: colori non validi o con `url(...)` sono scartati.

**Selezione delle foto**: un clic su una foto la seleziona anche se sopra o accanto c'e' un riquadro di testo (vuoto o piu'
largo del suo testo) o un altro componente. Il testo vince solo se si clicca proprio sulle sue lettere; tra due foto
sovrapposte vince la piu' piccola.

**Diapositive in PDF** (Canva, PowerPoint, Keynote…): un PDF con pagine larghe 16:9 si apre ora **come le diapositive**, non
piu' come un testo che scorre. Prima (es. 26 diapositive) diventavano 51 pagine con testo sparso, frecce e puntini
impilati e immagini fuori posto.
- Ogni blocco (titolo, testi, immagini, frecce, puntini) resta **dove stava**, in posizione assoluta, e resta
  **modificabile**; il reflow non lo sposta. Il **colore di sfondo** della diapositiva viene mantenuto.
- Le pagine sono quante nel PDF. Colonne e blocchi sulla stessa riga restano separati (prima venivano uniti in un solo paragrafo).
- Le **frecce** e i connettori restano disegnati (prima si vedeva solo la punta); il testo vicino a una freccia non compare piu' due volte.
- Le immagini **ritagliate** da una maschera (foto in un riquadro) non coprono piu' il titolo accanto.
- **Font**: se il PDF usa un font che BlaBla ha (es. Montserrat) viene usato quello; per altri si sceglie uno simile
  (es. DM Serif Display → Playfair Display, Questrial → Quicksand). Se il font sostitutivo e' piu' largo, il testo si
  rimpicciolisce un po' perche' non esca dal suo spazio.

**Correzioni**
- **Scorrimento oltre l'ultima pagina**: con lo zoom sotto il 100% l'area centrale lasciava scorrere nel vuoto (la pagina
  rimpicciolita occupava ancora lo spazio di quella al 100%); ora sotto l'ultima pagina c'e' solo il margine, a ogni zoom, e
  ingrandendo si raggiunge anche il lato sinistro della prima pagina.
- **Immagini di un PDF aperto**: con un'immagine sopra e il testo sotto, un clic su una maniglia (o una rotazione) la
  rendeva libera subito e il testo saliva al suo posto. Ora l'immagine resta nel testo finche' non la sposti o la ruoti
  davvero, **ridimensionarla la lascia nel testo** (il testo sotto la segue) e, quando diventa libera, il suo spazio resta
  occupato: il testo non si muove.
- **Intestazione, piè di pagina e numeri**: ora si **attivano e disattivano per tutte le pagine** con un interruttore nel
  pannello e con il pulsante «Mostra/nascondi» (Inserisci → Pagina). Prima l'unico modo era svuotare ogni campo e il numero
  di pagina, perdendo i testi. Nascosti non si vedono ne' si stampano, i testi restano salvati (anche nel .blab) e i margini
  non vengono piu' forzati a 18 mm. Scegliendo dove mettere i numeri li si riaccende.
- Cliccando una foto compariva anche la barra della **tabella**, sovrapposta a quella dell'immagine, e i suoi comandi
  (+ riga, + colonna…) facevano sparire il contenuto della pagina. Ora sulle immagini e sulle foto non compare mai.
- **Margini**: accettavano valori assurdi (anche 200 mm o negativi) e cambiando formato o orientamento il testo restava in una
  colonna strettissima o usciva dal foglio. Ora ogni margine sta tra 0 e 60 mm e tra due margini opposti restano almeno 40 mm.
- Un'immagine nel testo piu' alta della pagina veniva tagliata dal bordo: ora si riduce (stesse proporzioni) per starci.
- Trascinare o ridimensionare un'immagine con lo **zoom diverso da 100%** la spostava di una misura sbagliata.
- Trascinare un'immagine su un'altra pagina selezionava il testo tra le pagine (e poi Canc lo cancellava).
- La barra dell'immagine e' ora a capo su piu' righe nelle finestre strette e, se sopra non c'e' posto, si mette sotto
  l'immagine invece di coprirla. Scorrendo, barra e maniglie seguono l'immagine invece di deselezionarla.
- Tolto il menu **Lingua** (Layout): non cambiava nulla di visibile. Resta l'interruttore del correttore ortografico.
- Tolto il pulsante **Linea** (Inserisci → Liste) e l'**esportazione in DOCX**: si salva in .blab o PDF
  (l'apertura dei file DOCX resta).

**Correzione (menu dei font)**: il menu dei font mostra e usa **solo il font che scegli tu** (anche uno dei tuoi «I miei font»),
finche' non ne scegli un altro. Prima tornava a quello predefinito premendo grassetto o altri stili, e cliccando altrove nella
pagina (su un testo o su un punto vuoto) riprendeva il font del testo sotto il cursore. Ora, ovunque clicchi, il testo che
scrivi esce nel font scelto, e grassetto, corsivo e sottolineato scelti col cursore si sommano senza perdersi. Aprendo o
creando un altro documento il menu torna a seguire il testo.

**Correzione**: selezionando, ritagliando o spostando un'immagine (tipico con gli spartiti importati) la barra degli strumenti
e le maniglie finivano sotto la pagina e facevano scorrere l'intera finestra di BlaBla. Ora stanno sempre dentro l'area di
scrittura (si nascondono se l'immagine esce dalla vista) e la finestra non scorre mai da sola.

**Riordina pagine** (Inserisci → Riordina pagine): pannello con le miniature di tutte le pagine del documento.
- **Sposta** le pagine: trascinandole, con le frecce (prima / dopo / in cima / in fondo) o indicando la posizione
  («prima della pagina 2», «dopo la pagina 5»). Si possono spostare piu' pagine insieme (Ctrl+clic, Maiusc+clic).
- **Unisci** il contenuto di una o piu' pagine **dentro un'altra pagina esistente**, in fondo o in cima: o lo **sposti**
  (la pagina di origine viene tolta) o lo **copi** (la pagina di origine resta). Se il contenuto non entra, prosegue nella
  pagina successiva senza uscire dal foglio.
- **Duplica** ed **elimina** pagine; **Annulla modifica** e **Ripristina ordine** dentro il pannello.
- Si lavora su una copia: il documento cambia solo con «Applica», e dopo si puo' tornare indietro con Ctrl+Z.

## 1.2.0 — 2026-11-26
**Spartiti.** I PDF di musica (da programmi di notazione o scansionati) non vengono piu' letti come testo senza senso.
- Si riconoscono i **pentagrammi** (cinque righe sottili equidistanti) e si raggruppano in **sistemi** (le righe unite dalla
  stanghetta: coro + pianoforte, ecc.).
- Ogni sistema diventa una **immagine nitida** con cio' che gli sta attorno: nomi degli strumenti, testo cantato, accordi,
  dinamiche, indicazioni di tempo.
- Fuori dai sistemi il testo resta **testo vero e modificabile**: titolo, autore, note, diritti a fondo pagina.
- Funziona sia con PDF vettoriali (testo incorporato) sia con **scansioni** (anche leggermente storte): sulle scansioni i
  sistemi si cancellano dalla pagina prima dell'OCR, cosi' non genera lettere inventate dalle note.
- Non e' un riconoscimento delle note (OMR): la musica resta un'immagine, non un file MusicXML/MIDI.

## 1.1.1 — 2026-11-26
Prestazioni sui PC deboli o vecchi, e finestra a schermo intero.
- **Scrittura molto piu' fluida nei documenti lunghi** (circa 20 volte meno lavoro per tasto in un documento di 56 pagine
  su un PC lento): le miniature del navigatore si creano solo quando sono visibili, le pagine sono isolate fra loro per
  il motore di impaginazione, il conteggio di parole/righe e la posizione del cursore si aggiornano a gruppi.
- **Molta meno memoria**: la cronologia annulla/ripeti tiene le immagini una volta sola (con foto grandi si passava da
  centinaia di MB a pochi), conserva meno passi nei documenti pesanti; il salvataggio automatico non duplica piu' il
  documento nell'archivio del browser quando lo scrive gia' su file; l'OCR usa meno processi con poca RAM.
- **Avvio senza copia dei file**: l'app non copia piu' ~200 MB in `%LOCALAPPDATA%\BlaBla` (serviva spazio libero sul disco
  e tempo ad ogni aggiornamento): resta li' solo cio' che e' dell'utente (documento, font creati o aggiunti). La copia
  vecchia viene tolta automaticamente.
- **Modalita' a basso consumo** di WebView2 sui PC con 8 GB di RAM o meno (disattivabile con la variabile
  `BLABLA_FULL_POWER=1`).
- **Schermo intero**: la pagina si adatta alla larghezza della finestra (fino al 150%, e si riduce su schermi piccoli);
  nuovo pulsante **Adatta** in Visualizza. Se scegli uno zoom a mano resta quello.
- Tolti l'installatore e il disinstallatore: resta lo zip portatile (si aggiorna sostituendo la cartella).

## 1.1.0 — 2026-11-13
**Documenti**
- Intestazioni, piè di pagina e numeri di pagina; sommario automatico; note a piè di pagina.
- Esportazione **DOCX** modificabile (titoli, elenchi, tabelle, immagini con didascalie, intestazioni, sommario, note).
- Esportazione **PDF con testo vero** nell'app desktop (motore di stampa di WebView2); il PDF-immagine resta per il browser.
- Selezione col mouse (e Maiusc+clic) attraverso più pagine; Ctrl+A/copia/taglia/incolla tra pagine più affidabili.
- Stili di paragrafo personalizzati; modelli (lettera, relazione, CV, verbale, avviso), in italiano e inglese.
- Immagini: testo che scorre a fianco, sopra/sotto o libero; testo alternativo; didascalie numerate; ritaglio.
- Cronologia versioni con ripristino (ogni 10 minuti, prima di aprire un file o creare un documento, e a richiesta).
- Lingua del documento e correttore ortografico a scelta.

**PDF e OCR**
- Pannello con la pagina originale accanto al testo ricostruito.
- Parole lette con poca sicurezza dall'OCR evidenziate; F8 / Maiusc+F8 per scorrerle, «Conferma» e «Conferma tutte».
- Apertura di più PDF insieme in un solo documento.

**App**
- Interfaccia in **inglese** (pulsante IT/EN).
- Controllo aggiornamenti (una volta al giorno, solo avviso, si può spegnere).
- Distribuzione: programma «a cartella» che parte in 2-3 secondi, **installatore** per utente con disinstallatore
  (silenzioso con `/S`), zip portatile e `SHA256SUMS.txt`; workflow GitHub per costruire e pubblicare le release,
  con firma SignPath predisposta (vedi `docs/SIGNING.md`).
- Le funzioni nuove stanno in `modules/` e usano solo l'API pubblica `window.BB`.

## 1.0.1 — 2026-11-07
- **Tabelle**: le righe che arrivano a fine pagina vanno a capo sulla pagina successiva (prima restavano a metà o
  oltre il foglio, soprattutto aggiungendo righe a mano o scrivendo nelle celle). Funziona anche con `thead`,
  più `tbody` e `tfoot`.

## 1.0.0 — 2026-10-14
Prima versione pubblica.

- Editor multi-pagina con reflow automatico, formattazione, immagini, tabelle modificabili, Trova & Sostituisci,
  tema chiaro/scuro, salvataggio automatico, formato nativo `.blab`, esportazione PDF, stampa.
- Importazione DOCX, DOC, RTF, TXT e PDF; **motore di layout PDF** (tabelle con celle unite, colonne, figure,
  scansioni inclinate, OCR italiano/inglese offline).
- Ctrl+A seleziona l'intero documento (copia/taglia/incolla/formatta su tutte le pagine); interruzione di pagina
  vera al cursore (Ctrl+Invio).
- FontCreator: disegna un font e usalo nel documento ("I miei font").
- Sicurezza: sanificazione di ogni HTML in ingresso, Content-Security-Policy, nessun CDN, server locale che
  risponde solo a localhost.
- App desktop per Windows (`BlaBla.exe`), senza installazione e senza internet.
- Pacchetto con soli font a licenza libera (vedi `THIRD_PARTY_NOTICES.md`).
