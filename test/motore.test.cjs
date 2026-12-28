const { test } = require('node:test');
const assert = require('node:assert/strict');
const DSP = require('../src/dsp.js');
const Synth = require('../src/synth.js');
const Profile = require('../src/profilo.js');

for (const rate of [44100, 48000]) {
  test(`Stima in diretta a ${rate} Hz: toni e silenzio`, () => {
    const window = new Float32Array(rate / 20);
    assert.equal(Profile.livePitch(window, rate), null);
    for (const hz of [85, 110, 180, 220, 320, 400]) {
      const tone = window.map((_, i) => .2 * Math.sin(2 * Math.PI * hz * i / rate));
      assert.ok(Math.abs(Profile.livePitch(tone, rate) - hz) < 1);
    }
  });
}

test('Profilo su un secondo: livello relativo, zeri esclusi e silenzio', () => {
  const samples = new Float32Array(1000);
  samples.fill(.5, 0, 500);
  const sound = { samples, fs: 1000 };
  const points = Profile.frames(sound, { f0: [100, 105, 110, 115, 120, 0, 0, 0, 0, 0], t1: 0, dt: .1 });
  assert.equal(Profile.describe(points, sound, 0, 1).share, .5);
  const part = Profile.describe(points, sound, 0, .5);
  assert.equal(part.median, 110);
  assert.equal(part.low, 102);
  assert.ok(Math.abs(part.db + 6.0206) < .001);
  const rest = Profile.describe(points, sound, .5, 1);
  assert.ok(Number.isNaN(rest.median));
  assert.equal(rest.db, -Infinity);
});

for (const kind of ['tenuta', 'arco', 'scalini', 'domanda']) {
  test(`Guida e F0 DSP: ${kind}`, () => {
    const guide = Profile.guide(kind, 180, 3);
    const sound = DSP.makeSound(guide.samples, guide.fs);
    const track = DSP.pitch(sound, { method: 'ac', dt: .01, floor: 65, ceiling: 520 });
    const data = Profile.frames(guide, track);
    const near = data.filter(p => Math.abs(p.hz - 180 * 2 ** (Profile.contour(kind, p.t / 3) / 12)) < 2);
    assert.ok(near.length > .94 * data.length);
  });
}

test('Vocale e lettura simulata: misure e indici finiti', () => {
  const signal = Synth.vowel({ f0: 205, duration: 3, seed: 86 });
  const sound = DSP.makeSound(signal, 44100);
  const m = DSP.vowelMeasures(sound, { light: false });
  assert.ok(Math.abs(m.f0Mean - 205) < 2);
  for (const key of ['cpps', 'hnr', 'jitterPpq5', 'shimmerLocal']) assert.ok(Number.isFinite(m[key]), key);
  const indices = DSP.combinedIndices(sound, sound, () => {});
  assert.ok(Number.isFinite(indices?.avqi) && Number.isFinite(indices?.abi));
});

const Listening = require('../src/ascolti.js');

test('16 ascolti sintetici distinguibili, CPPS misurabile e nessun audio incorporato', () => {
  const examples = Listening.examples;
  assert.equal(examples.length, 16);
  assert.equal(new Set(examples.map(x => JSON.stringify(x.settings))).size, 16);
  for (const item of examples) {
    assert.deepEqual(Object.keys(item).sort(), ['note', 'settings', 'title']);
    const sound = DSP.makeSound(Synth.vowel(item.settings), 44100);
    const measures = DSP.vowelMeasures(DSP.extract(sound, .1, 2.9), { light: true });
    assert.ok(Number.isFinite(measures.cpps), item.title);
  }
});

test('Raccolta temporanea: solo segnale, endian corretto, record non validi rifiutati', async () => {
  const pcm = Buffer.alloc(16000);
  pcm.writeInt16LE(-32000, 2);
  const row = { audio: pcm.toString('base64'), comment: 'Da ignorare', id: 42 };
  const packet = rows => new File([JSON.stringify(rows)], 'prove.json');
  const [signal] = await Listening.importFile(packet([row]));
  assert.deepEqual(Object.keys(signal).sort(), ['fs', 'samples']);
  assert.equal(signal.fs, 8000);
  assert.equal(signal.samples[1], -32000 / 32768);
  for (const rows of [[], {}, [row, null], [1], [{audio: '???'}], [{...row, fs: 44100}], Array(33).fill(row)]) {
    await assert.rejects(Listening.importFile(packet(rows)));
  }
  await assert.rejects(Listening.importFile(new File([Buffer.alloc(7 * 1024 * 1024)], 'pieno.wav')));
  for (const length of [7999, 64001]) {
    const bad = () => ({ fs: 8000, channels: 1, samples: new Float32Array(length).fill(.5) });
    await assert.rejects(Listening.importFile(new File(['test'], 'esempio.wav'), bad));
  }
});
