/* Microfono, livello, registrazione e scelta del tratto da analizzare. */

const microphone = (() => {
  let stream = null;
  let sequence = 0;
  let node = null;
  let source = null;
  let context = null;
  let listener = null;
  let settings = {};

  const processor = `
    class Presa extends AudioWorkletProcessor {
      process(inputs) {
        const channel = inputs[0][0];
        if (channel) this.port.postMessage(channel.slice(0));
        return true;
      }
    }
    registerProcessor('presa', Presa);
  `;

  async function connectDevice(deviceId) {
    if (stream && (!deviceId || deviceId === settings.deviceId)) return settings;
    close();
    const request = sequence;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('senza-microfono');
    // I "miglioramenti" pensati per le chiamate alterano la voce: vanno spenti.
    const input = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    if (request !== sequence) {
      input.getTracks().forEach(track => track.stop());
      throw new DOMException('Operazione annullata', 'AbortError');
    }
    stream = input;
    const track = stream.getAudioTracks()[0];
    settings = { ...track.getSettings(), label: track.label };
    context = new AudioContext(settings.sampleRate ? { sampleRate: settings.sampleRate } : undefined);
    await context.resume();
    if (request !== sequence) throw new DOMException('Operazione annullata', 'AbortError');
    source = context.createMediaStreamSource(stream);
    try {
      await context.audioWorklet.addModule(`data:text/javascript;base64,${btoa(processor)}`);
      if (request !== sequence) throw new DOMException('Operazione annullata', 'AbortError');
      node = new AudioWorkletNode(context, 'presa', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' });
      node.port.onmessage = ({ data }) => listener?.(data);
      source.connect(node);
    } catch {
      if (request !== sequence) throw new DOMException('Operazione annullata', 'AbortError');
      // Aprendo il file con doppio clic alcuni browser vietano AudioWorklet.
      node = context.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (event) => listener?.(event.inputBuffer.getChannelData(0).slice());
      const mute = context.createGain();
      mute.gain.value = 0;
      source.connect(node);
      node.connect(mute).connect(context.destination);
    }
    settings.fs = context.sampleRate;
    prefs.set('microfono', settings.deviceId || null);
    return settings;
  }

  async function open(deviceId) {
    try {
      return await connectDevice(deviceId);
    } catch (error) {
      if (error.name !== 'AbortError') close(); // mai lasciare il microfono aperto a metà
      throw error;
    }
  }

  function close() {
    sequence++;
    listener = null;
    stream?.getTracks().forEach((track) => track.stop());
    source?.disconnect();
    node?.disconnect();
    context?.close();
    stream = node = source = context = null;
    settings = {};
  }

  return {
    open,
    close,
    spectrum() {
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.minDecibels = -94;
      analyser.maxDecibels = -24;
      analyser.smoothingTimeConstant = .28;
      source.connect(analyser);
      return analyser;
    },
    get settings() {
      return settings;
    },
    get filters() {
      return ['echoCancellation', 'noiseSuppression', 'autoGainControl'].filter((key) => settings[key]);
    },
    listen(callback) {
      listener = callback;
    },
    async devices() {
      const list = await navigator.mediaDevices.enumerateDevices();
      return list.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications');
    },
    /** Registra fino a stop(); chiama onblock(livello, secondi) mentre registra. */
    record(onblock) {
      const chunks = [];
      let length = 0;
      let done = false;
      const started = context.currentTime;
      const ctx = context;
      listener = (block) => {
        if (done) return;
        chunks.push(block);
        length += block.length;
        let peak = 0;
        for (const v of block) peak = Math.max(peak, Math.abs(v));
        onblock?.(peak, length / ctx.sampleRate, block);
      };
      return {
        stop() {
          done = true;
          listener = null;
          const samples = new Float32Array(length);
          let offset = 0;
          for (const chunk of chunks) {
            samples.set(chunk, offset);
            offset += chunk.length;
          }
          const expected = (ctx.currentTime - started) * ctx.sampleRate;
          return { samples, fs: ctx.sampleRate, dropped: length < 0.96 * expected - 0.25 * ctx.sampleRate };
        },
      };
    },
  };
})();

function microphoneError(error) {
  const name = error?.name || error?.message;
  if (name === 'NotAllowedError') return 'Microfono non autorizzato. Controlla i permessi di sistema e consenti l’accesso quando richiesto.';
  if (name === 'NotFoundError') return 'Non trovo nessun microfono collegato. Collegane uno e riprova, oppure carica un file audio.';
  if (name === 'NotReadableError') return 'Il microfono è occupato da un altro programma. Chiudilo e riprova.';
  return 'Non riesco ad aprire il microfono. Puoi comunque caricare un file audio.';
}

/** Barra di livello con zona consigliata. */
class LevelMeter {
  constructor() {
    this.fillBar = h('div', { class: 'meter-fill' });
    this.text = h('span', { class: 'meter-text' }, 'In attesa');
    this.element = h('div', { class: 'meter' }, h('div', { class: 'meter-track' }, h('div', { class: 'meter-zone' }), this.fillBar), this.text);
    this.peak = 0;
    this.hold = 0;
  }

  push(peak) {
    this.peak = Math.max(peak, this.peak * 0.93);
    const db = 20 * Math.log10(this.peak + 1e-6);
    this.fillBar.style.transform = `scaleX(${clamp((db + 60) / 60, 0, 1)})`;
    if (peak > 0.985) this.hold = 60;
    this.hold = Math.max(0, this.hold - 1);
    const [state, label] =
      this.hold > 0
        ? ['alto', 'Troppo forte: abbassa il volume del microfono']
        : db > -3
          ? ['alto', 'Quasi al limite']
          : db > -24
            ? ['ok', 'Livello buono']
            : db > -45
              ? ['basso', 'Un po’ basso']
              : ['muto', 'Silenzio'];
    this.element.dataset.state = state;
    if (this.text.textContent !== label) this.text.textContent = label;
  }

  reset() {
    this.peak = 0;
    this.hold = 0;
    this.fillBar.style.transform = 'scaleX(0)';
    this.text.textContent = 'In attesa';
    delete this.element.dataset.state;
  }
}

/** Forma d'onda con finestra trascinabile (per i 3 secondi della vocale). */
class SegmentPicker {
  constructor({ length = 3, onchange, selectable = true }) {
    this.length = length;
    this.onchange = onchange;
    this.selectable = selectable;
    this.canvas = h('canvas', {
      class: 'picker',
      tabindex: selectable ? 0 : null,
      role: selectable ? 'slider' : 'img',
      'aria-label': selectable ? 'Tratto analizzato: trascina o usa le frecce' : 'Forma d’onda della registrazione',
      onpointerdown: (event) => this.start(event),
      onkeydown: (event) => {
        const step = { ArrowLeft: -0.1, ArrowRight: 0.1 }[event.key];
        if (!step || !this.selectable) return;
        event.preventDefault();
        this.move(this.from + step);
        this.onchange?.(this.from, this.to);
      },
    });
    this.element = h('div', { class: 'picker-box' }, this.canvas);
    new ResizeObserver(() => this.draw()).observe(this.element);
  }

  set(sound, from, to) {
    this.sound = sound;
    this.duration = sound.samples.length / sound.fs;
    this.from = from;
    this.to = to;
    this.draw();
  }

  move(from) {
    const width = this.to - this.from;
    this.from = clamp(from, 0, this.duration - width);
    this.to = this.from + width;
    this.canvas.setAttribute('aria-valuenow', this.from.toFixed(1));
    this.draw();
  }

  start(event) {
    if (!this.selectable || !this.sound) return;
    const box = this.canvas.getBoundingClientRect();
    const at = (e) => ((e.clientX - box.left) / box.width) * this.duration;
    const width = this.to - this.from;
    const first = at(event);
    const grip = first >= this.from && first <= this.to ? first - this.from : width / 2;
    this.move(first - grip);
    this.canvas.setPointerCapture(event.pointerId);
    const onmove = (e) => this.move(at(e) - grip);
    const onup = () => {
      this.canvas.removeEventListener('pointermove', onmove);
      this.canvas.removeEventListener('pointerup', onup);
      this.onchange?.(this.from, this.to);
    };
    this.canvas.addEventListener('pointermove', onmove);
    this.canvas.addEventListener('pointerup', onup);
  }

  draw() {
    const width = this.element.clientWidth;
    if (!this.sound || !width) return;
    const height = 72;
    const ratio = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.canvas.style.height = `${height}px`;
    const context = this.canvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = '#eef3f3';
    context.fillRect(0, 0, width, height);
    const x1 = (this.from / this.duration) * width;
    const x2 = (this.to / this.duration) * width;
    if (this.selectable) {
      context.fillStyle = '#cfe4e6';
      context.fillRect(x1, 0, x2 - x1, height);
    }
    drawWaveform(context, this.sound.samples, 0, 6, width, height - 12, this.selectable ? '#8ba1a8' : '#0b6470');
    if (this.selectable) {
      context.save();
      context.beginPath();
      context.rect(x1, 0, x2 - x1, height);
      context.clip();
      drawWaveform(context, this.sound.samples, 0, 6, width, height - 12, '#0b6470');
      context.restore();
      context.fillStyle = '#0b6470';
      context.fillRect(x1, 0, 3, height);
      context.fillRect(x2 - 3, 0, 3, height);
      context.font = 'bold 13px "Atkinson Hyperlegible Next", sans-serif';
      const label = `${fmt(this.to - this.from, 1)} s analizzati`;
      const labelWidth = context.measureText(label).width + 14;
      const labelX = clamp(x1 + 8, 4, width - labelWidth - 4);
      context.fillStyle = 'rgba(255,255,255,.92)';
      context.fillRect(labelX, 5, labelWidth, 20);
      context.fillStyle = '#084e58';
      context.fillText(label, labelX + 7, 20);
    }
  }
}

/* Anteprima Web Audio in parallelo, senza filtri sul PCM registrato. */
function liveSpectrum() {
  const analyzer = microphone.spectrum();
  const values = new Uint8Array(analyzer.frequencyBinCount);
  const width = 500;
  const height = 150;
  const canvas = h('canvas', { class: 'live-fft', width, height, role: 'img', 'aria-label': 'Spettrogramma in diretta, ultimi cinque secondi' });
  const ctx = canvas.getContext('2d');
  const palette = colorTable('scuro');
  const ceiling = Math.min(5000, analyzer.context.sampleRate / 2);
  let previous = 0;
  ctx.fillStyle = '#09141b';
  ctx.fillRect(0, 0, width, height);
  const caption = h('span', { class: 'small' });
  function paint(time) {
    if (time - previous < .03) return;
    const dx = Math.min(width, Math.round(time * 100) - Math.round(previous * 100));
    previous = time;
    analyzer.getByteFrequencyData(values);
    ctx.drawImage(canvas, -dx, 0);
    for (let i = 0; i < height; i++) {
      const hz = ceiling * (height - i - 1) / height;
      const k = 3 * values[Math.floor(hz * analyzer.fftSize / analyzer.context.sampleRate)];
      ctx.fillStyle = `rgb(${palette[k]},${palette[k + 1]},${palette[k + 2]})`;
      ctx.fillRect(width - dx, i, dx, 1);
    }
    caption.textContent = `In diretta · ${fmt(Math.max(0, time - 5))} – ${fmt(time)} s`;
  }
  return { paint, element: h('div', { class: 'live-frame' }, h('div', { class: 'card-head' }, caption,
    h('span', { class: 'small' }, `0 – ${fmt(ceiling, 0)} Hz ↑`)), canvas) };
}
