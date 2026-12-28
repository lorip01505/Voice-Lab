/* Esercizi dimostrativi. Nessun salvataggio di audio o punteggi personali. */
const DRILLS = [
  ['tenuta', 'Suono costante', 'Sostieni una /a/ comoda e osserva come cambia l’altezza. Lascia andare il suono prima di esaurire il fiato.'],
  ['arco', 'Arco melodico', 'Con una /u/ leggera, sali un poco e torna alla nota di partenza. Non cercare gli estremi della tua voce.'],
  ['scalini', 'Tre gradini', 'Di’ «ma, ma, ma»: un po’ più in alto sulla seconda sillaba, poi torna al punto di partenza. I vuoti tra le sillabe sono normali.'],
  ['domanda', 'La domanda', 'Di’ «Ci vediamo domani?» e ascolta come cambia l’ultima parola. La curva mostra una delle intonazioni possibili.'],
];

function pitchBoard(kind, base, duration) {
  const svg = h('svg', { viewBox: '0 0 780 246', role: 'img', 'aria-label': 'Intonazione di riferimento e frequenza rilevata nel tempo' });
  const x = t => 74 + 680 * t;
  const y = st => 143 - 17 * clamp(st, -4, 7);
  const path = (d, color, width, extra = {}) => h('path', { d, stroke: color, 'stroke-width': width, fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...extra });
  const label = (xx, yy, value) => h('text', { x: xx, y: yy, fill: '#d6def4', 'font-size': 16, 'text-anchor': 'end' }, value);
  const line = (a,b,c,d) => `M${a} ${b} L${c} ${d}`;
  for (const st of [-3, 0, 3, 6]) {
    svg.append(label(62, y(st) + 5, `${fmt(base * 2 ** (st / 12), 0)} Hz`), path(line(x(0), y(st), x(1), y(st)), '#3a4661', 1));
  }
  for (let i = 0; i <= duration; i++) {
    const xx = x(i / duration);
    svg.append(label(xx + 10, 236, `${i} s`), path(line(xx, 18, xx, 211), '#3a4661', 1));
  }
  const target = Array.from({ length: 301 }, (_, i) => {
    const t = i / 300;
    return `${i ? 'L' : 'M'}${x(t)} ${y(Profile.contour(kind, t))}`;
  }).join(' ');
  const cursor = path('', '#ffffff', 1.5);
  const actual = path('', '#6cf4d6', 3.6);
  svg.append(path(target, '#494b76', 23), path(target, '#d3bdff', 2.5, { 'stroke-dasharray': '7 6' }), actual, cursor);
  return {
    svg,
    draw(points, time = null) {
      let connected = false;
      let d = '';
      for (const p of points) {
        if (!p.hz) {
          connected = false;
          continue;
        }
        d += `${connected ? 'L' : 'M'}${x(p.t / duration)} ${y(12 * Math.log2(p.hz / base))} `;
        connected = true;
      }
      actual.setAttribute('d', d);
      const xx = x(Math.min(1, time / duration));
      cursor.setAttribute('d', time === null ? '' : line(xx, 15, xx, 212));
    },
  };
}

let disposePractice = null;
function renderPractice(root, selected, mode) {
  if (selected === 'percorsi') return practicePlan.editor(root);
  if (selected === 'diario') return practicePlan.stats(root);
  const [kind, title, instruction] = DRILLS.find(d => d[0] === selected) || DRILLS[0];
  const plan = practicePlan.setup(kind, mode);
  const banner = plan && practicePlan.banner(plan);
  let base = plan?.hz || 180;
  let duration = plan?.duration || 4;
  const keep = h('input', { type: 'checkbox', checked: !!plan?.keep, onchange: () => {
    if (plan) plan.keep = keep.checked;
  }});
  let state = 'ready';
  let board;
  let recorder;
  let generation = 0;
  let watchdog;
  let attempts = [];
  const stage = h('div', { class: 'pitch-board' });
  const status = h('p', { class: 'practice-state', role: 'status' }, 'Ascolta il modello o prova la simulazione senza microfono.');
  const live = h('b', null, '– Hz');
  const results = h('section', { class: 'attempts', hidden: true });
  const record = button('Inizia prova', start, { kind: 'primary', iconName: 'mic' });
  const demo = button('Simula una prova', simulate);
  const listen = button('Ascolta guida', () => {
    if (player.active?.owner === stage) return player.stop();
    player.stop();
    fill(listen, icon('stop'), 'Ferma guida');
    player.play({ ...Profile.guide(kind, base, duration), owner: stage, onstop: () => fill(listen, icon('play'), 'Ascolta guida') });
  }, { kind: 'play', iconName: 'play' });
  const note = slider({ label: 'Nota di partenza', value: base, min: 85, max: 320, step: 5, format: v => `${v} Hz`, onchange: v => {
    base = v;
    reset();
  }});
  const lengths = segmented('Durata', [[3, '3 s'], [4, '4 s'], [5, '5 s']], duration, v => {
    duration = v;
    reset();
  });
  const settings = h('div', { class: 'settings' }, note, h('div', { class: 'field' }, h('span', null, 'Durata'), lengths));
  const stop = button('Interrompi', () => {
    cancel();
    board.draw(attempts[0]?.points || []);
    change('ready', 'Prova interrotta e scartata. Microfono spento.');
  }, { kind: 'stop', iconName: 'stop', hidden: true });

  function change(next, message) {
    state = next;
    const busy = state !== 'ready';
    status.textContent = message;
    demo.disabled = listen.disabled = keep.disabled = busy;
    record.hidden = busy;
    stop.hidden = !busy;
    results.hidden = busy || !attempts.length;
    settings.querySelectorAll('input, button').forEach(control => control.disabled = busy || !!plan);
  }
  function cancel() {
    generation++;
    clearTimeout(watchdog);
    if (recorder) recorder.stop();
    recorder = null;
    microphone.close();
    player.stop();
    live.textContent = '– Hz';
  }
  function reset() {
    player.stop();
    attempts = [];
    fill(results);
    results.hidden = true;
    live.textContent = '– Hz';
    board = pitchBoard(kind, base, duration);
    fill(stage, board.svg);
    status.textContent = 'Ascolta il modello o prova la simulazione senza microfono.';
  }
  function fail(error, token) {
    if (token !== generation) return;
    cancel();
    change('ready', error || 'Impossibile completare la prova. Controlla il microfono e riprova.');
  }
  async function start() {
    if (state !== 'ready') return;
    const token = ++generation;
    player.stop();
    board.draw([]);
    change('opening', 'Consenti l’accesso al microfono. La prova inizia dopo il conto alla rovescia.');
    try {
      const { fs } = await microphone.open();
      if (token !== generation) return;
      for (const second of [2, 1]) {
        change('count', `Preparati… ${second}`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (token !== generation) return;
      }
      change('record', 'Ora tocca a te. Puoi interrompere in qualsiasi momento.');
      const points = [];
      const window = new Float32Array(Math.ceil(fs * .05));
      let last = 0;
      watchdog = setTimeout(() => fail('Segnale interrotto. Controlla il microfono.', token), (duration + 2) * 1000);
      recorder = microphone.record((peak, t, block) => {
        if (token !== generation) return;
        if (block.length >= window.length) window.set(block.subarray(block.length - window.length));
        else {
          window.copyWithin(0, block.length);
          window.set(block, window.length - block.length);
        }
        if (t - last >= .05) {
          const hz = Profile.livePitch(window, fs);
          last = t;
          points.push({ t: Math.min(t, duration), hz });
          live.textContent = `${fmt(hz || NaN, 0)} Hz`;
          board.draw(points, t);
        }
        if (t >= duration) {
          clearTimeout(watchdog);
          const captured = recorder.stop();
          recorder = null;
          microphone.close();
          captured.samples = captured.samples.slice(0, Math.round(fs * duration));
          finish(captured, false, token);
        }
      });
    } catch (error) {
      fail(microphoneError(error), token);
    }
  }
  function simulate() {
    if (state !== 'ready') return;
    player.stop();
    const sound = Profile.guide(kind, base, duration);
    const samples = sound.samples.map((_, i) => {
      const f = i / sound.fs;
      const offset = .002 * (1 - Math.cos(f * 10)) + .0005 * Math.sin(f * 25);
      const index = i - sound.fs * offset;
      const lo = Math.floor(index);
      return (sound.samples[lo] || 0) * (1 - index + lo) + (sound.samples[lo + 1] || 0) * (index - lo);
    });
    finish({ samples, fs: sound.fs }, true, ++generation);
  }
  async function finish(sound, simulated, token) {
    change('processing', 'Calcolo la traccia finale…');
    try {
      const track = await engine.run('practice', sound);
      if (token !== generation) return;
      const points = Profile.frames(sound, track);
      const stats = Profile.describe(points, sound, 0, duration);
      const usable = points.filter(p => p.hz);
      const difference = median(usable.map(p => 12 * Math.log2(p.hz / base) - Profile.contour(kind, p.t / duration)));
      const clipped = sound.samples.some(x => Math.abs(x) >= .999);
      const warning = sound.dropped || clipped ? 'Segnale interrotto o saturo. Controlla la registrazione.'
        : stats.share < .35 || !Number.isFinite(stats.median) ? 'Poca periodicità rilevata. Riascolta prima di confrontare.' : '';
      attempts = [{ sound, points, stats, difference, warning, simulated }, ...attempts.slice(0, 1)];
      practicePlan.register(kind, base, duration, attempts[0], keep.checked);
      banner?.advance(simulated);
      fill(results, h('div', { class: 'card-head' }, h('h2', null, 'Riascolta e confronta'), button('Cancella prove', () => {
        reset();
        change('ready', 'Prove cancellate.');
      }, { kind: 'quiet', iconName: 'trash' })), attempts.map((a, i) => {
        const show = button('Riascolta', () => {
          if (player.active?.owner === a) return player.stop();
          player.stop();
          board.draw(a.points);
          live.textContent = `${fmt(a.stats.median, 0)} Hz`;
          fill(show, icon('stop'), 'Ferma');
          player.play({ ...a.sound, owner: a, onstop: () => fill(show, icon('play'), 'Riascolta') });
          status.textContent = `Traccia ${i ? 'precedente' : 'più recente'} · ${a.simulated ? 'simulazione' : 'microfono'}`;
        }, { kind: 'play', iconName: 'play' });
        return h('div', { class: 'take' }, h('b', null, i ? 'Precedente' : 'Ultima', a.simulated ? ' · simulata' : ' · microfono'),
          a.warning || h('dl', { class: 'metrics' }, metric('F0 mediana', `${fmt(a.stats.median, 0)} Hz`),
            metric('F0 rilevata', `${fmt(a.stats.share * 100, 0)} %`), metric('Scarto dalla guida', `${fmt(a.difference, 2)} semitoni`)), show);
      }), h('p', { class: 'small muted' }, 'Lo scarto è la mediana delle differenze di altezza nei soli punti sonori. Non è un voto. Un segno positivo indica una voce più acuta del modello. Le tracce fuori scala si fermano ai bordi.'));
      change('ready', simulated ? 'Esempio sintetico · nessun microfono attivato.' : 'Microfono spento. Riascolta la prova o ripeti quando vuoi.');
      board.draw(points);
      live.textContent = `${fmt(stats.median, 0)} Hz`;
    } catch {
      fail('Non riesco a stimare l’altezza. Riprova quando vuoi.', token);
    }
  }
  reset();
  const pause = () => {
    if (document.hidden && state !== 'ready') stop.click();
  };
  document.addEventListener('visibilitychange', pause);
  disposePractice = () => {
    document.removeEventListener('visibilitychange', pause);
    cancel();
    attempts = [];
    disposePractice = null;
  };
  fill(root, h('div', { class: 'page practice' }, practicePlan.tabs(plan ? 'percorsi' : 'tenuta'),
    h('header', { class: 'page-head' }, h('span', { class: 'eyebrow' }, 'Esercizi vocali'), h('h1', null, 'Segui la melodia')),
    banner?.node || h('nav', { class: 'drills', 'aria-label': 'Scegli esercizio' }, DRILLS.map(([id, name], i) =>
      h('a', { href: `#esercizi/${id}`, 'aria-current': id === kind ? 'page' : null }, h('b', null, `0${i + 1}`), name))),
    h('section', { class: 'card session' }, h('div', { class: 'exercise-side' }, h('h2', null, title), h('p', null, instruction), settings,
      h('p', { class: 'small muted' }, 'Scegli un’altezza comoda. Cambiando impostazioni o pagina cancelli le due prove in memoria.')),
      h('div', { class: 'exercise-main' }, h('div', { class: 'pitch-screen' },
        h('div', { class: 'card-head' }, h('div', { class: 'pitch-keys' }, h('span', null, 'Guida'), h('span', null, 'Prova')), live), stage),
        status, h('div', { class: 'row' }, record, stop, listen, demo),
        h('label', { class: 'check' }, keep, h('span', null, 'Aggiungi le prove al microfono al diario',
          h('small', null, 'Statistiche personali non cifrate su questo dispositivo. Niente audio, nomi o simulazioni.'))))), results,
    h('p', { class: 'safety' }, h('b', null, 'Senza sforzo. '), 'Fai una pausa tra le prove. Interrompi se avverti fastidio, dolore o affaticamento. È un esercizio di ascolto e osservazione, non una terapia.')));
}
