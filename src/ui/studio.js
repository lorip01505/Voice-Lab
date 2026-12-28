/* Sezione di studio: lezioni, laboratorio, casi reali, allenamento, glossario. */

const LAB_CONTROLS = {
  f0: { label: 'Altezza (F0)', min: 80, max: 330, step: 5, format: (v) => `${v} Hz` },
  breath: { label: 'Aria', min: 0, max: 100, format: (v) => `${v}%`, hint: 'Rumore che passa fra le corde vocali' },
  jitter: { label: 'Irregolarità del ritmo', min: 0, max: 5, step: 0.1, format: (v) => fmt(v, 1), hint: 'Cicli di durata diversa' },
  shimmer: { label: 'Irregolarità della forza', min: 0, max: 20, step: 0.5, format: (v) => fmt(v, 1), hint: 'Cicli di ampiezza diversa' },
  press: { label: 'Chiusura delle corde', min: 0, max: 100, format: (v) => (v < 25 ? 'morbida' : v < 70 ? 'equilibrata' : 'pressata') },
  subharmonics: { label: 'Alternanza dei cicli', min: 0, max: 50, format: (v) => `${v}%`, hint: 'Un ciclo forte e uno debole: subarmoniche' },
  tremorDepth: { label: 'Tremore: ampiezza', min: 0, max: 10, step: 0.5, format: (v) => fmt(v, 1) },
  tremorRate: { label: 'Tremore: velocità', min: 3, max: 9, step: 0.5, format: (v) => `${fmt(v, 1)} al secondo` },
  breaks: { label: 'Interruzioni', min: 0, max: 5, format: (v) => String(v) },
};

/** Voce sintetica regolabile, con disegno e numeri dal vivo. */
class VoiceLab {
  constructor({ controls, settings = {}, view = {}, presets, cycles = false, title } = {}) {
    this.settings = { duration: 2.4, ...settings };
    this.cycles = cycles;
    this.view = new SpectroView({ height: 260, sustained: true, ...view });
    this.numbers = h('dl', { class: 'lab-numbers' });
    this.cycleCanvas = cycles && h('canvas', { class: 'cycles', role: 'img', 'aria-label': 'Ingrandimento di alcuni cicli della voce' });
    this.sliders = {};
    const panel = h('div', { class: 'lab-panel' });
    if (presets) {
      panel.append(
        h('div', { class: 'presets' }, presets.map(([label, values]) => button(label, () => {
          Object.assign(this.settings, values);
          for (const [key, value] of Object.entries(values)) this.sliders[key]?.set(value);
          this.update();
        }, { kind: 'preset' })))
      );
    }
    if (controls.includes('vowel')) {
      panel.append(h('div', { class: 'field' }, h('span', null, 'Vocale'), segmented('Vocale', ['a', 'e', 'i', 'o', 'u'].map((v) => [v, `/${v}/`]), this.settings.vowel || 'a', (v) => {
        this.settings.vowel = v;
        this.update();
      })));
    }
    if (controls.includes('sex')) {
      panel.append(h('div', { class: 'field' }, h('span', null, 'Voce'), segmented('Voce', [['female', 'Femminile'], ['male', 'Maschile']], this.settings.sex || 'female', (v) => {
        this.settings.sex = v;
        this.settings.f0 = v === 'male' ? 118 : 205;
        this.sliders.f0?.set(this.settings.f0);
        this.update();
      })));
    }
    for (const key of controls.filter((c) => LAB_CONTROLS[c])) {
      const value = this.settings[key] ?? SYNTH_DEFAULTS[key];
      const node = slider({
        ...LAB_CONTROLS[key],
        value,
        onchange: (next) => {
          this.settings[key] = next;
          this.update();
        },
      });
      this.sliders[key] = node;
      panel.append(node);
    }
    this.element = h('div', { class: 'lab' }, title && h('h2', null, title), h('div', { class: 'lab-grid' }, panel, h('div', { class: 'lab-main' }, this.view.element, this.cycleCanvas, this.numbers)));
    this.update = debounce(() => this.compute(), 160);
    this.compute();
  }

  async compute() {
    const mine = (this.token = (this.token || 0) + 1);
    const result = await engine.run('synth', { settings: this.settings, light: true });
    if (mine !== this.token) return;
    this.result = result;
    this.view.setSound(result, result.view);
    fill(this.numbers, labNumbers(result.measures));
    if (this.cycleCanvas) requestAnimationFrame(() => this.drawCycles());
  }

  drawCycles() {
    const width = this.cycleCanvas.clientWidth;
    if (!width) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const height = 110;
    this.cycleCanvas.width = width * ratio;
    this.cycleCanvas.height = height * ratio;
    const context = this.cycleCanvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const { samples, fs, measures } = this.result;
    const period = fs / measures.f0Mean;
    const start = Math.round(samples.length / 2);
    const length = Math.round(period * 9);
    let peak = 0.01;
    for (let i = start; i < start + length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    context.strokeStyle = '#0b6470';
    context.lineWidth = 2;
    context.beginPath();
    for (let x = 0; x < width; x++) {
      const v = samples[start + Math.round((x / width) * length)] / peak;
      const y = height / 2 - 4 - v * (height / 2 - 14);
      if (x) context.lineTo(x, y);
      else context.moveTo(x, y);
    }
    context.stroke();
    context.fillStyle = '#5b6b75';
    context.font = '13px "Atkinson Hyperlegible Next", sans-serif';
    context.fillText('Nove cicli ingranditi: sono uguali fra loro?', 4, height - 4);
  }
}

function labNumbers(m) {
  const item = (key) => {
    const status = statusOf(key, m[key]);
    return h('div', { class: `lab-number ${status ? `is-${status}` : ''}` }, h('dt', null, MEASURES[key].code), h('dd', null, valueText(key, m[key])));
  };
  return ['f0Mean', 'cpps', 'hnr', 'jitterPpq5', 'shimmerLocal', 'f0Sd', 'breaksDegree'].map(item);
}

/** Disegno piccolo di una voce sintetica, senza comandi. */
function miniVoice(settings) {
  const view = new SpectroView({ height: 150, compact: true, guide: false, wave: false, maxFrequency: 4000, overlays: { f0: false } });
  engine.run('synth', { settings: { duration: 1.6, ...settings }, skipMeasures: true }).then((sound) => view.setSound(sound));
  return view.element;
}

function soundChoice(items) {
  const view = new SpectroView({ height: 230, compact: true, guide: false, overlays: { f0: false } });
  const text = h('p', { class: 'caption' });
  const show = async (index) => {
    const [, source, caption] = items[index];
    const sound = source.tone ? await engine.run('tone', source.tone) : await engine.run('synth', { settings: source.synth, skipMeasures: true });
    fill(text, rich(caption));
    await view.setSound(sound);
  };
  const control = segmented('Suono', items.map(([label], i) => [i, label]), 0, show);
  show(0);
  return h('div', { class: 'demo' }, control, view.element, text);
}

const RECORDING_ERRORS = [
  { key: null, label: 'Registrazione buona', sign: 'Righe nitide fino in alto, silenzio bianco prima e dopo la voce.', fix: 'È il termine di paragone per gli altri.' },
  { key: 'clipping', options: { amount: 3.2 }, label: 'Volume troppo alto', sign: 'La forma d’onda è piatta in cima e in fondo, come tagliata col righello. I numeri possono perfino sembrare migliori: qui lo shimmer scende.', fix: 'Abbassa il volume d’ingresso. Un suono tagliato non si ripara: va registrato di nuovo.' },
  { key: 'noise', options: { level: 0.035 }, label: 'Ventola accesa', sign: 'La nebbia c’è anche nel silenzio prima e dopo la voce: non viene dalla laringe.', fix: 'Spegni la fonte o allontanati, poi rimisura il silenzio.' },
  { key: 'hum', options: { level: 0.07 }, label: 'Ronzio elettrico', sign: 'Righe dritte e fisse in basso (50, 150, 250 Hz) che continuano anche quando la voce tace.', fix: 'Cambia presa o cavo, allontana alimentatori e lampade. Meglio un microfono USB.' },
  { key: 'reverb', options: {}, label: 'Stanza che rimbomba', sign: 'Le righe hanno una coda: continuano dopo la fine della voce e i contorni sono impastati.', fix: 'Avvicina il microfono, scegli una stanza con tende e tappeti.' },
  { key: 'suppression', options: {}, label: 'Filtri da videochiamata', sign: 'Silenzi perfettamente vuoti, acuti spariti, volume che sale e scende da solo.', fix: 'Spegni i miglioramenti audio del microfono e non registrare con Zoom o WhatsApp.' },
  { key: 'phone', options: {}, label: 'Audio da telefono', sign: 'Sopra i 3400 Hz non c’è più nulla: il disegno è tagliato di netto.', fix: 'Registra a 44,1 kHz in WAV. Gli indici su un file così non hanno senso.' },
];

function errorSound(error, settings = {}) {
  return engine.run('synth', { settings: { duration: 2.4, ...settings }, padding: 0.5, light: true, error: error.key ? { name: error.key, ...error.options } : null });
}

function errorExplorer() {
  const view = new SpectroView({ height: 260 });
  const note = h('div', { class: 'error-note' });
  const table = h('dl', { class: 'lab-numbers' });
  let base = null;
  const show = async (index) => {
    const error = RECORDING_ERRORS[index];
    const result = await errorSound(error);
    base ||= index === 0 ? result : await errorSound(RECORDING_ERRORS[0]);
    view.setSound(result, result.view);
    fill(note, h('p', null, h('strong', null, 'Come si riconosce. '), error.sign), h('p', null, h('strong', null, 'Che cosa fare. '), error.fix));
    fill(
      table,
      ['cpps', 'hnr', 'jitterPpq5', 'shimmerLocal'].map((key) => {
        const value = result.measures[key];
        const status = statusOf(key, value);
        const changed = index > 0 && Math.abs(value - base.measures[key]) > Math.abs(base.measures[key]) * 0.05;
        return h('div', { class: `lab-number ${status ? `is-${status}` : ''}` }, h('dt', null, MEASURES[key].code), h('dd', null, valueText(key, value)), changed && h('small', null, `era ${valueText(key, base.measures[key])}`));
      })
    );
  };
  const control = segmented('Tipo di registrazione', RECORDING_ERRORS.map((e, i) => [i, e.label]), 0, show);
  control.classList.add('segmented-wrap');
  show(0);
  return h('div', { class: 'demo' }, control, view.element, note, table);
}

function avqiCalculator() {
  const values = { cpps: 14, hnr: 21, shimmerLocal: 4, shimmerDb: 0.4, slope: -20, tilt: -11 };
  const result = h('div', { class: 'calc-result' });
  const update = () => fill(result, gauge('avqi', clamp(avqiFormula(values), 0, 10), { big: true }));
  const make = (key, label, min, max, step, digits, unit) =>
    slider({ label, min, max, step, value: values[key], format: (v) => `${fmt(v, digits)}${unit}`, onchange: (v) => { values[key] = v; update(); } });
  update();
  return h(
    'div',
    { class: 'demo calc' },
    P('Muovi le sei componenti e guarda quanto pesa ciascuna. Il **CPPS** è quello che sposta di più l’indice.'),
    h('div', { class: 'calc-grid' }, h('div', null, make('cpps', 'CPPS', 4, 20, 0.5, 1, ' dB'), make('hnr', 'HNR', 5, 30, 1, 0, ' dB'), make('shimmerLocal', 'Shimmer', 1, 15, 0.5, 1, '%')), h('div', null, make('shimmerDb', 'Shimmer in dB', 0.1, 1.5, 0.05, 2, ' dB'), make('slope', 'Pendenza (slope)', -40, -5, 1, 0, ' dB'), make('tilt', 'Inclinazione (tilt)', -16, -5, 0.5, 1, ' dB'))),
    result
  );
}

function avqiFormula(m) {
  return (4.152 - 0.177 * m.cpps - 0.006 * m.hnr - 0.037 * m.shimmerLocal + 0.941 * m.shimmerDb + 0.01 * m.slope + 0.093 * m.tilt) * 2.8902;
}

// ------------------------------------------------------------- navigazione --

const STUDY_TABS = [
  ['lezioni', 'Lezioni'],
  ['universita', 'Università'],
  ['laboratorio', 'Laboratorio'],
  ['casi', 'Ascolti'],
  ['allenamento', 'Allenamento'],
  ['glossario', 'Glossario'],
];

const studyPage = {
  render(root, tab = 'lezioni', detail) {
    const content = h('div', { class: 'study-content' });
    fill(
      root,
      h(
        'div',
        { class: 'page' },
        h('nav', { class: 'tabs', 'aria-label': 'Sezioni di studio' }, STUDY_TABS.map(([key, label]) => h('a', { href: `#studio/${key}`, 'aria-current': key === tab ? 'page' : null }, label))),
        content
      )
    );
    ({ lezioni: renderLessons, universita: university, laboratorio: renderLab, casi: renderCases, allenamento: renderTraining, glossario: renderGlossary })[tab]?.(content, detail);
  },
};

function renderLessons(root, id) {
  const done = new Set(prefs.get('lezioni', []));
  const index = Math.max(0, LESSONS.findIndex((l) => l.id === id));
  const lesson = LESSONS[index];
  const link = (l) => h('a', { href: `#studio/lezioni/${l.id}`, 'aria-current': l === lesson ? 'page' : null, class: done.has(l.id) ? 'done' : null }, h('span', { class: 'mark', 'aria-hidden': 'true' }, done.has(l.id) ? icon('check', 14) : null), l.title);
  const next = LESSONS[index + 1];
  const article = h(
    'article',
    { class: 'lesson' },
    h('h1', null, lesson.title),
    lesson.body(),
    h(
      'div',
      { class: 'lesson-end' },
      button(next ? `Ho capito, avanti: ${next.title}` : 'Ho finito le lezioni: mi alleno', () => {
        done.add(lesson.id);
        prefs.set('lezioni', [...done]);
        location.hash = next ? `#studio/lezioni/${next.id}` : '#studio/allenamento';
      }, { kind: 'primary' })
    )
  );
  fill(
    root,
    h(
      'div',
      { class: 'lessons' },
      h('aside', { class: 'toc' }, h('p', { class: 'muted' }, `${done.size} di ${LESSONS.length} lezioni completate`), h('progress', { max: LESSONS.length, value: done.size }), LEVELS.map((name, level) => h('section', null, h('h2', null, name), LESSONS.filter((l) => l.level === level).map(link)))),
      article
    )
  );
  const toc = root.querySelector('.toc');
  const picker = h('select', {
    'aria-label': 'Scegli una lezione',
    class: 'mobile-lessons',
    onchange: () => go(`studio/lezioni/${picker.value}`),
  }, LESSONS.map((l, i) => h('option', { value: l.id, selected: l === lesson },
    `${done.has(l.id) ? '✓ ' : ''}${i + 1}. ${l.title}`)));
  toc.before(picker);
  const current = toc.querySelector('[aria-current]');
  toc.scrollTop = Math.max(0, current.offsetTop - toc.offsetTop - toc.clientHeight / 2);
}

function renderLab(root) {
  fill(
    root,
    h('header', { class: 'page-head' }, h('h1', null, 'Laboratorio della voce'), h('p', null, 'Costruisci una voce, un difetto alla volta, e guarda come cambiano disegno e numeri. La voce è sintetica: le proporzioni sono realistiche, i valori assoluti no.')),
    new VoiceLab({
      controls: ['sex', 'vowel', 'f0', 'breath', 'jitter', 'shimmer', 'press', 'subharmonics', 'tremorDepth', 'tremorRate', 'breaks'],
      settings: { duration: 3 },
      view: { height: 340 },
      presets: [
        ['Voce sana', { breath: 8, jitter: 0.35, shimmer: 2, press: 40, subharmonics: 0, tremorDepth: 0, breaks: 0 }],
        ['Soffiata', { breath: 62, jitter: 0.6, shimmer: 3, press: 8, subharmonics: 0, tremorDepth: 0, breaks: 0 }],
        ['Ruvida', { breath: 12, jitter: 2.2, shimmer: 9, press: 60, subharmonics: 0, tremorDepth: 0, breaks: 0 }],
        ['Tremante', { breath: 15, jitter: 0.5, shimmer: 3, press: 40, subharmonics: 0, tremorDepth: 5.5, tremorRate: 5, breaks: 0 }],
        ['Spezzata', { breath: 25, jitter: 1.2, shimmer: 5, press: 75, subharmonics: 0, tremorDepth: 0, breaks: 3 }],
      ],
    }).element
  );
}

function renderGlossary(root) {
  const list = h('dl', { class: 'glossary' });
  const draw = (filter = '') => {
    const needle = filter.toLowerCase();
    const found = GLOSSARY.filter((g) => g.join(' ').toLowerCase().includes(needle));
    fill(list, found.length ? found.map(([en, it, text]) => h('div', null, h('dt', null, en), h('dd', null, h('strong', null, it), h('span', null, text)))) : h('p', { class: 'muted' }, 'Nessun termine trovato.'));
  };
  draw();
  fill(root, h('header', { class: 'page-head' }, h('h1', null, 'Glossario'), h('p', null, 'I termini inglesi che trovi in VOXplot e Praat, spiegati in italiano.')), h('input', { type: 'search', class: 'search', placeholder: 'Cerca un termine', 'aria-label': 'Cerca un termine', oninput: (event) => draw(event.target.value) }), list);
}

// Ascolti. Ogni visita ha la sua raccolta temporanea, mai collegata agli esami.
function renderCases(root, id) {
  const demos = Listening.examples;
  const visited = new Set(prefs.get('ascolti-sintetici', []));
  let local = null;
  let index = demos[Number(id) - 1] ? Number(id) - 1 : 0;
  let revision = 0;
  const chooser = h('div', { class: 'listen-picker', role: 'group', 'aria-label': 'Scegli un ascolto' });
  const panel = h('section', { class: 'case' });
  const origin = h('span', { class: 'eyebrow' });
  const status = h('div', { class: 'listen-status', role: 'status' });
  const reset = button('Rimuovi e torna agli esempi', () => {
    local = null;
    status.textContent = '';
    open(0);
  }, { hidden: true, iconName: 'trash' });
  const load = button('Importa da questo dispositivo', async () => {
    const file = await pickFile('.wav,.json');
    if (!file || !root.isConnected) return;
    const previous = revision;
    load.disabled = true;
    try {
      const tracks = await Listening.importFile(file, decodeWav);
      if (!root.isConnected || previous !== revision) return;
      local = tracks;
      status.textContent = 'Solo in memoria. Uscendo da Ascolti rimuovi i campioni, non i file originali.';
      open(0);
    } catch {
      if (previous === revision) status.textContent = 'Importazione non riuscita. Controlla formato, durata e dimensione. Gli ascolti precedenti restano disponibili.';
    } finally {
      load.disabled = false;
    }
  }, { iconName: 'file' });
  fill(root,
    h('header', { class: 'page-head' }, h('h1', null, 'Ascolti guidati'),
      h('p', null, 'Ascolta la vocale, osserva le armoniche e poi verifica la tua ipotesi. Gli esempi inclusi sono generati al momento.')),
    h('div', { class: 'listen-tools' }, h('div', { class: 'row' }, origin, load, reset),
      h('details', { class: 'explain' }, h('summary', null, 'Quali file posso usare?'),
        h('p', null, 'Solo campioni autorizzati per lo studio, senza dati di assistiti. WAV non compresso da 1 a 8 secondi, 8–48 kHz, mono o stereo (primo canale), oppure raccolta JSON compatibile. Massimo 6 MiB. Non vengono salvati in archivio.')),
      status), chooser, panel);

  async function open(next) {
    const current = ++revision;
    player.stop();
    index = next;
    const imported = !!local;
    const items = local || demos;
    const item = items[index];
    const label = imported ? 'Campione' : 'Esempio';
    origin.textContent = imported ? 'Importazione locale' : 'Esempi sintetici';
    reset.hidden = !imported;
    const choices = items.map((_, i) => button(String(i + 1).padStart(2, '0'), () => open(i), {
      'aria-pressed': String(i === index), 'aria-label': `${label} ${i + 1}`,
      class: !imported && visited.has(i) ? 'done' : '',
    }));
    const restoreFocus = chooser.contains(document.activeElement);
    fill(chooser, choices);
    if (restoreFocus) choices[index].focus();
    const heading = h('div', { class: 'card-head' }, h('h2', null, `${label} ${index + 1} di ${items.length}`),
      h('span', { class: 'muted small' }, imported ? `Locale · ${fmt(item.fs / 1000, 2)} kHz` : 'Sintesi · 3 s'));
    fill(panel, heading, h('p', { role: 'status' }, 'Preparo l’ascolto…'));
    try {
      const sound = imported
        ? { ...item, ...await engine.run('vowel', { ...item, light: true }) }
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
          choices[index].classList.add('done');
        }
        fill(answer, h('div', { class: 'case-reveal' },
          h('h2', null, imported ? 'Guida all’osservazione' : item.title),
          h('p', null, imported ? 'Confronta i vuoti di F0 con la forma d’onda. Se il suono continua, la stima può essere incerta. Non dedurre una patologia da questi numeri.' : item.note)),
          metrics, h('p', { class: 'muted small' }, 'Valori descrittivi senza soglie cliniche. Il trattino indica una stima non disponibile.'),
          index + 1 < items.length && button('Ascolto successivo', () => {
            open(index + 1);
            chooser.scrollIntoView({ block: 'center' });
            chooser.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
          }, { kind: 'primary' }));
      };
      fill(answer, h('p', null, 'Le righe sono continue? Si muovono insieme? Cosa senti nei punti in cui il disegno cambia?'),
        button(imported ? 'Mostra le misure' : 'Scopri il fenomeno', reveal, { kind: 'primary' }));
      fill(panel, heading, view.element, answer);
      await view.setSound({ samples: sound.samples, fs: sound.fs }, sound.view);
    } catch {
      if (current === revision) fill(panel, heading, h('p', { role: 'alert' }, 'Non riesco a elaborare questo campione. Prova un’altra vocale.'));
    }
  }
  open(index);
}

// Allenamento. L’esito deriva dalle misure effettive, non da etichette cliniche.
async function compareSynthetic(level) {
  const pairs = level === 'medio' ? [[0, 1], [0, 14], [4, 13], [7, 1]] : [[0, 2], [3, 13], [0, 6], [7, 3]];
  const indices = shuffle(pickRandom(pairs));
  const signals = await Promise.all(indices.map(i => engine.run('synth', { settings: Listening.examples[i].settings })));
  const [a, b] = signals.map(sound => sound.measures.cpps);
  if (!Number.isFinite(a + b) || Math.abs(a - b) < .1) throw new Error('Confronto incerto');
  return {
    text: 'Quale esempio sintetico ha il CPPS più basso?',
    sounds: signals.map(sound => Promise.resolve(sound)),
    names: ['Voce A', 'Voce B'],
    options: [['Voce A', a < b], ['Voce B', b < a]],
    why: `CPPS: voce A ${fmt(a, 1)} dB, voce B ${fmt(b, 1)} dB. Il valore minore indica una periodicità meno evidente, non una diagnosi.`,
    lesson: 'aria',
  };
}

const VOICE_TYPES = {
  sana: { label: 'Voce sana', lesson: 'spettrogramma', make: () => ({}), why: 'Righe nitide, regolari e visibili fino in alto, senza nebbia in mezzo.' },
  soffiata: { label: 'Voce soffiata', lesson: 'soffiata', make: (k) => ({ breath: 42 + 45 * k, press: 14 - 10 * k }), why: 'La nebbia copre le armoniche a partire dagli acuti: è aria che sfugge.' },
  ruvida: { label: 'Voce ruvida', lesson: 'ruvida', make: (k) => ({ jitter: 1.7 + 1.8 * k, shimmer: 7 + 6 * k, press: 60 }), why: 'Le righe ci sono ma sono sfocate e tremolanti: la vibrazione è irregolare.' },
  tremore: { label: 'Tremore', lesson: 'tremore', make: (k) => ({ tremorDepth: 3 + 4 * k, tremorRate: 4.5 + Math.random() * 2 }), why: 'Tutte le righe ondeggiano insieme, con ritmo lento e regolare.' },
  interruzioni: { label: 'Interruzioni della voce', lesson: 'tremore', make: (k) => ({ breaks: k > 0.5 ? 3 : 1, breath: 20, jitter: 0.9 }), why: 'Ci sono buchi in cui le righe spariscono: la vibrazione si ferma.' },
  subarmoniche: { label: 'Subarmoniche', lesson: 'ruvida', make: (k) => ({ subharmonics: 16 + 20 * k }), why: 'Fra le armoniche principali compaiono righe intermedie: i cicli si alternano a due a due.' },
};

const CONCEPTS = [
  ['AVQI 2,9 al primo esame, 2,3 al controllo, stessa strumentazione. Che cosa puoi dire?', ['Miglioramento dimostrato: è rientrata nella norma', 'Differenza dentro la variabilità della misura: serve un altro controllo', 'Peggioramento'], 1, 'La differenza è 0,6, sotto lo 0,78 rilevabile. Aver passato la soglia non basta a dimostrare un cambiamento.', 'avqi'],
  ['Quale misura è più affidabile in una voce gravemente irregolare?', ['Jitter', 'Shimmer', 'CPPS'], 2, 'Il CPPS non deve riconoscere ogni singolo ciclo.', 'aria'],
  ['SNR di 18 dB. Che cosa fai?', ['Analizzo lo stesso e lo segnalo', 'Rifaccio la registrazione dopo aver ridotto il rumore', 'Tolgo il rumore con un programma e poi analizzo'], 1, 'Servono almeno 30 dB, e i filtri antirumore modificano anche la voce.', 'errori'],
  ['GNE 0,95, HNR 15 dB, jitter ppq5 0,8%. Quale componente prevale?', ['Aria', 'Irregolarità della vibrazione', 'Nessuna: è sana'], 1, 'GNE alto significa poca aria; HNR basso e jitter alto indicano una vibrazione irregolare.', 'aria'],
  ['In un articolo inglese la soglia AVQI è 1,17. La usi per una paziente italiana?', ['Sì, è più recente', 'No, uso 2,35, ottenuta con parlanti e frasi italiane', 'Faccio la media fra le due'], 1, 'La soglia dipende da lingua e materiale letto.', 'avqi'],
  ['Il tremore vocale ha jitter normale. Perché?', ['Il jitter confronta solo cicli vicini, il tremore è lento', 'Il programma ha sbagliato', 'Il tremore non è una disfonia'], 0, 'L’oscillazione si distribuisce su decine di cicli: fra un ciclo e il seguente cambia pochissimo.', 'tremore'],
  ['Donna, voce ruvida, altezza percepita normale, F0 letta 101 Hz. Prima ipotesi?', ['Edema di Reinke', 'F0 letta a metà per subarmoniche', 'Errore di registrazione'], 1, 'Se l’orecchio dice «normale» e il numero è la metà, cerca le righe intermedie.', 'f0'],
  ['Dopo la terapia la persona tiene la /a/ molto più forte e tutti i valori migliorano. Che cosa verifichi?', ['Nulla, è migliorata', 'Che il volume sia paragonabile a quello del primo esame', 'Il testo letto'], 1, 'Alzando il volume quasi tutte le misure migliorano, anche senza un vero cambiamento.', 'tipi-segnale'],
  ['H1–H2 è –4 dB e gli acuti sono insolitamente forti. A quale voce pensi?', ['Soffiata', 'Pressata', 'Astenica'], 1, 'Corde chiuse a lungo e con forza: la seconda armonica supera la prima.', 'pressata'],
  ['Quale frase è corretta in un referto?', ['L’analisi acustica conferma un polipo', 'Quadro acustico di voce disfonica con componente soffiata', 'AVQI normale: laringe sana'], 1, 'L’acustica descrive il suono; la lesione si vede solo in laringoscopia.', 'ragionamento'],
];

const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

function makeQuestion(level, asked) {
  const kinds = { base: ['errore', 'voce', 'voce'], medio: ['errore', 'voce', 'confronto', 'concetto'], fino: ['voce', 'confronto', 'concetto', 'concetto'] }[level];
  const kind = pickRandom(kinds);
  const strength = { base: 0.8, medio: 0.4, fino: 0.05 }[level];
  const male = Math.random() < 0.45;
  const speaker = { sex: male ? 'male' : 'female', f0: Math.round(male ? 100 + 35 * Math.random() : 180 + 50 * Math.random()), seed: 1 + Math.floor(Math.random() * 900) };
  if (kind === 'errore') {
    const error = pickRandom(RECORDING_ERRORS);
    const others = shuffle(RECORDING_ERRORS.filter((e) => e !== error)).slice(0, 3);
    return { text: 'Questa è una voce sana. Com’è stata registrata?', sounds: [errorSound(error, speaker)], options: shuffle([error, ...others]).map((e) => [e.label, e === error]), why: error.sign, lesson: 'errori' };
  }
  if (kind === 'voce') {
    const [key, type] = pickRandom(Object.entries(VOICE_TYPES));
    const others = shuffle(Object.keys(VOICE_TYPES).filter((k) => k !== key)).slice(0, 3);
    return { text: 'Che cosa senti e vedi in questa voce?', sounds: [engine.run('synth', { settings: { duration: 2.6, ...speaker, ...type.make(strength) } })], options: shuffle([key, ...others]).map((k) => [VOICE_TYPES[k].label, k === key]), why: type.why, lesson: type.lesson };
  }
  if (kind === 'confronto') return compareSynthetic(level);
  const free = CONCEPTS.filter((c) => !asked.has(c));
  const concept = pickRandom(free.length ? free : CONCEPTS);
  asked.add(concept);
  const [text, options, right, why, lesson] = concept;
  return { text, sounds: [], options: shuffle(options.map((o, i) => [o, i === right])), why, lesson };
}

function renderTraining(root) {
  const LENGTH = 8;
  const best = prefs.get('allenamento', {});
  const names = { base: 'Base', medio: 'Intermedio', fino: 'Da fino' };
  const texts = { base: 'Difetti evidenti ed errori di registrazione.', medio: 'Difetti più leggeri, esempi sintetici a confronto, primi ragionamenti.', fino: 'Segni minimi e decisioni da referto.' };
  const intro = () =>
    fill(
      root,
      h('header', { class: 'page-head' }, h('h1', null, 'Allenamento'), h('p', null, `${LENGTH} domande per volta, sempre diverse. Dopo ogni risposta trovi la spiegazione.`)),
      h('div', { class: 'levels' }, Object.keys(names).map((key) => h('button', { type: 'button', class: 'level', onclick: () => run(key) }, h('strong', null, names[key]), h('span', null, texts[key]), h('small', null, best[key] !== undefined ? `Migliore: ${best[key]} su ${LENGTH}` : 'Ancora da provare'))))
    );

  const run = (level) => {
    const asked = new Set();
    const mistakes = new Map();
    let number = 0;
    let score = 0;
    const nextQuestion = async () => {
      player.stop();
      if (number === LENGTH) return finish();
      number++;
      fill(root, h('p', { role: 'status' }, 'Preparo il quesito…'));
      let q;
      try {
        q = await makeQuestion(level, asked);
      } catch {
        number--;
        fill(root, h('p', { role: 'alert' }, 'Esempio non disponibile.'), button('Cambia quesito', nextQuestion));
        return;
      }
      if (!root.isConnected) return;
      const explanation = h('div', { class: 'explanation', 'aria-live': 'polite' });
      const views = q.sounds.map((promise, i) => {
        const view = new SpectroView({ height: q.sounds.length > 1 ? 200 : 260, compact: true, guide: false, sustained: true, maxFrequency: q.sounds.length > 1 ? 4000 : 5000, overlays: { f0: false } });
        promise.then(sound => view.element.isConnected && view.setSound(sound, sound.view))
          .catch(() => fill(view.element, h('p', { role: 'alert' }, 'Audio non disponibile.')));
        return h('div', null, q.names && h('h3', null, q.names[i]), view.element);
      });
      const options = q.options.map(([label, correct]) =>
        h('button', {
          type: 'button',
          class: 'option',
          onclick: (event) => {
            options.forEach((o, i) => {
              o.disabled = true;
              if (q.options[i][1]) o.classList.add('right');
            });
            if (correct) score++;
            else {
              event.currentTarget.classList.add('wrong');
              mistakes.set(q.lesson, (mistakes.get(q.lesson) || 0) + 1);
            }
            fill(explanation, h('p', null, h('strong', null, correct ? 'Esatto. ' : 'Non è questa. '), q.why), button(number === LENGTH ? 'Vedi il risultato' : 'Prossima domanda', nextQuestion, { kind: 'primary' }));
            explanation.querySelector('button').focus();
          },
        }, label)
      );
      fill(root, h('div', { class: 'quiz' }, h('div', { class: 'quiz-head' }, h('span', null, `${names[level]}: domanda ${number} di ${LENGTH}`), h('progress', { max: LENGTH, value: number - 1 }), h('span', null, `${score} giuste`)), h('h1', null, q.text), views.length > 0 && h('div', { class: views.length > 1 ? 'two' : '' }, views), h('div', { class: 'options' }, options), explanation));
    };
    const finish = () => {
      if (score > (best[level] ?? -1)) {
        best[level] = score;
        prefs.set('allenamento', best);
      }
      const review = [...mistakes.keys()].map((id) => LESSONS.find((l) => l.id === id));
      fill(
        root,
        h('div', { class: 'quiz' }, h('h1', null, `${score} su ${LENGTH}`), h('p', null, score === LENGTH ? 'Tutte giuste. Passa al livello successivo.' : score >= 6 ? 'Buon risultato. Rivedi i punti qui sotto e riprova.' : 'Riguarda queste lezioni, poi riprova: le domande saranno diverse.'), review.length > 0 && h('ul', null, review.map((l) => h('li', null, h('a', { href: `#studio/lezioni/${l.id}` }, l.title)))), h('div', { class: 'row' }, button('Riprova', () => run(level), { kind: 'primary' }), button('Scegli un altro livello', intro)))
      );
    };
    nextQuestion();
  };
  intro();
}
