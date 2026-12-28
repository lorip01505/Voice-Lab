/* Strumenti comuni: DOM, numeri in italiano, motore di calcolo, audio, archivio. */

function h(tag, attributes, ...children) {
  const svg = ['svg', 'path', 'circle', 'line', 'rect', 'g', 'text', 'polyline', 'title'].includes(tag);
  const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attributes || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.setAttribute('class', value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key in node && !svg && ['value', 'checked', 'disabled', 'selected', 'hidden'].includes(key)) node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function fill(node, ...children) {
  node.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

/** Testo con **grassetto** semplice. */
function rich(text) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part) =>
    part.startsWith('**') ? h('strong', null, part.slice(2, -2)) : part
  );
}

function fmt(value, digits = 1) {
  if (!Number.isFinite(value)) return '–';
  const rounded = Number(value.toFixed(digits)) || 0; // evita «-0»
  return rounded.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const fmtDate = (time) =>
  new Date(time).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtDateTime = (time) =>
  new Date(time).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (!sorted.length) return NaN;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const ICONS = {
  play: 'M7 4.5v15l12-7.5z',
  stop: 'M6 6h12v12H6z',
  mic: 'M12 14.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 0 0-7 0v5a3.5 3.5 0 0 0 3.5 3.5zm6-3.5a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.94V22h2v-3.06A8 8 0 0 0 20 11z',
  check: 'M9.5 16.6 4.9 12l-1.5 1.5 6.1 6.1L21 8.1 19.5 6.6z',
  warn: 'M12 3 1.8 20.5h20.4zM11 10h2v5h-2zm0 6.5h2v2h-2z',
  cross: 'M6.4 5 5 6.4l5.6 5.6L5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z',
  file: 'M6 2h8l5 5v15H6zm7 1.5V8h4.5z',
  print: 'M7 3h10v5H7zM5 9h14a2 2 0 0 1 2 2v6h-4v4H7v-4H3v-6a2 2 0 0 1 2-2zm4 6v4h6v-4z',
  download: 'M11 3h2v9l3.5-3.5 1.4 1.4L12 15.8 6.1 9.9l1.4-1.4L11 12zM4 18h16v2H4z',
  trash: 'M8 4V3h8v1h5v2H3V4zm-3 4h14l-1 13H6zm4 2v8h2v-8zm4 0v8h2v-8z',
  arrow: 'M13 5l-1.4 1.4 4.6 4.6H4v2h12.2l-4.6 4.6L13 19l7-7z',
};

function icon(name, size = 20) {
  return h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', class: 'icon' }, h('path', { d: ICONS[name], fill: 'currentColor' }));
}

function button(label, onclick, { kind = 'secondary', iconName, ...rest } = {}) {
  return h('button', { type: 'button', class: `btn btn-${kind}`, onclick, ...rest }, iconName && icon(iconName, 18), label);
}

function segmented(label, options, current, onchange) {
  const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
  const buttons = options.map(([value, text]) =>
    h(
      'button',
      {
        type: 'button',
        role: 'radio',
        'aria-checked': String(value === current),
        onclick: () => {
          group.set(value);
          onchange(value);
        },
      },
      text
    )
  );
  group.set = (value) => options.forEach(([v], i) => buttons[i].setAttribute('aria-checked', String(v === value)));
  group.append(...buttons);
  return group;
}

function slider({ label, min, max, step = 1, value, format, onchange, hint }) {
  const output = h('output', null, format ? format(value) : value);
  const input = h('input', {
    type: 'range',
    min,
    max,
    step,
    'aria-label': label,
    oninput: () => {
      output.textContent = format ? format(Number(input.value)) : input.value;
      onchange(Number(input.value));
    },
  });
  input.value = value;
  const row = h('label', { class: 'slider' }, h('span', { class: 'slider-head' }, h('span', null, label), output), input, hint && h('small', null, hint));
  row.set = (next) => {
    input.value = next;
    output.textContent = format ? format(next) : next;
  };
  return row;
}

let toastTimer = 0;
function toast(message, kind = '') {
  let box = document.getElementById('avviso');
  if (!box) {
    box = h('div', { id: 'avviso', role: 'status', 'aria-live': 'polite' });
    document.body.append(box);
  }
  box.textContent = message;
  box.className = `mostra ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.className = ''), 4200);
}

function download(name, content, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const link = h('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ------------------------------------------------------ motore di calcolo ---

const engine = (() => {
  const source = document.getElementById('motore').textContent;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const workers = [0, 1].map(() => {
    const worker = new Worker(url);
    const slot = { worker, busy: 0 };
    worker.onmessage = ({ data }) => {
      const job = jobs.get(data.id);
      if (!job) return;
      if (data.progress) {
        job.onProgress?.(data.progress);
        return;
      }
      jobs.delete(data.id);
      slot.busy--;
      if (data.error) job.reject(new Error(data.error));
      else job.resolve(data.result);
    };
    return slot;
  });
  const jobs = new Map();
  let next = 1;
  return {
    run(task, payload, onProgress) {
      const slot = workers[0].busy <= workers[1].busy ? workers[0] : workers[1];
      slot.busy++;
      const id = next++;
      return new Promise((resolve, reject) => {
        jobs.set(id, { resolve, reject, onProgress });
        slot.worker.postMessage({ id, task, payload });
      });
    },
  };
})();

// ----------------------------------------------------------------- ascolto --

const player = (() => {
  let context = null;
  let source = null;
  let current = null;
  function getContext() {
    context ||= new AudioContext();
    if (context.state === 'suspended') context.resume();
    return context;
  }
  function stop() {
    if (source) {
      source.onended = null;
      source.stop();
      source = null;
    }
    current?.onstop?.();
    current = null;
  }
  return {
    getContext,
    stop,
    get active() {
      return current;
    },
    play({ samples, fs, from = 0, to, onstop, owner }) {
      stop();
      const ctx = getContext();
      const buffer = ctx.createBuffer(1, samples.length, fs);
      buffer.copyToChannel(samples instanceof Float32Array ? samples : Float32Array.from(samples), 0);
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      const end = to ?? buffer.duration;
      source.start(0, from, Math.max(0.02, end - from));
      const session = { owner, onstop, from, to: end, started: ctx.currentTime };
      session.position = () => from + ctx.currentTime - session.started;
      current = session;
      source.onended = () => {
        source = null;
        const finished = current;
        current = null;
        finished?.onstop?.();
      };
      return session;
    },
  };
})();

// ------------------------------------------------------------- file audio ---

function encodeWav(samples, fs) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset, text) => [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, fs, true);
  view.setUint32(28, fs * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + 2 * i, Math.round(clamp(samples[i], -1, 0.99997) * 32768), true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/** I WAV si leggono direttamente, senza cambiare la frequenza di campionamento. */
function decodeWav(buffer) {
  const view = new DataView(buffer);
  const text = (o) => String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3));
  if (buffer.byteLength < 44 || text(0) !== 'RIFF' || text(8) !== 'WAVE') return null;
  let offset = 12;
  let format = null;
  while (offset + 8 <= buffer.byteLength) {
    const id = text(offset);
    const size = view.getUint32(offset + 4, true);
    if (size > buffer.byteLength - offset - 8) return null;
    if (id === 'fmt ') {
      if (size < 16) return null;
      let code = view.getUint16(offset + 8, true);
      if (code === 0xfffe && size < 40) return null;
      if (code === 0xfffe) code = view.getUint16(offset + 32, true);
      format = {
        code,
        channels: view.getUint16(offset + 10, true),
        fs: view.getUint32(offset + 12, true),
        bits: view.getUint16(offset + 22, true),
      };
    } else if (id === 'data' && format) {
      const bytes = format.bits / 8;
      const read = {
        '1-8': (o) => (view.getUint8(o) - 128) / 128,
        '1-16': (o) => view.getInt16(o, true) / 32768,
        '1-24': (o) => ((view.getUint8(o) | (view.getUint8(o + 1) << 8) | (view.getInt8(o + 2) << 16)) / 8388608),
        '1-32': (o) => view.getInt32(o, true) / 2147483648,
        '3-32': (o) => view.getFloat32(o, true),
      }[`${format.code}-${format.bits}`];
      if (!read || !format.channels || !format.fs || size % (bytes * format.channels)) return null;
      const available = Math.min(size, buffer.byteLength - offset - 8);
      const count = Math.floor(available / bytes / format.channels);
      const samples = new Float32Array(count);
      // Un solo canale: mischiarne due sfasati altererebbe la voce.
      for (let i = 0; i < count; i++) samples[i] = read(offset + 8 + i * bytes * format.channels);
      return { samples, fs: format.fs, channels: format.channels };
    }
    offset += 8 + size + (size % 2);
  }
  return null;
}

async function readAudioFile(file) {
  const buffer = await file.arrayBuffer();
  const wav = decodeWav(buffer);
  if (wav) return { ...wav, compressed: false, name: file.name };
  const context = new OfflineAudioContext(1, 1, 44100);
  const decoded = await context.decodeAudioData(buffer);
  return { samples: Float32Array.from(decoded.getChannelData(0)), fs: decoded.sampleRate, compressed: true, name: file.name };
}

function pickFile(accept) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', hidden: true, accept });
    const done = () => {
      input.remove();
      resolve(input.files[0] || null);
    };
    input.onchange = input.oncancel = done;
    document.body.append(input);
    input.click();
  });
}

const toInt16 = (samples) => Int16Array.from(samples, (v) => Math.round(clamp(v, -1, 0.99997) * 32768));
const fromInt16 = (values) => Float32Array.from(values, (v) => v / 32768);

function bytesToBase64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
function base64ToBytes(text) {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// ----------------------------------------------------- archivio sul PC ------

const prefs = {
  get(key, fallback) {
    try {
      const value = localStorage.getItem(`vocechiara.${key}`);
      return value === null ? fallback : JSON.parse(value);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(`vocechiara.${key}`, JSON.stringify(value));
    } catch {
      /* il browser può vietare la memoria locale: l'app funziona lo stesso */
    }
  },
};
