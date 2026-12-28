/* Contenuti didattici. Ogni lezione è una funzione che restituisce blocchi. */

const P = (text) => h('p', null, rich(text));
const L = (...items) => h('ul', null, items.map((i) => h('li', null, rich(i))));
const STEPS = (...items) => h('ol', null, items.map((i) => h('li', null, rich(i))));
const H = (text) => h('h2', null, text);

function question(text, options) {
  const feedback = h('p', { class: 'feedback', 'aria-live': 'polite' });
  const buttons = options.map(([label, correct, why]) =>
    h('button', {
      type: 'button',
      class: 'option',
      onclick: (event) => {
        buttons.forEach((b) => b.classList.remove('right', 'wrong'));
        event.currentTarget.classList.add(correct ? 'right' : 'wrong');
        feedback.textContent = `${correct ? 'Esatto.' : 'Non proprio.'} ${why}`;
      },
    }, label)
  );
  return h('section', { class: 'question' }, h('h2', null, 'Prova tu'), h('p', null, text), h('div', { class: 'options' }, buttons), feedback);
}

const LEVELS = ['Vedere la voce', 'Registrare bene', 'Capire i numeri', 'Riconoscere i quadri', 'Da fino'];

const LESSONS = [
  {
    id: 'spettrogramma',
    level: 0,
    title: 'Leggere uno spettrogramma',
    body: () => [
      P('Uno spettrogramma è come uno **spartito automatico**. Da sinistra a destra scorre il tempo. Dal basso verso l’alto si va dai suoni gravi agli acuti. Più un punto è scuro, più quel suono è forte.'),
      P('Confronta questi tre suoni: ascoltali e guarda che forma prendono.'),
      soundChoice([
        ['Un fischio', { tone: { kind: 'sine', frequency: 700 } }, 'Un suono puro è **una riga sola**: contiene una frequenza e basta.'],
        ['Un soffio', { tone: { kind: 'noise' } }, 'Il soffio è una **nebbia uniforme**: tutte le frequenze insieme, senza ordine. Nessuna riga.'],
        ['Una voce', { synth: { duration: 2 } }, 'La voce è una **pila di righe regolari**. Se la voce perde aria, fra le righe compare la nebbia del soffio.'],
      ]),
      P('Tieni a mente questa regola: **righe = voce, nebbia = aria o rumore**. Quasi tutto il resto si ricava da qui.'),
      question('In una vocale vedi righe nitide in basso e, sopra i 2000 Hz, solo nebbia. Che cosa pensi per prima cosa?', [
        ['Voce sana', false, 'In una voce sana le righe restano visibili ben più in alto.'],
        ['C’è aria nella voce, oppure rumore nella stanza', true, 'La nebbia che copre le righe è rumore: va capito se viene dalle corde vocali o dall’ambiente.'],
        ['La persona ha cambiato vocale', false, 'Il cambio di vocale sposta le fasce scure, non cancella le righe.'],
      ]),
    ],
  },
  {
    id: 'sorgente-filtro',
    level: 0,
    title: 'Corde vocali e bocca: armoniche e formanti',
    body: () => [
      P('La voce nasce in due tempi. Le **corde vocali** producono un ronzio ricco di righe: la più bassa è la fondamentale (F0), le altre sono i suoi multipli, le **armoniche**. Poi **gola e bocca** rinforzano alcune zone: sono le **formanti**, e decidono quale vocale senti.'),
      P('Muovi l’altezza: le righe si allargano o si stringono, le fasce scure restano ferme. Cambia vocale: succede il contrario.'),
      new VoiceLab({ controls: ['f0', 'vowel'], view: { overlays: { formanti: true } } }).element,
      P('Per questo una vocale sbagliata non è un problema di corde vocali, e una voce rauca non cambia le formanti. Nella valutazione della voce interessano soprattutto **le righe e ciò che c’è in mezzo**.'),
      question('Passi da /a/ a /i/ alla stessa altezza. Che cosa cambia?', [
        ['La distanza fra le righe', false, 'La distanza fra le righe dipende da F0, che è rimasta uguale.'],
        ['La posizione delle fasce scure', true, 'La forma della bocca è cambiata, quindi si spostano le formanti.'],
        ['Tutte e due', false, 'Solo le formanti: le corde vocali vibrano come prima.'],
      ]),
    ],
  },
  {
    id: 'bande',
    level: 0,
    title: 'Perché lo stesso suono ha due disegni',
    body: () => [
      P('Lo spettrogramma non può essere preciso insieme nel tempo e nella frequenza: bisogna scegliere. I programmi lo chiamano **banda stretta** e **banda larga** (narrowband, wideband). Qui i due pulsanti si chiamano come ciò che mostrano: **Armoniche** e **Formanti**.'),
      L('**Armoniche** (banda stretta): si vedono le righe orizzontali. È la vista per giudicare la voce.', '**Formanti** (banda larga): le righe si fondono in fasce e compaiono sottili strisce verticali, una per ogni colpo delle corde vocali. È la vista per l’articolazione e per vedere gli attacchi.'),
      P('Usa i due pulsanti sopra il disegno sullo stesso suono, con una voce maschile grave: nella vista Formanti le strisce verticali si contano.'),
      new VoiceLab({ controls: ['f0'], settings: { sex: 'male', f0: 100, duration: 1.2 } }).element,
      question('Vuoi capire se in una vocale c’è rumore fra le armoniche. Quale vista scegli?', [
        ['Armoniche (banda stretta)', true, 'Solo se le righe sono separate puoi guardare che cosa c’è in mezzo.'],
        ['Formanti (banda larga)', false, 'Lì le righe si fondono e il rumore fra l’una e l’altra non si vede.'],
      ]),
    ],
  },
  {
    id: 'errori',
    level: 1,
    title: 'Sei errori che rovinano l’esame',
    body: () => [
      P('Il programma misura **tutto ciò che entra nel microfono**, non solo la voce. Qui la voce è sempre la stessa, sana. Cambia solo il modo in cui è stata registrata: guarda che cosa succede ai numeri.'),
      errorExplorer(),
      H('Come evitarli'),
      STEPS(
        '**Silenzio.** Ventole, climatizzatore, finestre, telefono. La voce deve superare il fondo di almeno 30 dB, meglio 42.',
        '**Distanza fissa.** Sempre la stessa, circa 30 cm da tavolo o 4–10 cm di lato con l’archetto. Annotala nel referto.',
        '**Volume giusto.** La barra deve muoversi nella zona verde senza mai arrivare a destra.',
        '**Niente filtri.** Nelle impostazioni audio di Windows spegni i «miglioramenti» del microfono.',
        '**WAV, non MP3.** E mai un vocale di WhatsApp per calcolare gli indici.'
      ),
      question('Una paziente ti manda un vocale di WhatsApp e ti chiede se la voce è migliorata. Che cosa fai con l’AVQI?', [
        ['Lo calcolo e lo confronto con quello in studio', false, 'Microfono, stanza e compressione sono diversi: la differenza misurerebbe il telefono, non la voce.'],
        ['Non lo calcolo: uso il vocale solo per ascoltare', true, 'L’indice si confronta solo fra registrazioni fatte allo stesso modo.'],
      ]),
    ],
  },
  {
    id: 'consegna',
    level: 1,
    title: 'Che cosa far dire e come',
    body: () => [
      P('Le soglie valgono solo se la prova è quella con cui sono state calcolate. Cambiare testo o vocale significa **perdere il termine di paragone**.'),
      H('La vocale'),
      L('**/a/ tenuta 5 secondi**, all’altezza e al volume di tutti i giorni. Non cantata, non sussurrata, non «più forte che puoi».', 'Si analizzano **3 secondi centrali**: l’attacco e la chiusura sono instabili in chiunque.', 'Una prova di riscaldamento, poi si registra. Se tossisce o ride, si rifà.'),
      H('La lettura'),
      L('**«Il nuovo libro verde è sulla scatola. L’uomo e la donna mangiano le uova.»** Sono 25 sillabe, scelte perché contengono circa 3 secondi di voce.', 'Volume normale, senza recitare. Se legge più forte della vocale, i due pezzi non sono confrontabili.', 'Se la persona non legge, falle ripetere le frasi dopo di te, una alla volta.'),
      H('Il resto della valutazione'),
      P('Il **tempo massimo fonatorio** (la /a/ più lunga possibile, la migliore di tre) e il **rapporto s/z** danno un’idea di quanto le corde trattengono l’aria. Dipendono anche dai polmoni e dalla motivazione: un valore basso è un indizio, non una conclusione.'),
      question('La persona tiene la /a/ per 2 secondi perché le manca il fiato. L’AVQI che ottieni è…', [
        ['Valido: basta che ci sia la vocale', false, 'La soglia è stata calcolata con 3 secondi di vocale: con meno il peso di vocale e lettura cambia.'],
        ['Da prendere con cautela, e va scritto nel referto', true, 'Il numero c’è, ma non è confrontabile alla pari con la soglia.'],
      ]),
    ],
  },
  {
    id: 'f0',
    level: 2,
    title: 'F0: l’altezza, e quando il programma sbaglia',
    body: () => [
      P('F0 è il numero di vibrazioni al secondo. Negli adulti la voce maschile sta di solito fra 80 e 150 Hz, quella femminile fra 150 e 250. Nella vocale conta soprattutto che sia **stabile**.'),
      P('L’errore classico è il **salto d’ottava**: il programma legge metà o doppio del valore vero. Succede quando i cicli si alternano, uno forte e uno debole. Porta l’alternanza verso l’alto e guarda la linea rossa.'),
      new VoiceLab({ controls: ['f0', 'subharmonics'] }).element,
      P('La voce che senti non è scesa di un’ottava di colpo: è cambiata l’interpretazione del programma. **Fidati dell’orecchio**: se senti una voce da 200 Hz e leggi 100, controlla se compaiono righe intermedie.'),
      question('Donna di 40 anni, voce ruvida, altezza percepita normale. Il programma scrive F0 = 98 Hz. Qual è la spiegazione più probabile?', [
        ['Ha una voce maschile', false, 'All’ascolto l’altezza è normale: il numero contraddice l’orecchio.'],
        ['Subarmoniche: F0 letta a metà', true, '98 è circa la metà di 196, un valore tipico. La ruvidità conferma l’ipotesi.'],
        ['Il microfono è rotto', false, 'Un guasto non dimezza la frequenza.'],
      ]),
    ],
  },
  {
    id: 'jitter-shimmer',
    level: 2,
    title: 'Jitter e shimmer: quanto trema ogni ciclo',
    body: () => [
      P('Nessuna voce ripete due cicli identici. Il **jitter** misura quanto cambia la **durata** da un ciclo all’altro, lo **shimmer** quanto cambia la **forza**. Un po’ è normale; troppo suona rauco.'),
      new VoiceLab({ controls: ['jitter', 'shimmer'], cycles: true }).element,
      L('**Jitter ppq5** confronta ogni ciclo con la media dei cinque vicini: è la versione più solida. Soglia: 0,29%.', '**Shimmer** è capriccioso: basta muovere la testa o un po’ di rumore. Usalo come conferma, mai da solo.', 'I valori del vecchio **MDVP** (jitter 1,04%, shimmer 3,81%) valgono solo per quel programma.'),
      P('Il limite più importante: jitter e shimmer hanno senso **solo se i cicli si riconoscono**. Quando la voce è molto irregolare il programma inventa i confini fra un ciclo e l’altro, e il numero diventa casuale. È il motivo per cui oggi si guarda prima il CPPS.'),
      question('Voce gravemente rauca: jitter 1,8% oggi, 0,9% la settimana scorsa. Che cosa concludi?', [
        ['È raddoppiata la disfonia', false, 'In una voce così irregolare il jitter non è affidabile.'],
        ['Niente dal solo jitter: guardo CPPS, AVQI e ascolto', true, 'Con vibrazioni molto irregolari contano le misure che non devono riconoscere ogni ciclo.'],
      ]),
    ],
  },
  {
    id: 'aria',
    level: 2,
    title: 'HNR, GNE e CPPS: quanta aria, quanta voce',
    body: () => [
      P('Tre modi per chiedere la stessa cosa: **quanto suono è ordinato e quanto è rumore?** Aumenta l’aria e guarda le righe annegare nella nebbia, dall’alto verso il basso.'),
      new VoiceLab({ controls: ['breath', 'jitter'] }).element,
      L('**HNR** scende sia con l’aria sia con l’irregolarità: dice che qualcosa non va, non che cosa.', '**GNE** guarda se bande diverse battono insieme: resta alto se la voce è irregolare ma chiusa, scende con il soffio. Serve a **distinguere** le due cose.', '**CPPS** misura quanto spicca la periodicità nell’insieme. Funziona anche nel parlato e con voci molto alterate: non identifica da solo una patologia.'),
      P('Prova: prima solo aria, poi solo irregolarità. L’HNR scende in entrambi i casi.'),
      question('HNR basso, GNE alto, CPPS leggermente ridotto. Che voce immagini?', [
        ['Soffiata', false, 'Con molta aria anche il GNE sarebbe basso.'],
        ['Ruvida ma ben chiusa', true, 'Il GNE alto dice che l’aria è contenuta: il disordine viene dalla vibrazione irregolare.'],
        ['Sana', false, 'Un HNR basso richiede comunque una spiegazione.'],
      ]),
    ],
  },
  {
    id: 'avqi',
    level: 2,
    title: 'AVQI e ABI: un numero solo, usato bene',
    body: () => [
      P('L’**AVQI** combina sei misure prese da vocale e lettura unite: CPPS, HNR, due shimmer e due misure di pendenza dello spettro. L’**ABI** ne combina nove, scelte per il soffio. Entrambi vanno all’incirca da 0 a 10: **più alto è peggio**. Una voce molto pulita può scendere anche sotto lo zero.'),
      avqiCalculator(),
      H('Le soglie sono italiane'),
      P('AVQI fino a **2,35**, dallo studio su 150 parlanti italiani: riconosce 90 voci alterate su 100 e lascia in pace 92 voci sane su 100. Quindi circa 1 voce su 10 finisce **dalla parte sbagliata**. In altre lingue la soglia della stessa versione va da 1,16 a 2,43: non copiarla da un articolo straniero.'),
      H('Confrontare due esami'),
      L('Meno di **0,78** punti di differenza: può essere solo variabilità della misura.', 'Da **0,95** in su: il cambiamento conta anche per chi ascolta.', 'Fra i due valori: probabile, ma piccolo. Aspetta la prova successiva.'),
      question('Prima della terapia AVQI 3,1; dopo 2,6. Che cosa scrivi?', [
        ['Voce migliorata', false, 'La differenza è 0,5: sta dentro la variabilità della misura.'],
        ['Nessun cambiamento dimostrabile con l’AVQI', true, 'Sotto 0,78 punti non si può distinguere un miglioramento dal caso.'],
        ['Voce rientrata nella norma', false, '2,6 è ancora sopra 2,35.'],
      ]),
    ],
  },
  {
    id: 'soffiata',
    level: 3,
    title: 'Voce soffiata',
    body: () => [
      P('Le corde vocali non si chiudono del tutto e l’aria sfugge. È il quadro tipico delle **insufficienze glottiche**: paralisi, corde arcuate, invecchiamento della laringe, ma anche noduli voluminosi o una disfonia da poco uso.'),
      new VoiceLab({ controls: ['breath', 'press'], settings: { breath: 60, press: 8 }, presets: [['Appena soffiata', { breath: 28, press: 25 }], ['Soffiata', { breath: 55, press: 10 }], ['Molto soffiata', { breath: 95, press: 0, jitter: 1.2 }]] }).element,
      H('Che cosa cercare'),
      L('Nebbia fra le armoniche, a partire **dagli acuti**.', 'Poche righe, forti solo le prime due: la prima armonica domina (H1–H2 alto).', 'CPPS e GNE bassi, ABI alto. Jitter anche normale.', 'Tempo massimo fonatorio corto e rapporto s/z da 1,4 in su.'),
      P('Attenzione alla trappola: **rumore di fondo e soffio si somigliano**. Il rumore della stanza però c’è anche nei silenzi prima e dopo la voce; il soffio no.'),
      question('Nebbia uniforme su tutto il disegno, anche prima che la voce cominci. Che cos’è?', [
        ['Voce soffiata', false, 'Prima dell’attacco la persona non sta fonando: il soffio non può esserci.'],
        ['Rumore della stanza', true, 'Se c’è anche nel silenzio, non viene dalla laringe. Si registra di nuovo.'],
      ]),
    ],
  },
  {
    id: 'ruvida',
    level: 3,
    title: 'Voce ruvida, subarmoniche, diplofonia',
    body: () => [
      P('Qui le corde si chiudono, ma **vibrano in modo disordinato**: masse diverse, gonfiore, lesioni da un lato solo. La voce gratta.'),
      new VoiceLab({ controls: ['jitter', 'shimmer', 'subharmonics'], settings: { jitter: 1.8, shimmer: 8 }, presets: [['Ruvida', { jitter: 1.8, shimmer: 8, subharmonics: 0 }], ['Con subarmoniche', { jitter: 0.6, shimmer: 3, subharmonics: 24 }], ['Ruvida e soffiata', { jitter: 2, shimmer: 9, breath: 55 }]] }).element,
      H('Tre segni diversi'),
      L('**Righe tremolanti e sfocate**, soprattutto in alto: irregolarità casuale. Jitter e shimmer alti.', '**Righe in più a metà strada** fra le armoniche: subarmoniche. I cicli si alternano a due a due; il jitter può perfino sembrare normale.', '**Due serie di righe** non legate fra loro: diplofonia vera, due altezze insieme. Le due corde vibrano ciascuna per conto suo.'),
      P('Raucedine significa spesso **ruvida e soffiata insieme**. Separare le due componenti con GNE e jitter aiuta a scegliere su che cosa lavorare.'),
      question('Jitter normale, ma all’ascolto la voce è chiaramente ruvida e fra le armoniche ci sono righe più chiare. Che cosa sta succedendo?', [
        ['Il programma funziona male, ignoro il disegno', false, 'È proprio il disegno a spiegare la contraddizione.'],
        ['Subarmoniche: il programma misura il ciclo doppio, che è regolare', true, 'Ogni coppia di cicli è uguale alla successiva, quindi il jitter calcolato sulle coppie è basso.'],
      ]),
    ],
  },
  {
    id: 'tremore',
    level: 3,
    title: 'Tremore e interruzioni',
    body: () => [
      P('Il **tremore** è un’oscillazione lenta e ritmica di altezza e volume. Nello spettrogramma tutte le righe **ondeggiano insieme**, e più salgono più l’onda è ampia. Le **interruzioni** sono buchi: le righe spariscono e poi tornano.'),
      new VoiceLab({ controls: ['tremorDepth', 'tremorRate', 'breaks'], settings: { tremorDepth: 5, tremorRate: 5 } }).element,
      L('Conta le onde in un secondo: il tremore patologico della voce sta di solito fra **4 e 8** oscillazioni al secondo. Il vibrato di chi canta è simile, ma è voluto e si può fermare.', 'Jitter e shimmer guardano i cicli vicini, quindi **non vedono il tremore**: possono essere normali. Guarda la deviazione dell’altezza (F0 SD) e il disegno.', 'Interruzioni in una vocale tenuta, con sforzo e senza pause respiratorie: vanno segnalate al foniatra. Possono essere spasmi (disfonia spasmodica) o cedimenti della vibrazione.'),
      question('Vocale con righe che ondeggiano 5 volte al secondo, jitter 0,2%. Il jitter è sbagliato?', [
        ['Sì, dovrebbe essere alto', false, 'Fra un ciclo e il successivo la differenza è minima: l’onda è lenta.'],
        ['No, misura un’altra cosa', true, 'Il jitter confronta cicli vicini; il tremore si svolge su decine di cicli.'],
      ]),
    ],
  },
  {
    id: 'pressata',
    level: 3,
    title: 'Voce pressata: quando i numeri sembrano belli',
    body: () => [
      P('Chi spinge troppo tiene le corde chiuse a lungo e con forza. Il suono è duro, stridente. Il disegno però può sembrare **perfetto**: righe nitide fino in alto, poco rumore, CPPS alto.'),
      new VoiceLab({ controls: ['press'], settings: { press: 90 }, presets: [['Rilassata', { press: 20 }], ['Equilibrata', { press: 45 }], ['Pressata', { press: 98 }]] }).element,
      L('Armoniche alte **insolitamente forti**, H1–H2 sotto lo zero.', 'AVQI e ABI spesso **nella norma**: sono tarati su raucedine e soffio, non sullo sforzo.', 'Lo sforzo si coglie con l’ascolto (S del GIRBAS), la postura, il collo, il racconto della persona.'),
      question('AVQI 1,6, voce tesa, la persona riferisce fatica dopo mezz’ora di lezione. Che cosa ne fai?', [
        ['È a posto: l’AVQI è normale', false, 'L’AVQI non misura lo sforzo.'],
        ['Proseguo la valutazione su sforzo e abitudini vocali', true, 'Un indice normale non esclude una disfonia da sovraccarico.'],
      ]),
    ],
  },
  {
    id: 'tipi-segnale',
    level: 4,
    title: 'Quando i numeri mentono: i tipi di segnale',
    body: () => [
      P('Prima di leggere qualsiasi numero, guarda il disegno e chiediti **che tipo di voce hai davanti**. È la classificazione proposta da Ingo Titze nel 1995 e completata in seguito con un quarto tipo.'),
      h('div', { class: 'types' }, [
        ['1', 'Quasi periodica', 'Righe nitide e continue.', 'Tutti i numeri sono utilizzabili.', {}],
        ['2', 'Con subarmoniche o forti ondulazioni', 'Righe extra o che ondeggiano.', 'Jitter e shimmer ingannano. Descrivi lo spettrogramma e usa il CPPS.', { subharmonics: 26, jitter: 0.8 }],
        ['3 e 4', 'Caotica o dominata dal rumore', 'Le righe si perdono già in basso.', 'Solo CPPS, AVQI e soprattutto ascolto. Non riportare jitter, shimmer e F0.', { breath: 100, jitter: 5, shimmer: 18, press: 5, breaks: 2 }],
      ].map(([n, name, look, use, settings]) => h('div', { class: 'type' }, h('h3', null, `Tipo ${n}: ${name}`), miniVoice(settings), h('p', null, look), h('p', null, h('strong', null, use))))),
      H('Le altre trappole'),
      L('**Sovrapposizione.** Due persone con quadri clinici diversi possono avere lo stesso CPPS. Le soglie separano gruppi, non singoli individui.', '**Vocale troppo forte.** Alzando il volume quasi tutti i valori migliorano. Se dopo la terapia la persona parla più forte, il guadagno può venire solo da lì.', '**Medie che nascondono.** Una voce sana per 2 secondi e spezzata per 1 dà un numero intermedio. Il disegno mostra dove si rompe.'),
      question('Lo spettrogramma è una nebbia quasi senza righe. Il programma riporta jitter 2,3%. Nel referto…', [
        ['Scrivo jitter 2,3%, molto alterato', false, 'Il programma ha segnato cicli che non esistono: il numero non ha significato.'],
        ['Scrivo che il segnale non è periodico e che il jitter non è calcolabile', true, 'È l’informazione corretta, e dice di più del numero.'],
      ]),
    ],
  },
  {
    id: 'ragionamento',
    level: 4,
    title: 'Dal suono al ragionamento clinico',
    body: () => [
      P('L’acustica risponde a una domanda sola: **come suona questa voce, e quanto è cambiata?** Non dice perché. Noduli, polipi ed edema possono dare gli stessi numeri; la stessa lesione può dare numeri molto diversi.'),
      H('Un ordine che funziona'),
      STEPS('**Ascolta** e assegna il GIRBAS prima di guardare i numeri, altrimenti ti condizionano.', '**Controlla la registrazione**: affidabile o da rifare?', '**Guarda lo spettrogramma**: righe, nebbia, buchi, righe extra.', '**Leggi AVQI e ABI**, poi CPPS e GNE. Jitter e shimmer per ultimi, e solo se le righe sono nitide.', '**Confronta** con ascolto, storia, tempo massimo fonatorio, questionario di autovalutazione. Se qualcosa non torna, cerca il perché prima di scrivere.'),
      H('Quando mandare subito dal foniatra o dall’otorino'),
      L('Disfonia che dura da **più di 4 settimane** senza un esame della laringe (linee guida americane AAO-HNS, 2018).', 'Prima, se la persona fuma o ha avuto tumori, ha un nodulo al collo, sangue nella saliva, dolore, difficoltà a respirare o a deglutire, un’operazione recente al collo o al torace, o un’intubazione.', 'La terapia logopedica comincia **dopo** che qualcuno ha guardato le corde vocali.'),
      H('Come scriverlo'),
      P('Un esempio: «Registrazione affidabile (SNR 41 dB). AVQI 3,42 e ABI 4,10, sopra le soglie italiane (2,35 e 3,34). Spettrogramma: armoniche visibili fino a 2 kHz, rumore sopra. Quadro acustico di voce disfonica con prevalente componente soffiata, coerente con G2 B2 all’ascolto. Rispetto a marzo AVQI –1,1: miglioramento superiore alla variabilità della misura.»'),
      question('Quale frase NON deve mai comparire in un referto acustico?', [
        ['«Valori compatibili con voce soffiata»', false, 'È una descrizione del suono: va bene.'],
        ['«L’analisi conferma la presenza di noduli»', true, 'Nessun numero acustico può dimostrare una lesione: serve vederla.'],
        ['«AVQI sopra la soglia italiana»', false, 'È un fatto verificabile: va bene.'],
      ]),
    ],
  },
];

const GLOSSARY = [
  ['Pitch / F0', 'Altezza, frequenza fondamentale', 'Quante volte al secondo vibrano le corde vocali. Si misura in hertz (Hz).'],
  ['Harmonics', 'Armoniche', 'Le righe parallele dello spettrogramma: multipli di F0.'],
  ['Formants', 'Formanti', 'Le zone rinforzate da gola e bocca. F1 e F2 distinguono le vocali.'],
  ['Narrowband', 'Banda stretta', 'Vista che separa le armoniche. In LS-lab: pulsante «Armoniche».'],
  ['Wideband', 'Banda larga', 'Vista che fonde le armoniche e mostra le formanti e i singoli colpi glottici.'],
  ['Sustained vowel (SV)', 'Vocale tenuta', 'La /a/ di almeno 3 secondi.'],
  ['Continuous speech (CS)', 'Parlato, lettura', 'Le due frasi da 25 sillabe.'],
  ['Voiced / unvoiced', 'Sonoro / sordo', 'Con o senza vibrazione delle corde: /z/ è sonora, /s/ è sorda.'],
  ['AVQI', 'Indice di qualità vocale', 'Da 0 a 10, più alto è peggio. Soglia italiana 2,35.'],
  ['ABI', 'Indice di voce soffiata', 'Da 0 a 10, più alto è più soffio. Soglia per l’italiano in VOXplot: 3,34.'],
  ['CPPS', 'Prominenza del picco cepstrale', 'Quanto spicca l’ordine della voce. Più alto è meglio.'],
  ['Cepstrum / quefrency', 'Cepstrum / quefrenza', 'Lo «spettro dello spettro»: un picco alto significa armoniche regolari. I nomi sono anagrammi voluti di spectrum e frequency.'],
  ['HNR', 'Rapporto armoniche/rumore', 'In decibel. Più alto è meglio.'],
  ['HNR-D', 'HNR secondo Dejonckere', 'Lo stesso concetto, misurato fra 500 e 1500 Hz.'],
  ['GNE', 'Rapporto fra eccitazione glottica e rumore', 'Da 0 a 1. Basso quando il suono nasce dal soffio.'],
  ['HF Noise', 'Rumore ad alta frequenza', 'Energia sotto i 6 kHz rispetto a quella sopra.'],
  ['Jitter', 'Irregolarità di durata', 'Quanto cambia la durata da un ciclo all’altro, in percentuale.'],
  ['Shimmer', 'Irregolarità di forza', 'Quanto cambia l’ampiezza da un ciclo all’altro, in percentuale o in dB.'],
  ['PSD', 'Deviazione standard dei periodi', 'Dispersione complessiva della durata dei cicli.'],
  ['H1-H2', 'Differenza fra prima e seconda armonica', 'Alta nella voce soffiata, negativa in quella pressata.'],
  ['LTAS', 'Spettro medio a lungo termine', 'La distribuzione media dell’energia fra gravi e acuti in tutta la registrazione.'],
  ['Slope / Tilt', 'Pendenza / inclinazione', 'Quanto l’energia cala verso gli acuti.'],
  ['Voice breaks', 'Interruzioni', 'Tratti in cui la vibrazione si ferma durante la vocale.'],
  ['Subharmonics', 'Subarmoniche', 'Righe a metà fra le armoniche: cicli alternati a due a due.'],
  ['SNR', 'Rapporto segnale/rumore', 'Di quanti dB la voce supera il fondo della stanza. Almeno 30.'],
  ['Clipping', 'Saturazione', 'Il volume supera il massimo e le punte dell’onda vengono tagliate.'],
  ['Sampling rate', 'Frequenza di campionamento', 'Quante misure al secondo. Usa 44,1 kHz o 48 kHz.'],
  ['MPT', 'Tempo massimo fonatorio (TMF)', 'La vocale più lunga che la persona riesce a tenere.'],
  ['GRBAS / GIRBAS', 'Scala di ascolto', 'Grado, (instabilità), ruvidità, soffio, astenia, sforzo: da 0 a 3.'],
  ['Cut-off, norm', 'Soglia, valore normale', 'Il confine scelto da uno studio. Vale per quella lingua, quella prova e quel programma.'],
];
