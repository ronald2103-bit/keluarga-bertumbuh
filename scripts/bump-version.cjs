// Menaikkan versi aplikasi: jalankan `npm run bump` sebelum mengunggah pembaruan.
// Mengubah: www/version.json, meta app-version & ?v= di www/index.html, dan VERSION di www/sw.js.
// Perangkat jemaat membandingkan versi ini, lalu otomatis menghapus cache dan memuat ulang.
const fs = require('fs');
const path = require('path');
const www = path.join(__dirname, '..', 'www');
const d = new Date();
const p = (n) => String(n).padStart(2, '0');
const v = process.argv[2] || `kb-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`;

const idx = path.join(www, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
html = html.replace(/(<meta name="app-version" content=")[^"]*(")/, `$1${v}$2`)
  .replace(/((?:src|href)="(?:styles\.css|config\.js|bacaan-data\.js|lai-api\.js|family-features\.js|app\.js))(?:\?v=[^"]*)?"/g, `$1?v=${v}"`);
fs.writeFileSync(idx, html);

const swf = path.join(www, 'sw.js');
fs.writeFileSync(swf, fs.readFileSync(swf, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${v}';`));

fs.writeFileSync(path.join(www, 'version.json'), JSON.stringify({ version: v }, null, 2) + '\n');
console.log('Versi aplikasi:', v);
