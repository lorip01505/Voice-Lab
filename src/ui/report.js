/* Anteprima dedicata: solo i campi scelti entrano nel documento. */
function prepareReport(exam, viewer, table, usable) {
  const saved = prefs.get('studio-report', {});
  let logo = saved.logo || '';
  const studio = h('input', { type: 'text', maxlength: 80, value: saved.studio || '', placeholder: 'Nome dello studio' });
  const by = h('input', { type: 'text', maxlength: 100, value: saved.by || '', placeholder: 'Professionista o corso' });
  const dialog = h('dialog', { class: 'sheet report-options' });
  const preview = h('article', { class: 'report-sheet' });
  const flags = {};
  function check(key, title, checked = false) {
    const input = h('input', { type: 'checkbox', checked, onchange: draw });
    flags[key] = input;
    return h('label', { class: 'check' }, input, title);
  }
  const keep = h('input', { type: 'checkbox', checked: !!saved.studio || !!saved.by || !!saved.logo });
  function measureTable() {
    const copy = table.querySelector('table').cloneNode(true);
    copy.querySelectorAll('.what, thead th:last-child').forEach(node => node.remove());
    copy.querySelectorAll('[colspan]').forEach(node => node.colSpan = 4);
    copy.querySelectorAll('th small').forEach(node => node.remove());
    return h('section', { class: 'report-details' }, h('div', { class: 'card-head' },
      h('h2', null, 'Misure acustiche · Uso didattico'), h('span', null, fmtDateTime(exam.time))), copy);
  }
  function draw() {
    const quality = ['Utilizzabile', 'Usare con cautela', 'Da ripetere'][worstLevel(exam)];
    const issues = [exam.vowel, exam.speech].flatMap(item => item?.judge?.issues || []);
    const values = exam.vowel.measures;
    const selected = ['f0Mean', 'cpps', 'hnr', 'jitterPpq5', 'shimmerLocal'];
    if (exam.indices) selected.unshift('avqi', 'abi');
    const marks = ['vowel', 'speech'].flatMap(k => (exam.markers?.[k] || []).map(m =>
      h('li', null, `${k === 'vowel' ? 'Vocale' : 'Lettura'} · ${fmt(m.from, 2)}–${fmt(m.to, 2)} s · ${m.text}`)));
    const girbas = [...'GIRBAS'].map(key => `${key}: ${exam.girbas?.[key] ?? '–'}`).join('   ');
    const extras = exam.extras;
    const which = viewer.options.sustained ? 'Vocale' : 'Lettura';
    const offset = viewer.offset || 0;
    const snapshot = viewer.sound && viewer.image && viewer.busy.hidden;
    fill(preview,
      h('header', { class: 'report-letter' }, logo ? h('img', { src: logo, alt: 'Logo studio' }) : h('span', { class: 'logo' }),
        h('div', null, h('h2', null, studio.value.trim() || 'Voice-Lab'), h('span', null, by.value.trim() || 'LS-lab · Laboratorio di acustica'))),
      h('div', { class: 'card-head' }, h('h2', null, 'Analisi acustica · Beta didattica'), fmtDateTime(exam.time)),
      flags.code.checked && h('p', null, 'Codice: ', exam.person.code || '–'),
      h('div', { class: 'report-quality' }, h('b', null, 'Registrazione · ', quality),
        h('p', null, `Vocale di ${fmt(exam.vowel.to - exam.vowel.from, 2)} s · ${fmt(exam.vowel.fs / 1000)} kHz`, exam.speech ? ' · con lettura' : ' · senza lettura'),
        issues.length > 0 && h('ul', null, issues.map(i => h('li', null, i.text)))),
      usable ? h('dl', { class: 'metrics' }, selected.map(k => metric(`${MEASURES[k].name} · ${MEASURES[k].code}`, valueText(k, values[k] ?? exam.indices?.[k]))))
        : h('p', null, 'Campione non interpretabile: misure omesse. Riascoltare e verificare la registrazione.'),
      flags.graph.checked && snapshot && h('figure', null, h('figcaption', null,
        `${which} · ${fmt(offset, 2)} – ${fmt(offset + viewer.sound.duration, 2)} s · banda ${viewer.band}`),
        h('img', { src: viewer.toImage(), alt: 'Spettrogramma della vista corrente' })),
      flags.mark.checked && marks.length > 0 && h('section', null, h('h3', null, 'Annotazioni temporali'), h('ul', null, marks)),
      flags.notes.checked && h('section', null, h('h3', null, 'Osservazioni'), h('p', { class: 'pre' }, exam.notes || '–'),
        h('p', null, 'GIRBAS · ', girbas),
        extras?.tmf?.length > 0 && h('p', null, `Tempo massimo fonatorio: ${fmt(Math.max(...extras.tmf))} s`),
        !!(extras?.s && extras?.z) && h('p', null, `Rapporto s/z: ${fmt(extras.s / extras.z, 2)}`)),
      usable && flags.table.checked && measureTable(),
      h('footer', null, 'Voice-Lab 0.6 beta 2 · Studio e ricerca. Non validato per uso clinico. Nessun valore diagnostico. I riferimenti dipendono dal protocollo; quello ABI è ripreso da VOXplot 2.9.'));
  }
  async function logoFile() {
    const file = await pickFile('image/png,image/jpeg,image/webp');
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5000000) return toast('Usa un’immagine PNG, JPEG o WebP entro 5 MB.', 'errore');
    try {
      const original = await createImageBitmap(file);
      const scale = Math.min(1, 480 / Math.max(original.width, original.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(original.width * scale));
      canvas.height = Math.max(1, Math.round(original.height * scale));
      canvas.getContext('2d').drawImage(original, 0, 0, canvas.width, canvas.height);
      original.close();
      logo = canvas.toDataURL('image/png');
      draw();
    } catch { toast('Non riesco a leggere questa immagine.', 'errore'); }
  }
  async function printSheet() {
    draw();
    if (flags.graph.checked && !preview.querySelector('figure')) {
      alert('Attendi il completamento dello spettrogramma oppure escludilo dalla stampa.');
      return;
    }
    prefs.set('studio-report', keep.checked ? { studio: studio.value, by: by.value, logo } : {});
    const copy = preview.cloneNode(true);
    copy.id = 'printed';
    document.body.append(copy);
    await Promise.all([...copy.querySelectorAll('img')].map(img => img.decode().catch(() => {})));
    const title = document.title;
    document.title = `Voice-Lab ${new Date(exam.time).toISOString().slice(0,10)}`;
    document.body.classList.add('printing');
    const cleanup = () => {
      document.body.classList.remove('printing');
      document.title = title;
      copy.remove();
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    dialog.close();
    window.print();
    if (copy.isConnected) cleanup();
  }
  studio.oninput = by.oninput = draw;
  const tools = h('aside', { class: 'report-config' }, h('h2', null, 'Imposta report'),
    h('label', { class: 'field' }, 'Intestazione', studio), h('label', { class: 'field' }, 'A cura di', by),
    h('div', { class: 'row' }, button('Carica logo', logoFile), button('Rimuovi', () => { logo = ''; draw(); }, { kind: 'quiet' })),
    check('code', 'Codice persona'), check('graph', 'Spettrogramma corrente', true), check('mark', 'Annotazioni temporali'),
    check('notes', 'Note, GIRBAS e cronometri'), usable && check('table', 'Tabella completa'),
    h('label', { class: 'check' }, keep, 'Ricorda intestazione e logo in locale (non cifrati)'),
    h('p', { class: 'small muted' }, 'Il PDF non è cifrato. Controlla i dati e scegli “Salva come PDF” nella finestra di stampa.'),
    button('Stampa o salva PDF', printSheet, { kind: 'primary', iconName: 'print' }), button('Chiudi anteprima', () => dialog.close()));
  dialog.append(h('div', { class: 'report-grid' }, tools, preview));
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  draw();
  dialog.showModal();
}
