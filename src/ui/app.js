/* Avvio e navigazione. */

const main = document.getElementById('contenuto');

function pendingExam() {
  const exam = examPage.exam;
  return !!(exam.vowel || exam.speech) && !exam.saved;
}
function syncPending() {
  document.body.dataset.pending = pendingExam() || store.saving || libraryDirty ? 'yes' : 'no';
}

function go(route) {
  if (location.hash === `#${route}`) render();
  else location.hash = `#${route}`;
}

function render() {
  if (document.body.classList.contains('shield')) return;
  const [section = '', tab, detail] = location.hash.slice(1).split('/');
  if (leaveLibrary && !leaveLibrary()) return;
  syncPending();
  disposePractice?.();
  player.stop();
  document.querySelectorAll('.nav a').forEach((a) => {
    if (a.getAttribute('href') === `#${section}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  microphone.close();
  if (section === 'esercizi') renderPractice(main, tab, detail);
  else if (section === 'esame' || section === 'archivio') {
    const page = section === 'esame' ? examPage : archivePage;
    accessPage(location.hash, () => page.render(main));
  }
  else if (section === 'studio') studyPage.render(main, tab || 'lezioni', detail);
  else renderHome(main);
  window.scrollTo(0, 0);
}

function art() {
  const graphic = h('svg', { viewBox: '0 0 530 238', class: 'ribbon', 'aria-hidden': 'true' });
  for (let i = 0; i < 40; i++) {
    const fraction = i / 39;
    const points = Array.from({ length: 266 }, (_, j) => {
      const x = j * 2;
      const t = x / 530;
      const a = 78 * Math.exp(-((t - .36) ** 2) * 31);
      const b = 86 * Math.exp(-((t - .72) ** 2) * 44);
      const y = 119 + (fraction - .5) * 26 + (a + b + 4) * Math.sin(t * 16 + fraction * 4.3 + .4);
      return `${x},${y.toFixed(2)}`;
    });
    graphic.append(h('polyline', { points: points.join(' '), fill: 'none', stroke: `hsl(${167 + 107 * fraction}, 91%, ${66 + 12 * fraction}%)`, 'stroke-width': 1.45, opacity: .84 }));
  }
  return graphic;
}

function renderHome(root) {
  const view = new SpectroView({ height: 260, sustained: true, overlays: { guida: true } });
  const completed = prefs.get('lezioni', []);
  const next = LESSONS.find(item => !completed.includes(item.id)) || LESSONS[0];
  const hasExam = examPage.exam.vowel || examPage.exam.speech;
  const tile = (link, badge, title, subtitle) => h('a', { class: 'portal', href: '#' + link },
    h('div', { class: 'card-head' }, h('span', { class: 'eyebrow' }, badge), icon('arrow')),
    h('h2', null, title), h('p', null, subtitle));
  fill(root, h('div', { class: 'page home' },
    h('section', { class: 'intro' },
      h('div', { class: 'intro-copy' },
        h('span', { class: 'eyebrow' }, 'Logopedia  /  Beta didattica'),
        h('h1', null, 'Ascolta la voce.', h('br'), h('span', null, 'Leggi il suono.')),
        h('p', null, 'Analisi acustica ed esercizi per lo studio e la ricerca. Non per diagnosi o terapie.'),
        h('div', { class: 'row' },
          button(hasExam ? 'Riprendi analisi' : 'Nuova analisi', () => go('esame'), { iconName: 'mic', kind: 'primary' }),
          button('Apri archivio', () => go('archivio')))), art()),
    h('div', { class: 'portals' },
      tile(`studio/lezioni/${next.id}`, `Studio  ·  ${completed.length}/${LESSONS.length}`, completed.length ? 'Riprendi il percorso' : 'Impara a leggere la voce', next.title),
      tile('esercizi', 'Pratica  ·  4 esercizi', 'Segui la melodia', 'Prova con la tua voce o con una simulazione.'),
      tile('studio/universita', 'Università  ·  6 casi', 'Simula un esame', 'Allenati con ascolti e domande a tempo.')),
    h('a', { class: 'library-link', href: '#studio/casi' },
      h('div', null, h('b', null, 'Biblioteca delle voci'), h('p', null, '16 esempi sintetici, voci VOICED da importare e raccolte personali.')),
      icon('arrow')),
    h('section', { class: 'card card-viewer example' },
      h('div', { class: 'card-head' }, h('h2', null, 'Esplora lo spettrogramma'), h('span', { class: 'eyebrow' }, 'Esempio sintetico · 3 s')), view.element),
    h('p', { class: 'disclaimer' }, 'Voice-Lab 0.6 beta 2 · Non validato per uso clinico. Non è un dispositivo medico e non formula diagnosi. Le registrazioni sono elaborate in locale.'),
      h(
        'details',
        { class: 'explain sources' },
        h('summary', null, 'Fonti, limiti e licenze'),
        h(
          'ul',
          null,
          h('li', null, 'Il motore riscrive i metodi di Praat (Boersma e Weenink). È stato confrontato con Praat 6.1.38 e con lo script di VOXplot su campioni di prova: è un controllo di calcolo, non una validazione clinica.'),
          h('li', null, 'AVQI 03.01: Barsties e Maryn, 2016. Soglia italiana: Fantini et al., Journal of Voice 2023.'),
          h('li', null, 'ABI: Barsties v. Latoszek et al., 2017. Soglia italiana: valore riportato in VOXplot 2.9.'),
          h('li', null, 'Soglie della vocale: Barsties v. Latoszek, Mayer, Watts e Lehnert, Journal of Clinical Medicine 2023.'),
          h('li', null, 'Gli esempi inclusi sono tutti sintetici. Nessuna registrazione personale è distribuita. Carattere: Atkinson Hyperlegible Next, licenza SIL OFL.'),
          h('li', null, 'Codice di LS-lab: GPL v3, senza garanzia.'),
          h('li', null, h('details', null, h('summary', null, 'Licenze complete · GPL e SIL OFL'),
            h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, LICENSE_TEXT)))
        )
      )
    )
  );
  engine.run('synth', { settings: { duration: 3, breath: 34, press: 25, breaks: 1, seed: 11 } }).then((sound) => view.setSound(sound, sound.view));
}

window.addEventListener('hashchange', render);
window.addEventListener('pagehide', () => {
  microphone.close();
  player.stop();
  if (leaveLibrary) {
    leaveLibrary(true);
    fill(main);
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted && !main.firstChild) render();
});
window.addEventListener('beforeunload', (event) => {
  if ((pendingExam() || store.saving || libraryDirty) && !window.chrome?.webview) event.preventDefault();
});
render();
