/* Percorso completo: dati sintetici in un profilo di prova temporaneo. */
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const Synth = require('../src/synth.js');
const { writeWav } = require('./wav.cjs');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  const dir = path.resolve('build', 'browser');
  fs.mkdirSync(dir, { recursive: true });
  const output = fs.mkdtempSync(path.join(dir, 'run-'));
  const sample = path.join(output, 'sintetica.wav');
  const vowel = Synth.vowel({ duration: 5, f0: 180, tremorDepth: 1.6, seed: 91 });
  writeWav(sample, vowel, 44100);
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || (process.platform === 'win32'
      ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome'),
    defaultViewport: { width: 1360, height: 920 },
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
      '--use-file-for-fake-audio-capture=' + sample, '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', r => {
    if (/^https?:/.test(r.url())) errors.push('Rete: ' + r.url());
  });
  page.on('dialog', dialog => dialog.accept());
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  page.setDefaultTimeout(15000);
  const url = pathToFileURL(path.resolve('dist/Voice-Lab.html')).href;
  const show = async (section, selector) => {
    await page.goto(url + '#' + section);
    await page.waitForSelector(selector, { visible: true });
    await wait(200);
  };
  const click = async (title, index = 0) => {
    const ok = await page.evaluate((title, index) => {
      const b = Array.from(document.querySelectorAll('button')).filter(el =>
        el.offsetWidth && el.textContent.trim() === title && !el.disabled)[index];
      b?.click();
      return !!b;
    }, title, index);
    assert.ok(ok, `Azione assente: ${title}`);
  };
  const choose = async (button, file) => {
    const [picker] = await Promise.all([page.waitForFileChooser(), click(button)]);
    await picker.accept([file]);
  };
  const expectFit = async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `Pagina troppo larga di ${overflow}px: ${page.url()}`);
  };
  const shot = async (name, selector) => {
    if (!process.argv.includes('--screens')) return;
    fs.mkdirSync('docs', { recursive: true });
    const opts = { path: path.resolve(`docs/${name}.png`) };
    if (selector) await (await page.$(selector)).screenshot(opts);
    else await page.screenshot(opts);
  };
  const downloaded = async suffix => {
    for (let i = 0; i < 50; i++) {
      const found = fs.readdirSync(output).find(f => f.endsWith(suffix));
      if (found) return path.join(output, found);
      await wait(100);
    }
    throw new Error('Download assente: ' + suffix);
  };
  try {
    await show('', '.sv-guide:not([hidden])');
    await shot('inizio');
    await show('esercizi/arco', '.session');
    await click('Simula una prova');
    await page.waitForSelector('.take .metrics');
    await wait(250);
    await shot('esercizi');
    await page.click('.exercise-main .check input');
    await click('Inizia prova');
    await page.waitForFunction(() => document.querySelectorAll('.take').length === 2);
    assert.match(await page.$eval('.take', el => el.innerText), /180 Hz/);
    await click('Cancella prove');
    assert.equal(await page.$('.take'), null);
    await click('Inizia prova');
    await wait(400);
    await click('Interrompi');
    assert.match(await page.$eval('.practice-state', el => el.innerText), /interrotta/);
    console.log('Guida, simulazione, microfono sintetico, confronto e stop: OK');
    await show('esercizi/diario', '.stat-row');
    assert.equal((await page.$$('.stat-row')).length, 1);
    await show('esercizi/percorsi', '.step-row');
    await click('Salva modello');
    await page.mouse.move(5, 5);
    await wait(4500);
    await shot('percorsi');
    await click('Inizia percorso');
    await page.waitForSelector('.practice .plan-banner');
    await click('Simula una prova');
    await page.waitForSelector('.take');
    await click('Tappa successiva');
    await page.waitForFunction(() => document.querySelector('.practice .plan-banner')?.textContent.includes('2 di 2'));
    await click('Simula una prova');
    await page.waitForSelector('.take');
    await click('Vai ai progressi');
    await page.waitForSelector('.stat-row');
    assert.equal((await page.$$('.stat-row')).length, 1);
    await show('studio/universita', '.seminars');
    await shot('universita');
    await page.click('.seminar');
    await page.waitForSelector('.case-answer');
    await click('Tutti i casi');
    await click('Avvia simulazione');
    for (let i = 0; i < 10; i++) {
      await page.click('.choice');
      if (i < 9) await click('Avanti');
    }
    await click('Consegna prova');
    assert.equal((await page.$$('.correction')).length, 10);
    console.log('Percorso, storico solo microfono, 10 domande con correzione: OK');
    await show('studio/lezioni/jitter-shimmer', '.lesson');
    await page.waitForSelector('.lab-numbers dd');
    await show('studio/casi/6', '.case-answer');
    await page.waitForSelector('.sv-busy[hidden]');
    assert.equal((await page.$$('.listen-picker button')).length, 16);
    assert.equal(await page.$('#voci'), null);
    await click('Scopri il fenomeno');
    await page.waitForSelector('.case-reveal');
    assert.equal(await page.$eval('.case-reveal h2', el => el.innerText), 'Pausa');
    await click('Ascolto successivo');
    await page.waitForSelector('.case-answer');
    await page.waitForSelector('.sv-busy[hidden]');
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(350);
    await shot('ascolti');
    const preferences = () => page.evaluate(() => JSON.stringify(localStorage));
    const beforeImport = await preferences();
    await choose('Importa da questo dispositivo', sample);
    await page.waitForFunction(() => document.querySelectorAll('.listen-picker button').length === 1);
    await page.waitForSelector('.case-answer');
    await click('Mostra le misure');
    assert.match(await page.$eval('.case', el => el.innerText), /180 Hz/);
    await click('Chiudi raccolta');
    await page.click('[data-shelf=synth]');
    await page.waitForSelector('.case-answer');
    const temp = path.join(output, 'studio.json');
    fs.writeFileSync(temp, '[]');
    await choose('Importa da questo dispositivo', temp);
    await page.waitForFunction(() => document.querySelector('.listen-status')?.innerText.includes('non riuscita'));
    assert.equal((await page.$$('.listen-picker button')).length, 16);
    const pcm = Buffer.alloc(32000);
    for (let i = 0; i < 16000; i++) pcm.writeInt16LE(Math.round(12000 * Math.sin(2 * Math.PI * 200 * i / 8000)), i * 2);
    const clip = { audio: pcm.toString('base64'), comment: 'dato escluso dal test' };
    fs.writeFileSync(temp, JSON.stringify([clip, clip]));
    await choose('Importa da questo dispositivo', temp);
    await page.waitForFunction(() => document.querySelectorAll('.listen-picker button').length === 2);
    await page.waitForSelector('.case-answer');
    await click('Mostra le misure');
    assert.doesNotMatch(await page.$eval('main', el => el.innerText), /dato escluso|studio.json/);
    assert.equal(await preferences(), beforeImport);
    fs.unlinkSync(temp);
    await page.type('[aria-label="Nome raccolta"]', 'Esempi del corso');
    await page.type('[aria-label="Appunti di ascolto"]', 'Osservare le armoniche');
    await click('Sposta dopo');
    await page.waitForSelector('.case-answer');
    assert.equal(await page.$eval('.listen-picker [aria-pressed=true]', node => node.textContent), '02');
    const testPass = require('node:crypto').randomUUID();
    const enterBookPassword = async value => {
      await page.waitForSelector('.vault-dialog[open]');
      for (const el of await page.$$('.vault-dialog input')) await el.type(value);
      await page.click('.vault-dialog button[type=submit]');
    };
    await click('Salva copia cifrata');
    await enterBookPassword(testPass);
    const book = await downloaded('.vlab');
    assert.doesNotMatch(fs.readFileSync(book, 'utf8'), /Osservare le armoniche|Esempi del corso/);
    await click('Ho verificato il file');
    assert.equal(await page.$eval('body', node => node.dataset.pending), 'no');
    await click('Chiudi raccolta');
    await choose('Apri raccolta', book);
    await enterBookPassword('password di test errata');
    await page.waitForFunction(() => document.querySelector('.listen-status')?.textContent.includes('Verifica password'));
    await choose('Apri raccolta', book);
    await enterBookPassword(testPass);
    await page.waitForSelector('.case-answer');
    await click('02');
    await page.waitForSelector('.case-answer');
    assert.equal(await page.$eval('.book-edit textarea', el => el.value), 'Osservare le armoniche');
    await page.setViewport({ width: 375, height: 820 });
    await expectFit();
    await click('Rimuovi campione');
    assert.equal((await page.$$('.listen-picker button')).length, 1);
    await click('Chiudi raccolta');
    await page.click('[data-shelf=real]');
    await expectFit();
    await page.setViewport({ width: 1360, height: 920 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await wait(450);
    assert.equal(await page.$eval('.voice-instructions a', a => a.href), 'https://physionet.org/content/voiced/1.0.0/');
    await shot('biblioteca');
    const synth32 = Buffer.alloc(64000);
    let sum = 0;
    for (let i = 0; i < 16000; i++) {
      const value = pcm.readInt16LE(i * 2) + 3;
      synth32.writeInt32LE(value, i * 4);
      sum += value;
    }
    const parts = ['voice999.hea', 'voice999.dat', 'voice999-info.txt'].map(name => path.join(output, name));
    fs.writeFileSync(parts[0], `voice999 1 8000 16000\nvoice999.dat 32 32768(3)/NU 0 0 3 ${sum & 65535} 0 voice`);
    fs.writeFileSync(parts[1], synth32);
    fs.writeFileSync(parts[2], 'Diagnosis: DEMO\nAge: 123');
    const [chooseParts] = await Promise.all([page.waitForFileChooser(), click('Importa ZIP o coppie')]);
    await chooseParts.accept(parts);
    await page.waitForSelector('.case-answer');
    assert.doesNotMatch(await page.$eval('main', el => el.innerText), /DEMO|Age: 123/);
    await click('Mostra etichetta e misure');
    assert.match(await page.$eval('.case', el => el.innerText), /DEMO/);
    assert.match(await page.$eval('.case', el => el.innerText), /200 Hz/);
    const [incomplete] = await Promise.all([page.waitForFileChooser(), click('Importa ZIP o coppie')]);
    await incomplete.accept(parts.slice(0, 1));
    await page.waitForFunction(() => document.querySelector('.listen-status')?.textContent.includes('Coppia incompleta'));
    assert.equal(await page.$eval('[aria-label="Registrazione VOICED"]', n => n.options.length), 1);
    assert.doesNotMatch(await page.$eval('main', el => el.innerText), /Age: 123/);
    await click('Aggiungi alla mia raccolta');
    await page.waitForSelector('.book-source');
    assert.match(await page.$eval('.book-source', n => n.textContent), /voice999/);
    assert.doesNotMatch(await page.$eval('.case', n => n.textContent), /DEMO|Age: 123/);
    await click('Chiudi raccolta');
    await page.click('[data-shelf=real]');
    await click('Rimuovi dal programma');
    assert.equal(await page.$('.case-answer'), null);
    console.log('Biblioteca: raccolta, riordino, cifratura, ripristino, importazione WFDB simulata e ascolto alla cieca: OK');
    await show('studio/allenamento', '.levels');
    await show('studio/casi', '.case-answer');
    assert.equal((await page.$$('.listen-picker button')).length, 16);
    await show('studio/allenamento', '.levels');
    await page.evaluate(() => {
      const random = Math.random;
      let first = true;
      Math.random = () => {
        if (!first) return random();
        first = false;
        return .55;
      };
      document.querySelectorAll('.level')[1].click();
      Math.random = random;
    });
    await page.waitForSelector('.quiz .option');
    assert.match(await page.$eval('.quiz h1', el => el.innerText), /CPPS/);
    await page.waitForFunction(() => document.querySelectorAll('.quiz .sv-busy[hidden]').length === 2);
    await page.click('.quiz .option');
    assert.equal((await page.$$('.quiz .right')).length, 1);
    assert.match(await page.$eval('.explanation', el => el.innerText), /voce A .*dB, voce B .*dB/);
    console.log('Ascolti, importazione WAV e JSON, rimozione e quiz CPPS: OK');
    await show('studio/universita', '.seminars');
    await click('Avvia simulazione');
    await page.evaluate(() => {
      window.realClock = Date.now;
      Date.now = () => window.realClock() + 700000;
    });
    await page.waitForSelector('.correction');
    await page.evaluate(() => { Date.now = window.realClock; });
    assert.match(await page.$eval('main h1', el => el.textContent), /Tempo scaduto/);
    await show('esame', '.task-body');
    await page.type('input[list="codici"]', 'DEMO');
    assert.equal(await page.$eval('.check input', el => el.checked), false);
    await choose('Carica un file audio', sample);
    await page.waitForSelector('.issues');
    const simulatedSpeech = path.join(output, 'sequenza.wav');
    const vowels = Array.from('aeiouaei').flatMap((vowel, i) => Array.from(Synth.addPadding(
      Synth.vowel({ vowel, duration: .46, seed: 30 + i, f0: 180 + i * 5 }), 44100, .06, .12)));
    writeWav(simulatedSpeech, vowels, 44100);
    await choose('Carica un file audio', simulatedSpeech);
    await page.waitForFunction(() => document.querySelectorAll('.issues').length === 2);
    await click('Analizza la voce');
    await page.waitForSelector('.inspector .trace', { timeout: 60000 });
    assert.equal(await page.$eval('body', el => el.dataset.pending), 'yes');
    assert.match(await page.$eval('.inspector', el => el.innerText), /180 Hz/);
    await click('Lettura');
    assert.match(await page.$eval('.inspector', el => el.innerText), /lettura/);
    await click('Vocale');
    await page.$eval('.range-pair input', el => {
      el.value = .55;
      el.dispatchEvent(new Event('input'));
    });
    assert.match(await page.$eval('.inspector', el => el.innerText), /0,55/);
    await click('Esporta traccia CSV');
    const trace = fs.readFileSync(await downloaded('.csv'), 'utf8').split('\n');
    assert.ok(trace.length > 210 && trace.length < 255);
    await page.type('.marker-input input', 'Verificare la modulazione');
    await click('Annota tratto');
    await click('Ingrandisci selezione');
    await page.waitForSelector('.sv-busy[hidden]');
    assert.match(await page.$eval('.zoom-strip', el => el.textContent), /0,55/);
    await page.click('[aria-label="Ingrandisci"]');
    await page.waitForSelector('.sv-busy[hidden]');
    await wait(400);
    await shot('traccia', '.inspector');
    await click('Report PDF');
    await page.type('.report-config input[type=text]', 'Laboratorio di fonetica');
    await choose('Carica logo', path.resolve('src/logo/icona-64.png'));
    await page.waitForSelector('.report-letter img');
    await page.click('.report-config input[type=checkbox]');
    await page.evaluate(() => {
      for (const n of document.querySelectorAll('.report-config input[type=checkbox]')) {
        if (!n.checked) n.click();
      }
    });
    await page.waitForSelector('.report-sheet table');
    assert.equal(await page.$$eval('.report-sheet thead th', items => items.length), 4);
    assert.match(await page.$eval('.report-sheet', el => el.innerText), /Non validato per uso clinico/);
    await shot('report');
    await page.evaluate(() => {
      window.print = () => {
        window.printed = document.querySelector('#printed').cloneNode(true);
      };
    });
    await click('Stampa o salva PDF');
    await page.waitForFunction(() => !!window.printed);
    await page.evaluate(() => {
      document.body.append(window.printed);
      document.body.classList.add('printing');
    });
    assert.match(await page.$eval('#printed', el => el.textContent), /Verificare la modulazione/);
    await page.pdf({ path: path.resolve('build/prova-stampa.pdf'), format: 'A4', printBackground: true });
    await page.evaluate(() => {
      window.printed.remove();
      document.body.classList.remove('printing');
    });
    console.log('Annotazione, zoom, anteprima e stampa PDF: OK');
    await click('Salva in archivio');
    await page.waitForSelector('.unsaved[hidden]');
    assert.equal(await page.$eval('body', el => el.dataset.pending), 'no');
    await show('archivio', '.exam-open');
    await click('Copia di sicurezza');
    const backup = await downloaded('.json');
    const data = JSON.parse(fs.readFileSync(backup, 'utf8'));
    assert.equal(data.esami.length, 1);
    assert.ok(Number.isFinite(data.esami[0].indices.avqi));
    await page.click('button[aria-label^="Elimina"]');
    await page.waitForSelector('.empty');
    await choose('Ripristina copia', backup);
    await page.waitForSelector('.exam-open');
    await page.click('.exam-open');
    await page.waitForSelector('.inspector');
    await click('Nuovo esame');
    await page.waitForSelector('.task-body');
    assert.equal(await page.$eval('.check input', el => el.checked), false);
    console.log('Analisi, traccia e selezione CSV, salvataggio e ripristino: OK');
    await click('Registra');
    await page.waitForSelector('.recording');
    await wait(2600);
    assert.ok(await page.$eval('.live-fft', canvas => {
      const data = canvas.getContext('2d').getImageData(0, 0, 500, 150).data;
      return data.some((v, i) => i % 4 === 1 && v > 80);
    }));
    await shot('diretta', '.task');
    await wait(950);
    assert.equal(await page.$eval('.task .btn-record', el => el.disabled), true);
    await click('Ferma');
    await page.waitForSelector('.issues');
    await click('Analizza la voce');
    await page.waitForSelector('.inspector .trace', { timeout: 45000 });
    assert.match(await page.$eval('.inspector', el => el.innerText), /180 Hz/);
    await click('Nuovo esame');
    const silence = path.join(output, 'silenzio.wav');
    writeWav(silence, new Float32Array(44100 * 4), 44100);
    await choose('Carica un file audio', silence);
    await page.waitForSelector('.issues');
    await click('Analizza la voce');
    await page.waitForSelector('.verdict-sospeso', { timeout: 45000 });
    assert.equal(await page.$('.profile'), null);
    await click('Nuovo esame');
    console.log('Acquisizione simulata e silenzio senza giudizio: OK');
    await page.setViewport({ width: 375, height: 820 });
    for (const [section, selector] of [['', '.intro'], ['esercizi', '.session'], ['studio', '.lesson'], ['studio/casi', '.case-answer'],
        ['esame', '.task'], ['archivio', '.exam-open']]) {
      await show(section, selector);
      await expectFit();
    }
    await page.click('.exam-open');
    await page.waitForSelector('.inspector');
    await wait(280);
    await expectFit();
    assert.match(await page.$eval('.marker-row', el => el.textContent), /modulazione/);
    for (const [path, selector] of [['esercizi/percorsi', '.step-row'], ['esercizi/diario', '.stat-row'], ['studio/universita', '.seminars']]) {
      await show(path, selector);
      await expectFit();
    }
    await page.setViewport({ width: 1360, height: 920 });
    await show('archivio', '.exam-open');
    const pass = require('node:crypto').randomUUID();
    const password = async (secret, twice) => {
      await page.waitForSelector('.vault-dialog[open]');
      const inputs = await page.$$('.vault-dialog input');
      assert.equal(inputs.length, twice ? 2 : 1);
      for (const input of inputs) await input.type(secret);
      await page.click('.vault-dialog button[type=submit]');
      await page.waitForSelector('.vault-dialog', { hidden: true });
      await wait(450);
    };
    await click('Proteggi archivio');
    await password(pass, true);
    await page.waitForFunction(() => document.querySelector('.vault-panel')?.innerText.includes('sbloccato'));
    const raw = await page.evaluate(() => new Promise(resolve => {
      const r = indexedDB.open('vocechiara');
      r.onsuccess = () => {
        const tx = r.result.transaction('esami');
        const read = tx.objectStore('esami').getAll();
        read.onsuccess = () => resolve(read.result.map(row => Object.keys(row).sort()));
        tx.oncomplete = () => r.result.close();
      };
    }));
    assert.deepEqual(raw, [['id', 'iv', 'sealed']]);
    await click('Copia di sicurezza');
    await password(pass, true);
    const encrypted = await downloaded('protetta_' + new Date().toISOString().slice(0,10) + '.json');
    assert.equal(JSON.parse(fs.readFileSync(encrypted, 'utf8')).formato, 'voice-lab-aes');
    await click('Blocca ora');
    await page.waitForSelector('.gate');
    await click('Apri con password');
    await password('tentativo non corretto', false);
    assert.equal(await page.$('.exam-open'), null);
    await click('Apri con password');
    await password(pass, false);
    await page.waitForSelector('.exam-open');
    await page.click('button[aria-label^="Elimina"]');
    await page.waitForSelector('.empty');
    await choose('Ripristina copia', encrypted);
    await password(pass, false);
    await page.waitForSelector('.exam-open');
    await page.click('.exam-open');
    await page.waitForSelector('.marker-row');
    await page.type('textarea[aria-label="Note"]', 'abc');
    await page.waitForFunction(() => document.body.dataset.pending === 'no');
    await show('archivio', '.exam-open');
    await click('Cambia password');
    await password(pass, false);
    const nextPass = require('node:crypto').randomUUID();
    await password(nextPass, true);
    await page.waitForFunction(() => document.body.dataset.pending === 'no');
    await page.reload();
    await page.waitForSelector('.gate');
    await click('Apri con password');
    await password(nextPass, false);
    await page.waitForSelector('.exam-open');
    await page.click('.exam-open');
    await page.waitForSelector('.inspector');
    assert.equal(await page.$eval('textarea', el => el.value), 'abc');
    console.log('Migrazione, blocco, accesso, copia cifrata e ripristino: OK');
    assert.deepEqual(errors, []);
    console.log('Sezioni mobili, nessuna rete HTTP e nessun errore: OK');
  } catch (error) {
    console.error(errors, await page.$eval('main', el => el.innerText.slice(0, 750)));
    throw error;
  } finally {
    await browser.close();
    fs.rmSync(output, { recursive: true, force: true });
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
