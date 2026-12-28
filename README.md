<p align="center"><img src="src/logo/logo-256.webp" width="90" alt="Logo LS-lab"></p>
<h1 align="center">Voice-Lab</h1>
<p align="center"><strong>Ascolta la voce. Leggi il suono.</strong><br>Laboratorio offline in italiano per chi studia e insegna logopedia · LS-lab</p>
<p align="center">
  <a href="https://github.com/lorip01505/Voice-Lab-beta/releases/download/v0.6.0-beta.1/Voice-Lab-Windows-x64.zip"><strong>Scarica per Windows x64</strong></a> ·
  <a href="https://github.com/lorip01505/Voice-Lab-beta/releases/download/v0.6.0-beta.1/Voice-Lab.html"><strong>Scarica per browser</strong></a> ·
  <a href="https://github.com/lorip01505/Voice-Lab-beta/releases/tag/v0.6.0-beta.1">Note di rilascio</a>
</p>
<p align="center">
  <a href="#primo-ascolto">Prova senza microfono</a> ·
  <a href="#per-chi-studia">Studio</a> ·
  <a href="#sviluppo">Sviluppo</a> ·
  <a href="CHANGELOG.md">Novità</a>
</p>

> [!IMPORTANT]
> **Beta per studio, formazione e ricerca.** Non validata per uso clinico, non è un dispositivo medico e non fornisce diagnosi o indicazioni terapeutiche. Non usare dati di assistiti. Tutti gli esempi inclusi sono sintetici.

![Voice-Lab: pagina iniziale e spettrogramma di una vocale sintetica](docs/inizio.png)

La voce si è interrotta o il programma ha perso la frequenza fondamentale? **Isola il punto, riascoltalo e confrontalo con lo spettrogramma.** Puoi riprodurre il fenomeno nel laboratorio, seguire una lezione o esercitare l’orecchio. Nessun account, nessun server da configurare.

## Avvio

| Scegli una versione | Primo avvio | Le volte successive |
| :--- | :--- | :--- |
| **[Windows 10/11 x64 · ZIP](https://github.com/lorip01505/Voice-Lab-beta/releases/download/v0.6.0-beta.1/Voice-Lab-Windows-x64.zip)** | Seleziona **Estrai tutto** in una cartella che vuoi conservare. Apri `Voice-Lab.exe` dalla cartella estratta. | Doppio clic sullo stesso eseguibile oppure sul collegamento che puoi creare sul desktop. Lascia le DLL nella cartella. |
| **[Browser · HTML](https://github.com/lorip01505/Voice-Lab-beta/releases/download/v0.6.0-beta.1/Voice-Lab.html)** | Salva il file e aprilo con Chrome o Edge aggiornato. Non usare l’anteprima GitHub. | Riapri il file locale dalla stessa posizione e con lo stesso profilo del browser. |

Non serve scaricare di nuovo a ogni avvio. Usa gli allegati della [release](https://github.com/lorip01505/Voice-Lab-beta/releases/tag/v0.6.0-beta.1), non **Code → Download ZIP** o *Source code*, che contengono i sorgenti. Desktop e browser hanno archivi separati. Nel browser disponibilità del microfono e persistenza dipendono dai permessi e dal profilo.

**Requisiti e integrità.** La versione Windows è portatile e non firmata. Richiede .NET Framework 4.8 e [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Se Windows blocca l’avvio non aggirare le protezioni: usa la versione browser o compila i sorgenti verificati. Da PowerShell nella cartella del download puoi confrontare il valore di `Get-FileHash .\Voice-Lab-Windows-x64.zip -Algorithm SHA256` con [SHA256SUMS](https://github.com/lorip01505/Voice-Lab-beta/releases/download/v0.6.0-beta.1/SHA256SUMS.txt). Per il browser sostituisci il nome del file con `Voice-Lab.html`. Il controllo rileva differenze rispetto ai file rilasciati, non sostituisce una firma.

> [!WARNING]
> **Aggiornamento:** salva una copia di sicurezza nella versione precedente, chiudila e usa una nuova cartella per il programma. Dalla serie 0.5 il formato interno dell’archivio è cambiato. Non alternare versioni precedenti sullo stesso profilo. La cifratura è facoltativa.

## Primo ascolto

1. Apri **Esercizi → Arco melodico**. Ascolta il modello a volume confortevole, poi scegli **Simula una prova**.
2. La linea tratteggiata è il modello. La traccia verde mostra il suono analizzato. Aumenta la durata e ripeti: osserva cosa cambia, senza cercare un voto.
3. Per provare con il microfono, seleziona una nota comoda e premi **Inizia prova**. Una seconda esecuzione permette di riascoltare entrambe. Cambiando pagina, esercizio o impostazioni perdi le prove temporanee.

![Arco melodico con simulazione, guida e confronto](docs/esercizi.png)

Quattro consegne: **suono costante**, **arco**, **tre gradini** e **intonazione interrogativa**. Il tracciamento dal vivo è approssimativo; dopo la prova l’app ricalcola la curva. Lo scarto nei punti sonori descrive la distanza dal modello, non la qualità della voce. Non forzare altezza o durata. Interrompi se avverti fastidio, dolore o stanchezza. Non è un programma terapeutico.

### Percorsi e progressi

In **Esercizi → Percorsi** scegli un modello e modifica ordine, nota, ripetizioni e durata. Puoi salvare la sequenza e riprenderla dall’inizio. Le tappe avanzano solo quando premi il pulsante dopo le prove previste. Anche le simulazioni consentono di esplorare il percorso, ma **non entrano nel diario**.

![Costruzione di una routine](docs/percorsi.png)

Il diario è personale, facoltativo e non cifrato. Comprende al massimo 250 tentativi al microfono, senza tracce audio o nomi. Il confronto raggruppa solo prove con esercizio, nota di riferimento e durata uguali. La distanza in semitoni non è un voto: un’intonazione prima alta e poi bassa può avere uno scarto mediano vicino a zero. Per eliminare lo storico scegli **Progressi → Svuota diario**.

## Dalla registrazione all’analisi

![Anteprima dal microfono simulato](docs/diretta.png)

- **In diretta.** Durante la registrazione un’anteprima scorrevole mostra gli ultimi cinque secondi fino a 5 kHz o al limite di Nyquist. Non è un fonometro. L’analisi finale ricalcola lo spettrogramma sui campioni originali.
- **Acquisizione.** Controlla il silenzio, registra una /a/ tenuta o importa un WAV. Puoi spostare la finestra centrale; aggiungi la lettura delle frasi indicate per il calcolo combinato. Preferisci un segnale non compresso e ripeti le prove mantenendo microfono, distanza e guadagno. L’app non verifica le parole pronunciate.
- **Controlli tecnici.** Avvisi per segnale debole, clipping, rumore, durata e filtri. Una traccia assente non equivale automaticamente a un’interruzione vocale. Con campioni inadeguati il riepilogo sospende il giudizio.
- **Esplorazione.** Spettrogramma a banda larga o stretta, F0, formanti, lettura guidata. Il profilo nel tempo segue la scheda **Vocale / Lettura**. Trascina sul grafico o usa i due cursori per isolare un tratto, ascoltarlo e scaricare i valori puntuali in CSV. La selezione non ricalcola né altera gli indici complessivi.
- **Misure.** Altezza, CPPS, HNR, GNE, jitter, shimmer e altri descrittori. AVQI 03.01 e ABI richiedono i due campioni. Le valutazioni GIRBAS sono inserite dalla persona che ascolta, non stimate automaticamente. Sono disponibili cronometri, note, stampa/PDF e dati esportabili.

![Profilo di una vocale sintetica: selezione temporale e misure locali](docs/traccia.png)

**Zoom e annotazioni.** Seleziona sul profilo, poi premi *Ingrandisci selezione*. Le frecce spostano la finestra e i tasti di zoom ne cambiano la scala. Il tempo resta riferito all’inizio del segmento analizzato. Puoi annotare più intervalli per traccia, modificarli, richiamarli o eliminarli. Le note seguono l’esame solo quando lo salvi.

**Report PDF.** Inserisci logo, intestazione e autore. Scegli se includere codice, spettrogramma nella vista corrente, note, marcatori e tabella delle misure. Per i campioni non interpretabili la stampa omette le misure. Verifica l’anteprima e seleziona “Salva come PDF” nella finestra di stampa. L’esempio qui sotto usa solo audio sintetico, non una lettura clinica valida.

![Anteprima di stampa personalizzata](docs/report.png)

La mediana e i percentili di F0 escludono i punti non sonori; ne servono almeno cinque. Il livello RMS è in **dBFS**, non dB SPL. L’ingresso non è calibrato. Con rumore, subarmoniche, salti d’ottava o periodicità debole, verifica a orecchio e non interpretare automaticamente gli indici ciclo per ciclo.

## Per chi studia

| Strumento | Come usarlo |
| --- | --- |
| **15 lezioni** | Dalle prime armoniche ai limiti dei dati, con domande e avanzamento locale. |
| **Laboratorio** | Cambia una variabile alla volta: vocale, altezza, soffio, irregolarità, tremore o pause. |
| **Ascolti** | 16 esempi sintetici con spiegazioni. Confronta pause, soffio, tremore e subarmoniche. |
| **Allenamento e glossario** | Sessioni di otto quesiti su tre livelli, spiegazioni e termini tecnici in italiano. |

### Ascolti guidati

Apri **Studio → Ascolti** e scegli un numero. Premi **Ascolta**, prova a spiegare il disegno, poi scegli **Scopri il fenomeno**. Il confronto CPPS nei quiz usa solo suoni sintetici e calcola la risposta sul segnale generato. Le simulazioni non rappresentano pazienti.

![Esempio di ascolto sintetico con spettrogramma](docs/ascolti.png)

**Usare un campione proprio.** Con **Importa da questo dispositivo** puoi esaminare una vocale autorizzata senza creare un esame. Scegli **Mostra le misure** dopo l’ascolto. Non sono applicate soglie cliniche. L’importazione sostituisce gli ascolti correnti solo in questa schermata: non entra nel diario, nei quiz o nell’archivio. Premi **Rimuovi e torna agli esempi** oppure cambia sezione; il file originale non viene toccato. Non è una cancellazione forense della memoria.

- **WAV** non compresso (PCM a 8, 16, 24 o 32 bit oppure float a 32 bit), da 1 a 8 secondi, 8–48 kHz, mono o stereo (solo primo canale). Per l’analisi completa vai in **Analisi**.
- **Raccolta compatibile**: JSON, array da 1 a 32 oggetti, ciascuno con campo `audio` in Base64 standard con padding, PCM mono signed 16 bit little-endian a 8 kHz, da 1 a 8 secondi. Se presente, `fs` deve essere 8000. Le descrizioni e i dati anagrafici non vengono usati. Non è il formato del backup dell’archivio.
- Limite per entrambi: 6 MiB per file. Nessun download automatico. Usa soltanto file attendibili e per i quali hai i permessi necessari; non aggiungere registrazioni o raccolte alla repository.

### Università

**Studio → Università** propone sei casi sintetici commentati. La simulazione estrae tre ascolti e sette quesiti teorici, con 10 o 15 minuti oppure senza limite. Puoi tornare sulle risposte; alla consegna o allo scadere del tempo trovi le spiegazioni e le lezioni pertinenti. Il punteggio serve per il ripasso. Uscendo dalla schermata abbandoni il tentativo. La memoria locale conserva gli ultimi venti esiti, azzerabili.

![Casi e simulazione](docs/universita.png)

## Privacy e passaggio da LS-lab

**Niente cloud, telemetria dell’app o invio audio.** Il codice usa Web Audio e Web Worker locali. Desktop e browser hanno archivi separati. Salvataggio disattivato di default per ogni esame; se lo abiliti, audio, note e misure restano in IndexedDB. Le modifiche agli esami salvati vengono memorizzate automaticamente. Preferenze e progresso di studio usano la memoria locale. Il profilo di Windows è in `%LOCALAPPDATA%\LS-lab\Voice-Lab\WebView2`. Il runtime di sistema può avere proprie impostazioni e aggiornamenti.

- Per trasferire dati: **Archivio → Copia di sicurezza** in LS-lab, poi **Archivio → Ripristina copia** nella nuova app. Fai prima una copia della destinazione. L’importazione può sostituire gli esami con lo stesso identificatore. Usa solo copie attendibili. I progressi delle lezioni non fanno parte del backup.
- **Archivio → Copia cifrata**, poi **Proteggi archivio**: scegli una frase segreta unica di almeno 12 caratteri. La conversione include gli esami esistenti e il salvataggio dei nuovi. Le password dell’archivio e dei backup sono distinte e non recuperabili. Chiudi le finestre duplicate; conservane una copia protetta separata dal dispositivo. Il blocco manuale o dopo dieci minuti di inattività richiede di sbloccare le analisi. Non fare affidamento sul timeout se il sistema sospende la pagina: usa “Blocca ora”.
- Il salvataggio **senza attivazione della cifratura** è in chiaro. Con archivio protetto anche le nuove copie di sicurezza richiedono una password. Le copie precedenti non vengono convertite. PDF, WAV, CSV, modelli, intestazione opzionale, diario e progressi didattici **non sono cifrati**. Non inserire nomi o dati di assistiti in questi campi. La voce può identificare una persona anche senza nome. Usa campioni sintetici o autorizzati; proteggi il dispositivo e i file. Nessun dato di assistiti nelle issue, nelle immagini o nel repository.
- Il cestino elimina un esame dall’archivio, non le esportazioni. Pulire il profilo può far perdere tutti i dati. Non usare questo prototipo come archivio sanitario.

## Sviluppo

Node.js 24 consigliato. La build web non usa dipendenze di produzione. Per i test di interfaccia servono Chrome desktop e le dipendenze bloccate nel lockfile.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run test:browser
```

`CHROME_PATH` può indicare il percorso di Chrome. Per rigenerare le anteprime con campioni sintetici: `npm run test:browser -- --screens`. Su Windows x64 `npm run desktop` usa il compilatore di .NET Framework, scarica da NuGet l’SDK WebView2 fissato e ne controlla lo SHA-256. Output in `dist/`. Per un controllo di avvio della build Windows, esegui `Voice-Lab.exe --test` con il processo in attesa: il codice di uscita deve essere zero. Il test usa un profilo temporaneo di sviluppo distinto dall’archivio utente.

| Cartella | Responsabilità |
| --- | --- |
| `src/dsp.js`, `src/worker.js` | Elaborazione acustica e coda di lavoro separata dall’interfaccia. |
| `src/synth.js`, `src/profilo.js` | Sintesi, profili temporali e intonazione. |
| `src/ui/` | Schermate, acquisizione, grafici, lezioni e archivio. |
| `desktop/` | Finestra Windows con WebView2, risorsa incorporata e origine locale intercettata, senza server. |
| `test/` | Prove numeriche, browser, microfono sintetico, consenso, ripristino e layout mobile. |

**Limiti delle prove.** I test di regressione non dimostrano accuratezza clinica o equivalenza a Praat e VOXplot. Nella precedente versione LS-lab sono stati eseguiti confronti numerici limitati con Praat 6.1.38 e lo script di VOXplot: i materiali completi non sono distribuiti qui. Per la nuova versione restano la verifica con microfoni reali, il confronto indipendente su un corpus autorizzato e la revisione di professionisti. La soglia ABI è ripresa da VOXplot 2.9, non validata per questa app. Il valore grezzo di alcuni indici può uscire dalla scala grafica.

## Prossime tappe

- [ ] Prova di usabilità con logopedisti e studenti: comprensione, leggibilità, confronto fra tentativi.
- [x] [Confronto riproducibile su segnali sintetici](docs/PRAAT.md): sei vocali e tre coppie per AVQI, con Praat 6.1.38. Non copre ABI e non è uno studio clinico.
- [ ] [Revisione indipendente e prove con microfoni reali](docs/REVISIONE.md), valutazione di sicurezza e firma digitale prima di considerare una versione stabile.

Leggi [come contribuire](CONTRIBUTING.md) e [come segnalare problemi di sicurezza](SECURITY.md).

## Riferimenti e licenze

- Codice di Voice-Lab: [GPL v3](LICENSE). I metodi si basano sulla documentazione di [Praat](https://www.fon.hum.uva.nl/praat/manual/) (Boersma e Weenink) e sulle procedure di [VOXplot](https://voxplot.com/). Progetto indipendente, non affiliato a questi strumenti né ad altri software con nome simile.
- Atkinson Hyperlegible Next: [SIL Open Font License 1.1](licenze/OFL-Atkinson-Hyperlegible-Next.txt). Logo fornito da LS-lab. Il pacchetto Windows include licenza e avvisi dell’SDK WebView2 di Microsoft.
