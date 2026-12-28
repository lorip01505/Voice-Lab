/* Unisce i sorgenti in un solo file: node costruisci.cjs  ->  Voice-Lab.html */
const fs = require('fs');
const path = require('path');
const Synth = require('./src/synth.js');

const src = path.join(__dirname, 'src');
const read = (name) => fs.readFileSync(path.join(src, name), 'utf8');
const safe = (text) => text.replace(/<\/(script)/gi, '<\\/$1');

const engine = [read('dsp.js'), read('synth.js'), read('worker.js')].join('\n');
const parts = ['base', 'cassaforte', 'misure', 'spettro', 'registra', 'esame', 'archivio', 'biblioteca', 'studio', 'lezioni', 'traccia', 'esercizi', 'percorsi', 'ateneo', 'report', 'app'];
const licenses = ['LICENSE', 'licenze/OFL-Atkinson-Hyperlegible-Next.txt']
  .map(name => fs.readFileSync(path.join(__dirname, name), 'utf8'))
  .join('\n\n');
const interfaceCode = [`const LICENSE_TEXT = ${JSON.stringify(licenses)};`, read('profilo.js'), read('ascolti.js'), read('voiced.js'), `const SYNTH_DEFAULTS = ${JSON.stringify(Synth.DEFAULTS)};`, ...parts.map((p) => read(`ui/${p}.js`))].join('\n');
const font = fs.readFileSync(path.join(src, 'font', 'atkinson-next-latin.woff2')).toString('base64');
const logo = fs.readFileSync(path.join(src, 'logo', 'logo-256.webp')).toString('base64');
const icon = fs.readFileSync(path.join(src, 'logo', 'icona-64.png')).toString('base64');

const insert = (html, mark, value) => {
  if (!html.includes(mark)) throw new Error(`Manca il segnaposto ${mark}`);
  return html.split(mark).join(value);
};
let html = read('index.html');
html = insert(html, '/*ICONA*/', icon);
html = insert(html, '/*STILI*/', insert(insert(read('styles.css') + '\n' + read('lab.css') + '\n' + read('workbench.css'), '/*CARATTERE*/', font), '/*LOGO*/', logo));
html = insert(html, '/*MOTORE*/', safe(engine));
html = insert(html, '/*INTERFACCIA*/', safe(interfaceCode));

const out = path.join(__dirname, 'dist', 'Voice-Lab.html');
new Function(interfaceCode); // verifica la sintassi
new Function(engine);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1e6).toFixed(2)} MB`);
