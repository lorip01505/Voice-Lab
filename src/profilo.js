/* Analisi descrittiva di finestre: i vuoti non sono frequenze a zero. */
const Profile = (() => {
  function quantile(sorted, q) {
    if (!sorted.length) return NaN;
    const index = q * (sorted.length - 1);
    const left = Math.floor(index);
    return sorted[left] + (sorted[Math.ceil(index)] - sorted[left]) * (index - left);
  }

  function level(samples, start, end) {
    let power = 0;
    for (let i = start; i < end; i++) power += samples[i] ** 2;
    return power > 0 ? 10 * Math.log10(power / (end - start)) : -Infinity;
  }

  function frames({ samples, fs }, track) {
    const half = Math.round(0.015 * fs);
    return Array.from(track.f0, (hz, i) => {
      const t = track.t1 + i * track.dt;
      const at = Math.round(t * fs);
      const db = level(samples, Math.max(0, at - half), Math.min(samples.length, at + half));
      return { t, hz: Number.isFinite(hz) && hz > 0 ? hz : null, db };
    });
  }

  function describe(data, sound, start, end) {
    const segment = data.filter(p => p.t >= start && p.t < end);
    const voiced = segment.filter(p => p.hz > 0).map(p => p.hz).sort((a, b) => a - b);
    const db = level(sound.samples, Math.round(start * sound.fs), Math.round(end * sound.fs));
    const share = segment.length ? voiced.length / segment.length : NaN;
    const value = q => voiced.length >= 5 ? quantile(voiced, q) : NaN;
    return { median: value(.5), low: value(.1), high: value(.9), db, share };
  }

  // Solo anteprima in tempo reale. Il riepilogo viene ricalcolato dal worker DSP.
  function livePitch(buffer, rate) {
    const step = Math.max(1, Math.floor(rate / 10000));
    const size = Math.floor(buffer.length / step);
    const signal = new Float32Array(size);
    let mean = 0;
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < step; j++) signal[i] += buffer[i * step + j] / step;
      mean += signal[i] / size;
    }
    for (let i = 0; i < size; i++) signal[i] -= mean;
    if (level(signal, 0, size) < -58) return null;
    const fs = rate / step;
    const first = Math.ceil(fs / 520);
    const last = Math.min(Math.floor(fs / 65), Math.floor(size / 2) - 1);
    const corr = new Float64Array(last + 2);
    let peak = .58;
    for (let lag = first - 1; lag <= last + 1; lag++) {
      let product = 0;
      let power = 0;
      for (let j = 0; j < size - lag; j++) {
        product += signal[j] * signal[j + lag];
        power += signal[j] ** 2 + signal[j + lag] ** 2;
      }
      corr[lag] = 2 * product / (power || 1);
      if (lag >= first && lag <= last) peak = Math.max(peak, corr[lag]);
    }
    for (let lag = first; lag <= last; lag++) {
      const [a, b, c] = corr.subarray(lag - 1, lag + 2);
      if (b >= Math.max(.58, peak * .91) && a < b && b >= c) {
        return fs / (lag + .5 * (a - c) / (a - 2 * b + c));
      }
    }
    return null;
  }

  function contour(kind, phase) {
    if (kind === 'arco') return 3 * Math.sin(Math.PI * phase) ** 2;
    if (kind === 'scalini') return phase < 1 / 3 ? 0 : phase < 2 / 3 ? 2 : 0;
    if (kind === 'domanda') return 3 * Math.max(0, (phase - .55) / .45);
    return 0;
  }

  function guide(kind, base, duration) {
    const fs = 24000;
    const samples = new Float32Array(fs * duration);
    let angle = 0;
    for (let i = 0; i < samples.length; i++) {
      const semitones = contour(kind, i / samples.length);
      angle += 2 * Math.PI * base * 2 ** (semitones / 12) / fs;
      const fade = Math.min(1, i / 800, (samples.length - i) / 800);
      samples[i] = fade * (.12 * Math.sin(angle) + .025 * Math.sin(2 * angle));
    }
    return { samples, fs };
  }
  return { frames, describe, livePitch, guide, contour };
})();
if (typeof module !== 'undefined') module.exports = Profile;
