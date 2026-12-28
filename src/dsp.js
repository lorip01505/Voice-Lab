/*
 * Voice-Lab - motore di analisi acustica della voce.
 *
 * Implementazione autonoma in JavaScript dei metodi pubblicati:
 *  - altezza tonale: Boersma (1993), autocorrelazione e correlazione incrociata
 *  - jitter, shimmer, HNR: definizioni del manuale di Praat
 *  - CPPS: Hillenbrand e Houde (1996), impostazioni di Maryn e Weenink (2015)
 *  - AVQI 03.01: Barsties e Maryn (2016); ABI: Barsties v. Latoszek et al. (2017)
 *  - GNE: Michaelis, Gramss e Strube (1997)
 * Per i limiti dei confronti con Praat vedi README.md.
 *
 * Il file gira sia nel browser (dentro un Web Worker) sia in Node (per i test).
 */
const DSP = (() => {
  'use strict';

  // ---------------------------------------------------------------- FFT ----

  const plans = new Map();

  function getPlan(size) {
    let plan = plans.get(size);
    if (plan) return plan;
    const cos = new Float64Array(size / 2);
    const sin = new Float64Array(size / 2);
    for (let i = 0; i < size / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / size);
      sin[i] = Math.sin((2 * Math.PI * i) / size);
    }
    const reversed = new Uint32Array(size);
    const bits = Math.round(Math.log2(size));
    for (let i = 0; i < size; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      reversed[i] = r >>> 0;
    }
    plan = { cos, sin, reversed };
    plans.set(size, plan);
    return plan;
  }

  /** FFT complessa sul posto, senza normalizzazione. */
  function fft(re, im, inverse = false) {
    const size = re.length;
    const { cos, sin, reversed } = getPlan(size);
    for (let i = 0; i < size; i++) {
      const j = reversed[i];
      if (j > i) {
        let t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    const sign = inverse ? 1 : -1;
    for (let half = 1; half < size; half *= 2) {
      const step = size / (2 * half);
      for (let start = 0; start < size; start += 2 * half) {
        for (let k = 0, t = 0; k < half; k++, t += step) {
          const wr = cos[t];
          const wi = sign * sin[t];
          const a = start + k;
          const b = a + half;
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
      }
    }
  }

  function nextPow2(n) {
    let size = 2;
    while (size < n) size *= 2;
    return size;
  }

  // ------------------------------------------------------------- suoni -----

  function makeSound(samples, fs, x1, xmax, xmin = 0) {
    const y = samples instanceof Float64Array ? samples : Float64Array.from(samples);
    return {
      y,
      n: y.length,
      fs,
      dx: 1 / fs,
      xmin,
      x1: x1 === undefined ? 0.5 / fs : x1,
      xmax: xmax === undefined ? y.length / fs : xmax,
    };
  }

  const lowIndex = (s, x) => Math.floor((x - s.x1) / s.dx);
  const highIndex = (s, x) => Math.ceil((x - s.x1) / s.dx);
  const nearIndex = (s, x) => Math.floor((x - s.x1) / s.dx + 1 + 0.5) - 1;
  const indexToX = (s, i) => s.x1 + i * s.dx;

  function mean(values) {
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[i];
    return values.length ? sum / values.length : NaN;
  }

  function quantile(sorted, q) {
    if (!sorted.length) return NaN;
    if (sorted.length === 1) return sorted[0];
    const place = q * sorted.length + 0.5;
    let left = Math.floor(place);
    if (left < 1) left = 1;
    if (left >= sorted.length) left = sorted.length - 1;
    const a = sorted[left - 1];
    const b = sorted[left];
    return a === b ? a : a + (place - left) * (b - a);
  }

  function rms(values, from = 0, to = values.length) {
    let sum = 0;
    for (let i = from; i < to; i++) sum += values[i] * values[i];
    return to > from ? Math.sqrt(sum / (to - from)) : 0;
  }

  function extract(sound, t1, t2, keepTimes = false) {
    const i1 = Math.max(0, Math.ceil((t1 - sound.x1) / sound.dx));
    const i2 = Math.min(sound.n - 1, Math.floor((t2 - sound.x1) / sound.dx));
    const y = sound.y.slice(i1, i2 + 1);
    const x1 = sound.x1 + i1 * sound.dx;
    return keepTimes ? makeSound(y, sound.fs, x1, t2, t1) : makeSound(y, sound.fs, x1 - t1, t2 - t1);
  }

  function concatenate(sounds) {
    const total = sounds.reduce((sum, s) => sum + s.n, 0);
    const y = new Float64Array(total);
    let offset = 0;
    for (const s of sounds) {
      y.set(s.y, offset);
      offset += s.n;
    }
    return makeSound(y, sounds[0].fs);
  }

  /** Interpolazione sinc con finestra di Hann; `index` parte da 0. */
  function interpolateSinc(y, offset, n, index, maxDepth) {
    const x = index + 1;
    if (x > n) return y[offset + n - 1];
    if (x < 1) return y[offset];
    const midLeft = Math.floor(x);
    if (x === midLeft) return y[offset + midLeft - 1];
    const midRight = midLeft + 1;
    let depth = maxDepth;
    if (depth > midRight - 1) depth = midRight - 1;
    if (depth > n - midLeft) depth = n - midLeft;
    if (depth <= 0) return y[offset + Math.floor(x + 0.5) - 1];
    if (depth === 1) {
      return y[offset + midLeft - 1] + (x - midLeft) * (y[offset + midRight - 1] - y[offset + midLeft - 1]);
    }
    const left = midRight - depth;
    const right = midLeft + depth;
    let result = 0;
    let a = Math.PI * (x - midLeft);
    let halfSin = 0.5 * Math.sin(a);
    let aa = a / (x - left + 1);
    let daa = Math.PI / (x - left + 1);
    let c0 = Math.cos(aa);
    let c1 = Math.cos(aa + daa);
    let k = 2 * Math.cos(daa);
    for (let ix = midLeft; ix >= left; ix--) {
      result += y[offset + ix - 1] * (halfSin / a) * (1 + c0);
      a += Math.PI;
      const c2 = k * c1 - c0;
      c0 = c1;
      c1 = c2;
      halfSin = -halfSin;
    }
    a = Math.PI * (midRight - x);
    halfSin = 0.5 * Math.sin(a);
    aa = a / (right - x + 1);
    daa = Math.PI / (right - x + 1);
    c0 = Math.cos(aa);
    c1 = Math.cos(aa + daa);
    k = 2 * Math.cos(daa);
    for (let ix = midRight; ix <= right; ix++) {
      result += y[offset + ix - 1] * (halfSin / a) * (1 + c0);
      a += Math.PI;
      const c2 = k * c1 - c0;
      c0 = c1;
      c1 = c2;
      halfSin = -halfSin;
    }
    return result;
  }

  function resample(sound, newFs, depth = 50) {
    if (Math.abs(newFs - sound.fs) < 1e-6) return sound;
    const factor = newFs / sound.fs;
    let source = sound.y;
    if (factor < 1) {
      const pad = 1000;
      const size = nextPow2(sound.n + 2 * pad);
      const re = new Float64Array(size);
      const im = new Float64Array(size);
      re.set(sound.y, pad);
      fft(re, im);
      const cut = Math.floor((factor * size) / 2);
      for (let i = cut; i <= size - cut; i++) {
        re[i] = 0;
        im[i] = 0;
      }
      fft(re, im, true);
      source = new Float64Array(sound.n);
      for (let i = 0; i < sound.n; i++) source[i] = re[i + pad] / size;
    }
    const { xmin, xmax } = sound;
    const n = Math.floor((xmax - xmin) * newFs + 0.5);
    const x1 = 0.5 * (xmin + xmax - (n - 1) / newFs);
    const dx = 1 / newFs;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const index = (x1 + i * dx - sound.x1) / sound.dx;
      y[i] = interpolateSinc(source, 0, sound.n, index, depth);
    }
    return makeSound(y, newFs, x1, xmax, xmin);
  }

  function toSpectrum(sound) {
    const size = nextPow2(sound.n);
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    re.set(sound.y);
    fft(re, im);
    const nx = size / 2 + 1;
    const outRe = new Float64Array(nx);
    const outIm = new Float64Array(nx);
    for (let i = 0; i < nx; i++) {
      outRe[i] = re[i] * sound.dx;
      outIm[i] = im[i] * sound.dx;
    }
    return { re: outRe, im: outIm, nx, df: sound.fs / size, size, fs: sound.fs };
  }

  function spectrumToSamples(spectrum, length) {
    const { size, nx } = spectrum;
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < nx; i++) {
      re[i] = spectrum.re[i];
      im[i] = spectrum.im[i];
    }
    for (let i = 1; i < nx - 1; i++) {
      re[size - i] = spectrum.re[i];
      im[size - i] = -spectrum.im[i];
    }
    fft(re, im, true);
    const y = new Float64Array(length);
    for (let i = 0; i < length; i++) y[i] = re[i] * spectrum.df;
    return y;
  }

  /** Toglie i rombi sotto i 34 Hz, come fa lo script dell'AVQI. */
  function stopHannBand(sound, fmin, fmax, smooth) {
    const spectrum = toSpectrum(sound);
    const f1 = fmin - smooth;
    const f2 = fmin + smooth;
    const f3 = fmax - smooth;
    const f4 = fmax + smooth;
    const half = Math.PI / (2 * smooth);
    for (let i = 0; i < spectrum.nx; i++) {
      const f = i * spectrum.df;
      if (f < f1 || f > f4) continue;
      let factor = 0;
      if (f < f2 && fmin > 0) factor = 0.5 + 0.5 * Math.cos(half * (f - f1));
      else if (f > f3 && fmax < sound.fs / 2) factor = 0.5 - 0.5 * Math.cos(half * (f - f3));
      spectrum.re[i] *= factor;
      spectrum.im[i] *= factor;
    }
    return makeSound(spectrumToSamples(spectrum, sound.n), sound.fs, sound.x1, sound.xmax);
  }

  function passHannBand(sound, fmin, fmax, smooth) {
    const spectrum = toSpectrum(sound);
    const half = Math.PI / (2 * smooth);
    for (let i = 0; i < spectrum.nx; i++) {
      const f = i * spectrum.df;
      let factor = 1;
      if (f < fmin - smooth || f > fmax + smooth) factor = 0;
      else if (f < fmin + smooth) factor = 0.5 - 0.5 * Math.cos(half * (f - fmin + smooth));
      else if (f > fmax - smooth && fmax < sound.fs / 2) factor = 0.5 + 0.5 * Math.cos(half * (f - fmax + smooth));
      spectrum.re[i] *= factor;
      spectrum.im[i] *= factor;
    }
    return makeSound(spectrumToSamples(spectrum, sound.n), sound.fs, sound.x1, sound.xmax);
  }

  /** Suddivisione in finestre centrate, con le stesse regole di Praat. */
  function shortTermFrames(sound, windowDuration, dt) {
    const duration = sound.dx * sound.n;
    const count = Math.floor((duration - windowDuration) / dt) + 1;
    if (count < 1) return { count: 0, t1: 0, dt };
    const mid = sound.x1 - 0.5 * sound.dx + 0.5 * duration;
    return { count, dt, t1: mid - 0.5 * count * dt + 0.5 * dt };
  }

  // --------------------------------------------------------- altezza F0 ----

  function improveMaximum(r, offset, n, index, depth) {
    // Sezione aurea sull'interpolazione sinc attorno al campione massimo.
    const golden = 0.3819660112501051;
    let a = index - 1;
    let b = index + 1;
    let x = a + golden * (b - a);
    let w = b - golden * (b - a);
    let fx = interpolateSinc(r, offset, n, x, depth);
    let fw = interpolateSinc(r, offset, n, w, depth);
    for (let i = 0; i < 34 && b - a > 1e-7; i++) {
      if (fx > fw) {
        b = w;
        w = x;
        fw = fx;
        x = a + golden * (b - a);
        fx = interpolateSinc(r, offset, n, x, depth);
      } else {
        a = x;
        x = w;
        fx = fw;
        w = b - golden * (b - a);
        fw = interpolateSinc(r, offset, n, w, depth);
      }
    }
    const best = 0.5 * (a + b);
    return [best, interpolateSinc(r, offset, n, best, depth)];
  }

  function pitch(sound, options) {
    const {
      method = 'ac',
      floor = 75,
      ceiling: requestedCeiling = 600,
      maxCandidates: requestedCandidates = 15,
      silenceThreshold = 0.03,
      voicingThreshold = 0.45,
      octaveCost = 0.01,
      octaveJumpCost = 0.35,
      voicedUnvoicedCost = 0.14,
    } = options;
    const isAc = method === 'ac';
    const periods = isAc ? 3 : 1;
    const { y, n, dx } = sound;
    const ceiling = Math.min(requestedCeiling, 0.5 / dx);
    const maxCandidates = Math.max(requestedCandidates, Math.floor(ceiling / floor));
    const dt = options.dt || periods / floor / 4;
    const periodSamples = Math.floor(1 / dx / floor);
    const halfPeriodSamples = Math.floor(periodSamples / 2) + 1;
    const windowDuration = periods / floor;
    let windowSamples = Math.floor(windowDuration / dx);
    const halfWindow = Math.floor(windowSamples / 2) - 1;
    if (halfWindow < 2) return { frames: [], dt, t1: 0, ceiling, xmax: sound.xmax };
    windowSamples = halfWindow * 2;
    let maximumLag = Math.floor(windowSamples / periods) + 2;
    if (maximumLag > windowSamples) maximumLag = windowSamples;

    const layout = shortTermFrames(sound, isAc ? windowDuration : 1 / floor + windowDuration, dt);
    if (!layout.count) return { frames: [], dt, t1: 0, ceiling, xmax: sound.xmax };

    const average = mean(y);
    let globalPeak = 0;
    for (let i = 0; i < n; i++) globalPeak = Math.max(globalPeak, Math.abs(y[i] - average));

    const interpolationDepth = isAc ? 0.5 : 1;
    const lagLimit = Math.floor(windowSamples * interpolationDepth);
    let size = 0;
    let window = null;
    let windowR = null;
    if (isAc) {
      size = 1;
      while (size < windowSamples * (1 + interpolationDepth)) size *= 2;
      window = new Float64Array(windowSamples);
      for (let i = 0; i < windowSamples; i++) {
        window[i] = 0.5 - 0.5 * Math.cos(((i + 1) * 2 * Math.PI) / (windowSamples + 1));
      }
      const re = new Float64Array(size);
      const im = new Float64Array(size);
      re.set(window);
      fft(re, im);
      for (let i = 0; i < size; i++) {
        re[i] = re[i] * re[i] + im[i] * im[i];
        im[i] = 0;
      }
      fft(re, im, true);
      windowR = new Float64Array(lagLimit + 1);
      for (let i = 0; i <= lagLimit; i++) windowR[i] = re[i] / re[0];
    }

    // r[-lagLimit .. lagLimit], con lo zero in posizione lagLimit
    const span = 2 * lagLimit + 1;
    const r = new Float64Array(span);
    const frame = new Float64Array(windowSamples);
    const re = isAc ? new Float64Array(size) : null;
    const im = isAc ? new Float64Array(size) : null;
    const frames = [];

    for (let f = 0; f < layout.count; f++) {
      const t = layout.t1 + f * dt;
      const left = lowIndex(sound, t);
      const right = left + 1;
      let localMean = 0;
      for (let i = right - periodSamples; i <= left + periodSamples; i++) localMean += y[i] || 0;
      localMean /= 2 * periodSamples;
      const start = right - halfWindow;
      for (let j = 0; j < windowSamples; j++) {
        const value = (y[start + j] || 0) - localMean;
        frame[j] = isAc ? value * window[j] : value;
      }
      let localPeak = 0;
      const peakFrom = Math.max(0, halfWindow - halfPeriodSamples);
      const peakTo = Math.min(windowSamples, halfWindow + halfPeriodSamples);
      for (let j = peakFrom; j < peakTo; j++) localPeak = Math.max(localPeak, Math.abs(frame[j]));
      const intensity = globalPeak === 0 ? 0 : localPeak > globalPeak ? 1 : localPeak / globalPeak;

      r.fill(0);
      r[lagLimit] = 1;
      if (isAc) {
        re.fill(0);
        im.fill(0);
        re.set(frame);
        fft(re, im);
        for (let i = 0; i < size; i++) {
          re[i] = re[i] * re[i] + im[i] * im[i];
          im[i] = 0;
        }
        fft(re, im, true);
        const zero = re[0];
        for (let i = 1; i <= lagLimit; i++) {
          const value = zero > 0 ? re[i] / (zero * windowR[i]) : 0;
          r[lagLimit + i] = value;
          r[lagLimit - i] = value;
        }
      } else {
        const startTime = t - 0.5 * (1 / floor + windowDuration);
        let first = lowIndex(sound, startTime);
        if (first < 0) first = 0;
        let localSpan = maximumLag + windowSamples;
        if (localSpan > n - first) localSpan = n - first;
        const localMaximumLag = localSpan - windowSamples;
        let sumx2 = 0;
        for (let i = 0; i < windowSamples; i++) {
          const x = y[first + i] - localMean;
          sumx2 += x * x;
        }
        let sumy2 = sumx2;
        for (let lag = 1; lag <= localMaximumLag && lag <= lagLimit; lag++) {
          const y0 = y[first + lag - 1] - localMean;
          const yz = y[first + lag - 1 + windowSamples] - localMean;
          sumy2 += yz * yz - y0 * y0;
          let product = 0;
          for (let j = 0; j < windowSamples; j++) {
            product += (y[first + j] - localMean) * (y[first + lag + j] - localMean);
          }
          const value = product / Math.sqrt(sumx2 * sumy2) || 0;
          r[lagLimit + lag] = value;
          r[lagLimit - lag] = value;
        }
      }

      const candidates = [{ frequency: 0, strength: 0, lag: 0 }];
      if (localPeak > 0) {
        const last = Math.min(maximumLag, lagLimit);
        for (let i = 2; i < last; i++) {
          const here = r[lagLimit + i];
          const before = r[lagLimit + i - 1];
          const after = r[lagLimit + i + 1];
          if (!(here > 0.5 * voicingThreshold && here > before && here >= after)) continue;
          const dr = 0.5 * (after - before);
          const d2r = 2 * here - before - after;
          const lag = i + dr / d2r;
          const frequency = 1 / dx / lag;
          let strength = interpolateSinc(r, 0, span, lagLimit + lag, 30);
          if (strength > 1) strength = 1 / strength;
          const candidate = { frequency, strength, lag: i };
          if (candidates.length < maxCandidates) {
            candidates.push(candidate);
          } else {
            let weakest = 2;
            let place = 0;
            for (let c = 1; c < maxCandidates; c++) {
              const local = candidates[c].strength - octaveCost * Math.log2(floor / candidates[c].frequency);
              if (local < weakest) {
                weakest = local;
                place = c;
              }
            }
            if (strength - octaveCost * Math.log2(floor / frequency) > weakest) candidates[place] = candidate;
          }
        }
        for (let c = 1; c < candidates.length; c++) {
          const candidate = candidates[c];
          const depth = candidate.frequency > 0.3 / dx ? 700 : 70;
          const [index, value] = improveMaximum(r, 0, span, lagLimit + candidate.lag, depth);
          candidate.frequency = 1 / dx / (index - lagLimit);
          candidate.strength = value > 1 ? 1 / value : value;
        }
      }
      frames.push({ intensity, candidates });
    }

    // Percorso migliore fra i candidati (algoritmo di Viterbi).
    const correction = 0.01 / dt;
    const jumpCost = octaveJumpCost * correction;
    const voicingCost = voicedUnvoicedCost * correction;
    const isVoiced = (f) => f > 0 && f < ceiling;
    let previous = null;
    const back = [];
    frames.forEach((current, index) => {
      let unvoiced =
        silenceThreshold <= 0 ? 0 : 2 - current.intensity / (silenceThreshold / (1 + voicingThreshold));
      unvoiced = voicingThreshold + Math.max(0, unvoiced);
      const local = current.candidates.map((c) =>
        isVoiced(c.frequency) ? c.strength - octaveCost * Math.log2(ceiling / c.frequency) : unvoiced
      );
      if (!previous) {
        previous = local;
        back.push(null);
        return;
      }
      const before = frames[index - 1].candidates;
      const score = new Array(local.length);
      const pointer = new Array(local.length);
      for (let c = 0; c < local.length; c++) {
        const f2 = current.candidates[c].frequency;
        let best = -Infinity;
        let bestIndex = 0;
        for (let p = 0; p < before.length; p++) {
          const f1 = before[p].frequency;
          let cost = 0;
          if (isVoiced(f1) !== isVoiced(f2)) cost = voicingCost;
          else if (isVoiced(f1)) cost = jumpCost * Math.abs(Math.log2(f1 / f2));
          const value = previous[p] - cost + local[c];
          if (value > best) {
            best = value;
            bestIndex = p;
          }
        }
        score[c] = best;
        pointer[c] = bestIndex;
      }
      previous = score;
      back.push(pointer);
    });
    const f0 = new Float64Array(frames.length);
    const strength = new Float64Array(frames.length);
    let place = 0;
    for (let c = 1; c < previous.length; c++) if (previous[c] > previous[place]) place = c;
    for (let f = frames.length - 1; f >= 0; f--) {
      const chosen = frames[f].candidates[place];
      f0[f] = isVoiced(chosen.frequency) ? chosen.frequency : 0;
      strength[f] = f0[f] ? chosen.strength : 0;
      if (back[f]) place = back[f][place];
    }
    return { f0, strength, dt, t1: layout.t1, n: frames.length, ceiling, floor, xmax: sound.xmax };
  }

  function pitchAt(track, t) {
    if (t < 0 || t > track.xmax) return NaN;
    const real = (t - track.t1) / track.dt;
    const left = Math.floor(real);
    let phase = real - left;
    let near = left;
    let far = left + 1;
    if (phase >= 0.5) {
      near = left + 1;
      far = left;
      phase = 1 - phase;
    }
    if (near < 0 || near >= track.n || !track.f0[near]) return NaN;
    if (far < 0 || far >= track.n || !track.f0[far]) return track.f0[near];
    return track.f0[near] + phase * (track.f0[far] - track.f0[near]);
  }

  function voicedValues(track) {
    return Array.from(track.f0 || []).filter((f) => f > 0);
  }

  /** Intervallo di ricerca dell'altezza adattato alla persona (Hirst, 2011). */
  function adaptiveRange(sound, width = 1.5) {
    const track = pitch(sound, { method: 'ac', dt: 0.01, floor: 60, ceiling: 700 });
    const values = voicedValues(track).sort((a, b) => a - b);
    if (!values.length) return { floor: 70, ceiling: 600 };
    return {
      floor: Math.max(60, Math.round(quantile(values, 0.25) * 0.75)),
      ceiling: Math.round(quantile(values, 0.75) * width),
    };
  }

  function meanHnr(track) {
    const values = [];
    for (let i = 0; i < track.n; i++) {
      if (!track.f0[i]) continue;
      const r = track.strength[i];
      if (r <= 1e-15) values.push(-150);
      else if (r > 1 - 1e-15) values.push(150);
      else values.push(10 * Math.log10(r / (1 - r)));
    }
    return mean(values);
  }

  // ------------------------------------------- impulsi glottici (periodi) --

  function maximumCorrelation(sound, t1, windowLength, tmin2, tmax2) {
    const { y, n, dx } = sound;
    const half = 0.5 * windowLength;
    const left1 = nearIndex(sound, t1 - half);
    const right1 = nearIndex(sound, t1 + half);
    const from = lowIndex(sound, tmin2 - half);
    const to = highIndex(sound, tmax2 - half);
    let best = -1;
    let r1 = 0;
    let r2 = 0;
    let r3 = 0;
    let r1Best = 0;
    let r3Best = 0;
    let place = 0;
    let peak = 0;
    let previousPeak = 0;
    for (let left2 = from; left2 <= to; left2++) {
      let norm1 = 0;
      let norm2 = 0;
      let product = 0;
      let localPeak = 0;
      for (let i1 = left1, i2 = left2; i1 <= right1; i1++, i2++) {
        if (i1 < 0 || i1 >= n || i2 < 0 || i2 >= n) continue;
        const a = y[i1];
        const b = y[i2];
        norm1 += a * a;
        norm2 += b * b;
        product += a * b;
        const size = Math.abs(b);
        if (size > localPeak) localPeak = size;
      }
      r1 = r2;
      r2 = r3;
      r3 = product ? product / Math.sqrt(norm1 * norm2) : 0;
      if (r2 > best && r2 >= r1 && r2 >= r3) {
        r1Best = r1;
        best = r2;
        r3Best = r3;
        place = left2 - 1;
        peak = previousPeak;
      }
      previousPeak = localPeak;
    }
    let time = t1;
    if (best > -1) {
      const d2r = 2 * best - r1Best - r3Best;
      if (d2r !== 0) {
        const dr = 0.5 * (r3Best - r1Best);
        best += (0.5 * dr * dr) / d2r;
        place += dr / d2r;
      }
      time = t1 + (place - left1) * dx;
    }
    return { correlation: best, time, peak };
  }

  function findExtremum(sound, tmin, tmax) {
    const from = Math.max(0, lowIndex(sound, tmin));
    const to = Math.min(sound.n - 1, highIndex(sound, tmax));
    let place = from;
    for (let i = from; i <= to; i++) if (Math.abs(sound.y[i]) > Math.abs(sound.y[place])) place = i;
    if (place > from && place < to) {
      const a = sound.y[place - 1];
      const b = sound.y[place];
      const c = sound.y[place + 1];
      const d2 = 2 * b - a - c;
      if (d2 !== 0) return indexToX(sound, place + (0.5 * (c - a)) / d2);
    }
    return indexToX(sound, place);
  }

  function pulses(sound, track) {
    const points = [];
    if (!track.n) return points;
    let globalPeak = 0;
    for (let i = 0; i < sound.n; i++) globalPeak = Math.max(globalPeak, Math.abs(sound.y[i]));
    let addedRight = -1e300;
    let frame = 0;
    while (frame < track.n) {
      while (frame < track.n && !track.f0[frame]) frame++;
      if (frame >= track.n) break;
      let end = frame;
      while (end < track.n && track.f0[end]) end++;
      const tleft = Math.max(0, track.t1 + (frame - 0.5) * track.dt);
      const tright = Math.min(track.xmax, track.t1 + (end - 0.5) * track.dt);
      frame = end;
      const middle = 0.5 * (tleft + tright);
      const f0Middle = pitchAt(track, middle);
      if (!(f0Middle > 0)) continue;
      const seed = findExtremum(sound, middle - 0.5 / f0Middle, middle + 0.5 / f0Middle);
      const segment = [seed];
      let tmax = seed;
      const previousRight = addedRight;
      for (let guard = 0; guard < 100000; guard++) {
        const f0 = pitchAt(track, tmax);
        if (!(f0 > 0)) break;
        const found = maximumCorrelation(sound, tmax, 1 / f0, tmax - 1.25 / f0, tmax - 0.8 / f0);
        tmax = found.correlation === -1 ? tmax - 1 / f0 : found.time;
        if (tmax < tleft) {
          if (found.correlation > 0.7 && found.peak > 0.023333 * globalPeak && tmax - previousRight > 0.8 / f0) {
            segment.push(tmax);
          }
          break;
        }
        if (found.correlation > 0.3 && (found.peak === 0 || found.peak > 0.01 * globalPeak)) {
          if (tmax - previousRight > 0.8 / f0) segment.push(tmax);
        }
      }
      tmax = seed;
      for (let guard = 0; guard < 100000; guard++) {
        const f0 = pitchAt(track, tmax);
        if (!(f0 > 0)) break;
        const found = maximumCorrelation(sound, tmax, 1 / f0, tmax + 0.8 / f0, tmax + 1.25 / f0);
        tmax = found.correlation === -1 ? tmax + 1 / f0 : found.time;
        if (tmax > tright) {
          if (found.correlation > 0.7 && found.peak > 0.023333 * globalPeak) {
            segment.push(tmax);
            addedRight = tmax;
          }
          break;
        }
        if (found.correlation > 0.3 && (found.peak === 0 || found.peak > 0.01 * globalPeak)) {
          segment.push(tmax);
          addedRight = tmax;
        }
      }
      points.push(...segment);
    }
    points.sort((a, b) => a - b);
    return points;
  }

  function perturbation(sound, points, options = {}) {
    const { pmin = 0.0001, pmax = 0.02, periodFactor = 1.3, amplitudeFactor = 1.6 } = options;
    const okPeriod = (p) => p >= pmin && p <= pmax;
    const okPair = (a, b) => okPeriod(a) && okPeriod(b) && Math.max(a / b, b / a) <= periodFactor;
    const periods = [];
    for (let i = 1; i < points.length; i++) periods.push(points[i] - points[i - 1]);

    // Un periodo conta se almeno uno dei vicini gli assomiglia (regola di Praat).
    const isPeriod = periods.map((p, i) => {
      if (!okPeriod(p)) return false;
      const before = i > 0 ? periods[i - 1] : NaN;
      const after = i < periods.length - 1 ? periods[i + 1] : NaN;
      const fBefore = before > 0 ? Math.max(p / before, before / p) : NaN;
      const fAfter = after > 0 ? Math.max(p / after, after / p) : NaN;
      if (Number.isNaN(fBefore) && Number.isNaN(fAfter)) return true;
      return fBefore <= periodFactor || fAfter <= periodFactor;
    });
    const valid = periods.filter((_, i) => isPeriod[i]);
    const meanPeriod = mean(valid);
    let variance = 0;
    for (const p of valid) variance += (p - meanPeriod) ** 2;
    const psd = valid.length > 1 ? Math.sqrt(variance / (valid.length - 1)) : NaN;

    let jitterSum = 0;
    let jitterCount = 0;
    for (let i = 1; i < periods.length; i++) {
      if (okPair(periods[i - 1], periods[i])) {
        jitterSum += Math.abs(periods[i] - periods[i - 1]);
        jitterCount++;
      }
    }
    let ppqSum = 0;
    let ppqCount = 0;
    for (let i = 2; i < periods.length - 2; i++) {
      const five = periods.slice(i - 2, i + 3);
      if (five.every((p, k) => okPeriod(p) && (k === 0 || okPair(five[k - 1], p)))) {
        ppqSum += Math.abs(periods[i] - mean(five));
        ppqCount++;
      }
    }

    // Ampiezza di ogni periodo: RMS con finestra di Hann attorno all'impulso.
    const amplitudes = [];
    for (let i = 1; i < points.length - 1; i++) {
      const p1 = periods[i - 1];
      const p2 = periods[i];
      if (!okPair(p1, p2)) continue;
      const t = points[i];
      const widthLeft = 0.2 * p1;
      const widthRight = 0.2 * p2;
      const from = Math.max(0, highIndex(sound, t - widthLeft));
      const to = Math.min(sound.n - 1, lowIndex(sound, t + widthRight));
      if (to - from < 3) continue;
      let sum = 0;
      let weight = 0;
      for (let k = from; k <= to; k++) {
        const time = indexToX(sound, k);
        const phase = (time - t) / (time < t ? widthLeft : widthRight);
        const w = 0.5 + 0.5 * Math.cos(Math.PI * phase);
        sum += (sound.y[k] * w) ** 2;
        weight += w * w;
      }
      const amplitude = Math.sqrt(sum / weight);
      if (amplitude > 0) amplitudes.push({ t, amplitude });
    }
    let shimmerSum = 0;
    let shimmerDbSum = 0;
    let shimmerCount = 0;
    for (let i = 1; i < amplitudes.length; i++) {
      const p = amplitudes[i].t - amplitudes[i - 1].t;
      if (!okPeriod(p)) continue;
      const a = amplitudes[i - 1].amplitude;
      const b = amplitudes[i].amplitude;
      if (Math.max(a / b, b / a) > amplitudeFactor) continue;
      shimmerSum += Math.abs(a - b);
      shimmerDbSum += Math.abs(Math.log10(b / a));
      shimmerCount++;
    }
    const meanAmplitude = mean(amplitudes.slice(0, -1).map((a) => a.amplitude));

    return {
      periods: valid.length,
      meanPeriod,
      jitterLocal: jitterCount ? (100 * jitterSum) / jitterCount / meanPeriod : NaN,
      jitterPpq5: ppqCount ? (100 * ppqSum) / ppqCount / meanPeriod : NaN,
      psd,
      shimmerLocal: shimmerCount ? (100 * shimmerSum) / shimmerCount / meanAmplitude : NaN,
      shimmerDb: shimmerCount ? (20 * shimmerDbSum) / shimmerCount : NaN,
    };
  }

  function voiceBreaks(points, floor, duration) {
    const limit = 1.25 / floor;
    const breaks = [];
    for (let i = 1; i < points.length; i++) {
      if (points[i] - points[i - 1] > limit) breaks.push([points[i - 1], points[i]]);
    }
    const total = breaks.reduce((sum, [a, b]) => sum + b - a, 0);
    return { breaks, degree: duration > 0 ? (100 * total) / duration : NaN };
  }

  // ------------------------------------------------------- spettro medio ---

  function sampledMean(value, nx, x1, dx, xmin, xmax) {
    const rmin = (xmin - x1) / dx + 1;
    const rmax = (xmax - x1) / dx + 1;
    if (rmax < 0.5 || rmin >= nx + 0.5) return NaN;
    const imin = rmin < 0.5 ? 0 : Math.floor(rmin + 0.5);
    const imax = rmax >= nx + 0.5 ? nx + 1 : Math.floor(rmax + 0.5);
    let sum = 0;
    let range = 0;
    for (let i = imin + 1; i < imax; i++) {
      sum += value(i - 1);
      range += 1;
    }
    if (imin === imax) {
      const phase = rmax - rmin;
      sum += phase * value(imin - 1);
      range += phase;
    } else {
      if (imin >= 1) {
        const phase = imin - rmin + 0.5;
        sum += phase * value(imin - 1);
        range += phase;
      }
      if (imax <= nx) {
        const phase = rmax - imax + 0.5;
        sum += phase * value(imax - 1);
        range += phase;
      }
    }
    return sum / range;
  }

  function spectrumToLtas(spectrum, bandwidth, correction = 0) {
    const top = spectrum.fs / 2;
    const count = Math.ceil(top / bandwidth);
    const z = new Float64Array(count);
    const density = (i) => 2 * (spectrum.re[i] ** 2 + spectrum.im[i] ** 2);
    for (let b = 0; b < count; b++) {
      const energy = sampledMean(density, spectrum.nx, 0, spectrum.df, b * bandwidth, (b + 1) * bandwidth);
      const power = energy * spectrum.df;
      z[b] = power > 0 ? 10 * Math.log10(power / 4e-10) + correction : -300;
    }
    return { z, x1: 0.5 * bandwidth, dx: bandwidth, nx: count };
  }

  function ltas(sound, bandwidth) {
    const spectrum = toSpectrum(sound);
    const correction = -10 * Math.log10(spectrum.df * sound.n * sound.dx);
    return spectrumToLtas(spectrum, bandwidth, correction);
  }

  function ltasMean(curve, fmin, fmax) {
    return 10 * Math.log10(sampledMean((i) => 10 ** (curve.z[i] / 10), curve.nx, curve.x1, curve.dx, fmin, fmax));
  }

  function ltasSlope(curve) {
    return ltasMean(curve, 1000, 10000) - ltasMean(curve, 0, 1000);
  }

  function ltasTilt(curve, fmin = 1, fmax = 10000) {
    const from = Math.max(0, Math.ceil((fmin - curve.x1) / curve.dx));
    const to = Math.min(curve.nx - 1, Math.floor((fmax - curve.x1) / curve.dx));
    const count = to - from + 1;
    const mid = (from + to) / 2;
    let sum = 0;
    let numerator = 0;
    let denominator = 0;
    for (let i = from; i <= to; i++) {
      sum += curve.z[i];
      numerator += (i - mid) * curve.z[i];
      denominator += (i - mid) ** 2;
    }
    const slope = numerator / denominator;
    const intercept = sum / count;
    const line = { ...curve, z: Float64Array.from(curve.z, (_, i) => intercept + slope * (i - mid)) };
    return ltasSlope(line);
  }

  function extremeInRange(curve, fmin, fmax, wantMaximum) {
    const from = Math.max(0, Math.ceil((fmin - curve.x1) / curve.dx));
    const to = Math.min(curve.nx - 1, Math.floor((fmax - curve.x1) / curve.dx));
    if (from > to) {
      const at = (x) => curve.z[Math.min(curve.nx - 1, Math.max(0, Math.round((x - curve.x1) / curve.dx)))];
      const a = at(fmin);
      const b = at(fmax);
      return { value: wantMaximum ? Math.max(a, b) : Math.min(a, b), x: 0.5 * (fmin + fmax) };
    }
    let place = from;
    for (let i = from; i <= to; i++) {
      if (wantMaximum ? curve.z[i] > curve.z[place] : curve.z[i] < curve.z[place]) place = i;
    }
    return { value: curve.z[place], x: curve.x1 + place * curve.dx };
  }

  // ----------------------------------------------------------- cepstrum ----

  function gaussianWindow(n) {
    const mid = 0.5 * (n + 1);
    const edge = Math.exp(-12);
    const w = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      w[i] = (Math.exp((-48 * (i + 1 - mid) ** 2) / (n + 1) / (n + 1)) - edge) / (1 - edge);
    }
    return w;
  }

  /** Cepstrogramma di potenza: finestra di 3 periodi a 60 Hz, 5 kHz, preenfasi 50 Hz. */
  function cepstrogram(sound, { floor = 60, dt = 0.002, maxFrequency = 5000, emphasis = 50 } = {}) {
    const fs = 2 * maxFrequency;
    const input = resample(sound, fs, 50);
    const y = Float64Array.from(input.y);
    const factor = Math.exp(-2 * Math.PI * emphasis * input.dx);
    for (let i = y.length - 1; i >= 1; i--) y[i] -= factor * y[i - 1];
    let windowDuration = 6 / floor;
    if (windowDuration > sound.dx * sound.n) windowDuration = sound.dx * sound.n;
    const layout = shortTermFrames(sound, windowDuration, dt);
    const windowSamples = Math.floor(windowDuration * fs + 0.5);
    const size = nextPow2(windowSamples);
    const nq = size / 2 + 1;
    const window = gaussianWindow(windowSamples);
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    const frames = [];
    for (let f = 0; f < layout.count; f++) {
      const begin = layout.t1 + f * dt - windowDuration / 2;
      const first = nearIndex(input, begin);
      re.fill(0);
      im.fill(0);
      let average = 0;
      for (let i = 0; i < windowSamples; i++) {
        re[i] = y[first + i] || 0;
        average += re[i];
      }
      average /= windowSamples;
      for (let i = 0; i < windowSamples; i++) re[i] = (re[i] - average) * window[i];
      fft(re, im);
      const scale = input.dx * input.dx;
      for (let i = 0; i < size; i++) {
        re[i] = Math.log((re[i] * re[i] + im[i] * im[i]) * scale + 1e-300);
        im[i] = 0;
      }
      fft(re, im, true);
      const row = new Float64Array(nq);
      const df = fs / size;
      for (let i = 0; i < nq; i++) row[i] = (re[i] * df) ** 2;
      frames.push(row);
    }
    return { frames, dq: 1 / fs, nq, dt, t1: layout.t1 };
  }

  /**
   * Media mobile come integrale della spezzata che unisce i campioni:
   * `half` è la mezza larghezza in campioni, `low` e `high` i limiti utili.
   */
  function movingAverage(values, half, low, high, out) {
    const n = values.length;
    const area = new Float64Array(n);
    for (let i = 1; i < n; i++) area[i] = area[i - 1] + 0.5 * (values[i - 1] + values[i]);
    const integral = (x) => {
      if (x <= 0) return values[0] * x;
      if (x >= n - 1) return area[n - 1] + values[n - 1] * (x - n + 1);
      const i = Math.floor(x);
      const frac = x - i;
      return area[i] + values[i] * frac + 0.5 * frac * frac * (values[i + 1] - values[i]);
    };
    for (let i = 0; i < n; i++) {
      const from = Math.max(low, i - half);
      const to = Math.min(high, i + half);
      out[i] = (integral(to) - integral(from)) / (to - from);
    }
    return out;
  }

  function smoothCepstrogram(cep, timeWindow = 0.01, quefrencyWindow = 0.001) {
    const { frames, nq, dq, dt } = cep;
    const count = frames.length;
    const averaged = frames.map(() => new Float64Array(nq));
    const line = new Float64Array(count);
    const smoothLine = new Float64Array(count);
    for (let i = 0; i < nq; i++) {
      for (let f = 0; f < count; f++) line[f] = frames[f][i];
      movingAverage(line, timeWindow / dt / 2, -0.5, count - 0.5, smoothLine);
      for (let f = 0; f < count; f++) averaged[f][i] = smoothLine[f];
    }
    const smoothed = averaged.map((row) => {
      const out = movingAverage(row, quefrencyWindow / dq / 2, 0, nq - 1, new Float64Array(nq));
      for (let i = 0; i < nq; i++) out[i] = Math.max(1e-300, out[i]);
      return out;
    });
    return { ...cep, frames: smoothed };
  }

  /** Retta di tendenza robusta (Theil, variante incompleta). */
  function robustLine(db, dq, from = 0) {
    const n = db.length - from;
    const pairs = Math.floor(n / 2);
    const shift = n % 2 === 1 ? pairs + 1 : pairs;
    const slopes = new Float64Array(pairs);
    for (let i = 0; i < pairs; i++) slopes[i] = (db[from + shift + i] - db[from + i]) / (shift * dq);
    slopes.sort();
    const slope = quantile(slopes, 0.5);
    const rest = new Float64Array(n);
    for (let i = 0; i < n; i++) rest[i] = db[from + i] - slope * (from + i) * dq;
    rest.sort();
    return { slope, intercept: quantile(rest, 0.5) };
  }

  function cepstralPeak(db, dq, floor, ceiling) {
    const from = Math.max(0, Math.ceil(1 / ceiling / dq - 1e-9));
    const to = Math.min(db.length - 1, Math.floor(1 / floor / dq + 1e-9));
    let place = from;
    let value = db[from];
    if (db[to] > value) {
      place = to;
      value = db[to];
    }
    for (let i = Math.max(1, from); i <= Math.min(to, db.length - 2); i++) {
      if (db[i] > db[i - 1] && db[i] >= db[i + 1]) {
        const dy = 0.5 * (db[i + 1] - db[i - 1]);
        const d2y = 2 * db[i] - db[i - 1] - db[i + 1];
        const peak = db[i] + (0.5 * dy * dy) / d2y;
        if (peak > value) {
          value = peak;
          place = i + dy / d2y;
        }
      }
    }
    return { quefrency: place * dq, value };
  }

  function cpps(sound, floor = 60, ceiling = 330) {
    const cep = smoothCepstrogram(cepstrogram(sound));
    const values = [];
    for (const row of cep.frames) {
      const db = new Float64Array(cep.nq);
      for (let i = 0; i < cep.nq; i++) db[i] = 10 * Math.log10(row[i]);
      const line = robustLine(db, cep.dq);
      const peak = cepstralPeak(db, cep.dq, floor, ceiling);
      values.push(peak.value - (line.slope * peak.quefrency + line.intercept));
    }
    return { value: mean(values), values, dt: cep.dt, t1: cep.t1 };
  }

  // ------------------------------------------------- misure specifiche ABI -

  function breathinessSpectrals(sound) {
    if (sound.fs < 11000) return { hfno: NaN, hnrd: NaN, h1h2: NaN };
    const step = 0.1;
    const count = Math.floor((sound.n * sound.dx) / step + 1e-9);
    const hfno = [];
    const hnrd = [];
    const h1h2 = [];
    const hasHighBand = sound.fs / 2 >= 9900;
    for (let w = 0; w < count; w++) {
      const part = extract(sound, w * step, (w + 1) * step, true);
      const spectrum = toSpectrum(part);
      const curve = { nx: spectrum.nx, x1: 0, dx: spectrum.df, z: new Float64Array(spectrum.nx) };
      for (let i = 0; i < spectrum.nx; i++) {
        curve.z[i] = 10 * Math.log10((2 * (spectrum.re[i] ** 2 + spectrum.im[i] ** 2)) / 4e-10 + 1e-300);
      }
      const minimum = extremeInRange(curve, 0, 10000, false).value;
      for (let i = 0; i < curve.nx; i++) curve.z[i] -= minimum;
      if (hasHighBand) hfno.push(ltasMean(curve, 0, 6000) / ltasMean(curve, 6000, 10000));

      const cep = cepstrogram(part);
      if (!cep.frames.length) continue;
      const row = cep.frames[Math.floor(cep.frames.length / 2)];
      const db = new Float64Array(cep.nq);
      for (let i = 0; i < cep.nq; i++) db[i] = 10 * Math.log10(row[i] + 1e-300);
      const line = robustLine(db, cep.dq);
      // Come in Praat: ciò che sta sotto la retta di tendenza vale zero.
      for (let i = 0; i < cep.nq; i++) db[i] = Math.max(0, db[i] - (line.slope * (i ? i * cep.dq : 0.5 * cep.dq) + line.intercept));
      const f0Cepstral = 1 / cepstralPeak(db, cep.dq, 60, 400).quefrency;

      const smooth = spectrumToLtas(spectrum, 6);
      const f0 = extremeInRange(smooth, f0Cepstral - 20, f0Cepstral + 20, true).x;
      const peaks = [];
      const valleys = [];
      const firstHarmonic = Math.ceil(500 / f0);
      for (let h = firstHarmonic; h <= Math.floor(1500 / f0); h++) {
        peaks.push(extremeInRange(curve, h * f0 - 20, h * f0 + 20, true).value);
      }
      for (let h = firstHarmonic; h <= Math.floor(1500 / f0Cepstral) - 1; h++) {
        valleys.push(extremeInRange(curve, h * f0 + 20, (h + 1) * f0 - 20, false).value);
      }
      if (peaks.length && valleys.length) hnrd.push(mean(peaks) - mean(valleys));
      const h1 = extremeInRange(smooth, f0 - 20, f0 + 20, true).value;
      const h2 = extremeInRange(smooth, 2 * f0 - 20, 2 * f0 + 20, true).value;
      h1h2.push(h1 - h2);
    }
    return { hfno: mean(hfno), hnrd: mean(hnrd), h1h2: mean(h1h2) };
  }

  function lpcAutocorrelation(frame, order) {
    const r = new Float64Array(order + 1);
    for (let lag = 0; lag <= order; lag++) {
      let sum = 0;
      for (let i = lag; i < frame.length; i++) sum += frame[i] * frame[i - lag];
      r[lag] = sum;
    }
    const a = new Float64Array(order + 1);
    a[0] = 1;
    let error = r[0];
    if (error === 0) return a;
    for (let m = 1; m <= order; m++) {
      let k = r[m];
      for (let j = 1; j < m; j++) k += a[j] * r[m - j];
      k = -k / error;
      const copy = Float64Array.from(a);
      for (let j = 1; j < m; j++) a[j] = copy[j] + k * copy[m - j];
      a[m] = k;
      error *= 1 - k * k;
      if (error <= 0) break;
    }
    return a;
  }

  /** Glottal-to-Noise Excitation ratio, bande di 1000 Hz da 500 a 4500 Hz. */
  function gne(sound, { fmin = 500, fmax = 4500, bandwidth = 1000, step = 80 } = {}) {
    const input = resample(sound, 10000, 500);
    const average = mean(input.y);
    const y = Float64Array.from(input.y, (v) => v - average);
    const windowDuration = 0.06;
    const layout = shortTermFrames(input, windowDuration, 0.01);
    if (!layout.count) return NaN;
    const windowSamples = Math.round(windowDuration * 10000);
    const window = gaussianWindow(windowSamples);
    const order = 13;
    const filters = [];
    for (let f = 0; f < layout.count; f++) {
      const first = nearIndex(input, layout.t1 + f * 0.01 - windowDuration / 2);
      const frame = new Float64Array(windowSamples);
      let sum = 0;
      for (let i = 0; i < windowSamples; i++) {
        frame[i] = y[first + i] || 0;
        sum += frame[i];
      }
      sum /= windowSamples;
      for (let i = 0; i < windowSamples; i++) frame[i] = (frame[i] - sum) * window[i];
      filters.push(lpcAutocorrelation(frame, order));
    }
    const flat = new Float64Array(input.n);
    for (let i = 0; i < input.n; i++) {
      const f = Math.floor((indexToX(input, i) - layout.t1) / 0.01 + 0.5);
      if (f < 0 || f >= layout.count) continue;
      let value = y[i];
      for (let j = 1; j <= order && i - j >= 0; j++) value += filters[f][j] * y[i - j];
      flat[i] = value;
    }
    const spectrum = toSpectrum(makeSound(flat, 10000));
    const envelopes = [];
    const { size, df, nx } = spectrum;
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let fmid = fmin; fmid <= fmax + 1e-9; fmid += step) {
      re.fill(0);
      im.fill(0);
      // Il segnale analitico della banda dà direttamente l'inviluppo di Hilbert.
      for (let i = 0; i < nx; i++) {
        const f = i * df;
        if (Math.abs(f - fmid) > bandwidth / 2) continue;
        const w = 0.5 + 0.5 * Math.cos((Math.PI * (f - fmid)) / (bandwidth / 2));
        re[i] = spectrum.re[i] * w;
        im[i] = spectrum.im[i] * w;
      }
      fft(re, im, true);
      const envelope = new Float32Array(input.n);
      let sum = 0;
      for (let i = 0; i < input.n; i++) {
        envelope[i] = Math.hypot(re[i], im[i]) * df * 2;
        sum += envelope[i];
      }
      sum /= input.n;
      let energy = 0;
      for (let i = 0; i < input.n; i++) {
        envelope[i] -= sum;
        energy += envelope[i] * envelope[i];
      }
      const norm = energy > 0 ? 1 / Math.sqrt(energy) : 0;
      for (let i = 0; i < input.n; i++) envelope[i] *= norm;
      envelopes.push(envelope);
    }
    let best = 0;
    const minimumDistance = bandwidth / 2 / step;
    const n = input.n;
    for (let a = 1; a < envelopes.length; a++) {
      for (let b = 0; b < a; b++) {
        if (a - b < minimumDistance) continue;
        const x = envelopes[a];
        const z = envelopes[b];
        for (let lag = -3; lag <= 3; lag++) {
          let sum = 0;
          const from = Math.max(0, -lag);
          const to = Math.min(n, n - lag);
          for (let i = from; i < to; i++) sum += x[i] * z[i + lag];
          if (sum > best) best = sum;
        }
      }
    }
    return best;
  }

  // ------------------------------------------- parti sonore del parlato ----

  function besselI0(x) {
    if (x < 3.75) {
      const t = (x / 3.75) ** 2;
      return (
        1 +
        t * (3.5156229 + t * (3.0899424 + t * (1.2067492 + t * (0.2659732 + t * (0.0360768 + t * 0.0045813)))))
      );
    }
    const t = 3.75 / x;
    return (
      (Math.exp(x) / Math.sqrt(x)) *
      (0.39894228 +
        t *
          (0.01328592 +
            t *
              (0.00225319 +
                t *
                  (-0.00157565 +
                    t * (0.00916281 + t * (-0.02057706 + t * (0.02635537 + t * (-0.01647633 + t * 0.00392377))))))))
    );
  }

  function intensity(sound, minimumPitch, dt) {
    const windowDuration = 6.4 / minimumPitch;
    const half = Math.floor((0.5 * windowDuration) / sound.dx);
    const window = new Float64Array(2 * half + 1);
    for (let i = -half; i <= half; i++) {
      const x = (i * sound.dx) / (0.5 * windowDuration);
      const root = 1 - x * x;
      window[i + half] = root <= 0 ? 0 : besselI0((2 * Math.PI * Math.PI + 0.5) * Math.sqrt(root));
    }
    const layout = shortTermFrames(sound, windowDuration, dt);
    const values = new Float64Array(layout.count);
    for (let f = 0; f < layout.count; f++) {
      const mid = nearIndex(sound, layout.t1 + f * dt);
      const from = Math.max(0, mid - half);
      const to = Math.min(sound.n - 1, mid + half);
      let average = 0;
      for (let i = from; i <= to; i++) average += sound.y[i];
      average /= to - from + 1;
      let sum = 0;
      let weight = 0;
      for (let i = from; i <= to; i++) {
        const w = window[i - mid + half];
        const v = sound.y[i] - average;
        sum += v * v * w;
        weight += w;
      }
      const power = sum / weight / 4e-10;
      values[f] = power < 1e-30 ? -300 : 10 * Math.log10(power);
    }
    return { values, dt, t1: layout.t1, n: layout.count };
  }

  function soundingIntervals(sound, options = {}) {
    const { threshold = -25, minSilence = 0.1, minSounding = 0.1, minimumPitch = 50, dt = 0.003 } = options;
    const track = intensity(passHannBand(sound, 80, 8000, 80), minimumPitch, dt);
    if (track.n < 2) return [[0, sound.xmax]];
    let maximum = -Infinity;
    let minimum = Infinity;
    for (const v of track.values) {
      maximum = Math.max(maximum, v);
      minimum = Math.min(minimum, v);
    }
    const limit = maximum - Math.abs(threshold);
    if (minSilence > sound.xmax || limit < minimum) return [[0, sound.xmax]];
    let intervals = [];
    let start = 0;
    let silent = track.values[0] < limit;
    for (let i = 1; i < track.n; i++) {
      const now = track.values[i] < limit;
      if (now !== silent) {
        const t = track.t1 + i * dt;
        intervals.push({ from: start, to: t, silent });
        start = t;
        silent = now;
      }
    }
    intervals.push({ from: start, to: sound.xmax, silent });
    const merge = (list) => {
      const out = [];
      for (const item of list) {
        const last = out[out.length - 1];
        if (last && last.silent === item.silent) last.to = item.to;
        else out.push({ ...item });
      }
      return out;
    };
    const flip = (list, isSilent, shortest) =>
      merge(
        list.map((item) =>
          item.silent === isSilent && item.to - item.from < shortest ? { ...item, silent: !isSilent } : item
        )
      );
    intervals = flip(intervals, false, minSounding);
    intervals = flip(intervals, true, minSilence);
    return intervals.filter((item) => !item.silent).map((item) => [item.from, item.to]);
  }

  function nearestZeroCrossing(sound, position) {
    const { y, n, x1, dx } = sound;
    const crossing = (i) => {
      // zero fra il campione i e il successivo (indici da 0)
      const t1 = x1 + i * dx;
      return y[i] === y[i + 1] ? t1 + 0.5 * dx : t1 + (dx * y[i]) / (y[i] - y[i + 1]);
    };
    const changes = (i) => y[i] >= 0 !== y[i + 1] >= 0;
    const left = lowIndex(sound, position);
    if (left >= 0 && left + 1 < n && changes(left)) return crossing(left);
    if (left > n - 1) return NaN;
    let leftZero = NaN;
    for (let i = left - 1; i >= 0; i--) {
      if (changes(i)) {
        leftZero = crossing(i);
        break;
      }
    }
    if (left + 1 < 0) return NaN;
    let rightZero = NaN;
    for (let i = left + 1; i < n - 1; i++) {
      if (changes(i)) {
        rightZero = crossing(i);
        break;
      }
    }
    if (Number.isNaN(leftZero)) return rightZero;
    if (Number.isNaN(rightZero)) return leftZero;
    return position - leftZero < rightZero - position ? leftZero : rightZero;
  }

  function zeroCrossingRate(part) {
    const startZero = nearestZeroCrossing(part, 0.0025);
    let found = startZero;
    let probe = startZero + part.dx;
    let next = nearestZeroCrossing(part, probe);
    let count = 0;
    let distance = NaN;
    while (found < 0.0275) {
      while (next === found) {
        probe += part.dx;
        next = nearestZeroCrossing(part, probe);
      }
      distance = next - startZero;
      count++;
      found = next;
    }
    return count / distance;
  }

  /** Dal parlato tiene solo i tratti in cui le corde vocali vibrano. */
  function voicedSpeech(speech) {
    const filtered = stopHannBand(speech, 0, 34, 0.1);
    const parts = soundingIntervals(filtered).map(([a, b]) => extract(filtered, a, b));
    if (!parts.length) return null;
    const loud = concatenate(parts);
    const power = (s) => {
      let sum = 0;
      for (let i = 0; i < s.n; i++) sum += s.y[i] * s.y[i];
      return (sum * s.dx) / s.xmax;
    };
    const limit = power(loud) * 0.3;
    const width = 0.03;
    const chunks = [makeSound(new Float64Array(Math.round(0.001 * speech.fs)), speech.fs)];
    let left = 0;
    let right = left + width;
    while (right < loud.xmax - width) {
      const part = extract(loud, left, right);
      if (power(part) > limit) {
        const rate = zeroCrossingRate(part);
        if (rate < 3000) chunks.push(part);
      }
      left += 0.03;
      right = left + 0.03;
    }
    return chunks.length > 1 ? concatenate(chunks) : null;
  }

  // ---------------------------------------------------- indici composti ----

  function avqiFormula(m) {
    return (
      (4.152 - 0.177 * m.cpps - 0.006 * m.hnr - 0.037 * m.shimmerLocal + 0.941 * m.shimmerDb + 0.01 * m.slope + 0.093 * m.tilt) *
      2.8902
    );
  }

  function abiFormula(m) {
    return (
      (5.0447730915 -
        0.172 * m.cpps -
        0.193 * m.jitterLocal -
        1.283 * m.gne -
        0.396 * m.hfno +
        0.01 * m.hnrd +
        0.017 * m.h1h2 +
        1.473 * m.shimmerDb -
        0.088 * m.shimmerLocal -
        68.295 * m.psd) *
      2.9257400394
    );
  }

  function spectralBalance(sound) {
    if (sound.fs < 20000) return { slope: NaN, tilt: NaN };
    const curve = ltas(sound, 1);
    return { slope: ltasSlope(curve), tilt: ltasTilt(curve) };
  }

  /**
   * AVQI e ABI. Le due soglie italiane nascono da due procedure diverse:
   *  - AVQI: script originale 03.01 (usato da Fantini et al.);
   *  - ABI: procedura di VOXplot, che cerca i periodi in un intervallo adattato
   *    alla persona e non filtra la vocale.
   * `voxplot.avqi` serve solo a confrontarsi con chi usa VOXplot.
   */
  function combinedIndices(speech, vowel, onProgress = () => {}) {
    const commonFs = Math.min(speech.fs, vowel.fs);
    const speechSame = resample(speech, commonFs);
    const vowelSame = resample(vowel, commonFs);
    onProgress('parlato');
    const voiced = voicedSpeech(speechSame);
    if (!voiced) return null;
    const lastSeconds = (s) => (s.xmax > 3 ? extract(s, s.xmax - 3, s.xmax) : s);

    const original = concatenate([voiced, lastSeconds(stopHannBand(vowelSame, 0, 34, 0.1))]);
    onProgress('cepstrum');
    const first = { cpps: cpps(original).value };
    onProgress('periodi');
    const track = pitch(original, { method: 'ac', floor: 50, ceiling: 400 });
    Object.assign(first, perturbation(original, pulses(original, track)), spectralBalance(original));
    first.hnr = meanHnr(pitch(original, { method: 'cc', floor: 75, ceiling: 600 }));

    onProgress('spettro');
    const adapted = concatenate([voiced, lastSeconds(vowelSame)]);
    const range = adaptiveRange(adapted, 2.5);
    const adaptedTrack = pitch(adapted, { method: 'cc', floor: range.floor, ceiling: range.ceiling });
    const second = {
      cpps: cpps(adapted).value,
      ...perturbation(adapted, pulses(adapted, adaptedTrack)),
      ...spectralBalance(adapted),
      hnr: meanHnr(adaptedTrack),
    };
    onProgress('soffio');
    Object.assign(second, breathinessSpectrals(adapted), { gne: gne(adapted) });
    return {
      ...first,
      voicedDuration: voiced.xmax,
      vowelDuration: Math.min(3, vowelSame.xmax),
      avqi: avqiFormula(first),
      abi: abiFormula(second),
      voxplot: { ...second, avqi: avqiFormula(second), abi: abiFormula(second) },
    };
  }

  // -------------------------------------------------- analisi vocale /a/ ---

  function vowelMeasures(vowel, { light = false } = {}) {
    const range = adaptiveRange(vowel);
    const track = pitch(vowel, { method: 'cc', floor: range.floor, ceiling: range.ceiling });
    const points = pulses(vowel, track);
    const values = voicedValues(track);
    const averageF0 = mean(values);
    let variance = 0;
    for (const v of values) variance += (v - averageF0) ** 2;
    const limits = values.length ? [Math.min(...values), Math.max(...values)] : [NaN, NaN];
    const breaks = voiceBreaks(points, range.floor, vowel.xmax);
    const result = {
      range,
      f0Mean: averageF0,
      f0Sd: values.length > 1 ? Math.sqrt(variance / (values.length - 1)) : NaN,
      f0Min: limits[0],
      f0Max: limits[1],
      f0Semitones: 12 * Math.log2(limits[1] / limits[0]),
      voicedShare: track.n ? values.length / track.n : 0,
      hnr: meanHnr(track),
      ...perturbation(vowel, points),
      breaks: breaks.breaks,
      breaksDegree: breaks.degree,
      cpps: cpps(vowel).value,
    };
    if (light) return result;
    const wideEnough = vowel.fs >= 20000;
    const curve = wideEnough ? ltas(vowel, 1) : null;
    return {
      ...result,
      gne: gne(vowel),
      slope: wideEnough ? ltasSlope(curve) : NaN,
      tilt: wideEnough ? ltasTilt(curve) : NaN,
      ...breathinessSpectrals(vowel),
    };
  }

  // --------------------------------------------------------- formanti ------

  function burg(frame, order) {
    const n = frame.length;
    const a = new Float64Array(order);
    const f = Float64Array.from(frame);
    const b = Float64Array.from(frame);
    let previous = new Float64Array(order);
    for (let m = 0; m < order; m++) {
      let numerator = 0;
      let denominator = 0;
      for (let i = m + 1; i < n; i++) {
        numerator += f[i] * b[i - 1];
        denominator += f[i] * f[i] + b[i - 1] * b[i - 1];
      }
      const k = denominator > 0 ? (2 * numerator) / denominator : 0;
      a[m] = k;
      for (let i = 0; i < m; i++) a[i] = previous[i] - k * previous[m - 1 - i];
      previous = Float64Array.from(a);
      for (let i = n - 1; i > m; i--) {
        const fi = f[i];
        f[i] = fi - k * b[i - 1];
        b[i] = b[i - 1] - k * fi;
      }
    }
    return a;
  }

  /** Radici del polinomio z^p - a1 z^(p-1) - ... - ap (metodo di Aberth). */
  function lpcRoots(a) {
    const p = a.length;
    const c = [1, ...Array.from(a, (v) => -v)];
    const re = [];
    const im = [];
    for (let i = 0; i < p; i++) {
      const angle = (2 * Math.PI * (i + 0.35)) / p;
      re.push(0.9 * Math.cos(angle));
      im.push(0.9 * Math.sin(angle));
    }
    for (let iteration = 0; iteration < 60; iteration++) {
      let change = 0;
      for (let i = 0; i < p; i++) {
        let pr = 1;
        let pi = 0;
        let dr = 0;
        let di = 0;
        for (let k = 1; k <= p; k++) {
          const ndr = dr * re[i] - di * im[i] + pr;
          const ndi = dr * im[i] + di * re[i] + pi;
          const npr = pr * re[i] - pi * im[i] + c[k];
          const npi = pr * im[i] + pi * re[i];
          dr = ndr;
          di = ndi;
          pr = npr;
          pi = npi;
        }
        const dd = dr * dr + di * di || 1e-30;
        const qr = (pr * dr + pi * di) / dd;
        const qi = (pi * dr - pr * di) / dd;
        let sr = 0;
        let si = 0;
        for (let j = 0; j < p; j++) {
          if (j === i) continue;
          const xr = re[i] - re[j];
          const xi = im[i] - im[j];
          const m = xr * xr + xi * xi || 1e-30;
          sr += xr / m;
          si -= xi / m;
        }
        const br = 1 - (qr * sr - qi * si);
        const bi = -(qr * si + qi * sr);
        const bm = br * br + bi * bi || 1e-30;
        const wr = (qr * br + qi * bi) / bm;
        const wi = (qi * br - qr * bi) / bm;
        re[i] -= wr;
        im[i] -= wi;
        change = Math.max(change, Math.abs(wr) + Math.abs(wi));
      }
      if (change < 1e-10) break;
    }
    return re.map((r, i) => [r, im[i]]);
  }

  function formants(sound, { maxFormant = 5500, count = 5, windowLength = 0.025, dt = 0.01 } = {}) {
    const input = resample(sound, 2 * maxFormant, 50);
    const y = Float64Array.from(input.y);
    const factor = Math.exp(-2 * Math.PI * 50 * input.dx);
    for (let i = y.length - 1; i >= 1; i--) y[i] -= factor * y[i - 1];
    const duration = 2 * windowLength;
    const layout = shortTermFrames(input, duration, dt);
    const windowSamples = Math.floor(duration * input.fs);
    const window = gaussianWindow(windowSamples);
    const tracks = [];
    for (let f = 0; f < layout.count; f++) {
      const t = layout.t1 + f * dt;
      const first = lowIndex(input, t) + 1 - Math.floor(windowSamples / 2);
      const frame = new Float64Array(windowSamples);
      let energy = 0;
      for (let i = 0; i < windowSamples; i++) {
        frame[i] = (y[first + i] || 0) * window[i];
        energy += frame[i] * frame[i];
      }
      if (energy === 0) {
        tracks.push([]);
        continue;
      }
      const found = [];
      for (const [re, im] of lpcRoots(burg(frame, 2 * count))) {
        if (im <= 0) continue;
        const frequency = (Math.atan2(im, re) * input.fs) / (2 * Math.PI);
        const bandwidth = (-Math.log(Math.hypot(re, im)) * input.fs) / Math.PI;
        if (frequency > 50 && frequency < maxFormant - 50) found.push({ frequency, bandwidth });
      }
      tracks.push(found.sort((a, b) => a.frequency - b.frequency));
    }
    return { tracks, dt, t1: layout.t1, n: layout.count };
  }

  function formantSummary(result) {
    const summary = [];
    for (let k = 0; k < 4; k++) {
      const values = result.tracks
        .map((track) => track[k])
        .filter((item) => item && item.bandwidth < 700)
        .map((item) => item.frequency)
        .sort((a, b) => a - b);
      summary.push(values.length > result.n * 0.25 ? quantile(values, 0.5) : NaN);
    }
    return summary;
  }

  // ---------------------------------------------------- spettrogramma ------

  /**
   * Spettrogramma per lo schermo. `windowLength` 0,005 s = banda larga
   * (si vedono le formanti), 0,03-0,05 s = banda stretta (si vedono le armoniche).
   */
  function spectrogram(sound, options = {}) {
    const { windowLength = 0.04, maxFrequency = 5000, columns = 900, rows = 400, emphasis = 50 } = options;
    const target = Math.min(sound.fs, Math.max(2 * maxFrequency * 1.05, 8000));
    const input = target < sound.fs * 0.8 ? resample(sound, target, 12) : sound;
    const y = Float64Array.from(input.y);
    if (emphasis) {
      const factor = Math.exp(-2 * Math.PI * emphasis * input.dx);
      for (let i = y.length - 1; i >= 1; i--) y[i] -= factor * y[i - 1];
    }
    const windowSamples = Math.max(8, Math.round(2 * windowLength * input.fs));
    const window = gaussianWindow(windowSamples);
    const top = Math.min(maxFrequency, input.fs / 2);
    let size = nextPow2(windowSamples);
    while (input.fs / size > top / rows / 1.5 && size < 16384) size *= 2;
    const width = Math.min(columns, Math.max(2, Math.floor(input.n / 8)));
    const data = new Float32Array(width * rows);
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    let maximum = -Infinity;
    for (let c = 0; c < width; c++) {
      const center = ((c + 0.5) / width) * input.n;
      const first = Math.round(center - windowSamples / 2);
      re.fill(0);
      im.fill(0);
      for (let i = 0; i < windowSamples; i++) re[i] = (y[first + i] || 0) * window[i];
      fft(re, im);
      for (let r = 0; r < rows; r++) {
        const bin = (((r + 0.5) / rows) * top * size) / input.fs;
        const low = Math.floor(bin);
        const frac = bin - low;
        const p0 = re[low] * re[low] + im[low] * im[low];
        const p1 = re[low + 1] * re[low + 1] + im[low + 1] * im[low + 1];
        const db = 10 * Math.log10(p0 + frac * (p1 - p0) + 1e-20);
        data[c * rows + r] = db;
        if (db > maximum) maximum = db;
      }
    }
    return { data, width, rows, maxFrequency: maxFrequency, top, maximum, duration: sound.xmax };
  }

  /**
   * Fin dove si distinguono le armoniche: per ogni fascia confronta la forza
   * delle armoniche con le valli che le separano. Misura descrittiva.
   */
  function harmonicReach(sound, track) {
    const bands = [];
    const limit = Math.min(8000, sound.fs / 2 - 200);
    // Con voci gravi le righe sono fitte: serve una finestra più lunga.
    const sortedF0 = voicedValues(track).sort((a, b) => a - b);
    const typicalF0 = quantile(sortedF0, 0.5) || 150;
    const windowSamples = Math.round(Math.min(0.17, Math.max(0.06, 12 / typicalF0)) * sound.fs);
    const size = nextPow2(windowSamples * 2);
    const window = gaussianWindow(windowSamples);
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    const sums = new Map();
    for (let f = 0; f < track.n; f += Math.max(1, Math.round(0.04 / track.dt))) {
      const f0 = track.f0[f];
      if (!f0) continue;
      const first = Math.round((track.t1 + f * track.dt) * sound.fs - windowSamples / 2);
      if (first < 0 || first + windowSamples > sound.n) continue;
      re.fill(0);
      im.fill(0);
      for (let i = 0; i < windowSamples; i++) re[i] = sound.y[first + i] * window[i];
      fft(re, im);
      const level = (frequency) => {
        let best = 0;
        const from = Math.floor(((frequency - 0.18 * f0) * size) / sound.fs);
        const to = Math.ceil(((frequency + 0.18 * f0) * size) / sound.fs);
        for (let i = from; i <= to; i++) best = Math.max(best, re[i] * re[i] + im[i] * im[i]);
        return best;
      };
      for (let h = 1; (h + 0.5) * f0 < limit; h++) {
        const band = Math.floor((h * f0) / 500);
        const peak = 10 * Math.log10(level(h * f0) + 1e-20);
        const valley = 10 * Math.log10(level((h + 0.5) * f0) + 1e-20);
        const item = sums.get(band) || { sum: 0, count: 0 };
        item.sum += peak - valley;
        item.count++;
        sums.set(band, item);
      }
    }
    let reach = 0;
    let open = true;
    for (let band = 0; band * 500 < limit; band++) {
      const item = sums.get(band);
      const contrast = item ? item.sum / item.count : NaN;
      bands.push({ from: band * 500, to: (band + 1) * 500, contrast });
      if (!item) continue;
      if (open && contrast > 5) reach = (band + 1) * 500;
      else open = false;
    }
    return { reach, bands };
  }

  /**
   * Subarmoniche, 0-1: quota di finestre in cui compaiono righe a metà strada
   * fra le armoniche (`between`) oppure in cui le armoniche pari dominano sulle
   * dispari (`doubled`): in quel caso l'F0 letta può essere metà di quella udita.
   */
  function subharmonics(sound, track) {
    const windowSamples = Math.round(0.1 * sound.fs);
    const size = nextPow2(windowSamples * 2);
    const window = gaussianWindow(windowSamples);
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    let between = 0;
    let doubled = 0;
    let total = 0;
    for (let f = 0; f < track.n; f += Math.max(1, Math.round(0.05 / track.dt))) {
      const f0 = track.f0[f];
      if (!f0) continue;
      const first = Math.round((track.t1 + f * track.dt) * sound.fs - windowSamples / 2);
      if (first < 0 || first + windowSamples > sound.n) continue;
      re.fill(0);
      im.fill(0);
      for (let i = 0; i < windowSamples; i++) re[i] = sound.y[first + i] * window[i];
      fft(re, im);
      const at = (frequency) => {
        let best = 0;
        const from = Math.floor(((frequency - 0.1 * f0) * size) / sound.fs);
        const to = Math.ceil(((frequency + 0.1 * f0) * size) / sound.fs);
        for (let i = from; i <= to; i++) best = Math.max(best, re[i] * re[i] + im[i] * im[i]);
        return 10 * Math.log10(best + 1e-20);
      };
      let votes = 0;
      let alternating = 0;
      for (let h = 1; h <= 6; h++) {
        const middle = at((h + 0.5) * f0);
        const sides = 0.5 * (at((h + 0.25) * f0) + at((h + 0.75) * f0));
        if (middle - sides > 9) votes++;
        const even = at(2 * h * f0);
        const odd = 0.5 * (at((2 * h - 1) * f0) + at((2 * h + 1) * f0));
        if (even - odd > 5) alternating++;
      }
      total++;
      if (votes >= 4) between++;
      if (alternating >= 5) doubled++;
    }
    return total ? { between: between / total, doubled: doubled / total } : { between: 0, doubled: 0 };
  }

  // -------------------------------------------- qualità registrazione ------

  function recordingQuality(sound, noiseDb = null, hasPauses = false, segment = null) {
    const { y, n, fs } = sound;
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(y[i]));
    let clipped = 0;
    let run = 1;
    const limit = Math.max(0.985 * peak, 1e-9);
    for (let i = 1; i < n; i++) {
      if (Math.abs(y[i]) >= limit && Math.abs(y[i] - y[i - 1]) < 1e-4 * peak) {
        run++;
        if (run === 3) clipped += 3;
        else if (run > 3) clipped++;
      } else run = 1;
    }
    const size = Math.max(1, Math.round(0.05 * fs));
    const levels = [];
    for (let i = 0; i + size <= n; i += size) levels.push(20 * Math.log10(rms(y, i, i + size) + 1e-9));
    const sorted = [...levels].sort((a, b) => a - b);
    const loudest = sorted[sorted.length - 1];
    const loud = sorted.filter((v) => v > loudest - 15);
    const level = loud.length ? 10 * Math.log10(mean(loud.map((v) => 10 ** (v / 10)))) : -120;
    let noise = noiseDb;
    let noiseSource = noiseDb === null ? null : 'misurato';
    if (noise === null) {
      // Lettura: il rumore si legge nelle pause. Vocale: solo fuori dal tratto analizzato,
      // perché i punti deboli dentro la vocale sono voce, non stanza.
      let pool = sorted;
      if (!hasPauses) {
        const outside = (i) => {
          const t = ((i + 0.5) * size) / fs;
          return t < segment[0] - 0.05 || t > segment[1] + 0.05;
        };
        pool = segment ? levels.filter((_, i) => outside(i)).sort((a, b) => a - b) : [];
      }
      const quiet = pool.slice(0, Math.max(3, Math.floor(pool.length * (hasPauses ? 0.05 : 0.25))));
      if (pool.length >= 6) {
        const candidate = mean(quiet);
        if (candidate < -85) noiseSource = 'vuoto'; // silenzio digitale: nessun microfono è così muto
        else if (hasPauses || level - candidate > 6) {
          noise = candidate;
          noiseSource = 'stimato';
        }
      }
    }
    return {
      fs,
      duration: sound.xmax,
      peakDb: 20 * Math.log10(peak + 1e-9),
      levelDb: level,
      clippedShare: n ? clipped / n : 0,
      noiseDb: noise,
      noiseSource,
      snr: noise === null ? null : level - noise,
    };
  }

  /** Sceglie i 3 secondi centrali della parte sonora di una vocale tenuta. */
  function centralSegment(sound, length = 3) {
    const intervals = soundingIntervals(sound, { threshold: -20, minSilence: 0.25, minSounding: 0.3 });
    let best = [0, sound.xmax];
    let longest = 0;
    for (const [a, b] of intervals) {
      if (b - a > longest) {
        longest = b - a;
        best = [a, b];
      }
    }
    const [from, to] = best;
    if (to - from <= length) return [from, to];
    const middle = 0.5 * (from + to);
    return [middle - length / 2, middle + length / 2];
  }

  return {
    makeSound,
    extract,
    concatenate,
    resample,
    fft,
    nextPow2,
    mean,
    quantile,
    rms,
    pitch,
    pitchAt,
    voicedValues,
    adaptiveRange,
    meanHnr,
    pulses,
    perturbation,
    voiceBreaks,
    ltas,
    ltasMean,
    ltasSlope,
    ltasTilt,
    cpps,
    cepstrogram,
    smoothCepstrogram,
    robustLine,
    cepstralPeak,
    breathinessSpectrals,
    gne,
    intensity,
    soundingIntervals,
    voicedSpeech,
    stopHannBand,
    combinedIndices,
    vowelMeasures,
    formants,
    formantSummary,
    spectrogram,
    harmonicReach,
    subharmonics,
    recordingQuality,
    centralSegment,
    avqiFormula,
    abiFormula,
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DSP;
