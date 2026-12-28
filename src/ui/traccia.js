/* Esplorazione locale: non modifica il segmento originale né gli indici. */
function metric(title, value) {
  return h('div', null, h('dt', null, title), h('dd', null, value));
}

function timeline(sound, track, label, viewer, exam, key, save) {
  const annotations = (exam.markers ||= {});
  const marks = (annotations[key] ||= []);
  viewer.markers = marks;
  const data = Profile.frames(sound, track);
  const duration = sound.samples.length / sound.fs;
  const box = h('div', { class: 'time-panel' });
  const graph = h('canvas', { class: 'trace', role: 'img', 'aria-label': `Frequenza e livello nel tempo, ${label}` });
  const metrics = h('dl', { class: 'metrics' });
  const stamp = h('strong');
  const caption = h('span', { class: 'small muted' });
  const clip = button('Ascolta tratto', () => {
    if (player.active?.owner === box) return player.stop();
    clip.textContent = 'Ferma';
    player.play({ ...sound, from, to, owner: box, onstop: () => fill(clip, icon('play', 18), 'Ascolta tratto') });
  }, { kind: 'play', iconName: 'play' });
  let from = 0;
  let to = duration;
  const minSpan = Math.min(.1, duration);
  const total = Profile.describe(data, sound, 0, duration);
  const bottom = Number.isFinite(total.low) ? Math.max(0, Math.floor(total.low / 25) * 25 - 50) : 0;
  const top = Number.isFinite(total.high) ? Math.ceil(total.high / 25) * 25 + 50 : 400;
  const bound = (value) => clamp(value, 0, duration);
  const range = (name, handle) => h('input', {
    type: 'range', min: 0, max: duration, step: .01, 'aria-label': name,
    oninput: e => {
      handle(+e.target.value);
      update();
    },
  });
  const start = range('Inizio del tratto', v => from = Math.min(v, to - minSpan));
  const end = range('Fine del tratto', v => to = Math.max(v, from + minSpan));
  const full = button('Intero', () => {
    from = 0;
    to = duration;
    update();
    zoom();
  });
  const exportTrack = button('Esporta traccia CSV', () => {
    const cell = (v, digits) => Number.isFinite(v) ? v.toFixed(digits).replace('.', ',') : '';
    const rows = data.filter(p => p.t >= from && p.t < to).map(p =>
      [cell(p.t, 4), cell(p.hz, 2), cell(p.db, 2)].join(';'));
    const table = ['Tempo (s);F0 (Hz);RMS 30 ms (dBFS)', ...rows].join('\r\n');
    download(`Voice-Lab_${label}.csv`, '\ufeff' + table, 'text/csv;charset=utf-8');
  }, { iconName: 'download' });

  const annotationList = h('div', { class: 'marker-list' });
  const memo = h('input', { type: 'text', maxlength: 240, placeholder: 'Es. verificare il salto di ottava', 'aria-label': 'Nota sul tratto' });
  const zoomLabel = h('span', { class: 'small muted', role: 'status' });
  const zoomControl = h('div', { class: 'zoom-strip no-print' });
  let left = 0;
  let right = duration;
  const shift = (delta, span = right - left) => {
    const center = (left + right) / 2 + delta;
    from = clamp(center - span / 2, 0, duration - span);
    to = from + span;
    update();
    zoom();
  };
  const back = button('←', () => shift((left - right) * .6), { 'aria-label': 'Scorri indietro' });
  const forward = button('→', () => shift((right - left) * .6), { 'aria-label': 'Scorri avanti' });
  const closer = button('＋', () => shift(0, Math.max(minSpan, (right - left) / 2)), { 'aria-label': 'Ingrandisci' });
  const wider = button('−', () => shift(0, Math.min(duration, (right - left) * 2)), { 'aria-label': 'Riduci' });
  function zoom() {
    left = Math.round(from * sound.fs) / sound.fs;
    right = Math.round(to * sound.fs) / sound.fs;
    const zoomed = right - left < duration - .0001;
    const part = { samples: sound.samples.slice(Math.round(left * sound.fs), Math.round(right * sound.fs)), fs: sound.fs, offset: left, zoom: zoomed };
    // Riusa i dati calcolati sulla traccia completa, cambiando origine temporale.
    const view = exam[key].view;
    const crop = (series, field) => {
      const first = Math.max(0, Math.ceil((left - series.t1) / series.dt));
      const last = Math.max(first, Math.ceil((right - series.t1) / series.dt));
      return { ...series, t1: series.t1 + first * series.dt - left, [field]: series[field].slice(first, last) };
    };
    viewer.setSound(part, { ...view, track: crop(track, 'f0'), formants: crop(view.formants, 'tracks') });
    describeZoom();
  }
  function describeZoom() {
    back.disabled = left < .0001;
    forward.disabled = duration - right < .0001;
    closer.disabled = right - left <= minSpan + .0001;
    wider.disabled = back.disabled && forward.disabled;
    zoomLabel.textContent = wider.disabled ? 'Intera traccia' : `${fmt(duration / (right - left))}× · ${fmt(left, 2)} – ${fmt(right, 2)} s`;
  }
  fill(zoomControl, h('b', null, 'Zoom'), back, wider, closer, forward,
    button('Ripristina', () => shift(0, duration), { kind: 'quiet' }), zoomLabel);
  viewer.element.querySelector('.zoom-strip')?.remove();
  viewer.stage.before(zoomControl);
  describeZoom();
  function showMarks() {
    viewer.draw();
    fill(annotationList, marks.map((m, index) => h('div', { class: 'marker-row' },
      button(`${fmt(m.from, 2)} – ${fmt(m.to, 2)} s`, () => {
        from = m.from;
        to = m.to;
        update();
        zoom();
        zoomControl.scrollIntoView({ block: 'center' });
      }, { kind: 'play' }), h('span', null, m.text),
      button('Modifica', () => {
        const value = prompt('Aggiorna annotazione', m.text);
        if (!value?.trim()) return;
        m.text = value.trim().slice(0, 240);
        save();
        showMarks();
      }, { kind: 'quiet' }),
      button('Elimina', () => {
        if (!confirm('Eliminare questa annotazione?')) return;
        marks.splice(index, 1);
        save();
        showMarks();
      }, { kind: 'quiet' }))));
  }
  const addNote = () => {
    if (!memo.value.trim()) return memo.focus();
    marks.push({ from, to, text: memo.value.trim() });
    marks.sort((a, b) => a.from - b.from);
    memo.value = '';
    save();
    showMarks();
  };
  memo.onkeydown = event => {
    if (event.key === 'Enter') addNote();
  };
  showMarks();
  function paint() {
    const w = graph.clientWidth;
    if (!w) return;
    const height = 196;
    const ratio = devicePixelRatio || 1;
    graph.width = w * ratio;
    graph.height = height * ratio;
    const ctx = graph.getContext('2d');
    ctx.scale(ratio, ratio);
    const x = t => 46 + (w - 62) * t / duration;
    const y = hz => 114 - (hz - bottom) / (top - bottom) * 96;
    ctx.font = '12px Segoe UI, sans-serif';
    ctx.fillStyle = '#546578';
    ctx.fillText('Hz', 5, 16);
    ctx.fillText('dBFS', 5, 147);
    for (let n = 0; n <= 2; n++) {
      const v = bottom + (top - bottom) * n / 2;
      ctx.fillStyle = '#dde5ed';
      ctx.fillRect(46, y(v), w - 62, 1);
      ctx.fillStyle = '#546578';
      ctx.fillText(fmt(v, 0), 5, y(v) + 14);
    }
    ctx.fillStyle = '#e5e9ff';
    ctx.fillRect(x(from), 10, x(to) - x(from), 161);
    ctx.fillStyle = '#157d85';
    for (const p of data) {
      const size = clamp((p.db + 70) / 70, 0, 1) * 43;
      ctx.fillRect(x(p.t), 171 - size, Math.max(1, x(track.dt) - x(0)), size);
    }
    ctx.strokeStyle = '#5542c0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let pen = false;
    for (const p of data) {
      if (!p.hz) {
        pen = false;
        continue;
      }
      const py = clamp(y(p.hz), 12, 119);
      if (pen) ctx.lineTo(x(p.t), py);
      else ctx.moveTo(x(p.t), py);
      pen = true;
    }
    ctx.stroke();
    const steps = w < 480 ? 3 : 6;
    for (let i = 0; i <= steps; i++) {
      const t = duration * i / steps;
      ctx.fillStyle = '#526378';
      ctx.textAlign = i === steps ? 'right' : 'center';
      ctx.fillText(`${fmt(t, 2)} s`, x(t), 189);
    }
    ctx.fillStyle = '#5441bb';
    for (const edge of [from, to]) ctx.fillRect(x(edge) - 1, 9, 2, 163);
  }

  function update() {
    if (player.active?.owner === box) player.stop();
    start.value = from;
    end.value = to;
    stamp.textContent = `${fmt(from, 2)} – ${fmt(to, 2)} s`;
    const result = Profile.describe(data, sound, from, to);
    fill(metrics,
      metric('Durata', `${fmt(to - from, 2)} s`),
      metric('F0 mediana', `${fmt(result.median, 0)} Hz`),
      metric('F0 · P10–P90', Number.isFinite(result.low) ? `${fmt(result.low, 0)}–${fmt(result.high, 0)} Hz` : '–'),
      metric('F0 rilevata', `${fmt(100 * result.share, 0)} %`),
      metric('Livello RMS', Number.isFinite(result.db) ? `${fmt(result.db)} dBFS` : '–'));
    caption.textContent = result.share < .4 || !Number.isFinite(result.median)
      ? 'Pochi tratti periodici: non trarre conclusioni dall’altezza. Anche le pause e le consonanti sorde interrompono la traccia.'
      : 'Il 10° e il 90° percentile delimitano la fascia centrale delle stime di F0. I vuoti non sono contati come zeri.';
    paint();
  }
  const position = e => bound((e.clientX - graph.getBoundingClientRect().left - 46) * duration / (graph.clientWidth - 62));
  let anchor = null;
  graph.onpointerdown = e => {
    graph.setPointerCapture(e.pointerId);
    anchor = position(e);
  };
  graph.onpointermove = e => {
    if (anchor === null) return;
    from = Math.min(anchor, position(e), duration - minSpan);
    to = Math.max(anchor, position(e), from + minSpan);
    update();
  };
  graph.onlostpointercapture = () => { anchor = null; };
  fill(box,
    h('div', { class: 'card-head' }, h('h3', null, `Profilo nel tempo · ${label}`), stamp),
    h('p', { class: 'small muted' }, 'Trascina sul grafico o usa i cursori. In viola l’altezza, in verde il livello digitale. La selezione non altera gli indici del riepilogo.'),
    graph,
    h('div', { class: 'range-pair no-print' }, h('label', null, 'Inizio', start), h('label', null, 'Fine', end)),
    metrics, caption,
    h('div', { class: 'row' }, clip, button('Ingrandisci selezione', () => {
      zoom();
      zoomControl.scrollIntoView({ block: 'center' });
    }, { kind: 'primary' }), full, exportTrack),
    h('div', { class: 'marker-input no-print' }, memo, button('Annota tratto', addNote)), annotationList,
    h('details', { class: 'explain' }, h('summary', null, 'Come leggere la traccia'),
      P('Tempo relativo al tratto analizzato. La linea mostra F0 stimata ogni 10 ms, limitata ai bordi del grafico per leggibilità. Il CSV mantiene i valori completi della selezione. Con meno di 5 punti sonori non riporto i percentili.'),
      P('Il livello è riferito al massimo digitale, non alla pressione sonora in stanza. Barre su finestre di 30 ms, RMS del riepilogo su tutta la selezione. Il guadagno del microfono influisce sul dato.')));
  update();
  const observer = new ResizeObserver(() => {
    if (graph.isConnected) paint();
    else observer.disconnect();
  });
  observer.observe(graph);
  return box;
}
