/* Archivio locale: persone, andamento, confronto fra due esami, copia di sicurezza. */

// Gierlich e Barsties v. Latoszek 2023 (variazione minima rilevabile);
// Hosokawa et al. 2023 (differenza minima importante).
const AVQI_DETECTABLE = 0.78;
const AVQI_IMPORTANT = 0.95;

const archivePage = {
  pair: null,

  compare(a, b) {
    this.pair = [a, b].sort((x, y) => x.time - y.time);
    go('archivio');
  },

  async render(root) {
    if (this.pair) {
      const [a, b] = this.pair;
      this.pair = null;
      renderComparison(root, a, b);
      return;
    }
    const exams = (await store.all()).sort((a, b) => b.time - a.time);
    if (location.hash !== '#archivio') return;
    const groups = new Map();
    for (const exam of exams) {
      const code = exam.person.code || 'Senza codice';
      if (!groups.has(code)) groups.set(code, []);
      groups.get(code).push(exam);
    }
    const list = h('div', { class: 'people' });
    const draw = (filter = '') =>
      fill(
        list,
        [...groups]
          .filter(([code]) => code.toLowerCase().includes(filter.toLowerCase()))
          .map(([code, items]) => renderPersonHistory(code, items, () => this.render(root)))
      );
    draw();
    fill(
      root,
      h(
        'div',
        { class: 'page' },
        h(
          'header',
          { class: 'page-head result-head' },
          h('div', null, h('h1', null, 'Archivio'), h('p', null, 'Desktop e browser sono separati: per trasferire i dati usa una copia di sicurezza.')),
          h(
            'div',
            { class: 'head-actions' },
            button('Copia di sicurezza', () => backup(exams, store.enabled), { iconName: 'download', disabled: !exams.length }),
            !store.enabled && button('Copia cifrata', () => backup(exams, true), { disabled: !exams.length }),
            button('Ripristina copia', () => restore().then((n) => n && this.render(root)), { iconName: 'file' }),
            button('Tabella Excel', () => download(`archivio_voce_${new Date().toISOString().slice(0, 10)}.csv`, csvOf(exams), 'text/csv;charset=utf-8'), { iconName: 'download', disabled: !exams.length })
          )
        ),
        vaultControls(),
        exams.length === 0
          ? h('section', { class: 'card empty' }, h('h2', null, 'Ancora nessun esame'), h('p', null, 'Il primo esame che registri comparirà qui, con l’andamento nel tempo.'), button('Fai il primo esame', () => examPage.start(), { kind: 'primary' }))
          : [groups.size > 4 && h('input', { type: 'search', class: 'search', placeholder: 'Cerca per codice', 'aria-label': 'Cerca per codice', oninput: (event) => draw(event.target.value) }), list]
      )
    );
  },
};

function renderPersonHistory(code, items, refresh) {
  const chosen = new Set();
  const compareButton = button('Confronta i due scelti', () => {
    const pair = items.filter((e) => chosen.has(e.id));
    archivePage.compare(pair[0], pair[1]);
  }, { disabled: true });
  const rows = items.map((exam) => {
    const value = exam.indices?.avqi;
    return h(
      'li',
      { class: 'exam-row' },
      items.length > 1 &&
        h('input', {
          type: 'checkbox',
          'aria-label': `Scegli l’esame del ${fmtDateTime(exam.time)}`,
          onchange: (event) => {
            if (event.target.checked) chosen.add(exam.id);
            else chosen.delete(exam.id);
            compareButton.disabled = chosen.size !== 2;
          },
        }),
      h('button', { type: 'button', class: 'exam-open', onclick: () => examPage.open(unpackExam(exam)) }, h('span', { class: 'exam-date' }, fmtDateTime(exam.time)), h('span', { class: 'exam-values' }, Number.isFinite(value) ? `AVQI ${fmt(value, 2)}` : 'Solo vocale', h('span', { class: 'muted' }, ` CPPS ${fmt(exam.vowel.measures.cpps, 1)}`)), worstLevel(exam) === 2 || !isMeasurable(exam) ? h('span', { class: 'tag tag-none' }, 'Da rifare') : statusTag(Number.isFinite(value) ? statusOf('avqi', value) : statusOf('cpps', exam.vowel.measures.cpps))),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-quiet btn-icon',
          'aria-label': `Elimina l’esame del ${fmtDateTime(exam.time)}`,
          onclick: async () => {
            if (!confirm(`Eliminare l’esame di ${code} del ${fmtDateTime(exam.time)}? Non si può annullare.`)) return;
            await store.remove(exam.id);
            if (examPage.exam.id === exam.id) {
              examPage.exam = newExam();
              examPage.result = false;
              syncPending();
            }
            refresh();
          },
        },
        icon('trash', 18)
      )
    );
  });
  return h(
    'section',
    { class: 'card person' },
    h('div', { class: 'card-head' }, h('h2', null, code), h('div', { class: 'row' }, items.length > 1 && compareButton, code !== 'Senza codice' && button('Nuovo esame', () => examPage.start(items[0].person), { iconName: 'mic' }))),
    items.length > 1 && trendChart([...items].reverse()),
    h('ul', { class: 'exam-list' }, rows)
  );
}

/** Andamento dell'AVQI (o del CPPS se manca) con l'intervallo di norma. */
function trendChart(all) {
  const items = all.filter((e) => worstLevel(e) < 2 && isMeasurable(e));
  const useAvqi = items.filter((e) => Number.isFinite(e.indices?.avqi)).length >= 2;
  const key = useAvqi ? 'avqi' : 'cpps';
  const data = items.map((e) => ({ time: e.time, value: useAvqi ? e.indices?.avqi : e.vowel.measures.cpps })).filter((d) => Number.isFinite(d.value));
  if (data.length < 2) return null;
  const m = MEASURES[key];
  const width = 760;
  const height = 150;
  const values = data.map((d) => d.value);
  const low = Math.min(...values, m.limit) - (useAvqi ? 0.6 : 1.5);
  const high = Math.max(...values, m.limit) + (useAvqi ? 0.6 : 1.5);
  const x = (i) => 46 + (i / (data.length - 1)) * (width - 100);
  const y = (v) => 14 + ((high - v) / (high - low)) * (height - 44);
  const zoneTop = useAvqi ? y(m.limit) : 14;
  const zoneBottom = useAvqi ? height - 30 : y(m.limit);
  return h(
    'svg',
    { viewBox: `0 0 ${width} ${height}`, class: 'trend', role: 'img', 'aria-label': `Andamento di ${m.code}: ${values.map((v) => fmt(v, 2)).join(', ')}` },
    h('rect', { x: 46, y: zoneTop, width: width - 100, height: Math.max(0, zoneBottom - zoneTop), class: 'trend-zone' }),
    h('text', { x: 40, y: y(m.limit) + 4, class: 'trend-label', 'text-anchor': 'end' }, fmt(m.limit, 2)),
    h('polyline', { points: data.map((d, i) => `${x(i)},${y(d.value)}`).join(' '), class: 'trend-line' }),
    data.map((d, i) =>
      h('g', null, h('circle', { cx: x(i), cy: y(d.value), r: 5, class: 'trend-dot' }), h('text', { x: x(i), y: y(d.value) - 11, class: 'trend-value', 'text-anchor': 'middle' }, fmt(d.value, 1)), h('text', { x: x(i), y: height - 8, class: 'trend-label', 'text-anchor': 'middle' }, new Date(d.time).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })))
    ),
    h('text', { x: width - 46, y: zoneTop + 14, class: 'trend-label' }, m.code)
  );
}

function comparisonBlock(before, after) {
  if ([before, after].some(e => worstLevel(e) === 2 || !isMeasurable(e))) {
    return h('p', null, 'Almeno una registrazione è inadeguata. Non interpretare la differenza.');
  }
  const a = before.indices?.avqi;
  const b = after.indices?.avqi;
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    const delta = after.vowel.measures.cpps - before.vowel.measures.cpps;
    return h('p', null, `CPPS della vocale: da ${fmt(before.vowel.measures.cpps, 1)} a ${fmt(after.vowel.measures.cpps, 1)} dB (${delta >= 0 ? '+' : ''}${fmt(delta, 1)}). Confronto descrittivo: senza entrambi gli indici AVQI non ne mostro la differenza.`);
  }
  const delta = b - a;
  const size = Math.abs(delta);
  const [kind, text] =
    Math.max(worstLevel(before), worstLevel(after)) === 2
      ? ['none', 'Almeno uno dei due esami ha una registrazione non affidabile: questa differenza non si può interpretare.']
      : size < AVQI_DETECTABLE
      ? ['none', 'La differenza rientra nella normale variabilità fra due misure: non si può dire che la voce sia cambiata.']
      : delta < 0
        ? ['ok', size >= AVQI_IMPORTANT ? 'AVQI in diminuzione. Verifica con l’ascolto e a parità di registrazione.' : 'Lieve calo di AVQI: interpreta con cautela.']
        : ['fuori', size >= AVQI_IMPORTANT ? 'AVQI in aumento. Verifica con l’ascolto e a parità di registrazione.' : 'Lieve aumento di AVQI: interpreta con cautela.'];
  return h(
    'div',
    { class: `change change-${kind}` },
    h('p', { class: 'change-value' }, `AVQI da ${fmt(a, 2)} a ${fmt(b, 2)}`, h('b', null, ` (${delta > 0 ? '+' : ''}${fmt(delta, 2)})`)),
    h('p', null, text),
    h('p', { class: 'source' }, `Variazione minima rilevabile ${fmt(AVQI_DETECTABLE, 2)} (Gierlich e Barsties v. Latoszek, 2023); differenza che conta ${fmt(AVQI_IMPORTANT, 2)} (Hosokawa et al., 2023).`)
  );
}

function renderComparison(root, rawA, rawB) {
  const a = unpackExam(rawA);
  const b = unpackExam(rawB);
  const views = [a, b].map((exam) => {
    const view = new SpectroView({ height: 230, compact: true, guide: false, sustained: true });
    queueMicrotask(() => view.setSound(vowelSegment(exam), exam.vowel.view));
    return h('section', { class: 'card' }, h('h2', null, fmtDate(exam.time)), view.element);
  });
  const keys = ['avqi', 'abi', 'cpps', 'gne', 'hnr', 'jitterPpq5', 'shimmerLocal', 'f0Mean', 'breaksDegree'];
  const get = (exam, key) => (key === 'avqi' || key === 'abi' ? exam.indices?.[key] : exam.vowel.measures[key]);
  const fsDiffers = a.vowel.fs !== b.vowel.fs;
  fill(
    root,
    h(
      'div',
      { class: 'page' },
      h('header', { class: 'page-head result-head' }, h('div', null, h('h1', null, `Prima e dopo: ${b.person.code || 'senza codice'}`), h('p', null, `${fmtDate(a.time)} e ${fmtDate(b.time)}`)), h('div', { class: 'head-actions no-print' }, button('Torna all’archivio', () => go('archivio')), button('Stampa', () => window.print(), { iconName: 'print' }))),
      h('p', { class: 'disclaimer' }, 'Voice-Lab · Beta per studio e ricerca. Confronto descrittivo, non validato per uso clinico.'),
      comparisonBlock(a, b),
      fsDiffers && h('p', { class: 'note note-limite' }, icon('warn', 18), h('span', null, 'I due esami hanno una frequenza di campionamento diversa: probabilmente è cambiato lo strumento. Prendi il confronto con cautela.')),
      h('div', { class: 'two' }, views),
      h(
        'section',
        { class: 'card' },
        h('div', { class: 'table-wrap' },
          h(
            'table',
            null,
            h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Misura'), h('th', { scope: 'col', class: 'num' }, 'Prima'), h('th', { scope: 'col', class: 'num' }, 'Dopo'), h('th', { scope: 'col', class: 'num' }, 'Differenza'), h('th', { scope: 'col' }, 'Direzione'))),
            h(
              'tbody',
              null,
              keys.map((key) => {
                const m = MEASURES[key];
                const x = get(a, key);
                const y = get(b, key);
                const delta = Number.isFinite(y) && Number.isFinite(x) ? (y - x) * (m.factor || 1) : NaN;
                const known = Number.isFinite(delta);
                const flat = !known || Math.abs(delta) < 10 ** -m.digits;
                return h('tr', null, h('th', { scope: 'row' }, m.name, h('small', null, m.en)), h('td', { class: 'num' }, valueText(key, x)), h('td', { class: 'num' }, valueText(key, y)), h('td', { class: 'num' }, known ? `${delta > 0 ? '+' : ''}${fmt(delta, m.digits)}` : '–'), h('td', null, !known || flat ? '' : delta > 0 ? 'aumento' : 'calo'));
              })
            )
          )
        )
      )
    )
  );
}

async function backup(exams, secure) {
  try {
    let content = { formato: 'vocechiara', versione: 1, esami: exams.map(encodeExam) };
    if (secure) {
      const pass = await askPass('Proteggi la copia', true, 'Questa password vale per il file di backup, anche su un altro computer.');
      if (!pass) return;
      const salt = vault.random(16);
      const key = await vault.derive(pass, salt);
      content = { formato: 'voice-lab-aes', versione: 1, salt, ...await vault.seal(key, content, 'backup') };
    }
    download(`Voice-Lab_${secure ? 'protetta' : 'copia'}_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(content), 'application/json');
    toast(secure ? 'Esportazione cifrata avviata.' : 'La copia contiene dati in chiaro: conservala al sicuro.');
  } catch { toast('Esportazione fallita. Verifica lo spazio e riprova.', 'errore'); }
}

async function restore() {
  const file = await pickFile('.json,application/json');
  if (!file) return 0;
  try {
    let content = JSON.parse(await file.text());
    if (content.formato === 'voice-lab-aes' && content.versione === 1) {
      const pass = await askPass('Password della copia');
      if (!pass) return 0;
      try {
        content = await vault.open(await vault.derive(pass, content.salt), content, 'backup');
      } catch {
        toast('Password errata o copia danneggiata. Nessuna modifica.', 'errore');
        return 0;
      }
      if (!store.enabled && !confirm('L’archivio di destinazione non è cifrato. Importare in chiaro?')) return 0;
    }
    if (content.formato !== 'vocechiara' || content.versione !== 1 || !Array.isArray(content.esami)) throw new Error('formato');
    const rows = content.esami.map(exam => {
      if (exam.markers) {
        for (const kind of ['vowel','speech']) {
          const marks = exam.markers[kind] || [];
          if (!Array.isArray(marks) || marks.some(m => typeof m.text !== 'string' ||
              !Number.isFinite(m.from) || !Number.isFinite(m.to) || m.from < 0 || m.to <= m.from ||
              !exam[kind] || m.to > exam[kind].to - exam[kind].from + .001)) throw new Error('note');
        }
      }
      if (!exam.id || !Number.isFinite(exam.time) || typeof exam.person?.code !== 'string' ||
          !exam.vowel?.measures || !exam.vowel?.quality || !exam.vowel.judge) throw new Error('esame');
      for (const item of [exam.vowel, exam.speech].filter(Boolean)) {
        if (!Array.isArray(item.view?.track?.f0) || !(item.fs > 0) || !item.samples ||
            !(item.from >= 0 && item.to > item.from)) throw new Error('traccia');
      }
      const unpacked = decodeExam(exam);
      if (typeof exam.id !== 'string' || !exam.id || exam.id.length > 128) throw new Error('id');
      for (const audio of [unpacked.vowel, unpacked.speech].filter(Boolean)) {
        if (audio.fs < 4000 || audio.fs > 384000 || audio.to > audio.samples.length / audio.fs + .001) throw new Error('durata');
      }
      return unpacked;
    });
    if (!confirm(`Importare ${rows.length} esami? Le versioni locali con lo stesso identificatore saranno sostituite. Usa solo copie attendibili.`)) return 0;
    await store.importAll(rows);
    if (examPage.exam.saved && rows.some(row => row.id === examPage.exam.id)) {
      examPage.exam = newExam();
      examPage.result = false;
      syncPending();
    }
    toast(`Ripristinati ${content.esami.length} esami.`);
    return content.esami.length;
  } catch {
    toast('Importazione non riuscita. Controlla il formato Voice-Lab / LS-lab e lo spazio disponibile.', 'errore');
    return 0;
  }
}
