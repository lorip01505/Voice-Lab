/* Casi sintetici: si valuta il ragionamento sul segnale, non una diagnosi. */
const seminars = [
  ['Una nota, due letture', 'L’altezza percepita sembra più acuta della stima. Che cosa controlli?', { subharmonics: 68, f0: 210 },
    'La presenza di righe intermedie e cicli alternati', 'Solo il volume', 'Il nome della vocale nel file',
    'L’alternanza tra cicli può produrre una periodicità apparente doppia. Riascolta e verifica le subarmoniche prima di interpretare F0.', 'f0'],
  ['Una pausa nella vocale', 'La traccia di F0 scompare per un istante. Come procedi?', { breaks: 1 },
    'Riascolto il punto e controllo forma d’onda e rumore', 'Attribuisco una patologia dal solo grafico', 'Inserisco 0 Hz nella media',
    'Una pausa, una perdita di segnale o un errore del metodo possono dare questo risultato. Qui il sintetizzatore ha introdotto una pausa.', 'tipi-segnale'],
  ['Un soffio di fondo', 'Il fondo appare diffuso e le armoniche emergono a fatica. Qual è il limite?', { breath: 72, press: 12 },
    'Il rumore della stanza può imitare parte del fenomeno', 'Il CPPS misura direttamente litri di aria', 'Posso stimare la chiusura glottica in millimetri',
    'Qui il rumore appartiene al segnale sintetico. In studio misura prima il silenzio e confronta con l’ascolto.', 'aria'],
  ['Altezza oscillante', 'Le armoniche salgono e scendono insieme più volte al secondo. Quale osservazione è utile?', { tremorDepth: 7, tremorRate: 5 },
    'Esaminare il profilo nel tempo e la velocità di modulazione', 'Leggere soltanto il jitter', 'Diagnosticare un tremore involontario',
    'Una modulazione lenta rispetto ai cicli può coesistere con jitter ridotto. Dal solo suono non ricavi l’intenzione.', 'tremore'],
  ['Una presa troppo forte', 'La forma d’onda è appiattita ai picchi. Cosa fai prima del confronto?', {},
    'Abbasso il guadagno in ingresso e ripeto la registrazione', 'Riduco il volume del file già tagliato', 'Uso solo lo shimmer',
    'L’ampiezza persa per saturazione non ritorna abbassando il volume in riproduzione.', 'errori', { name: 'clipping', amount: .25 }],
  ['Una vocale diversa', 'La nota di partenza è invariata rispetto a una /a/, ma ora senti /i/. Che cosa è cambiato soprattutto?', { vowel: 'i' },
    'Le risonanze del tratto vocale', 'La frequenza di campionamento', 'La durata di ciascun ciclo deve per forza dimezzarsi',
    'Il filtro del tratto vocale cambia lo spettro. F0 e formanti descrivono due aspetti distinti.', 'sorgente-filtro'],
];
function seminarQuestion(index) {
  const [title, text, settings, right, a, b, why, lesson, error] = seminars[index];
  return { title, text, why, lesson, options: shuffle([[right, true], [a, false], [b, false]]),
    load: () => engine.run('synth', { settings: { duration: 2.7, seed: 44, ...settings }, error, skipMeasures: true }) };
}
function university(root) {
  const lessonLink = id => h('a', { href: '#studio/lezioni/' + id }, LESSONS.find(l => l.id === id)?.title || 'Ripassa');
  const history = prefs.get('prove-ateneo', []);
  const timing = h('select', { 'aria-label': 'Tempo disponibile' }, [10, 15, 0].map(n => h('option', { value: n }, n ? `${n} minuti` : 'Senza limite')));
  const reset = () => {
    player.stop();
    university(root);
  };
  function showSound(q) {
    const view = new SpectroView({ height: 185, compact: true, guide: false, overlays: { f0: false } });
    q.load().then(sound => {
      if (view.element.isConnected) view.setSound(sound);
    });
    return view.element;
  }
  function study(i) {
    const q = seminarQuestion(i);
    const answer = h('div', { class: 'case-answer' });
    fill(root, h('header', { class: 'card-head' }, h('h1', null, q.title), button('Tutti i casi', reset)),
      h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Esempio sintetico'), showSound(q), h('h2', null, q.text),
        q.options.map(([label, correct]) => button(label, () => {
          fill(answer, h('b', null, correct ? 'Esatto.' : 'Riprova dopo aver riascoltato.'), P(q.why), lessonLink(q.lesson));
        })), answer));
  }
  function begin() {
    const soundQuestions = shuffle(seminars.map((_, i) => seminarQuestion(i))).slice(0, 3);
    const theory = shuffle(CONCEPTS).slice(0, 7).map(([text, options, correct, why, lesson]) => ({
      text, options: shuffle(options.map((o, i) => [o, i === correct])), why, lesson,
    }));
    const questions = shuffle([...soundQuestions, ...theory]);
    const responses = Array(questions.length).fill(null);
    const started = Date.now();
    const limit = +timing.value * 60;
    let current = 0;
    let finished = false;
    const panel = h('article', { class: 'card paper' });
    const clock = h('b');
    const nav = h('div', { class: 'row exam-nav' });
    const remaining = () => Math.ceil(limit - (Date.now() - started) / 1000);
    function finish(expired = false) {
      if (finished || !panel.isConnected) return;
      if (!expired && !confirm(`Consegnare? Risposte mancanti: ${responses.filter(r => r === null).length}.`)) return;
      finished = true;
      clearInterval(timer);
      player.stop();
      const results = questions.map((q, i) => !!q.options[responses[i]]?.[1]);
      const score = results.filter(Boolean).length;
      prefs.set('prove-ateneo', [{ time: Date.now(), score }, ...history].slice(0, 20));
      fill(root, h('header', { class: 'card-head' }, h('h1', null, `${expired ? 'Tempo scaduto' : 'Esito'} · ${score} su 10`), button('Torna a Università', reset)),
        P('Un punto per risposta esatta. Nessuna penalità. È un’autoverifica, non un titolo accademico.'),
        questions.map((q, i) => h('section', { class: 'card correction' },
          h('span', { class: 'eyebrow' }, `${i + 1} · ${results[i] ? 'Corretta' : responses[i] === null ? 'Non risposta' : 'Da rivedere'}`),
          h('h2', null, q.text), !results[i] && h('p', null, 'La tua risposta: ', q.options[responses[i]]?.[0] || '–'),
          h('b', null, q.options.find(o => o[1])[0]), P(q.why), lessonLink(q.lesson))));
      window.scrollTo(0, 0);
    }
    const tick = () => {
      if (!panel.isConnected) return clearInterval(timer);
      const t = remaining();
      if (limit && t <= 0) return finish(true);
      clock.textContent = limit ? `Tempo: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : 'Senza limite';
    };
    const timer = setInterval(tick, 500);
    function drawNav() {
      fill(nav, questions.map((_, i) => button(String(i + 1), () => display(i), {
        kind: i === current ? 'primary' : responses[i] !== null ? 'play' : 'secondary',
        'aria-label': `Domanda ${i + 1}${responses[i] !== null ? ', risposta data' : ''}`,
      })));
    }
    function display(i) {
      player.stop();
      current = i;
      drawNav();
      const q = questions[i];
      fill(panel, h('span', { class: 'eyebrow' }, `Domanda ${i + 1} di 10`), h('h2', null, q.text), q.load && showSound(q),
        q.options.map(([label], index) => h('label', { class: 'choice' }, h('input', {
          type: 'radio', name: 'answer', checked: responses[i] === index, onchange: () => {
            if (limit && remaining() <= 0) return finish(true);
            responses[i] = index;
            drawNav();
          },
        }), label)),
        h('div', { class: 'row' }, button('Indietro', () => display(i - 1), { disabled: !i }),
          i < 9 && button('Avanti', () => display(i + 1), { kind: 'primary' }), button('Consegna prova', () => finish())));
    }
    fill(root, h('div', { class: 'card-head' }, h('h1', null, 'Simulazione d’esame'), clock), nav, panel,
      h('p', { class: 'muted small' }, 'Puoi cambiare risposta prima della consegna. Uscendo dalla sezione perdi la prova in corso.'));
    tick();
    display(0);
  }
  fill(root, h('header', { class: 'page-head' }, h('span', { class: 'eyebrow' }, 'Università'), h('h1', null, 'Dal segnale al ragionamento'),
    P('Studia un caso con il feedback immediato oppure mettiti alla prova senza suggerimenti.')),
    h('section', { class: 'plan-banner' }, h('h2', null, 'Simulazione d’esame'),
      P('10 quesiti: 3 ascolti sintetici e 7 domande di teoria. Correzione alla consegna o allo scadere del tempo.'),
      h('div', { class: 'row' }, timing, button('Avvia simulazione', begin, { kind: 'primary' })),
      history.length && history.length > 0 ? h('div', { class: 'row' }, `Ultima: ${history[0].score}/10 · Migliore: ${Math.max(...history.map(x => x.score))}/10`,
        button('Azzera risultati', () => {
          prefs.set('prove-ateneo', []);
          reset();
        }, { kind: 'quiet' })) : null),
    h('h2', null, 'Casi guidati'), h('div', { class: 'seminars' }, seminars.map(([title, prompt], i) => button(
      [h('span', { class: 'eyebrow' }, `Caso 0${i + 1}`), h('strong', null, title), h('span', null, prompt)], () => study(i), { class: 'card seminar' }))));
}
