/*
 * Voice-Lab - voce sintetica per lo studio.
 *
 * Sorgente glottica (impulso polinomiale tipo KLGLOTT88) + filtro a formanti.
 * Serve a mostrare un difetto alla volta, dosandolo: non imita un paziente.
 */
const Synth = (() => {
  'use strict';

  const VOWELS = {
    a: { male: [750, 1250, 2550, 3500, 4500], female: [900, 1450, 2850, 4000, 5000] },
    e: { male: [450, 1900, 2550, 3500, 4500], female: [520, 2250, 2950, 4100, 5100] },
    i: { male: [290, 2250, 3000, 3600, 4500], female: [330, 2700, 3400, 4200, 5200] },
    o: { male: [470, 860, 2450, 3400, 4400], female: [540, 980, 2750, 3900, 4900] },
    u: { male: [310, 750, 2350, 3300, 4300], female: [350, 820, 2650, 3800, 4800] },
  };

  const DEFAULTS = {
    duration: 3,
    fs: 44100,
    sex: 'female',
    vowel: 'a',
    f0: 205,
    jitter: 0.35, // % di irregolarità dei periodi
    shimmer: 2, // % di irregolarità dell'ampiezza
    breath: 8, // 0-100 aria udibile
    press: 40, // 0-100: 0 = molto rilassata/soffiata, 100 = pressata
    subharmonics: 0, // 0-100 alternanza fra periodi pari e dispari
    tremorRate: 5,
    tremorDepth: 0, // % di oscillazione di F0
    breaks: 0, // numero di interruzioni della voce
    drift: 0.6, // lente oscillazioni naturali, in %
    seed: 7,
  };

  function randomizer(seed) {
    let state = (seed * 2654435761) >>> 0 || 1;
    const uniform = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const normal = () => {
      const u = Math.max(1e-12, uniform());
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * uniform());
    };
    return { uniform, normal };
  }

  function resonator(signal, frequency, bandwidth, fs) {
    const r = Math.exp((-Math.PI * bandwidth) / fs);
    const b = 2 * r * Math.cos((2 * Math.PI * frequency) / fs);
    const c = -r * r;
    const a = 1 - b - c;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < signal.length; i++) {
      const value = a * signal[i] + b * y1 + c * y2;
      y2 = y1;
      y1 = value;
      signal[i] = value;
    }
  }

  function decimate(signal, factor) {
    const half = 16 * factor;
    const taps = new Float64Array(2 * half + 1);
    let sum = 0;
    for (let i = -half; i <= half; i++) {
      const x = (i * 0.92) / factor;
      const sinc = i === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      taps[i + half] = sinc * (0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1)));
      sum += taps[i + half];
    }
    const out = new Float64Array(Math.floor(signal.length / factor));
    for (let i = 0; i < out.length; i++) {
      let value = 0;
      const center = i * factor;
      const from = Math.max(0, center - half);
      const to = Math.min(signal.length - 1, center + half);
      for (let k = from; k <= to; k++) value += signal[k] * taps[k - center + half];
      out[i] = value / sum;
    }
    return out;
  }

  /** Genera una vocale tenuta. Restituisce Float64Array a `fs` Hz. */
  function vowel(settings = {}) {
    const p = { ...DEFAULTS, ...settings };
    const over = 4;
    const highFs = p.fs * over;
    const total = Math.round(p.duration * highFs);
    const random = randomizer(p.seed);
    const source = new Float64Array(total);
    const opening = new Float32Array(total);

    // Interruzioni distribuite nella parte centrale.
    const gaps = [];
    for (let b = 0; b < p.breaks; b++) {
      const center = p.duration * (0.2 + (0.65 * (b + 0.5)) / p.breaks) + 0.04 * random.normal();
      const width = 0.05 + 0.05 * random.uniform();
      gaps.push([center - width, center + width]);
    }

    const openQuotient = 0.88 - 0.0045 * p.press;
    const phaseA = random.uniform() * 6.28;
    const phaseB = random.uniform() * 6.28;
    let t = 0;
    let index = 0;
    while (t < p.duration) {
      const slow =
        1 + (p.drift / 100) * (0.6 * Math.sin(2 * Math.PI * 0.7 * t + phaseA) + 0.4 * Math.sin(2 * Math.PI * 1.9 * t + phaseB));
      const tremor = 1 + (p.tremorDepth / 100) * Math.sin(2 * Math.PI * p.tremorRate * t);
      const alternate = index % 2 ? 1 : -1;
      const periodNoise = 1 + ((p.jitter / 100) * random.normal()) / 1.128;
      const period = ((1 / (p.f0 * slow * tremor)) * periodNoise) * (1 + alternate * 0.0007 * p.subharmonics);
      const shimmer = Math.max(0.15, 1 + ((p.shimmer / 100) * random.normal()) / 1.128);
      let amplitude = shimmer * (1 - alternate * 0.0042 * p.subharmonics);
      amplitude *= 1 + (p.tremorDepth / 100) * 1.4 * Math.sin(2 * Math.PI * p.tremorRate * t + 0.6);
      if (gaps.some(([a, b]) => t > a && t < b)) amplitude = 0;
      const start = t * highFs;
      const open = openQuotient * period * highFs;
      const from = Math.ceil(start);
      const to = Math.min(total - 1, Math.floor(start + open));
      for (let i = from; i <= to; i++) {
        const x = (i - start) / open;
        // Derivata del flusso glottico x^2 - x^3.
        source[i] += amplitude * (2 * x - 3 * x * x);
        opening[i] = amplitude ? 6.75 * (x * x - x * x * x) : 0;
      }
      t += period;
      index++;
    }

    // Con glottide rilassata la chiusura è dolce: meno energia negli acuti.
    const tiltFrequency = 700 + 55 * p.press;
    const tilt = Math.exp((-2 * Math.PI * tiltFrequency) / highFs);
    let state = 0;
    for (let i = 0; i < total; i++) {
      state = (1 - tilt) * source[i] + tilt * state;
      source[i] = state;
    }
    const voiced = decimate(source, over);

    // Aria: rumore modulato dall'apertura della glottide.
    let voicedRms = 0;
    for (const v of voiced) voicedRms += v * v;
    voicedRms = Math.sqrt(voicedRms / voiced.length) || 0.05;
    const noiseGain = voicedRms * (0.06 + 0.0026 * p.breath ** 1.3);
    let previous = 0;
    for (let i = 0; i < voiced.length; i++) {
      const time = i / p.fs;
      const inGap = gaps.some(([a, b]) => time > a && time < b);
      const white = random.normal();
      const shaped = white - 0.55 * previous;
      previous = white;
      const gate = inGap ? 0.8 : 0.45 + 0.55 * (opening[i * over] || 0);
      voiced[i] += noiseGain * shaped * gate + voicedRms * 0.0009 * white;
    }

    const table = VOWELS[p.vowel][p.sex === 'male' ? 'male' : 'female'];
    const bandwidths = [80, 95, 130, 200, 260];
    table.forEach((f, i) => resonator(voiced, f, bandwidths[i], p.fs));
    const spacing = p.sex === 'male' ? 1000 : 1080;
    for (let k = 1; k <= 7; k++) {
      const f = table[4] + k * spacing;
      if (f < p.fs / 2 - 1500) resonator(voiced, f, 350 + 60 * k, p.fs);
    }

    const ramp = Math.round(0.04 * p.fs);
    let peak = 0;
    for (let i = 0; i < voiced.length; i++) {
      const edge = Math.min(1, i / ramp, (voiced.length - 1 - i) / ramp);
      voiced[i] *= 0.5 - 0.5 * Math.cos(Math.PI * edge);
      peak = Math.max(peak, Math.abs(voiced[i]));
    }
    const gain = peak ? 0.6 / peak : 1;
    for (let i = 0; i < voiced.length; i++) voiced[i] *= gain;
    return voiced;
  }

  // ------------------------------------------ errori di registrazione ------

  function addPadding(signal, fs, before = 0.5, after = 0.5) {
    const out = new Float64Array(signal.length + Math.round((before + after) * fs));
    out.set(signal, Math.round(before * fs));
    return out;
  }

  function onePole(signal, frequency, fs) {
    const k = Math.exp((-2 * Math.PI * frequency) / fs);
    let state = 0;
    const out = new Float64Array(signal.length);
    for (let i = 0; i < signal.length; i++) {
      state = (1 - k) * signal[i] + k * state;
      out[i] = state;
    }
    return out;
  }

  const errors = {
    /** Volume d'ingresso troppo alto: le punte vengono tagliate. */
    clipping(signal, amount = 3) {
      return Float64Array.from(signal, (v) => Math.max(-0.92, Math.min(0.92, v * amount)));
    },
    /** Ventola o condizionatore. */
    noise(signal, fs, level = 0.03, seed = 3) {
      const random = randomizer(seed);
      const white = Float64Array.from(signal, () => random.normal());
      const soft = onePole(white, 1800, fs);
      const scale = level / 0.35;
      return Float64Array.from(signal, (v, i) => v + scale * soft[i] + 0.12 * level * white[i]);
    },
    /** Ronzio della rete elettrica a 50 Hz con i suoi multipli. */
    hum(signal, fs, level = 0.06) {
      return Float64Array.from(signal, (v, i) => {
        const t = (2 * Math.PI * 50 * i) / fs;
        return v + level * (Math.sin(t) + 0.6 * Math.sin(3 * t) + 0.4 * Math.sin(5 * t) + 0.25 * Math.sin(9 * t));
      });
    },
    /** Microfono lontano in una stanza che rimbomba. */
    reverb(signal, fs, seconds = 0.9, wet = 1.3, seed = 5) {
      const random = randomizer(seed);
      const out = Float64Array.from(signal, (v) => 0.45 * v);
      const echoes = 420;
      for (let e = 0; e < echoes; e++) {
        const time = 0.008 + seconds * random.uniform() ** 1.6;
        const delay = Math.round(time * fs);
        const gain = ((random.uniform() < 0.5 ? -1 : 1) * wet * Math.exp((-5.5 * time) / seconds)) / Math.sqrt(echoes / 6);
        for (let i = delay; i < out.length; i++) out[i] += gain * signal[i - delay];
      }
      return normalize(out, 0.5);
    },
    /** Filtri da videochiamata: soppressione del rumore che apre e chiude. */
    suppression(signal, fs) {
      const block = Math.round(0.02 * fs);
      const out = new Float64Array(signal.length);
      const low = onePole(onePole(signal, 3400, fs), 3400, fs);
      let gain = 0;
      let seedPhase = 0;
      for (let start = 0; start < signal.length; start += block) {
        let energy = 0;
        const end = Math.min(signal.length, start + block);
        for (let i = start; i < end; i++) energy += signal[i] * signal[i];
        const level = Math.sqrt(energy / (end - start));
        seedPhase += 1;
        const pumping = 0.72 + 0.28 * Math.sin(seedPhase * 0.55) * Math.sin(seedPhase * 0.17);
        const target = level > 0.02 ? (pumping * 0.16) / Math.max(level, 0.05) : 0;
        for (let i = start; i < end; i++) {
          gain += (target - gain) * 0.004;
          out[i] = low[i] * gain;
        }
      }
      return normalize(out, 0.55);
    },
    /** Telefono o file troppo compresso: tutto ciò che sta sopra 3,4 kHz sparisce. */
    phone(signal, fs) {
      let out = signal;
      for (let k = 0; k < 6; k++) out = onePole(out, 5200, fs);
      const cut = 3400;
      const half = 200;
      const taps = new Float64Array(2 * half + 1);
      for (let i = -half; i <= half; i++) {
        const x = (2 * cut * i) / fs;
        const sinc = i === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
        taps[i + half] = ((2 * cut) / fs) * sinc * (0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1)));
      }
      const filtered = new Float64Array(signal.length);
      for (let i = 0; i < signal.length; i++) {
        let value = 0;
        const from = Math.max(0, i - half);
        const to = Math.min(signal.length - 1, i + half);
        for (let k = from; k <= to; k++) value += out[k] * taps[k - i + half];
        filtered[i] = value;
      }
      return normalize(filtered, 0.6);
    },
  };

  function normalize(signal, peakTarget) {
    let peak = 0;
    for (const v of signal) peak = Math.max(peak, Math.abs(v));
    const gain = peak ? peakTarget / peak : 1;
    return Float64Array.from(signal, (v) => v * gain);
  }

  return { vowel, errors, addPadding, normalize, DEFAULTS, VOWELS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Synth;
