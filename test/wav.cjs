/* Lettura e scrittura di WAV PCM a 16 bit per i test. */
const fs = require('fs');

function readWav(path) {
  const buffer = fs.readFileSync(path);
  let offset = 12;
  let format = null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      format = {
        channels: buffer.readUInt16LE(offset + 10),
        rate: buffer.readUInt32LE(offset + 12),
        bits: buffer.readUInt16LE(offset + 22),
      };
    }
    if (id === 'data') {
      const count = Math.floor(Math.min(size, buffer.length - offset - 8) / 2 / format.channels);
      const samples = new Float64Array(count);
      for (let i = 0; i < count; i++) {
        samples[i] = buffer.readInt16LE(offset + 8 + 2 * i * format.channels) / 32768;
      }
      return { samples, rate: format.rate };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error('WAV senza dati: ' + path);
}

function writeWav(path, samples, rate) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(0.99997, samples[i]));
    buffer.writeInt16LE(Math.round(value * 32768), 44 + 2 * i);
  }
  fs.writeFileSync(path, buffer);
}

module.exports = { readWav, writeWav };
