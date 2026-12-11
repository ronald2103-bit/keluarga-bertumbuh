/* =============================================================
   server.js — Server lokal untuk mencoba Keluarga Bertumbuh di komputer.
   - Menyajikan folder www/
   - Meniru proxy hosting (www/api/lai.php) di alamat yang sama: /api/lai.php
   - API key LAI dibaca dari environment variable / file .env, tidak pernah dikirim ke browser.
   Jalankan:  npm start   (Node.js 18+, tanpa dependensi)
   Di hosting gpib-eirene.org yang dipakai adalah www/api/lai.php (PHP), bukan file ini.
   ============================================================= */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

loadDotEnv(path.join(__dirname, '.env'));

const API_BASE_URL = (process.env.LAI_API_BASE_URL || 'https://bible-api.alkitab.or.id/bible-api/api/v1').replace(/\/+$/, '');
const API_KEY = (process.env.LAI_API_KEY || '').trim();
const DEFAULT_VERSION = process.env.LAI_BIBLE_VERSION || 'tb';
const ALLOWED_VERSIONS = (process.env.LAI_ALLOWED_VERSIONS || 'tb,tb2').split(',').map((s) => s.trim());
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const WWW = path.join(__dirname, 'www');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https://gpib-eirene.org; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://api.youversion.com; base-uri 'self'; form-action 'self'"
};

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
  res.end(JSON.stringify(body));
}

const cache = new Map();
async function laiFetch(urlPath) {
  const r = await fetch(API_BASE_URL + urlPath, {
    headers: { Authorization: `Bearer ${API_KEY}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000)
  });
  const text = await r.text();
  let body = null;
  try { body = JSON.parse(text); } catch (e) { /* bukan JSON */ }
  return { status: r.status, ok: r.ok, body };
}

async function handleProxy(req, res, url) {
  const action = url.searchParams.get('action') || 'status';
  if (action === 'status') return json(res, 200, { configured: !!API_KEY, version: DEFAULT_VERSION });
  if (action !== 'chapter') return json(res, 400, { error: 'Aksi tidak dikenal.' });
  if (!API_KEY) return json(res, 503, { error: 'API key LAI belum diatur di server.' });

  const version = (url.searchParams.get('version') || DEFAULT_VERSION).toLowerCase();
  const book = (url.searchParams.get('book') || '').toLowerCase();
  const chapter = url.searchParams.get('chapter') || '';
  if (!ALLOWED_VERSIONS.includes(version)) return json(res, 400, { error: 'Versi Alkitab tidak diizinkan.' });
  if (!/^[a-z0-9-]{2,30}$/.test(book)) return json(res, 400, { error: 'Nama kitab tidak valid.' });
  if (!/^\d{1,3}$/.test(chapter) || Number(chapter) < 1) return json(res, 400, { error: 'Nomor pasal tidak valid.' });

  const key = `${version}|${book}|${chapter}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < 3600000) return json(res, 200, hit.body);

  try {
    let r = await laiFetch(`/bible/${version}/${book}/${chapter}`);
    if (!r.ok && ![401, 403, 429].includes(r.status)) r = await laiFetch(`/bible/${version}/${book}/${chapter}/1-176`);
    if (!r.ok) {
      const msg = { 401: 'API key ditolak LAI (401).', 403: 'Akses ditolak LAI (403). Periksa lisensi/izin key.', 429: 'Terlalu banyak permintaan ke LAI (429).' }[r.status] || `Bible API LAI mengembalikan status ${r.status}.`;
      return json(res, r.status >= 400 && r.status < 600 ? r.status : 502, { error: msg });
    }
    if (!r.body) return json(res, 502, { error: 'Respons LAI bukan JSON.' });
    cache.set(key, { t: Date.now(), body: r.body });
    return json(res, 200, r.body);
  } catch (e) {
    return json(res, 502, { error: `Gagal menghubungi Bible API LAI: ${e.message}` });
  }
}

function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch (e) { rel = '/'; }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(WWW, rel));
  if (!file.startsWith(WWW + path.sep) || /(^|[\\/])\./.test(path.relative(WWW, file)) || file.endsWith('.php')) {
    res.writeHead(404, SECURITY_HEADERS);
    return res.end('Tidak ditemukan');
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
      return res.end('Tidak ditemukan');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
    res.end(data);
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Metode tidak diizinkan.' });
  if (url.pathname === '/api/lai.php') return handleProxy(req, res, url);
  return serveStatic(req, res, url);
}).listen(PORT, HOST, () => {
  console.log(`Keluarga Bertumbuh berjalan di http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(API_KEY ? 'API key LAI terdeteksi (tidak ditampilkan).' : 'LAI_API_KEY belum diisi — aplikasi berjalan dalam mode pratinjau.');
});
