/* Solo parametri di sintesi. Nessuna registrazione, etichetta clinica o anagrafica. */
const Listening = (() => {
  const examples = [
    ['Vocale regolare', 'Segui una riga per tutta la sua durata. Le piccole variazioni sono comuni a più armoniche.', {}],
    ['Soffio', 'Rispetto al primo ascolto, le righe più alte si distinguono meno dal fondo.', { breath: 66, press: 11 }],
    ['Ritmo irregolare', 'I cicli non hanno tutti la stessa durata. Confronta le righe alte con quelle basse.', { jitter: 3.4 }],
    ['Ampiezza variabile', 'Le ampiezze dei cicli cambiano. Il ritmo può rimanere abbastanza stabile.', { shimmer: 16 }],
    ['Oscillazione lenta', 'Le armoniche salgono e scendono insieme. Conta le onde in un secondo.', { tremorDepth: 6, tremorRate: 3 }],
    ['Pausa', 'Cerca il punto in cui si interrompono le righe e confrontalo con la forma d’onda.', { breaks: 1 }],
    ['Cicli alternati', 'Un ciclo forte e uno debole fanno apparire righe intermedie. Il rilevatore può dimezzare la stima di F0.', { subharmonics: 45 }],
    ['Attacco degli impulsi', 'La chiusura simulata è più brusca. Confronta le armoniche superiori con quelle del primo esempio.', { press: 90 }],
    ['Vocale /i/', 'A parità di altezza, le fasce più intense si sono spostate rispetto alla /a/. Prova la vista Formanti.', { vowel: 'i' }],
    ['Vocale /u/', 'Le prime due risonanze sono nella parte bassa dello spettro. Ascolta il timbro e confrontalo con la /i/.', { vowel: 'u' }],
    ['Registro grave', 'La distanza fra armoniche è più piccola. La riga fondamentale del modello è vicina a 115 Hz.', { sex: 'male', f0: 115 }],
    ['Registro acuto', 'Le righe sono più distanti. Confronta quante ne conti sotto i 2 kHz rispetto al campione precedente.', { f0: 270 }],
    ['Oscillazione rapida', 'La modulazione è più rapida rispetto al quinto ascolto. Cambia la velocità, non la nota centrale.', { tremorDepth: 6, tremorRate: 7 }],
    ['Più interruzioni', 'Le tre pause simulano tre arresti del segnale. Non ogni vuoto della linea F0 è un arresto del suono.', { breaks: 3, breath: 16 }],
    ['Soffio e irregolarità', 'Il rumore diffuso si somma alla variabilità dei cicli. Evita di attribuire tutto a un solo indice.', { breath: 47, jitter: 2.2, shimmer: 9 }],
    ['Modulazione e pausa', 'Le righe ondulano e poi si interrompono. Una sola media non racconta entrambi i fenomeni.', { tremorRate: 4, tremorDepth: 4, breaks: 1 }],
  ].map(([title, note, options]) => ({ title, note, settings: { duration: 3, seed: 37, ...options } }));

  // Copia solo il segnale delle raccolte precedenti, senza conservare i metadati.
  function collection(text) {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 32) throw new Error('Raccolta non valida');
    return rows.map(row => {
      const encoded = row?.audio;
      if (typeof encoded !== 'string' || encoded.length > 170668 || encoded.length % 4 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || (row.fs !== undefined && row.fs !== 8000)) {
        throw new Error('Formato audio non valido');
      }
      const raw = atob(encoded);
      if (raw.length < 16000 || raw.length > 128000 || raw.length % 2) throw new Error('Durata non valida');
      const samples = new Float32Array(raw.length / 2);
      for (let i = 0; i < samples.length; i++) {
        const lo = raw.charCodeAt(2 * i);
        const hi = raw.charCodeAt(2 * i + 1);
        const value = lo | (hi << 8);
        samples[i] = (value >= 32768 ? value - 65536 : value) / 32768;
      }
      return validate({ samples, fs: 8000 });
    });
  }

  function validate(sound) {
    if (!sound || !Number.isInteger(sound.fs) || sound.fs < 8000 || sound.fs > 48000 ||
        sound.samples.length < sound.fs || sound.samples.length > sound.fs * 8 ||
        !sound.samples.every(x => Number.isFinite(x) && Math.abs(x) <= 1) ||
        !sound.samples.some(x => x !== 0)) throw new Error('Segnale non supportato');
    return { samples: sound.samples, fs: sound.fs };
  }

  async function importFile(file, decode) {
    if (!file.size || file.size > 6 * 1024 * 1024) throw new Error('Dimensione non valida');
    if (/\.json$/i.test(file.name)) return collection(await file.text());
    if (!/\.wav$/i.test(file.name)) throw new Error('Atteso WAV o JSON');
    const sound = decode(await file.arrayBuffer());
    if (![1, 2].includes(sound?.channels)) throw new Error('Canali non supportati');
    return [validate(sound)];
  }
  return { examples, importFile, validate };
})();
if (typeof module !== 'undefined') module.exports = Listening;
