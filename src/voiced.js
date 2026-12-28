/* Lettore locale limitato a VOICED 1.0.0. Nessuna estrazione su disco o rete. */
const VoicedReader = (() => {
  const decoder = new TextDecoder('windows-1252');
  const matchFile = /^(voice\d{3})(\.hea|\.dat|-info\.txt)$/i;
  const caps = { '.hea': 4096, '.dat': 256000, '-info.txt': 8192 };
  function check(ok, message = 'Formato VOICED non riconosciuto. Usa lo ZIP originale di PhysioNet.') {
    if (!ok) throw new Error(message);
  }
  function unpack(record, header, bytes, info = '') {
    const fields = header.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
    const [id, channels, rate, count] = fields[0]?.split(/\s+/) || [];
    const [file, format, calibration, , , first, checksum] = fields[1]?.split(/\s+/) || [];
    check(id === record && file === record + '.dat' && channels === '1' && rate === '8000' && format === '32');
    const length = Number(count);
    check(Number.isInteger(length) && length >= 8000 && length <= 64000 && bytes.length === length * 4);
    const gain = /^(\d+(?:\.\d+)?)\((-?\d+)\)\/NU$/.exec(calibration);
    check(gain && Number.isFinite(+gain[1]) && +gain[1] > 0 && Number.isSafeInteger(+gain[2]));
    const signal = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const samples = new Float32Array(length);
    let sum = 0;
    check(signal.getInt32(0, true) === Number(first));
    for (let i = 0; i < length; i++) {
      const digital = signal.getInt32(4 * i, true);
      sum += digital;
      samples[i] = (digital - Number(gain[2])) / Number(gain[1]);
      check(Math.abs(samples[i]) <= 1);
    }
    check(Number.isInteger(+checksum) && (sum & 65535) === (+checksum & 65535), 'Controllo dei campioni fallito. Scarica di nuovo i file.');
    // Nessun dato personale aggiuntivo: la sola etichetta è rivelata su richiesta.
    const category = /^Diagnosis:[ \t]*([^\r\n]{1,100})/im.exec(info)?.[1].trim() || '';
    return { samples, fs: 8000, record, category };
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let j = 0; j < 8; j++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });
  function crc32(bytes) {
    let n = 0xffffffff;
    for (const b of bytes) n = crcTable[(n ^ b) & 255] ^ (n >>> 8);
    return (n ^ 0xffffffff) >>> 0;
  }

  // Il pacchetto originale è ZIP32, metodo STORE. Si leggono solo le voci previste.
  async function directory(zip, add) {
    check(zip.size >= 22 && zip.size <= 140 * 1024 * 1024, 'ZIP non valido o superiore a 140 MiB.');
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const u16 = pos => view.getUint16(pos, true);
    const u32 = pos => view.getUint32(pos, true);
    const end = bytes.length - 22;
    check(u32(end) === 0x06054b50 && !u16(end + 20) && !u32(end + 4));
    const count = u16(end + 10);
    const start = u32(end + 16);
    check(count <= 1200 && count === u16(end + 8) && start + u32(end + 12) === end);
    let offset = start;
    for (let i = 0; i < count; i++) {
      check(offset + 46 <= end && u32(offset) === 0x02014b50);
      const n = u16(offset + 28);
      const next = offset + 46 + n + u16(offset + 30) + u16(offset + 32);
      check(n <= 512 && next <= end);
      const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + n));
      const leaf = name.split('/').pop();
      if (matchFile.test(leaf)) {
        const local = u32(offset + 42);
        const size = u32(offset + 24);
        check(size <= caps[matchFile.exec(leaf)[2].toLowerCase()]);
        check(u16(offset + 10) === 0 && !(u16(offset + 8) & 1) && size === u32(offset + 20),
          'ZIP ricompresso. Usa lo ZIP di PhysioNet senza modificarlo oppure seleziona le coppie HEA e DAT estratte.');
        check(local + 30 <= start && u32(local) === 0x04034b50 && !u16(local + 8) && u16(local + 26) === n);
        check(decoder.decode(bytes.subarray(local + 30, local + 30 + n)) === name);
        const pos = local + 30 + n + u16(local + 28);
        check(pos + size <= start);
        const part = bytes.subarray(pos, pos + size);
        check(crc32(part) === u32(offset + 16), 'ZIP danneggiato. Scaricalo nuovamente.');
        add(leaf, part);
      }
      offset = next;
    }
    check(offset === end);
  }

  async function read(files, progress = () => {}) {
    const groups = new Map();
    function add(name, bytes) {
      const [, id, ext] = matchFile.exec(name.toLowerCase());
      const entry = groups.get(id) || {};
      check(!entry[ext], 'Due file per lo stesso campione. Seleziona una sola copia.');
      entry[ext] = bytes;
      groups.set(id, entry);
      check(groups.size <= 208);
    }
    if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
      await directory(files[0], add);
    } else {
      check(files.length <= 850 && !files.some(f => /\.zip$/i.test(f.name)), 'Seleziona lo ZIP da solo o le coppie di file già estratte.');
      for (const file of files) {
        const match = matchFile.exec(file.name.toLowerCase());
        if (!match) continue;
        check(file.size <= caps[match[2]]);
        add(file.name, new Uint8Array(await file.arrayBuffer()));
      }
    }
    check(groups.size, 'Seleziona lo ZIP ufficiale o i file HEA e DAT con lo stesso nome.');
    const result = [];
    for (const id of [...groups.keys()].sort()) {
      const entry = groups.get(id);
      check(entry['.hea'] && entry['.dat'], `Coppia incompleta: servono ${id}.hea e ${id}.dat insieme.`);
      result.push(unpack(id, decoder.decode(entry['.hea']), entry['.dat'], decoder.decode(entry['-info.txt'])));
      if (result.length % 16 === 0) {
        progress(result.length, groups.size);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    return result;
  }
  return { read };
})();
if (typeof module !== 'undefined') module.exports = VoicedReader;
