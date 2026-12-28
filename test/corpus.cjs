const fs = require('node:fs');
const Synth = require('../src/synth.js');
const DSP = require('../src/dsp.js');
const { writeWav, readWav } = require('./wav.cjs');
const out = 'build/praat';
fs.mkdirSync(out, { recursive: true });
const examples = {
  grave: { f0: 117, sex: 'male' },
  media: { f0: 180 },
  acuta: { f0: 244 },
  instabile: { f0: 138, sex: 'male', jitter: 1.4, shimmer: 6 },
  modulata: { f0: 196, tremorDepth: 4.5, tremorRate: 5 },
  soffiata: { f0: 216, breath: 40, press: 22 },
};
function pcm(name, input) {
  const file = `${out}/${name}.wav`;
  writeWav(file, input, 44100);
  const { samples, rate } = readWav(file);
  return DSP.makeSound(samples, rate);
}
const phrase = Array.from('aeiouaei').flatMap((vowel, i) => Array.from(Synth.addPadding(
  Synth.vowel({ vowel, duration: .42, seed: 31 + i, f0: 160 + i * 4 }), 44100, .02, .05)));
const speech = pcm('sequenza', phrase);
const data = {};
for (const [id, settings] of Object.entries(examples)) {
  const vowel = pcm(id, Synth.vowel({ ...settings, duration: 3, seed: 47 }));
  const { f0Mean, hnr, jitterPpq5, shimmerLocal, cpps } = DSP.vowelMeasures(vowel, { light: true });
  data[id] = { f0Mean, hnr, jitterPpq5, shimmerLocal, cpps };
  if (['grave', 'media', 'soffiata'].includes(id)) data[id].avqi = DSP.combinedIndices(speech, vowel).avqi;
}
fs.writeFileSync(`${out}/misure.json`, JSON.stringify(data));
