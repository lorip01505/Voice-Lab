# Sicurezza e dati

La serie 0.6 è una beta didattica, non validata per uso clinico. Correzioni e verifiche riguardano la revisione più recente.

Per segnalare problemi che possono esporre dati, contatta il responsabile del repository in privato, tramite un canale concordato. Se la segnalazione privata GitHub è abilitata, usa **Security → Report a vulnerability**. Non aprire issue pubbliche con dettagli sensibili. Includi versione, ambiente e passi minimi su dati sintetici. Non inviare mai registrazioni, archivi o dati di persone.

## Perimetro della protezione

L’archivio locale nasce in chiaro. L’opzione **Proteggi archivio** converte gli esami in una transazione IndexedDB. Web Crypto usa AES-GCM a 256 bit con IV casuale di 96 bit per scrittura e chiave di sessione non esportabile derivata tramite PBKDF2-SHA256, 600.000 iterazioni e sale casuale di 128 bit. Per i backup la derivazione è separata. Un identificatore opaco di ciascun esame, il numero di record, i metadati di protezione e le dimensioni restano visibili. Il codice persona è all’interno del contenuto cifrato. Nessun recupero password. Il cambio password non aggiorna le copie precedenti.

La cifratura protegge il contenuto a riposo, non da un dispositivo compromesso, da chi controlla la sessione aperta o dal recupero forense di vecchi dati scritti in chiaro. Non promette eliminazione sicura. La sospensione in background può ritardare il blocco automatico; usa il blocco manuale prima di allontanarti. Non condividere lo stesso profilo tra più utenti, e non usare contemporaneamente più finestre sull’archivio. Il blocco non equivale all’isolamento della memoria di processo.

Preferenze, intestazione, diario esercizi, punteggi, modelli e file esportati (PDF, WAV, CSV) sono fuori dal perimetro cifrato. Usa solo backup da fonti attendibili. Per le segnalazioni impiega audio sintetico. Non usare l’app per dati sanitari. Il progetto non ha avuto una valutazione di sicurezza indipendente.

## Biblioteca

Le registrazioni esterne non sono salvate in automatico. Le raccolte `.vlab` cifrano anche titoli, codice della fonte, ordine e appunti usando Web Crypto e una password per il file; l’archivio esami è separato. Il nome generico del file e la sua dimensione sono visibili. Nessun recupero password o cancellazione sicura. Non allegare file didattici personali, ZIP VOICED, appunti o copie cifrate a issue, pull request o release.

I pulsanti della sezione Voci reali aprono su richiesta la pagina ufficiale PhysioNet o la licenza nel browser, senza parametri contenenti dati dell’utente. Voice-Lab non trasferisce il segnale; il sito esterno ha proprie condizioni di accesso e privacy.
