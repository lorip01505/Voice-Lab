/* Web Crypto, una chiave non esportabile in memoria per sessione. Mai in localStorage. */
const vault = (() => {
  const encode = new TextEncoder();
  const decode = new TextDecoder();
  const random = size => bytesToBase64(crypto.getRandomValues(new Uint8Array(size)));
  async function derive(passphrase, salt) {
    const raw = await crypto.subtle.importKey('raw', encode.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: base64ToBytes(salt) },
      raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  function params(iv, purpose) {
    return { name: 'AES-GCM', iv: base64ToBytes(iv), additionalData: encode.encode(`Voice-Lab:1:${purpose}`) };
  }
  async function seal(key, payload, purpose) {
    const iv = random(12);
    const sealed = await crypto.subtle.encrypt(params(iv, purpose), key, encode.encode(JSON.stringify(payload)));
    return { iv, sealed: bytesToBase64(new Uint8Array(sealed)) };
  }
  async function open(key, packet, purpose) {
    const plain = await crypto.subtle.decrypt(params(packet.iv, purpose), key, base64ToBytes(packet.sealed));
    return JSON.parse(decode.decode(plain));
  }
  return { derive, seal, open, random };
})();

function encodeExam(exam) {
  const item = x => x && { ...x, samples: bytesToBase64(new Uint8Array(x.samples.buffer, x.samples.byteOffset, x.samples.byteLength)) };
  return { ...exam, vowel: item(exam.vowel), speech: item(exam.speech) };
}
function decodeExam(exam) {
  const item = x => x && { ...x, samples: new Int16Array(base64ToBytes(x.samples).buffer) };
  return { ...exam, vowel: item(exam.vowel), speech: item(exam.speech) };
}

const store = (() => {
  let key = null;
  let meta = null;
  let revision = 0;
  let pending = Promise.resolve();
  let writes = 0;
  let database;
  let accessTimer;
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('voice-lab-vault') : null;
  const dbReady = new Promise((resolve, reject) => {
    const request = indexedDB.open('vocechiara', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('esami')) db.createObjectStore('esami', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('controllo')) db.createObjectStore('controllo');
    };
    request.onblocked = () => toast('Chiudi le altre finestre della vecchia versione per aggiornare l’archivio.', 'errore');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      database = request.result;
      database.onversionchange = () => database.close();
      resolve();
    };
  });
  function read(name, action) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction(name);
      const req = action(tx.objectStore(name));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  const ready = dbReady.then(async () => {
    const status = await read('controllo', s => s.get('status'));
    meta = status?.meta || null;
    revision = status?.revision || 0;
  });
  const locked = () => !!meta && !key;
  ready.catch(() => toast('Archivio non accessibile. Controlla le autorizzazioni locali.', 'errore'));
  const queue = action => {
    const work = pending.then(() => ready).then(action);
    pending = work.catch(() => {});
    return work;
  };
  function persist(action) {
    writes++;
    const done = queue(action).finally(() => {
      writes--;
      syncPending();
    });
    syncPending();
    return done;
  }
  async function rows() {
    if (locked()) throw new Error('Archivio bloccato');
    const current = key;
    const records = await read('esami', s => s.getAll());
    const exams = [];
    for (const record of records) {
      if (current) {
        const decrypted = await vault.open(current, record, record.id);
        if (decrypted.id !== record.id) throw new Error('ID non corrispondente');
        exams.push(decodeExam(decrypted));
      } else {
        if (record.sealed) throw new Error('Riapri l’archivio');
        exams.push(record);
      }
    }
    return exams;
  }
  async function commit(records, remove, next = meta, activeKey = key) {
    if (locked()) throw new Error('Archivio bloccato');
    const packed = [];
    for (const exam of records) {
      packed.push(activeKey ? { id: exam.id, ...await vault.seal(activeKey, encodeExam(exam), exam.id) } : exam);
    }
    // Un solo commit: interruzione, quota esaurita o scrittura concorrente non lasciano una migrazione parziale.
    await new Promise((resolve, reject) => {
      const tx = database.transaction(['esami', 'controllo'], 'readwrite');
      const control = tx.objectStore('controllo');
      const data = tx.objectStore('esami');
      const check = control.get('status');
      check.onsuccess = () => {
        if ((check.result?.revision || 0) !== revision) return tx.abort();
        if (remove) data.delete(remove);
        for (const record of packed) data.put(record);
        control.put({ revision: revision + 1, meta: next }, 'status');
      };
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Archivio modificato altrove. Riapri.'));
    });
    revision++;
  }
  function protect(password) {
    return persist(async () => {
      const salt = vault.random(16);
      const fresh = await vault.derive(password, salt);
      const next = { salt, verifier: await vault.seal(fresh, 'ok', 'verifica') };
      await commit(await rows(), null, next, fresh);
      key = fresh;
      meta = next;
      channel?.postMessage('lock');
      touch();
    });
  }
  async function unlock(password) {
    const fresh = await vault.derive(password, meta.salt);
    if (await vault.open(fresh, meta.verifier, 'verifica') !== 'ok') throw new Error('Accesso negato');
    key = fresh;
    touch();
  }
  function touch() {
    if (!key || document.body.classList.contains('shield')) return;
    clearTimeout(accessTimer);
    accessTimer = setTimeout(() => lock(false), 10 * 60 * 1000);
  }
  async function lock(manual = true) {
    if (manual && (pendingExam() || libraryDirty) && !confirm('La prova o raccolta con modifiche non salvate verrà scartata. Bloccare comunque?')) return;
    if (manual) channel?.postMessage('lock');
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    document.querySelector('.lockscreen')?.remove();
    disposePractice?.();
    player.stop();
    microphone.close();
    document.body.classList.add('shield');
    main.inert = true;
    await pending;
    clearTimeout(accessTimer);
    key = null;
    // Elimina le viste decrittate. Conserva solo la bozza non salvata durante il blocco automatico.
    if (!manual && (pendingExam() || libraryDirty) && meta) {
      clearTimeout(accessTimer);
      return unlockShield();
    }
    leaveLibrary?.(true);
    examPage.exam = newExam();
    syncPending();
    location.reload();
  }
  function unlockShield() {
    const action = button('Sblocca sessione', async () => {
      const password = await askPass('Riprendi la sessione');
      if (password === null) return;
      try {
        await unlock(password);
        shield.remove();
        document.body.classList.remove('shield');
        main.inert = false;
        touch();
        if (libraryDirty && leaveLibrary) return;
        go('esame');
      } catch { toast('Password non corretta.', 'errore'); }
    }, { kind: 'primary' });
    const shield = h('section', { class: 'lockscreen' }, h('h1', null, 'Sessione bloccata'),
      P('Le modifiche non salvate restano solo in memoria.'), action,
      button('Scarta e chiudi la prova', () => lock(true)));
    document.body.append(shield);
  }
  if (channel) channel.onmessage = () => {
    if (document.body.classList.contains('shield')) return;
    if (meta || !pendingExam()) lock(false);
    else toast('Protezione cambiata in un’altra finestra. Esporta la bozza e riapri.', 'errore');
  };
  for (const event of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(event, touch, { passive: true });
  return {
    ready, unlock, lock, protect, locked,
    get enabled() { return !!meta; },
    get saving() { return writes > 0; },
    all: () => queue(rows),
    put: exam => persist(() => commit([exam])),
    remove: id => persist(() => commit([], id)),
    importAll: list => persist(() => commit(list)),
  };
})();

function askPass(title, creating = false, note = '') {
  return new Promise(resolve => {
    const input = h('input', { type: 'password', autocomplete: creating ? 'new-password' : 'current-password', required: true, maxlength: 256 });
    const repeat = h('input', { type: 'password', autocomplete: 'new-password', maxlength: 256 });
    const warning = h('p', { class: 'error', role: 'alert' });
    const modal = h('dialog', { class: 'sheet vault-dialog' }, h('form', { method: 'dialog' },
      h('h2', null, title), note && P(note),
      creating && P('Usa una frase unica di almeno 12 caratteri. **Non è possibile recuperarla** se la dimentichi.'),
      h('label', { class: 'field' }, 'Password', input),
      creating && h('label', { class: 'field' }, 'Ripeti la password', repeat), warning,
      h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn btn-primary' }, creating ? 'Conferma' : 'Sblocca'), button('Annulla', () => modal.close()))));
    let answer = null;
    modal.querySelector('form').onsubmit = event => {
      event.preventDefault();
      if (creating && (input.value.trim().length < 12 || input.value !== repeat.value)) {
        warning.textContent = 'Controlla la lunghezza e la corrispondenza delle password.';
        return;
      }
      answer = input.value;
      modal.close();
    };
    modal.onclose = () => {
      input.value = repeat.value = '';
      modal.remove();
      resolve(answer);
    };
    document.body.append(modal);
    modal.showModal();
    input.focus();
  });
}

function vaultControls() {
  const enabled = store.enabled;
  const protect = button(enabled ? 'Cambia password' : 'Proteggi archivio', async () => {
    if (enabled) {
      const current = await askPass('Conferma la password attuale');
      if (!current) return;
      try { await store.unlock(current); }
      catch { return toast('Password attuale non valida.', 'errore'); }
    }
    const password = await askPass(enabled ? 'Nuova password' : 'Cifra tutti gli esami', true,
      'Fai prima una copia di sicurezza e chiudi le altre finestre. Vengono convertiti anche gli esami esistenti. Non aprire più il vecchio programma sullo stesso archivio. Le vecchie copie restano invariate.');
    if (!password) return;
    protect.disabled = true;
    try {
      await store.protect(password);
      toast('Archivio cifrato. Conserva la password in un posto sicuro.');
      render();
    } catch {
      toast('Conversione non completata. Verifica spazio e altre finestre. Riapri la pagina.', 'errore');
      protect.disabled = false;
    }
  });
  return h('section', { class: 'vault-panel' }, h('div', null,
    h('b', null, enabled ? 'Archivio cifrato · sbloccato' : 'Archivio locale non cifrato'),
    h('p', { class: 'muted small' }, enabled ? 'Blocco dopo 10 minuti di inattività. PDF, WAV e CSV non sono protetti.' : 'Proteggi audio, codici, misure e annotazioni con una password.')),
    h('div', { class: 'row' }, protect, enabled && button('Blocca ora', () => store.lock(), { kind: 'primary' })));
}

async function accessPage(route, show) {
  fill(main, h('p', { class: 'page' }, 'Apro l’archivio locale…'));
  try {
    await store.ready;
    if (location.hash !== route) return;
    if (!store.locked()) return await show();
    fill(main, h('div', { class: 'page' }, h('section', { class: 'card gate' }, h('span', { class: 'eyebrow' }, 'Protezione locale'),
      h('h1', null, 'Archivio bloccato'), P('Per accedere alle analisi, inserisci la password locale. Studio ed esercizi restano disponibili.'),
      button('Apri con password', async () => {
        const pw = await askPass('Sblocca archivio');
        if (!pw) return;
        try {
          await store.unlock(pw);
          render();
        } catch { toast('Password non corretta o archivio illeggibile.', 'errore'); }
      }, { kind: 'primary' }))));
  } catch {
    fill(main, h('div', { class: 'page' }, h('h1', null, 'Archivio non disponibile'), P('Verifica i permessi di archiviazione e chiudi eventuali altre finestre. Non cancellare i dati.')));
  }
}
