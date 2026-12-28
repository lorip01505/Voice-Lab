/* Routine personale. Nessun identificativo, registrazione o valore di F0 nel diario. */
const practicePlan = (() => {
  const presets = [
    ['Primi passi', ['tenuta', 'arco']],
    ['Intonazione', ['arco', 'scalini', 'domanda']],
    ['Percorso completo', DRILLS.map(d => d[0])],
  ];
  const valid = id => DRILLS.some(d => d[0] === id);
  const name = id => DRILLS.find(d => d[0] === id)?.[1];
  const plans = () => prefs.get('routine', []);
  let running = null;
  const route = () => running && `esercizi/${running.steps[running.index]}/percorso`;
  const play = plan => {
    running = { ...plan, index: 0, count: 0, simulated: 0 };
    go(route());
  };
  const setup = (kind, mode) => mode === 'percorso' && running && running.steps[running.index] === kind ? running : null;
  const tabs = current => h('nav', { class: 'tabs', 'aria-label': 'Modalità di esercizio' },
    [['tenuta', 'Prova libera'], ['percorsi', 'Percorsi'], ['diario', 'Progressi']].map(([id, label]) =>
      h('a', { href: '#esercizi/' + id, 'aria-current': current === id ? 'page' : null }, label)));
  const journal = () => prefs.get('diario', []);
  function register(kind, hz, seconds, attempt, keep) {
    if (!keep || attempt.simulated) return;
    const row = { kind, hz, seconds, time: Date.now(), share: Math.round(attempt.stats.share * 100),
      error: attempt.warning ? null : Math.abs(attempt.difference) };
    prefs.set('diario', [row, ...journal()].slice(0, 250));
  }
  function banner(plan) {
    const node = h('div', { class: 'plan-banner' });
    const total = plan.steps.length;
    let complete = false;
    const draw = () => {
      const ready = plan.count >= plan.reps;
      const last = plan.index === total - 1;
      const next = () => {
        if (last) {
          running = null;
          go('esercizi/diario');
        } else {
          plan.count = 0;
          plan.index++;
          go(route());
        }
      };
      complete = ready && last;
      const count = plan.index * plan.reps + plan.count;
      fill(node, h('div', { class: 'card-head' }, h('b', null, complete ? 'Percorso completato' : `${plan.title} · Tappa ${plan.index + 1} di ${total}`),
        h('span', null, `Prova ${plan.count} di ${plan.reps}`)),
        h('progress', { max: total * plan.reps, value: count }),
        h('div', { class: 'card-head' }, h('span', null, `${plan.simulated} simulate · ${count - plan.simulated} al microfono. Riposa tra le prove.`),
          button(complete ? 'Vai ai progressi' : 'Tappa successiva', next, { disabled: !ready, kind: 'primary' })));
    };
    draw();
    return { node, advance(simulated) {
      if (plan.count >= plan.reps) return;
      plan.count++;
      if (simulated) plan.simulated++;
      draw();
    }};
  }
  function editor(root) {
    let steps = [...presets[0][1]];
    const list = h('div', { class: 'step-list' });
    const shelf = h('div', { class: 'shelf' });
    const title = h('input', { maxlength: 36, value: 'Primi passi', 'aria-label': 'Nome del percorso' });
    const reps = h('select', { 'aria-label': 'Ripetizioni per tappa' }, [1, 2, 3].map(n => h('option', { value: n }, n)));
    const duration = h('select', { 'aria-label': 'Durata per prova' }, [3, 4, 5].map(n => h('option', { value: n, selected: n === 4 }, `${n} s`)));
    let hz = 180;
    const pitch = slider({ label: 'Altezza comoda', value: hz, min: 85, max: 320, step: 5, onchange: v => hz = v, format: v => `${v} Hz` });
    const get = () => ({ title: title.value.trim() || 'Percorso', steps: [...steps], hz, duration: +duration.value, reps: +reps.value });
    const pick = plan => {
      title.value = plan.title;
      hz = plan.hz;
      pitch.set(hz);
      duration.value = plan.duration;
      reps.value = plan.reps;
      steps = [...plan.steps];
      draw();
    };
    const draw = () => {
      fill(list, steps.map((id, i) => h('div', { class: 'step-row' }, h('b', null, `0${i + 1}`), h('span', null, name(id)),
        button('↑', () => {
          [steps[i], steps[i - 1]] = [steps[i - 1], steps[i]];
          draw();
        }, { disabled: !i, 'aria-label': `Sposta in alto ${name(id)}` }),
        button('Rimuovi', () => {
          steps.splice(i, 1);
          draw();
        }, { disabled: steps.length === 1, kind: 'quiet' })))) ;
      fill(shelf, plans().map((plan, index) => h('div', { class: 'card-head' },
        button(plan.title, () => pick(plan)), button('Elimina', () => {
          prefs.set('routine', plans().filter((_, i) => i !== index));
          draw();
        }, { kind: 'quiet' }))));
    };
    const save = () => {
      const plan = get();
      const others = plans().filter(p => p.title !== plan.title);
      if (others.length < plans().length && !confirm('Sostituire il percorso con lo stesso nome?')) return;
      prefs.set('routine', [plan, ...others]);
      draw();
      toast('Percorso salvato su questo dispositivo.');
    };
    draw();
    fill(root, h('div', { class: 'page' }, tabs('percorsi'),
      h('header', { class: 'page-head' }, h('span', { class: 'eyebrow' }, 'Esercizi vocali'), h('h1', null, 'Crea un percorso'),
        P('Scegli un modello, ordina le tappe e decidi quante volte ripeterle. Anche una simulazione consente di passare alla tappa successiva.')),
      h('div', { class: 'row' }, presets.map(([label, ids]) => button(label, () => {
        title.value = label;
        steps = [...ids];
        draw();
      }))),
      h('div', { class: 'two' }, h('section', { class: 'card' }, h('h2', null, 'Sequenza'), list,
        h('span', { class: 'small muted' }, 'Aggiungi fino a otto tappe'),
        h('div', { class: 'row' }, DRILLS.map(([id, label]) => button(`+ ${label}`, () => {
          if (steps.length >= 8) return toast('Massimo otto tappe.');
          steps.push(id);
          draw();
        })))),
        h('section', { class: 'card' }, h('h2', null, 'Impostazioni'), h('label', { class: 'field' }, 'Nome (senza dati personali)', title), pitch,
          h('div', { class: 'row' }, h('label', { class: 'field' }, 'Ripetizioni', reps), h('label', { class: 'field' }, 'Durata', duration)),
          h('div', { class: 'row' }, button('Inizia percorso', () => play(get()), { kind: 'primary' }), button('Salva modello', save)), shelf)),
      h('p', { class: 'safety' }, 'Non forzare. Prima di ogni prova puoi ascoltare la guida o usare una simulazione. Il percorso non è una prescrizione.')));
  }
  function stats(root) {
    const rows = journal().filter(item => valid(item.kind));
    const group = r => `${name(r.kind)} · ${r.hz} Hz · ${r.seconds} s`;
    const filter = h('select', { 'aria-label': 'Serie di esercizi' }, [...new Set(rows.map(group))].map(label => h('option', { value: label }, label)));
    const report = h('section', { class: 'card' });
    function draw() {
      const selected = rows.filter(r => group(r) === filter.value);
      const validRows = selected.filter(r => Number.isFinite(r.error));
      const last = validRows[0];
      const previous = validRows[1];
      const delta = previous ? last.error - previous.error : NaN;
      fill(report, h('dl', { class: 'metrics' }, metric('Tentativi', selected.length), metric('Con stima', validRows.length),
        metric('Scarto tipico', `${fmt(median(validRows.map(r => r.error)), 2)} st`), metric('Ultimo − precedente', `${fmt(delta, 2)} st`)),
        h('h2', null, 'Distanza dalla guida · ultimi 20 tentativi'),
        selected.slice(0,20).map(row => h('div', { class: 'stat-row' }, h('span', null, fmtDateTime(row.time)),
          h('progress', { max: Math.max(1, ...validRows.map(r => r.error)), value: row.error ?? 0 }),
          h('span', null, row.error === null ? 'Non stimata' : `${fmt(row.error, 2)} st`))),
        P('Valore assoluto dello scarto mediano in semitoni (st). Un valore più basso indica maggiore vicinanza in altezza, non migliore salute o precisione del contorno. Le prove inaffidabili non entrano nel riepilogo.'));
    }
    filter.onchange = draw;
    if (rows.length) draw();
    fill(root, h('div', { class: 'page' }, tabs('diario'), h('header', { class: 'page-head' }, h('h1', null, 'Progressi personali'),
      P('Solo prove al microfono registrate nel diario su tua scelta. Ogni serie usa lo stesso esercizio, la stessa nota e la stessa durata.')),
      rows.length ? [h('div', { class: 'card-head' }, filter, button('Svuota diario', () => {
        if (!confirm('Cancellare tutte le statistiche degli esercizi?')) return;
        prefs.set('diario', []);
        stats(root);
      })), report] : h('section', { class: 'card' }, h('h2', null, 'Ancora nessuna prova salvata'),
        P('Se vuoi seguirne l’andamento, attiva il diario prima di iniziare una prova al microfono. Non vengono salvati audio o nomi.'),
        button('Vai agli esercizi', () => go('esercizi'), { kind: 'primary' }))));
  }
  return { route, tabs, setup, banner, register, editor, stats };
})();
