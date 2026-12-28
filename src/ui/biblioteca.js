/* Biblioteca: nessun campione in IndexedDB o nelle preferenze. */
let libraryDirty = false;
let leaveLibrary = null;

function chooseLibraryFiles(accept) {
  return new Promise(resolve => {
    const input = h('input', { type: 'file', multiple: true, hidden: true, accept });
    input.onchange = input.oncancel = () => {
      const files = Array.from(input.files);
      input.remove();
      resolve(files);
    };
    document.body.append(input);
    input.click();
  });
}

const BookFile = (() => {
  const type = 'voice-lab-library';
  const purpose = 'library-v1';
  const maxBytes = 12 * 1024 * 1024;
  function check(items) {
    if (!Array.isArray(items) || !items.length || items.length > 32 ||
        items.reduce((sum, x) => sum + x.samples.byteLength, 0) > maxBytes) {
      throw new Error('Massimo 32 campioni e 12 MiB di audio decodificato. Aggiungi meno tracce.');
    }
  }
  async function pack(book, password) {
    check(book.tracks);
    const tracks = book.tracks.map(({ title, note, samples, fs, sourceId }) => ({
      title, note, fs, sourceId,
      signal: bytesToBase64(new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength)),
    }));
    const salt = vault.random(16);
    const key = await vault.derive(password, salt);
    const packet = await vault.seal(key, { name: book.name, tracks }, purpose);
    return JSON.stringify({ type, version: 1, salt, ...packet });
  }
  async function read(file, password) {
    if (file.size > 24 * 1024 * 1024) throw new Error('dimensione');
    const packet = JSON.parse(await file.text());
    if (packet.type !== type || packet.version !== 1 || packet.salt?.length !== 24 || packet.iv?.length !== 16) {
      throw new Error('formato');
    }
    const key = await vault.derive(password, packet.salt);
    const data = await vault.open(key, packet, purpose);
    if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 60 ||
        !Array.isArray(data.tracks) || !data.tracks.length || data.tracks.length > 32) throw new Error('raccolta');
    const tracks = data.tracks.map(({ title, note, signal, fs, sourceId }) => {
      if (typeof title !== 'string' || title.length > 60 || typeof note !== 'string' || note.length > 600 ||
          typeof signal !== 'string' || signal.length > 2048000) throw new Error('campione');
      const samples = new Float32Array(base64ToBytes(signal).buffer);
      if (sourceId !== undefined && (typeof sourceId !== 'string' || !/^voice\d{3}$/.test(sourceId))) throw new Error('fonte');
      return { ...Listening.validate({ samples, fs }), title, note, sourceId };
    });
    check(tracks);
    return { name: data.name, tracks };
  }
  return { read, pack, check };
})();

function renderCases(root, id) {
  const visited = new Set(prefs.get('ascolti-sintetici', []));
  const route = location.hash;
  const book = { name: '', tracks: [] };
  const tabs = [['synth', 'Voci sintetiche', '16 esempi'], ['real', 'Voci reali', 'VOICED · PhysioNet'], ['mine', 'Le mie raccolte', 'Audio e appunti']];
  const official = 'https://physionet.org/content/voiced/1.0.0/';
  const terms = 'https://physionet.org/content/voiced/view-license/1.0.0/';
  const outbound = (url, label) => h('a', {
    href: url, target: '_blank', rel: 'noopener noreferrer', referrerpolicy: 'no-referrer',
  }, label, ' ↗');
  let real = [];
  let mode = id === 'reali' ? 'real' : id === 'raccolte' ? 'mine' : 'synth';
  const positions = { synth: Listening.examples[Number(id) - 1] ? Number(id) - 1 : 0, real: 0, mine: 0 };
  let revision = 0;
  let busy = false;
  const bar = h('div', { class: 'shelves', role: 'group', 'aria-label': 'Sezioni della Biblioteca' });
  const tools = h('section', { class: 'library-tools' });
  const status = h('p', { class: 'listen-status', role: 'status' });
  const chooser = h('div', { class: 'listen-picker', role: 'group', 'aria-label': 'Scegli un ascolto' });
  const panel = h('section', { class: 'case' });
  const dirty = value => {
    libraryDirty = value;
    syncPending();
    const state = root.querySelector('.book-state');
    if (state) state.textContent = value ? 'Modifiche non salvate' : 'Raccolta in memoria';
  };
  const discard = () => !libraryDirty || confirm('La raccolta ha modifiche non salvate. Vuoi scartarle?');
  leaveLibrary = force => {
    if (!force && !discard()) {
      history.replaceState(null, '', route);
      return false;
    }
    revision++;
    real = [];
    book.tracks = [];
    leaveLibrary = null;
    dirty(false);
    return true;
  };
  fill(root,
    h('header', { class: 'page-head' }, h('h1', null, 'Biblioteca delle voci'),
      h('p', null, 'Prima ascolta, poi osserva il segnale. Per lo studio, non per diagnosi.')),
    bar, tools, status, chooser, panel);
  const currentList = () => mode === 'synth' ? Listening.examples : mode === 'real' ? real : book.tracks;
  function paintTabs() {
    fill(bar, tabs.map(([key, name, subtitle]) => h('button', {
      type: 'button', 'aria-pressed': String(key === mode), 'data-shelf': key,
      onclick: () => select(key),
    }, h('strong', null, name), h('small', null, subtitle))));
  }
  function select(key, message = '') {
    mode = key;
    status.textContent = message;
    paintTabs();
    paintTools();
    open(positions[mode]);
  }
  async function task(action) {
    if (busy) return;
    busy = true;
    const stamp = revision;
    player.stop();
    root.inert = true;
    status.textContent = '';
    const live = () => root.isConnected && stamp === revision;
    try {
      await action(live);
    } catch (error) {
      if (live()) status.textContent = 'Importazione non riuscita. ' + error.message;
    } finally {
      root.inert = false;
      busy = false;
    }
  }
  function importVoices() {
    task(async live => {
      const files = await chooseLibraryFiles('.zip,.hea,.dat,.txt');
      if (!files.length || !live()) return;
      status.textContent = 'Verifico e converto le registrazioni sul dispositivo…';
      const tracks = await VoicedReader.read(files, (n, count) => {
        if (!live()) throw new Error('Interrotto');
        status.textContent = `Conversione: ${n} di ${count}`;
      });
      if (!live()) return;
      real = tracks;
      positions.real = 0;
      select('real', `${real.length} campioni in memoria · 8 kHz. Non usare le soglie dell’analisi.`);
    });
  }
  function addPersonal() {
    task(async live => {
      const files = await chooseLibraryFiles('.wav,.json');
      if (!files.length || !live()) return;
      if (files.length + book.tracks.length > 32) throw new Error('Massimo 32 campioni.');
      const next = book.tracks.slice();
      for (const file of files) {
        let decoded;
        try { decoded = await Listening.importFile(file, decodeWav); }
        catch { throw new Error('Controlla formato, durata e dimensione. Nessuna modifica.'); }
        for (const signal of decoded) next.push({ ...signal, title: `Campione ${next.length + 1}`, note: '' });
        BookFile.check(next);
      }
      if (!live()) return;
      positions.mine = book.tracks.length;
      book.tracks = next;
      dirty(true);
      select('mine', 'Importazione locale. Salva una copia cifrata prima di uscire dalla Biblioteca.');
    });
  }
  function openBook() {
    if (!discard()) return;
    task(async live => {
      const file = await pickFile('.vlab');
      if (!file || !live()) return;
      const pw = await askPass('Apri la raccolta');
      if (!pw || !live()) return;
      status.textContent = 'Apro la raccolta…';
      let saved;
      try { saved = await BookFile.read(file, pw); }
      catch { throw new Error('Verifica password e file della raccolta. Nessuna modifica.'); }
      if (!live()) return;
      Object.assign(book, saved);
      dirty(false);
      positions.mine = 0;
      select('mine', 'Copia aperta. Per conservare le modifiche salva una nuova copia.');
    });
  }
  function saveBook() {
    if (!book.name.trim()) {
      status.textContent = 'Dai un nome alla raccolta prima di salvarla.';
      tools.querySelector('input').focus();
      return;
    }
    task(async live => {
      const pw = await askPass('Salva una copia cifrata', true,
        'Il file contiene anche le registrazioni. Non condividerlo. Conserva la password separatamente.');
      if (!pw || !live()) return;
      status.textContent = 'Proteggo la raccolta…';
      try {
        const content = await BookFile.pack(book, pw);
        if (!live()) return;
        const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
        download(`Voice-Lab_raccolta_${stamp}.vlab`, content, 'application/octet-stream');
        const confirmSaved = button('Ho verificato il file', () => {
          dirty(false);
          status.textContent = 'Copia confermata. Le modifiche successive richiedono un nuovo salvataggio.';
        });
        fill(status, 'Download avviato. Controlla che il file .vlab sia stato salvato prima di chiudere. ', confirmSaved);
      } catch {
        status.textContent = 'Salvataggio non riuscito. Verifica il supporto Web Crypto e lo spazio disponibile.';
      }
    });
  }
  function clearBook() {
    if (!discard()) return;
    book.tracks = [];
    book.name = '';
    positions.mine = 0;
    dirty(false);
    select('mine', 'Raccolta chiusa. I file sul disco restano intatti.');
  }
  function editField(label, object, key, hint, multiline = false) {
    const field = h(multiline ? 'textarea' : 'input', {
      type: multiline ? null : 'text', rows: multiline ? 3 : null,
      value: object[key], maxlength: multiline ? 600 : 60, autocomplete: 'off', spellcheck: 'false',
      placeholder: hint, 'aria-label': label,
      oninput: () => {
        object[key] = field.value;
        status.textContent = '';
        dirty(true);
      },
    });
    return h('label', { class: 'field' }, label, field);
  }
  function paintTools() {
    if (mode === 'synth') {
      fill(tools, h('div', { class: 'card-head' },
        h('p', null, 'Scegli un numero e prova a riconoscere il fenomeno prima di leggere la spiegazione.'),
        button('Importa da questo dispositivo', addPersonal, { iconName: 'file' })));
      return;
    }
    if (mode === 'real') {
      const how = h('div', { class: 'voice-instructions' },
        h('div', null, h('b', null, '01 · Vai alla fonte'),
          h('p', null, outbound(official, 'Apri PhysioNet'), ' e verifica la ', outbound(terms, 'licenza'), '.')),
        h('div', null, h('b', null, '02 · Scarica lo ZIP'),
          h('p', null, 'In Files scegli “Download the ZIP file”. Non estrarlo e non ricomprimerlo.')),
        h('div', null, h('b', null, '03 · Importa qui'),
          h('p', null, 'Scegli lo ZIP scaricato. Conversione automatica e ascolto offline.')));
      const steps = h('details', { class: 'library-help', open: !real.length },
        h('summary', null, 'Come ottenere le 208 registrazioni'), how,
        h('p', { class: 'source' }, 'In alternativa seleziona insieme intestazione HEA e segnale DAT con lo stesso nome; aggiungi il relativo file -info.txt per l’etichetta. Non occorre importare i file di testo dei campioni.'),
        h('p', { class: 'source' }, 'Indirizzo da copiare nel browser: ', official));
      fill(tools, h('div', { class: 'library-guide' },
        h('div', { class: 'card-head' }, h('h2', null, 'VOICED · Voci italiane su /a/'),
          h('div', { class: 'row' }, real.length > 0 && button('Rimuovi dal programma', () => {
            real = [];
            positions.real = 0;
            select('real', 'Campioni rimossi dalla sessione. Lo ZIP è rimasto sul dispositivo.');
          }), button('Importa ZIP o coppie', importVoices, { kind: 'primary', iconName: 'file' }))),
        steps,
        h('p', { class: 'muted small' }, 'Sito esterno: occorre Internet solo per il download. Nessuna voce reale inclusa. I dati rimangono in memoria fino alla rimozione o all’uscita dalla Biblioteca.'),
        h('p', { class: 'source' }, 'Fonte: Cesari, De Pietro, Marciano, Niri, Sannino e Verde · VOICED 1.0.0 · PhysioNet · DOI 10.13026/C25Q2N · ODC-By 1.0. Rispetta i diritti sulle registrazioni.')));
      return;
    }
    const n = book.tracks.length;
    fill(tools, h('div', { class: 'library-guide' },
      h('div', { class: 'card-head' }, h('h2', null, n ? `${n} di 32 campioni` : 'Crea una raccolta di studio'),
        h('div', { class: 'row' }, button('Apri raccolta', openBook),
          button('Aggiungi WAV o JSON', addPersonal, { kind: 'primary', iconName: 'file', disabled: n >= 32 }))),
      h('p', { class: 'muted small' }, 'Solo materiale autorizzato, senza nomi o dati di assistiti. Seleziona anche più WAV. Le tracce non entrano nell’archivio delle analisi.'),
      n > 0 && h('div', { class: 'book-controls' }, editField('Nome raccolta', book, 'name', 'Es. Timbri e pause'),
        h('div', { class: 'row' }, button('Salva copia cifrata', saveBook, { iconName: 'download' }), button('Chiudi raccolta', clearBook, { kind: 'quiet' })),
        h('span', { class: 'book-state small', role: 'status' }, libraryDirty ? 'Modifiche non salvate' : 'Raccolta in memoria')),
      h('details', { class: 'library-help' }, h('summary', null, 'Formati e salvataggio'),
        h('p', null, 'WAV non compresso da 1 a 8 secondi, 8–48 kHz, mono o stereo (primo canale). Raccolta JSON compatibile a 8 kHz. Massimo 6 MiB per file e 12 MiB di segnale decodificato.'),
        h('p', null, 'Le raccolte restano in memoria finché sei nella Biblioteca. Per riaprirle, salva una copia .vlab protetta da password: include audio, ordine e note. Il programma non recupera password e non modifica i file originali.'))));
  }

  function editTrack(item, index) {
    function move(delta) {
      const target = index + delta;
      book.tracks.splice(index, 1);
      book.tracks.splice(target, 0, item);
      dirty(true);
      status.textContent = '';
      open(target);
    }
    function remove() {
      if (!confirm('Rimuovere questo campione e i suoi appunti dalla raccolta in memoria?')) return;
      book.tracks.splice(index, 1);
      positions.mine = Math.max(0, Math.min(index, book.tracks.length - 1));
      if (!book.tracks.length) book.name = '';
      dirty(!!book.tracks.length);
      select('mine');
    }
    return h('section', { class: 'book-edit' },
      item.sourceId && h('p', { class: 'source book-source' }, `Fonte: VOICED 1.0.0 · ${item.sourceId} · PhysioNet · ODC-By 1.0 · DOI 10.13026/C25Q2N.`),
      editField('Titolo del campione', item, 'title', 'Es. Pausa breve'),
      editField('Appunti di ascolto', item, 'note', 'Che cosa senti? In quale punto cambia la traccia?', true),
      h('div', { class: 'row' },
        button('Sposta prima', () => move(-1), { disabled: index === 0 }),
        button('Sposta dopo', () => move(1), { disabled: index === book.tracks.length - 1 }),
        button('Rimuovi campione', remove, { iconName: 'trash', kind: 'quiet' })));
  }
  async function open(index) {
    const current = ++revision;
    player.stop();
    positions[mode] = index;
    const imported = mode !== 'synth';
    const items = currentList();
    panel.hidden = chooser.hidden = !items.length;
    fill(chooser);
    fill(panel);
    if (!items.length) return;
    const item = items[index];
    if (mode === 'real') {
      const selectTrack = h('select', { 'aria-label': 'Registrazione VOICED', onchange: e => open(Number(e.target.value)) },
        items.map((x, i) => h('option', { value: i, selected: i === index }, `${i + 1} · ${x.record}`)));
      fill(chooser, button('Precedente', () => open(index - 1), { disabled: !index }), selectTrack,
        button('Successiva', () => open(index + 1), { disabled: index === items.length - 1 }),
        button('Casuale', () => open((index + 1 + Math.floor(Math.random() * (items.length - 1))) % items.length), { disabled: items.length < 2 }));
    } else {
      fill(chooser, items.map((_, i) => button(String(i + 1).padStart(2, '0'), () => open(i), {
        'aria-pressed': String(i === index), 'aria-label': `${imported ? 'Campione' : 'Esempio'} ${i + 1}`,
        class: !imported && visited.has(i) ? 'done' : '',
      })));
    }
    const title = mode === 'real' ? `VOICED · ${item.record}` : `${imported ? 'Campione' : 'Esempio'} ${index + 1} di ${items.length}`;
    const heading = h('div', { class: 'card-head' }, h('h2', null, title),
      h('span', { class: 'muted small' }, imported ? `Locale · ${fmt(item.fs / 1000, 2)} kHz` : 'Sintesi · 3 s'));
    const editor = mode === 'mine' && editTrack(item, index);
    const playerArea = h('div', { class: 'library-player' }, h('p', { role: 'status' }, 'Preparo l’ascolto…'));
    fill(panel, heading, playerArea, editor);
    try {
      const sound = imported
        ? { samples: item.samples, fs: item.fs, ...await engine.run('vowel', { samples: item.samples, fs: item.fs, light: true }) }
        : await engine.run('synth', { settings: item.settings });
      if (current !== revision || !panel.isConnected) return;
      const view = new SpectroView({ height: 270, sustained: true, maxFrequency: sound.fs < 10000 ? 4000 : 5000 });
      const metrics = h('dl', { class: 'lab-numbers' },
        ['f0Mean', 'cpps', 'hnr', 'jitterPpq5', 'shimmerLocal', 'breaksDegree'].map(key =>
          h('div', { class: 'lab-number' }, h('dt', null, MEASURES[key].code), h('dd', null, valueText(key, sound.measures[key])))));
      const answer = h('div', { class: 'case-answer', 'aria-live': 'polite' });
      const reveal = () => {
        if (!imported) {
          visited.add(index);
          prefs.set('ascolti-sintetici', [...visited]);
          chooser.children[index].classList.add('done');
        }
        fill(answer, h('div', { class: 'case-reveal' },
          h('h2', null, imported ? 'Guida all’osservazione' : item.title),
          mode === 'real' && h('p', null, h('b', null, 'Etichetta originale VOICED: '), item.category || 'non presente nel materiale importato',
            '. È una descrizione della fonte, non una conclusione dell’app.'),
          h('p', null, imported ? 'Confronta i vuoti di F0 con la forma d’onda. Se il suono continua, la stima può essere incerta. Non dedurre una patologia da questi numeri.' : item.note)),
          mode === 'real' && button('Aggiungi alla mia raccolta', () => {
            if (!confirm('Aggiungere questo audio alla raccolta personale in memoria? Usa la copia solo se autorizzato. La fonte viene conservata; l’etichetta clinica non viene copiata.')) return;
            const next = [...book.tracks, { title: item.record, note: '', sourceId: item.record, samples: item.samples, fs: item.fs }];
            try { BookFile.check(next); }
            catch (error) { status.textContent = error.message; return; }
            positions.mine = next.length - 1;
            book.tracks = next;
            dirty(true);
            select('mine', 'Campione aggiunto in memoria. Puoi annotarlo e salvare la raccolta con password.');
          }, { iconName: 'file' }),
          metrics, h('p', { class: 'muted small' }, 'Valori descrittivi senza soglie cliniche. Il trattino indica una stima non disponibile.'),
          index + 1 < items.length && button('Ascolto successivo', () => {
            open(index + 1);
            chooser.scrollIntoView({ block: 'center' });
            chooser.querySelector('[aria-pressed=true], select')?.focus({ preventScroll: true });
          }, { kind: 'primary' }));
      };
      const labels = { synth: 'Scopri il fenomeno', mine: 'Mostra le misure', real: 'Mostra etichetta e misure' };
      fill(answer, h('p', null, 'Le righe sono continue? Si muovono insieme? Cosa senti nei punti in cui il disegno cambia?'),
        button(labels[mode], reveal, { kind: 'primary' }));
      fill(playerArea, view.element, answer);
      await view.setSound({ samples: sound.samples, fs: sound.fs }, sound.view);
    } catch {
      if (current === revision) fill(playerArea, h('p', { role: 'alert' }, 'Non riesco a elaborare questo campione. Prova un’altra vocale.'));
    }
  }
  select(mode);
}
