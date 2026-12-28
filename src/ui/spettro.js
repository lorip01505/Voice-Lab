/* Visualizzatore: forma d'onda + spettrogramma spiegato. */

const PALETTES = {
  // Chiaro: come inchiostro su carta, si stampa bene.
  chiaro: [
    [0, [255, 255, 255]],
    [0.25, [222, 236, 236]],
    [0.5, [130, 184, 188]],
    [0.75, [22, 104, 116]],
    [1, [6, 32, 42]],
  ],
  // Scuro: più contrasto nelle zone deboli.
  scuro: [
    [0, [9, 20, 27]],
    [0.3, [17, 63, 82]],
    [0.55, [32, 128, 128]],
    [0.78, [146, 199, 118]],
    [1, [253, 246, 196]],
  ],
};

function colorTable(name) {
  const stops = PALETTES[name];
  const table = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    let k = 0;
    while (k < stops.length - 2 && x > stops[k + 1][0]) k++;
    const [x0, a] = stops[k];
    const [x1, b] = stops[k + 1];
    const t = (x - x0) / (x1 - x0);
    for (let c = 0; c < 3; c++) table[3 * i + c] = a[c] + t * (b[c] - a[c]);
  }
  return table;
}

class SpectroView {
  /**
   * @param {object} options height, compact (senza comandi), guide (spiegazioni),
   *   band ('stretta' | 'larga'), maxFrequency, overlays
   */
  constructor(options = {}) {
    this.options = { height: 300, compact: false, guide: true, wave: true, ...options };
    this.band = options.band || 'stretta';
    this.maxFrequency = options.maxFrequency || 5000;
    this.theme = prefs.get('tema', 'chiaro');
    this.range = 55;
    this.show = { f0: true, formanti: false, guida: false, ...options.overlays };
    this.sound = null;
    this.view = null;
    this.image = null;
    this.request = 0;
    this.pad = { left: 54, right: 12, top: 8, bottom: 26 };
    this.build();
    this.observer = new ResizeObserver(() => {
      if (!this.stage.isConnected) this.observer.disconnect();
      else this.layout();
    });
    this.observer.observe(this.stage);
  }

  build() {
    const { compact } = this.options;
    this.wave = h('canvas', { class: 'sv-wave', 'aria-hidden': 'true' });
    this.canvas = h('canvas', {
      class: 'sv-canvas',
      role: 'img',
      'aria-label': 'Spettrogramma: tempo in orizzontale, frequenza in verticale',
      onpointermove: (event) => this.hover(event),
      onpointerleave: () => this.hover(null),
      onclick: (event) => this.seek(event),
    });
    this.stage = h('div', { class: 'sv-stage' }, this.options.wave && this.wave, this.canvas, (this.busy = h('div', { class: 'sv-busy' }, 'Disegno lo spettrogramma…')));
    this.readout = h('p', { class: 'sv-readout', 'aria-live': 'off' }, this.idleText());
    this.playButton = h('button', { type: 'button', class: 'btn btn-play', onclick: () => this.toggle() }, icon('play', 18), h('span', null, 'Ascolta'));
    this.legend = h('div', { class: 'sv-guide', hidden: true });

    const bar = h('div', { class: 'sv-bar' }, this.playButton);
    if (!compact) {
      this.bandControl = segmented(
        'Che cosa mettere in evidenza',
        [
          ['stretta', 'Armoniche'],
          ['larga', 'Formanti'],
        ],
        this.band,
        (value) => {
          this.band = value;
          this.compute();
        }
      );
      const chip = (key, label, className) => {
        const node = h(
          'button',
          {
            type: 'button',
            class: `chip ${className}`,
            'aria-pressed': String(this.show[key]),
            onclick: () => {
              this.show[key] = !this.show[key];
              node.setAttribute('aria-pressed', String(this.show[key]));
              this.draw();
            },
          },
          label
        );
        return node;
      };
      bar.append(this.bandControl, chip('f0', 'Linea della voce (F0)', 'chip-f0'), chip('formanti', 'Punti formanti', 'chip-formanti'));
      if (this.options.guide) bar.append(chip('guida', 'Spiegami cosa vedo', 'chip-guida'));
      const select = h(
        'select',
        {
          'aria-label': 'Frequenza massima mostrata',
          onchange: () => {
            this.maxFrequency = Number(select.value);
            this.compute();
          },
        },
        [2000, 4000, 5000, 8000, 10000].map((f) => h('option', { value: f, selected: f === this.maxFrequency }, `fino a ${f / 1000} kHz`))
      );
      const contrast = h('input', {
        type: 'range',
        min: 30,
        max: 80,
        'aria-label': 'Sensibilità: quanto mostrare dei suoni deboli',
        title: 'Sensibilità: verso destra mostra anche i suoni più deboli',
        oninput: () => {
          this.range = Number(contrast.value);
          this.paint();
          this.draw();
        },
      });
      contrast.value = this.range;
      bar.append(
        h(
          'span',
          { class: 'sv-extra' },
          select,
          h('span', { class: 'sv-contrast' }, 'Sensibilità', contrast),
          button(
            this.theme === 'chiaro' ? 'Sfondo scuro' : 'Sfondo chiaro',
            (event) => {
              this.theme = this.theme === 'chiaro' ? 'scuro' : 'chiaro';
              prefs.set('tema', this.theme);
              event.currentTarget.textContent = this.theme === 'chiaro' ? 'Sfondo scuro' : 'Sfondo chiaro';
              this.paint();
              this.draw();
            },
            { kind: 'quiet' }
          )
        )
      );
    }
    this.element = h('div', { class: `sv ${compact ? 'sv-compact' : ''}` }, bar, this.stage, this.readout, this.legend);
  }

  idleText() {
    return this.options.compact
      ? 'Scorri sul disegno per leggere tempo e frequenza.'
      : 'Scorri sul disegno per leggere tempo e frequenza. Clicca per ascoltare da quel punto.';
  }

  /** sound: {samples, fs}; view: risultato del compito `view` (facoltativo). */
  async setSound(sound, view = null, { sex } = {}) {
    if (player.active?.owner === this) player.stop();
    this.sound = sound ? { ...sound, duration: sound.samples.length / sound.fs } : null;
    this.view = view;
    this.offset = sound?.offset || 0;
    this.image = this.data = null;
    if (!sound) return;
    const mine = ++this.request;
    const jobs = [this.compute()];
    if (!view) {
      jobs.push(
        engine.run('view', { samples: sound.samples, fs: sound.fs, sex }).then((result) => {
          if (mine === this.request) this.view = result;
        })
      );
    }
    await Promise.all(jobs);
    if (mine === this.request) this.draw();
  }

  async compute() {
    if (!this.sound) return;
    const mine = (this.computation = (this.computation || 0) + 1);
    this.busy.hidden = false;
    const { samples, fs } = this.sound;
    const width = Math.max(320, Math.min(1400, Math.round(this.stage.clientWidth || 900)));
    const data = await engine.run('spectrogram', {
      samples,
      fs,
      options: {
        windowLength: this.band === 'larga' ? 0.005 : 0.045,
        maxFrequency: this.maxFrequency,
        columns: width,
        rows: Math.min(480, this.options.height * 1.5),
      },
    });
    if (mine !== this.computation) return;
    this.data = data;
    this.busy.hidden = true;
    this.paint();
    this.layout();
  }

  paint() {
    if (!this.data) return;
    const { data, width, rows, maximum, top, maxFrequency } = this.data;
    const table = colorTable(this.theme);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = rows;
    const context = canvas.getContext('2d');
    const image = context.createImageData(width, rows);
    const floor = maximum - this.range;
    for (let c = 0; c < width; c++) {
      for (let r = 0; r < rows; r++) {
        const level = clamp((data[c * rows + r] - floor) / this.range, 0, 1);
        const k = Math.round(255 * level ** 1.15) * 3;
        const o = 4 * ((rows - 1 - r) * width + c);
        image.data[o] = table[k];
        image.data[o + 1] = table[k + 1];
        image.data[o + 2] = table[k + 2];
        image.data[o + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
    this.image = canvas;
    this.imageTop = top / maxFrequency;
  }

  layout() {
    const width = this.stage.clientWidth;
    if (!width) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const size = (canvas, height) => {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.height = `${height}px`;
      canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    size(this.canvas, this.options.height);
    if (this.options.wave) size(this.wave, 44);
    this.width = width;
    this.draw();
  }

  x(t) {
    return this.pad.left + (t / this.sound.duration) * (this.width - this.pad.left - this.pad.right);
  }

  y(f) {
    const { top, bottom } = this.pad;
    return this.options.height - bottom - (f / this.maxFrequency) * (this.options.height - top - bottom);
  }

  draw() {
    if (!this.sound || !this.width) return;
    const context = this.canvas.getContext('2d');
    const { height } = this.options;
    const { left, right, top, bottom } = this.pad;
    const plotWidth = this.width - left - right;
    const plotHeight = height - top - bottom;
    const dark = this.theme === 'scuro';
    context.clearRect(0, 0, this.width, height);
    context.fillStyle = dark ? '#09141b' : '#ffffff';
    context.fillRect(left, top, plotWidth, plotHeight);
    if (this.image) {
      context.imageSmoothingEnabled = true;
      const drawn = plotHeight * this.imageTop;
      context.drawImage(this.image, left, top + plotHeight - drawn, plotWidth, drawn);
      if (this.imageTop < 0.99) {
        context.fillStyle = dark ? '#16262f' : '#eef2f2';
        context.fillRect(left, top, plotWidth, plotHeight - drawn);
        context.fillStyle = dark ? '#a9bbc2' : '#5b6b75';
        context.font = '13px "Atkinson Hyperlegible Next", sans-serif';
        context.textAlign = 'center';
        if (plotHeight - drawn > 24) context.fillText('La registrazione non contiene queste frequenze', left + plotWidth / 2, top + (plotHeight - drawn) / 2 + 5);
      }
    }

    // assi
    context.strokeStyle = '#c5d0d3';
    context.lineWidth = 1;
    context.strokeRect(left + 0.5, top + 0.5, plotWidth - 1, plotHeight - 1);
    context.fillStyle = '#44545d';
    context.font = '12px "Atkinson Hyperlegible Next", sans-serif';
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    const stepF = this.maxFrequency <= 2000 ? 500 : this.maxFrequency <= 5000 ? 1000 : 2000;
    for (let f = 0; f <= this.maxFrequency; f += stepF) {
      const y = this.y(f);
      context.fillText(f === this.maxFrequency ? `${f} Hz` : String(f), left - 7, clamp(y, top + 6, height - bottom - 4));
      if (f && f < this.maxFrequency) {
        context.strokeStyle = dark ? 'rgba(255,255,255,.12)' : 'rgba(20,50,60,.10)';
        context.beginPath();
        context.moveTo(left, y);
        context.lineTo(left + plotWidth, y);
        context.stroke();
      }
    }
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    const stepT = [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5].find((s) => (this.sound.duration / s) * 56 < plotWidth) || 10;
    for (let t = 0; t <= this.sound.duration + 1e-6; t += stepT) {
      const x = this.x(t);
      const last = t + stepT > this.sound.duration;
      context.fillText(fmt(t + this.offset, this.offset || stepT < 1 ? 2 : 0) + (last ? ' s' : ''), clamp(x, left + 8, this.width - 18), height - 8);
    }

    for (const mark of this.markers || []) {
      const a = this.x(clamp(mark.from - this.offset, 0, this.sound.duration));
      const b = this.x(clamp(mark.to - this.offset, 0, this.sound.duration));
      if (b <= a) continue;
      context.fillStyle = 'rgba(224,148,14,.13)';
      context.fillRect(a, top, b - a, plotHeight);
      context.fillStyle = '#ad6105';
      context.fillRect(a, top, b - a, 4);
    }
    if (this.view) {
      if (this.show.formanti) this.drawFormants(context);
      if (this.show.f0) this.drawPitch(context);
      if (this.show.guida && !this.sound.zoom) this.drawGuide(context);
      if (this.show.guida && this.sound.zoom) fill(this.legend, 'Torna al segnale intero per la guida completa.');
    }
    this.legend.hidden = !(this.show.guida && this.view);
    this.drawWave();
    this.drawCursor(context);
  }

  drawPitch(context) {
    const { f0, dt, t1 } = this.view.track;
    context.lineWidth = 3;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    for (const [color, width] of [
      ['rgba(255,255,255,.85)', 5],
      ['#d23c2a', 2.5],
    ]) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      let open = false;
      f0.forEach((f, i) => {
        if (!f || f > this.maxFrequency) {
          open = false;
          return;
        }
        const x = this.x(t1 + i * dt);
        const y = this.y(f);
        if (open) context.lineTo(x, y);
        else context.moveTo(x, y);
        open = true;
      });
      context.stroke();
    }
  }

  drawFormants(context) {
    const { tracks, dt, t1 } = this.view.formants;
    const { track } = this.view;
    const every = Math.max(1, Math.round(tracks.length / 180));
    for (let i = 0; i < tracks.length; i += every) {
      const t = t1 + i * dt;
      const frame = Math.round((t - track.t1) / track.dt);
      if (!track.f0[frame]) continue;
      for (const [f, bandwidth] of tracks[i]) {
        if (bandwidth > 600 || f > this.maxFrequency) continue;
        context.beginPath();
        context.arc(this.x(t), this.y(f), 2.4, 0, 2 * Math.PI);
        context.fillStyle = '#e39a1b';
        context.fill();
        context.lineWidth = 0.8;
        context.strokeStyle = 'rgba(60,30,0,.65)';
        context.stroke();
      }
    }
  }

  /** Note numerate ricavate dai dati di questo suono. */
  guideNotes() {
    const { track, formants, reach, subharmonics } = this.view;
    const { duration } = this.sound;
    const notes = [];
    const voiced = track.f0.map((f, i) => ({ f, t: track.t1 + i * track.dt })).filter((p) => p.f);
    if (voiced.length > 4) {
      const f0 = median(voiced.map((p) => p.f));
      notes.push({
        t: duration * 0.12,
        f: f0,
        title: `La riga più bassa: ${fmt(f0, 0)} Hz`,
        text: `È la frequenza fondamentale (F0): le corde vocali si aprono e si chiudono circa ${fmt(f0, 0)} volte al secondo. È ciò che senti come altezza della voce.`,
      });
      if (this.band === 'stretta') {
        notes.push({
          t: duration * 0.27,
          f: Math.min(f0 * 4, this.maxFrequency * 0.6),
          title: 'Le righe parallele sopra: le armoniche',
          text: `Sono i multipli di F0 (${fmt(2 * f0, 0)}, ${fmt(3 * f0, 0)} Hz…). ${
            reach > 0
              ? `Qui si distinguono bene fino a circa ${fmt(reach, 0)} Hz: più salgono nitide, più la voce è regolare e pulita.`
              : 'Qui si distinguono male già in basso: segno di vibrazione irregolare o di molta aria.'
          }`,
        });
        if (reach > 0 && reach < this.maxFrequency - 800) {
          notes.push({
            t: duration * 0.55,
            f: Math.min(this.maxFrequency * 0.92, reach + 500),
            title: `Sopra i ${fmt(reach, 0)} Hz le righe svaniscono`,
            text: 'Il disegno diventa una nebbia senza righe: è rumore, di solito aria che passa fra le corde vocali. Se succede già in basso, la voce suona soffiata o rauca. Controlla però che non sia il rumore della stanza.',
          });
        }
      }
      const [f1, f2] = formants.medians;
      if (f1 && f2) {
        notes.push({
          t: duration * 0.42,
          f: f1,
          title: `Le fasce più scure: formanti (${fmt(f1, 0)} e ${fmt(f2, 0)} Hz)`,
          text: 'Sono le frequenze rinforzate da bocca e gola. Cambiano con la vocale, non con la salute delle corde vocali.',
        });
      }
    }
    const gaps = [];
    let start = null;
    track.f0.forEach((f, i) => {
      const t = track.t1 + i * track.dt;
      if (!f && start === null) start = t;
      if (f && start !== null) {
        if (start > (voiced[0]?.t ?? 0) && t - start > 0.03) gaps.push([start, t]);
        start = null;
      }
    });
    if (this.options.sustained && gaps.length) {
      const [a, b] = gaps.reduce((m, g) => (g[1] - g[0] > m[1] - m[0] ? g : m));
      notes.push({
        t: (a + b) / 2,
        f: this.maxFrequency * 0.3,
        title: gaps.length === 1 ? 'Qui manca la traccia di F0' : `Qui manca la traccia di F0 (in tutto ${gaps.length} volte)`,
        text: `Fra ${fmt(a, 2)} e ${fmt(b, 2)} s il metodo non trova una frequenza stabile. Riascolta: può essere una pausa, un suono irregolare o un limite della stima.`,
      });
    }
    if (subharmonics.between > 0.3 || subharmonics.doubled > 0.4) {
      const f0 = voiced.length ? voiced[0].f : 200;
      notes.push({
        t: duration * 0.72,
        f: f0 * 3,
        title: 'Righe chiare e scure alternate: subarmoniche',
        text: 'Fra le armoniche principali compaiono righe intermedie: i cicli di vibrazione si alternano, uno diverso dall’altro. All’ascolto la voce può sembrare ruvida o doppia, e l’F0 letta dal programma può essere la metà di quella che senti.',
      });
    }
    return notes;
  }

  drawGuide(context) {
    const notes = this.guideNotes();
    notes.forEach((note, i) => {
      const x = this.x(note.t);
      const y = clamp(this.y(note.f), 18, this.options.height - 40);
      context.beginPath();
      context.arc(x, y, 12, 0, 2 * Math.PI);
      context.fillStyle = '#1b2a33';
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = '#fff';
      context.stroke();
      context.fillStyle = '#fff';
      context.font = 'bold 14px "Atkinson Hyperlegible Next", sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(String(i + 1), x, y + 1);
      context.textBaseline = 'alphabetic';
    });
    fill(
      this.legend,
      notes.map((note, i) => h('div', { class: 'sv-note' }, h('span', { class: 'sv-num' }, i + 1), h('div', null, h('strong', null, note.title), h('p', null, note.text))))
    );
  }

  drawWave() {
    if (!this.options.wave) return;
    const context = this.wave.getContext('2d');
    context.clearRect(0, 0, this.width, 44);
    drawWaveform(context, this.sound.samples, this.pad.left, 2, this.width - this.pad.left - this.pad.right, 40, '#5d7f88');
  }

  drawCursor(context) {
    const session = player.active;
    if (session?.owner !== this) return;
    const x = this.x(clamp(session.position(), 0, this.sound.duration));
    context.strokeStyle = '#d23c2a';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, this.pad.top);
    context.lineTo(x, this.options.height - this.pad.bottom);
    context.stroke();
  }

  locate(event) {
    const box = this.canvas.getBoundingClientRect();
    const t = ((event.clientX - box.left - this.pad.left) / (box.width - this.pad.left - this.pad.right)) * this.sound.duration;
    const y = event.clientY - box.top;
    const { height } = this.options;
    const f = ((height - this.pad.bottom - y) / (height - this.pad.top - this.pad.bottom)) * this.maxFrequency;
    return { t, f, inside: t >= 0 && t <= this.sound.duration && f >= 0 && f <= this.maxFrequency };
  }

  hover(event) {
    if (!event || !this.sound || !this.data) {
      this.readout.textContent = this.idleText();
      return;
    }
    const { t, f, inside } = this.locate(event);
    if (!inside) return;
    const { data, width, rows, maximum, top } = this.data;
    const column = clamp(Math.floor((t / this.sound.duration) * width), 0, width - 1);
    const row = clamp(Math.floor((f / top) * rows), 0, rows - 1);
    const level = data[column * rows + row] - maximum;
    const strength = level > -14 ? 'suono forte' : level > -30 ? 'suono medio' : level > -45 ? 'suono debole' : 'quasi silenzio';
    let extra = '';
    if (this.view) {
      const { f0, dt, t1 } = this.view.track;
      const pitch = f0[Math.round((t - t1) / dt)];
      if (pitch) {
        const harmonic = Math.round(f / pitch);
        extra = `, F0 ${fmt(pitch, 0)} Hz`;
        if (harmonic === 1 && Math.abs(f - pitch) < pitch * 0.25) extra += ' (sei sulla fondamentale)';
        else if (harmonic > 1 && Math.abs(f / pitch - harmonic) < 0.2 && this.band === 'stretta') extra += ` (sei sulla ${harmonic}ª armonica)`;
      } else extra = ', F0 non rilevata';
    }
    this.readout.textContent = `${fmt(t + this.offset, 2)} s, ${fmt(f, 0)} Hz: ${strength}${extra}.`;
  }

  seek(event) {
    if (!this.sound) return;
    const { t, inside } = this.locate(event);
    if (inside) this.play(t);
  }

  toggle() {
    if (player.active?.owner === this) player.stop();
    else this.play(0);
  }

  play(from = 0) {
    if (!this.sound) return;
    const reset = () => {
      fill(this.playButton, icon('play', 18), h('span', null, 'Ascolta'));
      this.draw();
    };
    player.play({ samples: this.sound.samples, fs: this.sound.fs, from, owner: this, onstop: reset });
    fill(this.playButton, icon('stop', 18), h('span', null, 'Ferma'));
    const tick = () => {
      if (player.active?.owner !== this) return;
      this.draw();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  toImage() {
    return this.canvas.toDataURL('image/png');
  }
}

function drawWaveform(context, samples, left, top, width, height, color) {
  let peak = 0.02;
  for (let i = 0; i < samples.length; i += 3) peak = Math.max(peak, Math.abs(samples[i]));
  const mid = top + height / 2;
  context.fillStyle = color;
  const columns = Math.max(1, Math.floor(width));
  for (let c = 0; c < columns; c++) {
    const from = Math.floor((c / columns) * samples.length);
    const to = Math.max(from + 1, Math.floor(((c + 1) / columns) * samples.length));
    let low = 0;
    let high = 0;
    for (let i = from; i < to; i++) {
      if (samples[i] < low) low = samples[i];
      if (samples[i] > high) high = samples[i];
    }
    const y1 = mid - (high / peak) * (height / 2);
    const y2 = mid - (low / peak) * (height / 2);
    context.fillRect(left + c, y1, 1, Math.max(1, y2 - y1));
  }
}
