# Contribuire a Voice-Lab

Grazie per il tempo che dedichi al progetto. Anche una frase poco chiara è un problema da segnalare.

## Per chi usa l’app

Indica la versione, il sistema operativo, la schermata, i passi per riprodurre il comportamento e cosa ti aspettavi. Per le prove usa **Simula una prova** o il sintetizzatore. Non inserire audio di persone, nomi, codici, copie d’archivio o referti, nemmeno in una segnalazione privata. Per problemi di sicurezza segui [SECURITY.md](SECURITY.md).

## Per chi modifica il codice

1. Crea un ramo breve dalla versione corrente, con una modifica per volta. Non modificare i prodotti di build a mano.
2. Per ogni nuova misura documenta algoritmo, unità, finestre, campioni esclusi, riferimenti e limiti. Scrivi almeno un test su un segnale noto e uno su un caso limite. Non introdurre soglie cliniche senza fonte e revisione.
3. Esegui i comandi del README. Controlla le schermate a larghezza ridotta e la navigazione da tastiera. Il percorso principale deve funzionare offline. Non aggiungere telemetria.
4. Prima di inviare una pull request, verifica i file inclusi. Evita credenziali, percorsi personali e dati privati. Se cambi un formato, testa la lettura di un archivio sintetico precedente e documenta la migrazione.
5. Dopo la build esegui `node test/distribuzione.cjs` nella copia Git con i file nuovi già aggiunti all’indice. Il controllo intercetta tipi di file inattesi e possibili audio incorporati. Non è una garanzia: ispeziona immagini, diff e allegati prima di ogni push. Non aggiungere dati personali nemmeno temporaneamente alla cronologia.
