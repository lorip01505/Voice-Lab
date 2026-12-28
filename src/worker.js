/* Compiti pesanti, eseguiti fuori dall'interfaccia. Usa DSP e Synth. */

function viewOf(sound, sex) {
  const range = DSP.adaptiveRange(sound);
  const track = DSP.pitch(sound, { method: 'ac', dt: 0.01, floor: range.floor, ceiling: Math.max(range.ceiling, range.floor * 2.2) });
  const maxFormant = Math.min(sound.fs / 2, sex === 'male' ? 5000 : 5500);
  const formants = DSP.formants(sound, { maxFormant, count: maxFormant < 4500 ? 4 : 5 });
  const reach = DSP.harmonicReach(sound, track);
  return {
    track: { f0: Array.from(track.f0), dt: track.dt, t1: track.t1 },
    formants: {
      dt: formants.dt,
      t1: formants.t1,
      tracks: formants.tracks.map((t) => t.slice(0, 4).map((x) => [Math.round(x.frequency), Math.round(x.bandwidth)])),
      medians: DSP.formantSummary(formants),
    },
    reach: reach.reach,
    bands: reach.bands,
    subharmonics: DSP.subharmonics(sound, track),
  };
}

const TASKS = {
  spectrogram({ samples, fs, options }) {
    return DSP.spectrogram(DSP.makeSound(samples, fs), options);
  },
  view({ samples, fs, sex }) {
    return viewOf(DSP.makeSound(samples, fs), sex);
  },
  practice({ samples, fs }) {
    const sound = DSP.makeSound(samples, fs);
    const track = DSP.pitch(sound, { method: 'ac', dt: .01, floor: 65, ceiling: 520 });
    return { f0: Array.from(track.f0), dt: track.dt, t1: track.t1 };
  },
  segment({ samples, fs }) {
    return DSP.centralSegment(DSP.makeSound(samples, fs));
  },
  sounding({ samples, fs }) {
    return DSP.soundingIntervals(DSP.makeSound(samples, fs), { threshold: -25, minSilence: 0.3, minSounding: 0.08 });
  },
  quality({ samples, fs, noiseDb, pauses, segment }) {
    return DSP.recordingQuality(DSP.makeSound(samples, fs), noiseDb ?? null, pauses, segment);
  },
  vowel({ samples, fs, from, to, light, sex }) {
    const sound = DSP.makeSound(samples, fs);
    const part = to ? DSP.extract(sound, from, to) : sound;
    const measures = DSP.vowelMeasures(part, { light });
    return { measures, view: viewOf(part, sex) };
  },
  indices({ speech, speechFs, vowel, vowelFs, from, to }, progress) {
    const part = DSP.extract(DSP.makeSound(vowel, vowelFs), from, to);
    return DSP.combinedIndices(DSP.makeSound(speech, speechFs), part, progress);
  },
  synth({ settings, error, padding = 0, light = true, skipMeasures = false }) {
    const fs = 44100;
    let signal = Synth.vowel({ fs, ...settings });
    if (padding) signal = Synth.addPadding(signal, fs, padding, padding);
    if (error) {
      const { name, ...options } = error;
      if (name === 'clipping') signal = Synth.errors.clipping(signal, options.amount);
      else if (name === 'noise') signal = Synth.errors.noise(signal, fs, options.level);
      else if (name === 'hum') signal = Synth.errors.hum(signal, fs, options.level);
      else if (name === 'reverb') signal = Synth.errors.reverb(signal, fs);
      else if (name === 'suppression') signal = Synth.errors.suppression(signal, fs);
      else if (name === 'phone') signal = Synth.errors.phone(signal, fs);
    }
    const samples = Float32Array.from(signal);
    if (skipMeasures) return { samples, fs };
    const sound = DSP.makeSound(signal, fs);
    const duration = sound.xmax - 2 * padding;
    const part = DSP.extract(sound, padding + 0.1, padding + duration - 0.1);
    return {
      samples,
      fs,
      measures: DSP.vowelMeasures(part, { light }),
      view: viewOf(sound, settings.sex),
      quality: DSP.recordingQuality(sound),
    };
  },
  tone({ kind, frequency = 440, duration = 2 }) {
    const fs = 44100;
    const samples = new Float32Array(Math.round(duration * fs));
    let seed = 12345;
    for (let i = 0; i < samples.length; i++) {
      const edge = Math.min(1, i / 1500, (samples.length - i) / 1500);
      if (kind === 'noise') {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        samples[i] = 0.22 * (seed / 2147483648 - 1) * edge;
      } else {
        samples[i] = 0.4 * Math.sin((2 * Math.PI * frequency * i) / fs) * edge;
      }
    }
    return { samples, fs };
  },
};

self.onmessage = ({ data }) => {
  const { id, task, payload } = data;
  try {
    const result = TASKS[task](payload, (step) => self.postMessage({ id, progress: step }));
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: String(error?.message || error) });
  }
};
