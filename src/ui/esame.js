/* Percorso dell'esame: persona, registrazione, risultato. */

const PHRASES = ['Il nuovo libro verde è sulla scatola.', 'L’uomo e la donna mangiano le uova.'];

const newExam = () => ({
  id: crypto.randomUUID(),
  time: Date.now(),
  person: { code: '', sex: '', birthYear: null },
  noiseDb: null,
  filters: [],
  vowel: null,
  speech: null,
  indices: null,
  girbas: {},
  extras: { tmf: [], s: null, z: null },
  notes: '',
  keep: false,
  saved: false,
});

const examPage = {
  exam: newExam(),
  result: false,

  start(person) {
    if (!this.allowReplace()) return;
    this.exam = newExam();
    if (person) this.exam.person = { ...person };
    this.result = false;
    go('esame');
  },

  allowReplace() {
    return !pendingExam() || confirm('Scartare la prova non salvata?');
  },

  open(exam) {
    if (!this.allowReplace()) return;
    this.exam = exam;
    this.exam.saved = true;
    this.result = true;
    go('esame');
  },

  render(root) {
    if (this.result) renderResult(root, this.exam);
    else renderCapture(root, this.exam);
  },
};

// ----------------------------------------------------------- registrazione --

function renderCapture(root, exam) {
  const personCard = renderPerson(exam);
  const micCard = renderMicrophone(exam, () => tasks.forEach((t) => t.refresh()));
  const analyze = button('Analizza la voce', () => runAnalysis(root, exam), { kind: 'primary', disabled: true });
  const status = h('p', { class: 'muted' });
  const update = () => {
    analyze.disabled = !exam.vowel;
    status.textContent = !exam.vowel
      ? 'Serve almeno la vocale. Con la lettura ottieni anche gli indici AVQI e ABI.'
      : exam.speech
        ? 'Tutto pronto.'
        : 'Puoi già analizzare la vocale; aggiungi la lettura per avere anche AVQI e ABI.';
  };
  const tasks = [
    renderTask({
      exam,
      key: 'vowel',
      number: 1,
      title: 'Vocale /a/ tenuta',
      instruction: 'Chiedi di dire «aaa» con altezza e volume di tutti i giorni, tenendola ferma per 5 secondi.',
      prompt: h('div', { class: 'prompt prompt-vowel' }, 'aaaaa…'),
      micCard,
      update,
    }),
    renderTask({
      exam,
      key: 'speech',
      number: 2,
      title: 'Lettura di due frasi',
      instruction: 'Fai leggere le frasi a voce normale, una dopo l’altra. Sono le 25 sillabe su cui è tarata la soglia italiana dell’AVQI: non cambiarle.',
      prompt: h('div', { class: 'prompt' }, PHRASES.map((p) => h('p', null, p))),
      micCard,
      update,
    }),
  ];
  update();
  fill(
    root,
    h(
      'div',
      { class: 'page' },
      h('header', { class: 'page-head' }, h('h1', null, 'Nuovo esame'), h('p', null, 'Beta per studio e ricerca, non per uso clinico. Usa solo audio autorizzato, senza dati di assistiti. Elaborazione locale.')),
      h(
        'div',
        { class: 'capture' },
        h('div', { class: 'capture-main' }, tasks.map((t) => t.element), h('div', { class: 'analyze-row' }, analyze, status)),
        h('aside', { class: 'capture-side' }, micCard.element, personCard)
      )
    )
  );
}

function renderPerson(exam) {
  const list = h('datalist', { id: 'codici' });
  const people = new Map();
  store.all().then((all) => {
    for (const item of all) people.set(item.person.code, item.person);
    const codes = [...new Set(all.map((e) => e.person.code).filter(Boolean))];
    fill(list, codes.map((code) => h('option', { value: code })));
  });
  const year = new Date().getFullYear();
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Persona'),
    h(
      'label',
      { class: 'field' },
      h('span', null, 'Codice o iniziali'),
      h('input', {
        type: 'text',
        value: exam.person.code,
        list: 'codici',
        autocomplete: 'off',
        placeholder: 'es. MR-014',
        oninput: event => { exam.person.code = event.target.value.trim(); },
        onchange: event => {
          const known = people.get(exam.person.code);
          if (known && !exam.person.sex) {
            exam.person.sex = known.sex;
            exam.person.birthYear = known.birthYear;
            event.target.closest('section').replaceWith(renderPerson(exam));
          }
        },
      }),
      list,
      h('small', null, 'Usa un codice, non il nome completo: ritroverai qui gli esami successivi.')
    ),
    h(
      'div',
      { class: 'field' },
      h('span', null, 'Voce di riferimento'),
      segmented(
        'Voce di riferimento',
        [
          ['female', 'Donna'],
          ['male', 'Uomo'],
          ['', 'Non indicata'],
        ],
        exam.person.sex,
        (value) => (exam.person.sex = value)
      )
    ),
    h(
      'label',
      { class: 'field' },
      h('span', null, 'Anno di nascita'),
      h('input', {
        type: 'number',
        min: 1900,
        max: year,
        inputmode: 'numeric',
        value: exam.person.birthYear || '',
        placeholder: 'facoltativo',
        oninput: (event) => {
          const value = Number(event.target.value);
          exam.person.birthYear = value >= 1900 && value <= year ? value : null;
        },
      })
    ),
    h(
      'label',
      { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: exam.keep,
        onchange: (event) => {
          exam.keep = event.target.checked;
        },
      }),
      h('span', null, 'Salva esame e audio in archivio', h('small', null, 'Resta su questo computer. Serve il consenso della persona.'))
    )
  );
}

function micBusy() {
  return !!document.querySelector('.capture[data-recording]');
}
function lockMic(on) {
  const panel = document.querySelector('.capture');
  if (!panel) return;
  panel.toggleAttribute('data-recording', on);
  panel.querySelectorAll('.task-actions button, .capture-side button, .capture-side select, .analyze-row button').forEach(button => {
    if (on) {
      button.dataset.previouslyDisabled = String(button.disabled);
      button.disabled = true;
    } else if (button.dataset.previouslyDisabled !== undefined) {
      button.disabled = button.dataset.previouslyDisabled === 'true';
      delete button.dataset.previouslyDisabled;
    }
  });
}

function renderMicrophone(exam, onchange) {
  const meter = new LevelMeter();
  const select = h('select', { 'aria-label': 'Microfono', hidden: true, onchange: () => {
    microphone.close();
    exam.noiseDb = null;
    prefs.set('microfono', select.value);
    fill(result);
    message.textContent = 'Microfono cambiato: misura di nuovo il silenzio.';
  } });
  const message = h('p', { class: 'muted' }, 'Prima di iniziare misura il rumore della stanza: bastano 2 secondi di silenzio.');
  const testButton = button('Misura il silenzio', () => testNoise(), { iconName: 'mic' });
  const result = h('div', { class: 'mic-result' });
  let ready = false;

  async function connect(deviceId) {
    try {
      const settings = await microphone.open(deviceId || prefs.get('microfono', null));
      exam.filters = microphone.filters;
      const devices = await microphone.devices();
      fill(select, devices.map((d) => h('option', { value: d.deviceId, selected: d.deviceId === settings.deviceId }, d.label || 'Microfono')));
      select.hidden = devices.length < 2;
      ready = true;
      return true;
    } catch (error) {
      if (error.name === 'OverconstrainedError') {
        prefs.set('microfono', null);
        return connect(null);
      }
      message.textContent = microphoneError(error);
      message.className = 'error';
      return false;
    }
  }

  async function testNoise() {
    if (micBusy()) return;
    lockMic(true);
    if (!(await connect(select.value)) || !testButton.isConnected) {
      if (testButton.isConnected) lockMic(false);
      return;
    }
    message.className = 'muted';
    message.textContent = 'Silenzio… sto ascoltando la stanza.';
    const session = microphone.record((peak) => meter.push(peak));
    await new Promise((r) => setTimeout(r, 2300));
    if (!testButton.isConnected) return;
    const { samples, fs } = session.stop();
    microphone.close();
    meter.reset();
    lockMic(false);
    const usable = samples.slice(Math.round(0.3 * fs));
    const levels = [];
    const size = Math.round(0.05 * fs);
    for (let i = 0; i + size <= usable.length; i += size) {
      let sum = 0;
      for (let k = i; k < i + size; k++) sum += usable[k] ** 2;
      levels.push(10 * Math.log10(sum / size + 1e-12));
    }
    exam.noiseDb = Math.max(-110, median(levels));
    const [kind, text] =
      exam.noiseDb < -58
        ? ['ok', 'Stanza silenziosa: puoi registrare.']
        : exam.noiseDb < -48
          ? ['limite', 'Rumore accettabile. Se puoi, spegni ventole e climatizzatore.']
          : ['fuori', 'Troppo rumore: cerca la fonte e riprova, altrimenti i numeri non saranno affidabili.'];
    fill(result, h('p', { class: `note note-${kind}` }, icon(STATUS_ICON[kind], 18), h('span', null, text)));
    message.textContent = 'La verifica definitiva arriva dopo la registrazione, confrontando voce e rumore.';
    onchange();
  }

  return {
    connect: () => (ready && microphone.settings.fs ? Promise.resolve(true) : connect(select.value)),
    meter,
    element: h(
      'section',
      { class: 'card' },
      h('h2', null, 'Microfono'),
      message,
      select,
      meter.element,
      testButton,
      result,
      h(
        'details',
        { class: 'explain' },
        h('summary', null, 'Come sistemarlo'),
        h(
          'ul',
          null,
          h('li', null, 'Sempre alla stessa distanza: circa 30 cm da tavolo, 4–10 cm di lato alla bocca se è ad archetto.'),
          h('li', null, 'Meglio un microfono USB o con interfaccia di quello interno al portatile.'),
          h('li', null, 'Lontano da muri e vetri, con telefono e ventole spenti.')
        )
      )
    ),
  };
}

function renderTask({ exam, key, number, title, instruction, prompt, micCard, update }) {
  const isVowel = key === 'vowel';
  const body = h('div', { class: 'task-body' });
  const element = h(
    'section',
    { class: 'card task' },
    h('div', { class: 'task-head' }, h('span', { class: 'task-number' }, number), h('div', null, h('h2', null, title), h('p', null, instruction))),
    prompt,
    body
  );

  const idle = () =>
    fill(
      body,
      h(
        'div',
        { class: 'task-actions' },
        h('button', { type: 'button', class: 'btn btn-record', onclick: record }, h('span', { class: 'dot' }), 'Registra'),
        button('Carica un file audio', upload, { kind: 'quiet', iconName: 'file' })
      )
    );

  async function record() {
    player.stop();
    if (micBusy()) return;
    lockMic(true);
    if (!(await micCard.connect()) || !body.isConnected) {
      if (!body.isConnected) return;
      lockMic(false);
      micCard.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const meter = new LevelMeter();
    const timer = h('span', { class: 'timer' }, '0,0 s');
    const hint = h('span', { class: 'muted' }, isVowel ? 'Continua fino ad almeno 4 secondi.' : 'Leggi le due frasi, poi ferma.');
    const spectrum = liveSpectrum();
    const session = microphone.record((peak, seconds) => {
      spectrum.paint(seconds);
      meter.push(peak);
      timer.textContent = `${fmt(seconds, 1)} s`;
      if (isVowel && seconds > 4.5) hint.textContent = 'Basta così: puoi fermare.';
      if (seconds > 60) finish();
    });
    let finished = false;
    const finish = async () => {
      if (finished) return;
      finished = true;
      if (!body.isConnected) return;
      const sound = session.stop();
      lockMic(false);
      const filters = microphone.filters;
      microphone.close();
      await accept(sound, { compressed: false, filters, noiseDb: exam.noiseDb, dropped: sound.dropped });
    };
    fill(
      body,
      h('div', { class: 'recording' }, h('div', { class: 'recording-row' }, h('button', { type: 'button', class: 'btn btn-stop', onclick: finish }, icon('stop', 18), 'Ferma'), timer, hint), meter.element, spectrum.element)
    );
    body.querySelector('.btn-stop').focus();
  }

  async function upload() {
    const file = await pickFile('audio/*,.wav,.mp3,.m4a,.flac,.ogg');
    if (file) await load(file);
  }

  async function load(file) {
    if (micBusy()) return;
    try {
      if (file.size > 50000000) {
        toast('File troppo grande. Usa un estratto di massimo 60 secondi e 50 MB.', 'errore');
        return;
      }
      const sound = await readAudioFile(file);
      if (sound.samples.length > sound.fs * 60 || !sound.samples.every(Number.isFinite)) {
        toast('Audio non valido o troppo lungo: scegli un estratto entro 60 secondi.', 'errore');
        return;
      }
      await accept(sound, { compressed: sound.compressed, filters: [], noiseDb: null, imported: true });
    } catch {
      toast('Non riesco a leggere questo file. Prova con un WAV.', 'errore');
    }
  }

  async function accept(sound, origin) {
    if (sound.samples.length < sound.fs * 0.6) {
      toast('Registrazione troppo breve: riprova.', 'errore');
      idle();
      return;
    }
    fill(body, h('p', { class: 'muted' }, 'Controllo la registrazione…'));
    const { samples, fs } = sound;
    let from = 0;
    let to = samples.length / fs;
    if (isVowel) [from, to] = await engine.run('segment', { samples, fs });
    else {
      const parts = await engine.run('sounding', { samples, fs });
      if (parts.length) {
        from = Math.max(0, parts[0][0] - 0.1);
        to = Math.min(to, parts[parts.length - 1][1] + 0.1);
      }
    }
    exam[key] = { samples, fs, from, to, ...origin };
    syncPending();
    await check();
    show();
    update();
  }

  async function check() {
    const item = exam[key];
    item.quality = await engine.run('quality', { samples: item.samples, fs: item.fs, noiseDb: item.noiseDb, pauses: !isVowel, segment: isVowel ? [item.from, item.to] : null });
    if (isVowel) item.quality.duration = item.to - item.from;
    item.judge = judgeQuality(item.quality, { task: isVowel ? 'vocale' : 'lettura', filters: item.filters, compressed: item.compressed, dropped: item.dropped });
  }

  function show() {
    const item = exam[key];
    const issues = h('div', { class: 'issues' }, renderIssues(item));
    const picker = new SegmentPicker({
      selectable: isVowel && item.samples.length / item.fs > 3.05,
      onchange: async (from, to) => {
        item.from = from;
        item.to = to;
        await check();
        fill(issues, renderIssues(item));
      },
    });
    picker.set(item, item.from, item.to);
    const play = h('button', { type: 'button', class: 'btn btn-play' }, icon('play', 18), 'Ascolta');
    play.onclick = () => {
      if (player.active?.owner === item) return player.stop();
      player.play({ samples: item.samples, fs: item.fs, from: item.from, to: item.to, owner: item, onstop: () => fill(play, icon('play', 18), 'Ascolta') });
      fill(play, icon('stop', 18), 'Ferma');
    };
    fill(
      body,
      picker.element,
      isVowel && picker.selectable && h('p', { class: 'muted small' }, 'Ho scelto i 3 secondi centrali. Trascina la finestra se cade su un colpo di tosse o su un attacco.'),
      issues,
      h(
        'div',
        { class: 'task-actions' },
        play,
        button('Rifai', () => {
          exam[key] = null;
          syncPending();
          player.stop();
          idle();
          update();
        })
      )
    );
  }

  element.addEventListener('dragover', (event) => {
    event.preventDefault();
    element.classList.add('drop');
  });
  element.addEventListener('dragleave', () => element.classList.remove('drop'));
  element.addEventListener('drop', (event) => {
    event.preventDefault();
    element.classList.remove('drop');
    if (event.dataTransfer.files[0]) load(event.dataTransfer.files[0]);
  });

  if (exam[key]) queueMicrotask(show);
  else idle();
  return { element, load, refresh() {} };
}

function renderIssues({ judge, quality }) {
  if (!judge) return null;
  if (!judge.issues.length) {
    return h('p', { class: 'note note-ok' }, icon('check', 18), h('span', null, `Registrazione buona: la voce supera il rumore di ${fmt(quality.snr, 0)} dB.`));
  }
  return judge.issues.map((issue) =>
    h('p', { class: `note note-${issue.level === 2 ? 'fuori' : 'limite'}` }, icon(issue.level === 2 ? 'cross' : 'warn', 18), h('span', null, h('strong', null, issue.text), ' ', issue.fix))
  );
}

// ----------------------------------------------------------------- analisi --

async function runAnalysis(root, exam) {
  player.stop();
  microphone.close();
  const step = h('p', { class: 'muted' }, 'Misuro la vocale…');
  fill(root, h('div', { class: 'page working' }, h('div', { class: 'pulse', 'aria-hidden': 'true' }), h('h1', null, 'Analisi in corso'), step));
  const labels = {
    parlato: 'Cerco i tratti sonori nella lettura…',
    cepstrum: 'Misuro la nitidezza delle armoniche…',
    periodi: 'Confronto i cicli di vibrazione…',
    spettro: 'Misuro lo spettro…',
    soffio: 'Misuro l’aria nella voce…',
  };
  try {
    const { vowel, speech } = exam;
    const jobs = [engine.run('vowel', { samples: vowel.samples, fs: vowel.fs, from: vowel.from, to: vowel.to, sex: exam.person.sex })];
    if (speech) {
      const part = speech.samples.slice(Math.round(speech.from * speech.fs), Math.round(speech.to * speech.fs));
      jobs.push(
        engine.run('indices', { speech: part, speechFs: speech.fs, vowel: vowel.samples, vowelFs: vowel.fs, from: vowel.from, to: vowel.to }, (name) => (step.textContent = labels[name] || step.textContent)),
        engine.run('view', { samples: part, fs: speech.fs, sex: exam.person.sex })
      );
      speech.samples = part;
      speech.from = 0;
      speech.to = part.length / speech.fs;
    }
    const [vowelResult, indices, speechView] = await Promise.all(jobs);
    Object.assign(vowel, vowelResult);
    vowel.judge = judgeQuality(vowel.quality, { task: 'vocale', filters: vowel.filters, compressed: vowel.compressed, dropped: vowel.dropped, voicedShare: vowel.measures.voicedShare, semitones: vowel.measures.f0Semitones });
    exam.indices = indices && Number.isFinite(indices.avqi) && Number.isFinite(indices.abi) ? indices : null;
    if (speech) {
      speech.view = speechView;
      speech.judge = judgeQuality(speech.quality, { task: 'lettura', filters: speech.filters, compressed: speech.compressed, dropped: speech.dropped, voiced: indices ? indices.voicedDuration : 0 });
    }
    exam.time = Date.now();
    exam.summary = interpret(exam);
    if (exam.keep) await saveExam(exam);
    if (exam !== examPage.exam) return;
    examPage.result = true;
    syncPending();
    if (!step.isConnected) return;
    renderResult(root, exam);
    window.scrollTo(0, 0);
  } catch (error) {
    if (!step.isConnected) return;
    console.error(error);
    fill(
      root,
      h('div', { class: 'page working' }, h('h1', null, 'L’analisi non è riuscita'), h('p', null, 'Nella registrazione non trovo una voce misurabile. Riascoltala: se è molto debole o quasi solo soffio, ripeti più vicino al microfono.'), button('Torna alla registrazione', () => renderCapture(root, exam), { kind: 'primary' }))
    );
  }
}

/** Nell'archivio l'audio occupa 2 byte per campione. */
function packExam(exam) {
  const pack = (item) => item && { ...item, samples: item.samples instanceof Int16Array ? item.samples : toInt16(item.samples) };
  return { ...exam, vowel: pack(exam.vowel), speech: pack(exam.speech) };
}
function unpackExam(exam) {
  const unpack = (item) => item && { ...item, samples: item.samples instanceof Int16Array ? fromInt16(item.samples) : item.samples };
  return { ...exam, vowel: unpack(exam.vowel), speech: unpack(exam.speech) };
}
async function saveExam(exam) {
  try {
    const completed = store.put({ ...packExam(exam), saved: true });
    syncPending();
    await completed;
    exam.saved = true;
    syncPending();
  } catch {
    exam.saved = false;
    syncPending();
    toast('Salvataggio non riuscito. Controlla lo spazio, le altre finestre e la copia di sicurezza.', 'errore');
  }
}

// --------------------------------------------------------------- risultato --

const VOWEL_KEYS = ['cpps', 'gne', 'hnr', 'jitterPpq5'];

function vowelSegment(exam) {
  const { samples, fs, from, to } = exam.vowel;
  return { samples: samples.slice(Math.round(from * fs), Math.round(to * fs)), fs };
}

function worstLevel(exam) {
  return Math.max(exam.vowel?.judge?.level ?? 0, exam.speech?.judge?.level ?? 0);
}

function renderResult(root, exam) {
  const measures = exam.vowel.measures;
  const summary = interpret(exam);
  const level = worstLevel(exam);
  const usable = !summary.unmeasurable && level < 2;
  const save = () => {
    if (exam.saved) saveExam(exam).then(() => { unsaved.hidden = exam.saved; });
  };
  const unsaved = h('section', { class: 'unsaved no-print', hidden: exam.saved }, h('span', null, 'Esame non salvato: se chiudi la pagina va perso.'), button('Salva in archivio', async () => {
    if (!confirm('Salvare questo esame e l’audio in locale? Assicurati di avere il consenso. Controlla lo stato di protezione in Archivio.')) return;
    await saveExam(exam);
    unsaved.hidden = exam.saved;
    if (exam.saved) toast('Salvato nell’archivio di questo computer.');
  }));
  const person = exam.person.code || 'Senza codice';

  const issues = [
    ...(exam.vowel.judge?.issues || []).map((i) => ({ ...i, where: 'Vocale' })),
    ...(exam.speech?.judge?.issues || []).map((i) => ({ ...i, where: 'Lettura' })),
  ];
  const reliability = h(
    'section',
    { class: `reliability reliability-${level}` },
    icon(level === 0 ? 'check' : level === 1 ? 'warn' : 'cross', 22),
    h(
      'div',
      null,
      h('strong', null, level === 0 ? 'Registrazione affidabile' : level === 1 ? 'Registrazione utilizzabile, con cautela' : 'Registrazione non affidabile: meglio rifarla'),
      exam.vowel.quality.snr !== null && h('span', null, ` Voce sopra il rumore di ${fmt(exam.vowel.quality.snr, 0)} dB${exam.vowel.quality.noiseSource === 'stimato' ? ' (stima)' : ''}.`),
      issues.length > 0 && h('ul', null, issues.map((i) => h('li', null, h('b', null, `${i.where}. `), i.text, ' ', i.fix)))
    )
  );

  const verdict = h(
    'section',
    { class: `verdict verdict-${usable ? summary.tone : 'sospeso'}` },
    h('div', { class: 'verdict-text' }, h('h2', null, usable || summary.unmeasurable ? summary.title : 'Nessun giudizio: registrazione da rifare'), usable || summary.unmeasurable ? h('ul', null, summary.points.map((p) => h('li', null, rich(p)))) : h('p', null, 'Con questi difetti i numeri possono ingannare. Li trovi in fondo, in «Tutti i numeri», solo per controllo.'))
  );

  const viewer = new SpectroView({ height: 320, sustained: true });
  const inspector = h('section', { class: 'card inspector' });
  const viewerCard = h('section', { class: 'card card-viewer' }, h('div', { class: 'card-head' }, h('h2', null, 'La voce disegnata'), exam.speech && segmented('Registrazione', [['vowel', 'Vocale'], ['speech', 'Lettura']], 'vowel', (which) => {
    viewer.options.sustained = which === 'vowel';
    player.stop();
    const sound = which === 'vowel' ? vowelSegment(exam) : { samples: exam.speech.samples, fs: exam.speech.fs };
    viewer.setSound(sound, exam[which].view);
    fill(inspector, timeline(sound, exam[which].view.track, which === 'vowel' ? 'vocale' : 'lettura', viewer, exam, which, save));
  })), viewer.element);

  const row = (key, value) => {
    const m = MEASURES[key];
    const reference = m.limit !== undefined ? `${m.better === 'low' ? '≤' : '≥'} ${fmt(m.limit, 2)}` : m.guide || '–';
    return h('tr', null, h('th', { scope: 'row' }, m.name, h('small', null, m.en)), h('td', { class: 'num' }, valueText(key, value)), h('td', { class: 'num ref' }, reference), h('td', null, usable && m.limit !== undefined && Number.isFinite(value) ? statusTag(statusOf(key, value)) : ''), h('td', { class: 'what' }, m.what));
  };
  const table = h(
    'details',
    { class: 'card all-numbers' },
    h('summary', null, h('h2', null, 'Tutti i numeri'), h('span', { class: 'muted' }, 'con i nomi inglesi usati da Praat e VOXplot')),
    h(
      'div',
      { class: 'table-wrap' },
      h(
        'table',
        null,
        h('thead', null, h('tr', null, ['Misura', 'Valore', 'Riferimento', 'Esito', 'Che cosa dice'].map((t, i) => h('th', { scope: 'col', class: i === 1 || i === 2 ? 'num' : null }, t)))),
        exam.indices && h('tbody', null, h('tr', { class: 'group' }, h('th', { colspan: 5 }, 'Vocale e lettura insieme')), ['avqi', 'abi'].map((k) => row(k, exam.indices[k])), exam.indices.voxplot && h('tr', null, h('th', { scope: 'row' }, 'AVQI come in VOXplot', h('small', null, 'AVQI, VOXplot procedure')), h('td', { class: 'num' }, fmt(exam.indices.voxplot.avqi, 2)), h('td', { class: 'num ref' }, '–'), h('td', null, ''), h('td', { class: 'what' }, 'Per confrontarti con chi usa VOXplot, che cerca i cicli in modo un po’ diverso dallo script originale. Il giudizio usa il valore originale, quello della validazione italiana.'))),
        h('tbody', null, h('tr', { class: 'group' }, h('th', { colspan: 5 }, `Vocale tenuta (${fmt(exam.vowel.to - exam.vowel.from, 1)} s)`)), ['f0Mean', 'f0Sd', 'cpps', 'gne', 'hnr', 'jitterPpq5', 'jitterLocal', 'shimmerLocal', 'shimmerDb', 'psd', 'breaksDegree', 'hnrd', 'hfno', 'h1h2', 'slope', 'tilt'].map((k) => row(k, measures[k])))
      )
    )
  );

  const history = h('section', { class: 'card', hidden: true });
  fillHistory(history, exam);

  fill(
    root,
    h(
      'div',
      { class: 'page result' },
      h(
        'header',
        { class: 'page-head result-head' },
        h('div', null, h('h1', null, person), h('p', null, `Esame del ${fmtDateTime(exam.time)}`, exam.person.birthYear ? `, nascita ${exam.person.birthYear}` : '', exam.person.sex ? `, voce ${exam.person.sex === 'male' ? 'maschile' : 'femminile'}` : '')),
        h(
          'div',
          { class: 'head-actions no-print' },
          button('Report PDF', () => prepareReport(exam, viewer, table, usable), { kind: 'primary', iconName: 'print' }),
          button('Dati e audio', () => exportExam(exam), { iconName: 'download' }),
          button('Nuovo esame', () => examPage.start())
        )
      ),
      unsaved,
      reliability,
      verdict,
      !usable
        ? null
        : exam.indices
        ? h('div', { class: 'two' }, ['avqi', 'abi'].map((k) => h('section', { class: 'card' }, gauge(k, exam.indices[k], { big: true }), explain(k))))
        : h('p', { class: 'note note-limite' }, icon('warn', 18), h('span', null, exam.speech ? 'Con queste registrazioni AVQI e ABI non si possono calcolare: guarda le segnalazioni qui sopra.' : 'Senza la lettura delle due frasi non si calcolano AVQI e ABI.')),
      viewerCard,
      inspector,
      usable && h('section', { class: 'card' }, h('h2', null, 'Profilo della vocale'), h('p', { class: 'muted' }, 'La fascia verde è la zona entro la soglia; il segno è questa voce.'), h('div', { class: 'profile' }, VOWEL_KEYS.map((k) => h('div', null, gauge(k, measures[k]), explain(k))))),
      h('section', { class: 'card checks' }, h('h2', null, 'Che cosa verificare adesso'), h('ul', null, (usable || summary.unmeasurable ? summary.checks : ['Correggi i difetti segnalati in alto e **ripeti la registrazione**.', 'Se il difetto è nella voce e non nella registrazione, descrivi ciò che senti e vedi: i numeri qui non aiutano.']).map((c) => h('li', null, rich(c))))),
      history,
      h('div', { class: 'two' }, renderGirbas(exam, save), renderExtras(exam, save)),
      h('section', { class: 'card' }, h('h2', null, 'Note'), h('textarea', { rows: 4, 'aria-label': 'Note', placeholder: 'Impressione all’ascolto, sforzo, respirazione, abitudini vocali…', oninput: (event) => { exam.notes = event.target.value; save(); } }, exam.notes || '')),
      table,
      h('p', { class: 'disclaimer' }, 'Voice-Lab · Beta didattica non validata per uso clinico. Le misure descrivono il suono e non costituiscono una diagnosi.')
    )
  );
  const segment = vowelSegment(exam);
  viewer.setSound(segment, exam.vowel.view);
  fill(inspector, timeline(segment, exam.vowel.view.track, 'vocale', viewer, exam, 'vowel', save));
}

function debounce(action, wait) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => action(...args), wait);
  };
}

function renderGirbas(exam, save) {
  const items = [
    ['G', 'Grado generale'],
    ['I', 'Instabilità'],
    ['R', 'Ruvidità'],
    ['B', 'Soffio'],
    ['A', 'Debolezza (astenia)'],
    ['S', 'Sforzo'],
  ];
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Il tuo ascolto: GIRBAS'),
    h('p', { class: 'muted' }, '0 assente, 1 lieve, 2 moderato, 3 severo.'),
    h(
      'div',
      { class: 'girbas' },
      items.map(([key, label]) =>
        h('div', { class: 'girbas-row' }, h('span', null, h('b', null, key), ` ${label}`), segmented(label, [0, 1, 2, 3].map((n) => [n, String(n)]), exam.girbas?.[key], (value) => {
          exam.girbas = { ...exam.girbas, [key]: value };
          save();
        }))
      )
    )
  );
}

function stopwatch(label, onresult) {
  let started = 0;
  let timer = 0;
  const node = h('button', { type: 'button', class: 'btn btn-secondary stopwatch' }, label);
  node.onclick = () => {
    if (!started) {
      started = performance.now();
      node.classList.add('running');
      timer = setInterval(() => {
        if (!node.isConnected) return clearInterval(timer);
        node.textContent = `Ferma: ${fmt((performance.now() - started) / 1000, 1)} s`;
      }, 80);
    } else {
      clearInterval(timer);
      const seconds = (performance.now() - started) / 1000;
      started = 0;
      node.classList.remove('running');
      node.textContent = label;
      onresult(seconds);
    }
  };
  return node;
}

function renderExtras(exam, save) {
  const extras = (exam.extras ||= { tmf: [], s: null, z: null });
  const tmfOut = h('p', { class: 'extra-out' });
  const szOut = h('p', { class: 'extra-out' });
  const show = () => {
    const best = Math.max(0, ...extras.tmf);
    tmfOut.textContent = extras.tmf.length ? `Prove: ${extras.tmf.map((t) => fmt(t, 1)).join(' – ')} s. Migliore: ${fmt(best, 1)} s.` : 'Fai tre prove e tieni la migliore. Consueto negli adulti: 15–25 s le donne, 25–35 s gli uomini.';
    if (extras.s && extras.z) {
      const ratio = extras.s / extras.z;
      szOut.textContent = `/s/ ${fmt(extras.s, 1)} s, /z/ ${fmt(extras.z, 1)} s: rapporto ${fmt(ratio, 2)}. ${ratio >= 1.4 ? 'Da 1,4 in su può indicare che le corde non chiudono bene.' : 'Sotto 1,4: nella norma.'}`;
    } else szOut.textContent = extras.s || extras.z ? `Manca ancora la ${extras.s ? '/z/' : '/s/'}.` : 'Cronometra la /s/ (sorda) e la /z/ (sonora) più lunghe possibile.';
  };
  show();
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Prove col cronometro'),
    h('h3', null, 'Tempo massimo fonatorio'),
    tmfOut,
    h('div', { class: 'row no-print' }, stopwatch('Avvia /a/', (t) => { extras.tmf = [...extras.tmf, t].slice(-3); show(); save(); }), extras.tmf.length > 0 && button('Azzera', () => { extras.tmf = []; show(); save(); }, { kind: 'quiet' })),
    h('h3', null, 'Rapporto s/z'),
    szOut,
    h('div', { class: 'row no-print' }, stopwatch('Avvia /s/', (t) => { extras.s = t; show(); save(); }), stopwatch('Avvia /z/', (t) => { extras.z = t; show(); save(); }))
  );
}

async function fillHistory(node, exam) {
  if (!exam.person.code) return;
  const all = (await store.all()).filter((e) => e.person.code === exam.person.code && e.id !== exam.id && e.time < exam.time);
  if (!all.length) return;
  const previous = all.sort((a, b) => a.time - b.time).pop();
  node.hidden = false;
  fill(node, h('h2', null, `Rispetto al ${fmtDate(previous.time)}`), comparisonBlock(previous, exam), h('div', { class: 'row no-print' }, button('Confronto completo', () => archivePage.compare(previous, exam))));
}

function csvOf(exams) {
  const keys = ['avqi', 'abi', 'f0Mean', 'f0Sd', 'cpps', 'gne', 'hnr', 'jitterPpq5', 'jitterLocal', 'shimmerLocal', 'shimmerDb', 'psd', 'breaksDegree', 'hnrd', 'hfno', 'h1h2', 'slope', 'tilt'];
  const cell = (value) => (typeof value === 'number' ? (Number.isFinite(value) ? String(value).replace('.', ',') : '') : `"${String(value ?? '').replace(/^(?=\s*[=+@-])/, "'").replace(/"/g, '""')}"`);
  const header = ['Codice', 'Data UTC', 'Qualità tecnica', 'Sesso', 'Anno di nascita', 'SNR (dB)', ...keys.map((k) => `${MEASURES[k].en}${MEASURES[k].unit ? ` (${MEASURES[k].unit})` : ''}`), 'G', 'I', 'R', 'B', 'A', 'S', 'TMF (s)', 's/z', 'Note'];
  const rows = exams.map((e) => {
    const m = e.vowel.measures;
    return [
      e.person.code,
      new Date(e.time).toISOString().slice(0, 16).replace('T', ' '),
      ['Utilizzabile', 'Cautela', 'Da rifare'][worstLevel(e)],
      { male: 'M', female: 'F' }[e.person.sex] || '',
      e.person.birthYear || '',
      e.vowel.quality.snr ?? '',
      ...keys.map((k) => (k === 'avqi' || k === 'abi' ? e.indices?.[k] ?? '' : Number.isFinite(m[k]) ? m[k] * (MEASURES[k].factor || 1) : '')),
      ...['G', 'I', 'R', 'B', 'A', 'S'].map((k) => e.girbas?.[k] ?? ''),
      e.extras?.tmf?.length ? Math.max(...e.extras.tmf) : '',
      e.extras?.s && e.extras?.z ? e.extras.s / e.extras.z : '',
      e.notes || '',
    ];
  });
  return `\ufeff${[header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n')}`;
}

function exportExam(exam) {
  const base = `voce_${(exam.person.code || 'esame').replace(/[^\w-]+/g, '_')}_${new Date(exam.time).toISOString().slice(0, 10)}`;
  download(`${base}.csv`, csvOf([exam]), 'text/csv;charset=utf-8');
  setTimeout(() => download(`${base}_vocale.wav`, encodeWav(exam.vowel.samples, exam.vowel.fs)), 350);
  if (exam.speech) setTimeout(() => download(`${base}_lettura.wav`, encodeWav(exam.speech.samples, exam.speech.fs)), 700);
  toast('Esportazione avviata: verifica il CSV e ogni WAV nei download. I dati non sono cifrati.');
}
