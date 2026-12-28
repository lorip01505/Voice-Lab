/* Controllo preventivo, non sostituisce una revisione di file, cronologia e allegati. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const images = ['.png', '.webp', '.ico', '.woff2'];
const code = ['.js', '.cjs', '.py', '.css', '.html', '.cs', '.ps1', '.manifest', '.md', '.txt', '.yml'];
const plain = ['.gitignore', '.gitattributes', 'LICENSE', 'package.json', 'package-lock.json'];
const forbidden = /data:audio\/|"audio"\s*:\s*"[a-z0-9+/]{256}|"record"\s*:\s*"voice\d+"|id=["']voci["']/i;
const blob = /[A-Za-z0-9+/]{4096}/;
assert(tracked.includes('src/ascolti.js'), 'Controllo disponibile dalla radice della repo Git');
for (const file of tracked) {
  const ext = path.extname(file);
  assert(!/(^|\/)voice\d{3}(-info)?\.txt$/i.test(file), 'Non includere file VOICED');
  assert(!/^(build|dist|archivio|backup|registrazioni|node_modules)\//i.test(file), 'Percorso non distribuibile');
  if (images.includes(ext)) {
    assert(/^(src\/(logo|font)|desktop|docs)\//.test(file), 'Risorsa inattesa');
    continue;
  }
  assert(plain.includes(file) || code.includes(ext), 'Verifica il tipo di file prima di distribuirlo');
  const content = fs.readFileSync(file, 'utf8');
  assert(!forbidden.test(content) && !blob.test(content) && !content.includes('\0'), `Dati incorporati inattesi: ${file}`);
}
const page = fs.readFileSync('dist/Voice-Lab.html', 'utf8');
assert(!forbidden.test(page), 'Possibile audio incluso nella distribuzione');
assert(page.includes('GNU GENERAL PUBLIC LICENSE') && page.includes('SIL OPEN FONT LICENSE'));
const resources = ['src/font/atkinson-next-latin.woff2', 'src/logo/logo-256.webp', 'src/logo/icona-64.png'];
const stripped = resources.reduce((html, name) => {
  const data = fs.readFileSync(name).toString('base64');
  assert(html.includes(data), `Risorsa mancante: ${name}`);
  return html.replace(data, '');
}, page);
assert(!blob.test(stripped), 'Risorsa binaria non prevista nella pagina');
console.log(`Controllati ${tracked.length} file tracciati e la pagina offline.`);
