/* =============================================================
   lai-api.js — Integrasi Bible API LAI untuk Keluarga Bertumbuh
   -------------------------------------------------------------
   PENTING (keamanan):
   - File ini berjalan di browser, jadi TIDAK BOLEH berisi API key.
   - Semua permintaan ke Bible API LAI lewat proxy di server (www/api/lai.php)
     Server yang menambahkan header
     "Authorization: Bearer <LAI_API_KEY>" dari environment variable.

   PENTING (hak cipta):
   - Teks Alkitab TB/TB2 adalah milik Lembaga Alkitab Indonesia (LAI)
     dan TIDAK disalin ke source code ini.
   - SAMPLE di bawah hanya berisi judul, tema, ringkasan & ayat utama
     (referensi) buatan sendiri untuk renungan. Tidak berisi teks Alkitab.
   ============================================================= */
(function (global) {
  'use strict';

  const LAI_CONFIG = {
    // Proxy di server yang sama (www/api/lai.php di hosting, atau server.js saat lokal).
    // Base URL resmi LAI hanya dipakai di server:
    // https://bible-api.alkitab.or.id/bible-api/api/v1
    proxyUrl: 'api/lai.php',
    version: 'tb', // 'tb' atau 'tb2' sesuai lisensi yang Anda miliki
    timeoutMs: 12000,
    // Sesuaikan teks atribusi dengan ketentuan tertulis dari LAI.
    attribution:
      'Teks Alkitab Terjemahan Baru © Lembaga Alkitab Indonesia (LAI). ' +
      'Ditampilkan melalui Bible API LAI sesuai ketentuan lisensi LAI.'
  };

  // Slug mengikuti pola contoh endpoint LAI (.../bible/tb/kejadian/1/1-5).
  // Jika slug resmi berbeda, cukup ubah kolom "slug" di sini.
  const BOOKS = [
    { slug: 'kejadian', name: 'Kejadian', chapters: 50, theme: 'penciptaan', usfm: 'GEN', alkitabId: 0 },
    { slug: 'mazmur', name: 'Mazmur', chapters: 150, theme: 'syukur', usfm: 'PSA', alkitabId: 18 },
    { slug: 'amsal', name: 'Amsal', chapters: 31, theme: 'firman', usfm: 'PRO', alkitabId: 19 },
    { slug: 'matius', name: 'Matius', chapters: 28, theme: 'panggilan', usfm: 'MAT', alkitabId: 39 },
    { slug: 'markus', name: 'Markus', chapters: 16, theme: 'panggilan', usfm: 'MRK', alkitabId: 40 },
    { slug: 'lukas', name: 'Lukas', chapters: 24, theme: 'kasih', usfm: 'LUK', alkitabId: 41 },
    { slug: 'yohanes', name: 'Yohanes', chapters: 21, theme: 'iman', usfm: 'JHN', alkitabId: 42 },
    { slug: 'roma', name: 'Roma', chapters: 16, theme: 'iman', usfm: 'ROM', alkitabId: 44 },
    { slug: 'efesus', name: 'Efesus', chapters: 6, theme: 'kasih', usfm: 'EPH', alkitabId: 48 },
    { slug: 'filipi', name: 'Filipi', chapters: 4, theme: 'syukur', usfm: 'PHP', alkitabId: 49 },
    { slug: 'yakobus', name: 'Yakobus', chapters: 5, theme: 'iman', usfm: 'JAS', alkitabId: 58 }
  ];

  /* ---------- YouVersion Platform (gratis untuk pelayanan non-komersial) ----------
     App key YouVersion memang dirancang untuk dipakai di browser/aplikasi (bukan rahasia),
     jadi dipanggil langsung dari perangkat jemaat. Ini juga menghindari firewall hosting.
     Isi di www/config.js:  window.KB_CONFIG = { youversionAppKey: '...', youversionBibleId: 306 } */
  const USER_CONFIG = global.KB_CONFIG || {};
  const YV = {
    base: 'https://api.youversion.com/v1',
    appKey: String(USER_CONFIG.youversionAppKey || '').trim(),
    bibleId: USER_CONFIG.youversionBibleId || null, // null = cari otomatis "TB" berbahasa Indonesia
    abbreviation: USER_CONFIG.youversionAbbreviation || 'TB'
  };

  /* ---------- Bahan renungan bawaan (tulisan sendiri; tidak berisi teks Alkitab) ---------- */
  const SAMPLE = {
    'kejadian:1': {
      title: 'Allah menciptakan segala sesuatu',
      theme: 'penciptaan',
      keyRef: '26–28',
      summary:
        'Kejadian 1 menceritakan Allah yang menciptakan dunia dengan teratur dan menyatakan semuanya baik. ' +
        'Puncaknya, manusia dijadikan menurut gambar Allah dan dipercaya merawat bumi.',
      kidSummary:
        'Tuhan membuat langit, laut, tumbuhan, hewan, dan kita semua. Semua buatan Tuhan itu baik, dan kita diajak ikut merawatnya.'
    },
    'mazmur:1': {
      title: 'Dua jalan hidup',
      theme: 'firman',
      keyRef: '3',
      summary:
        'Mazmur 1 membandingkan dua jalan: orang yang bersukacita dalam firman Tuhan dan orang yang menolak-Nya. ' +
        'Hidup yang berakar pada firman digambarkan seperti pohon yang subur di tepi aliran air.',
      kidSummary:
        'Kalau kita suka mendengar dan melakukan firman Tuhan, hidup kita seperti pohon yang kuat, hijau, dan berbuah.'
    },
    'markus:1': {
      title: 'Yesus memulai pelayanan-Nya',
      theme: 'panggilan',
      keyRef: '16–20',
      summary:
        'Markus 1 bergerak cepat: Yohanes Pembaptis menyiapkan jalan, Yesus dibaptis, lalu memberitakan kabar baik, ' +
        'memanggil murid-murid pertama, menyembuhkan banyak orang, dan tetap meluangkan waktu untuk berdoa.',
      kidSummary:
        'Yesus mengajak para nelayan menjadi teman-Nya dan mengikut Dia. Mereka langsung mau! Yesus juga menolong banyak orang sakit.'
    },
    'yohanes:1': {
      title: 'Firman yang menjadi manusia',
      theme: 'terang',
      keyRef: '14',
      summary:
        'Yohanes 1 memperkenalkan Yesus sebagai Firman yang sudah ada sejak semula dan menjadi terang bagi dunia. ' +
        'Yohanes Pembaptis bersaksi tentang Dia, dan murid-murid pertama mulai mengikut-Nya.',
      kidSummary:
        'Yesus itu seperti terang yang menerangi tempat gelap. Ia datang ke dunia supaya kita bisa mengenal Allah dan menjadi anak-anak-Nya.'
    },
    'roma:1': {
      title: 'Injil, kekuatan Allah',
      theme: 'iman',
      keyRef: '16–17',
      summary:
        'Roma 1 membuka surat Paulus dengan salam dan ucapan syukur atas iman jemaat. Paulus menegaskan bahwa Injil ' +
        'adalah kekuatan Allah yang menyelamatkan setiap orang yang percaya, lalu menunjukkan akibatnya bila manusia berpaling dari Allah.',
      kidSummary:
        'Paulus tidak malu bercerita tentang Yesus, karena kabar baik tentang Yesus bisa menyelamatkan semua orang yang percaya.'
    }
  };

  /* ---------- Helper ---------- */
  function bookBySlug(slug) {
    return BOOKS.find((b) => b.slug === slug) || BOOKS[0];
  }

  async function fetchWithTimeout(url, opts = {}) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), LAI_CONFIG.timeoutMs) : null;
    try {
      return await fetch(url, { ...opts, signal: ctrl ? ctrl.signal : undefined });
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* Format respons API dapat berbeda antar versi. Fungsi ini mencari
     daftar ayat secara toleran: array objek {ayat/verse/number, teks/text/content}
     atau objek peta { "1": "teks", ... }. Sesuaikan bila format resmi sudah pasti. */
  const NUM_FIELDS = ['verse', 'verse_number', 'verseNumber', 'number', 'no', 'ayat', 'nomor'];
  const TEXT_FIELDS = ['text', 'content', 'verse_text', 'verseText', 'firman', 'isi', 'teks', 'value'];
  const TITLE_FIELDS = ['title', 'heading', 'perikop', 'judul', 'pericope'];

  function pick(obj, fields) {
    for (const f of fields) {
      if (obj && obj[f] !== undefined && obj[f] !== null && obj[f] !== '') return obj[f];
    }
    return undefined;
  }

  function stripTags(s) {
    return String(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function findVerseArray(node, depth = 0) {
    if (!node || depth > 5) return null;
    if (Array.isArray(node)) {
      const objs = node.filter((x) => x && typeof x === 'object');
      if (objs.length && objs.some((x) => pick(x, TEXT_FIELDS) !== undefined)) return objs;
      for (const item of node) {
        const found = findVerseArray(item, depth + 1);
        if (found) return found;
      }
      return null;
    }
    if (typeof node === 'object') {
      const keys = Object.keys(node);
      if (keys.length && keys.every((k) => /^\d+$/.test(k)) && keys.every((k) => typeof node[k] === 'string')) {
        return keys.map((k) => ({ verse: Number(k), text: node[k] }));
      }
      for (const k of ['verses', 'ayat', 'data', 'result', 'results', 'items', 'content', 'chapter']) {
        if (node[k]) {
          const found = findVerseArray(node[k], depth + 1);
          if (found) return found;
        }
      }
      for (const k of keys) {
        if (node[k] && typeof node[k] === 'object') {
          const found = findVerseArray(node[k], depth + 1);
          if (found) return found;
        }
      }
    }
    return null;
  }

  function normalize(json) {
    const arr = findVerseArray(json) || [];
    let title = '';
    const verses = [];
    arr.forEach((item, i) => {
      const t = pick(item, TITLE_FIELDS);
      if (!title && typeof t === 'string') title = stripTags(t);
      const text = pick(item, TEXT_FIELDS);
      if (typeof text !== 'string' || !text.trim()) return;
      const num = pick(item, NUM_FIELDS);
      verses.push({ num: String(num !== undefined ? num : i + 1), text: stripTags(text) });
    });
    return { title, verses };
  }

  /* ---------- Alkitab offline (IndexedDB di perangkat) ----------
     Teks diimpor SEKALI dari file yang sah (mis. file dari LAI setelah izin), lalu dibaca tanpa internet.
     Format yang diterima:
       - TSV/CSV/teks: satu ayat per baris  ->  Kitab <TAB|;|,> pasal <TAB|;|,> ayat <TAB|;|,> teks
       - JSON: [{ "book": "Yohanes", "chapter": 1, "verse": 1, "text": "..." }, ...]
       - JSON bertingkat: { "Yohanes": { "1": { "1": "...", "2": "..." } } }  atau  { "Yohanes": [[ "ayat1", "ayat2" ]] } */
  const ALIASES = {
    kejadian: ['kej', 'gen', 'genesis', 'kejadian'], mazmur: ['mzm', 'maz', 'psa', 'psalms', 'mazmur'],
    amsal: ['ams', 'pro', 'proverbs', 'amsal'], matius: ['mat', 'mt', 'matthew', 'matius'],
    markus: ['mrk', 'mar', 'mk', 'mark', 'markus'], lukas: ['luk', 'lk', 'luke', 'lukas'],
    yohanes: ['yoh', 'jhn', 'jn', 'john', 'yohanes'], roma: ['rm', 'rom', 'romans', 'roma'],
    efesus: ['ef', 'eph', 'ephesians', 'efesus'], filipi: ['flp', 'fil', 'php', 'phil', 'philippians', 'filipi'],
    yakobus: ['yak', 'jas', 'james', 'yakobus']
  };
  const normBook = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function bookSlugFor(name) {
    const n = normBook(name);
    for (const b of BOOKS) {
      if ([b.slug, b.name, b.usfm, ...(ALIASES[b.slug] || [])].some((a) => normBook(a) === n)) return b.slug;
    }
    return n; // kitab lain tetap disimpan dengan nama yang dinormalkan
  }

  const Offline = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((resolve, reject) => {
        if (!global.indexedDB) return reject(new Error('IndexedDB tidak tersedia di perangkat ini.'));
        const req = global.indexedDB.open('kb-alkitab-offline', 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore('chapters');
          req.result.createObjectStore('meta');
        };
        req.onsuccess = () => { this.db = req.result; resolve(this.db); };
        req.onerror = () => reject(req.error);
      });
    },
    async tx(store, mode, fn) {
      const db = await this.open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const out = fn(t.objectStore(store));
        t.oncomplete = () => resolve(out instanceof global.IDBRequest ? out.result : out);
        t.onerror = () => reject(t.error);
      });
    },
    async meta() {
      try { return await this.tx('meta', 'readonly', (s) => s.get('info')); } catch (e) { return null; }
    },
    async chapter(slug, chapter) {
      try { return await this.tx('chapters', 'readonly', (s) => s.get(`${slug}:${chapter}`)); } catch (e) { return null; }
    },
    async clear() {
      await this.tx('chapters', 'readwrite', (s) => s.clear());
      await this.tx('meta', 'readwrite', (s) => s.clear());
    },
    /** Mengurai isi file menjadi Map 'slug:pasal' -> [{num, text}] */
    parse(text) {
      const map = new Map();
      const add = (book, ch, v, t) => {
        const c = parseInt(ch, 10);
        const body = String(t == null ? '' : t).trim();
        if (!book || !c || !body) return;
        const key = `${bookSlugFor(book)}:${c}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key).push({ num: String(v).trim(), text: body });
      };
      const trimmed = text.replace(/^﻿/, '').trim();
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        const data = JSON.parse(trimmed);
        if (Array.isArray(data)) {
          data.forEach((r) => add(r.book || r.kitab, r.chapter || r.pasal, r.verse || r.ayat, r.text || r.teks || r.isi));
        } else {
          Object.entries(data).forEach(([book, chs]) => {
            const chList = Array.isArray(chs) ? chs.map((c, i) => [i + 1, c]) : Object.entries(chs);
            chList.forEach(([ch, vs]) => {
              const vList = Array.isArray(vs) ? vs.map((t, i) => [i + 1, t]) : Object.entries(vs);
              vList.forEach(([v, t]) => add(book, ch, v, t));
            });
          });
        }
      } else {
        trimmed.split(/\r?\n/).forEach((line) => {
          if (!line.trim() || line.startsWith('#')) return;
          const sep = ['\t', ';', ','].find((c) => line.split(c).length >= 4);
          const parts = sep ? line.split(sep) : [];
          if (!sep) {
            // "Yohanes 1:1 teks..."
            const m = line.match(/^\s*(.+?)\s+(\d+)[:.](\d+)\s+(.+)$/);
            if (m) add(m[1], m[2], m[3], m[4]);
            return;
          }
          add(parts[0], parts[1], parts[2], parts.slice(3).join(sep));
        });
      }
      map.forEach((list) => list.sort((a, b) => parseInt(a.num, 10) - parseInt(b.num, 10)));
      return map;
    },
    async importText(text, info) {
      const map = this.parse(text);
      if (!map.size) throw new Error('Tidak ada ayat yang dikenali. Periksa format file (lihat README).');
      await this.clear();
      const entries = [...map];
      for (let i = 0; i < entries.length; i += 200) {
        const chunk = entries.slice(i, i + 200);
        await this.tx('chapters', 'readwrite', (s) => chunk.forEach(([k, v]) => s.put(v, k)));
      }
      const verses = entries.reduce((n, [, v]) => n + v.length, 0);
      const books = new Set(entries.map(([k]) => k.split(':')[0]));
      const meta = { version: info.version || 'TB', copyright: info.copyright || '', fileName: info.fileName || '', chapters: map.size, verses, books: books.size, importedAt: new Date().toISOString() };
      await this.tx('meta', 'readwrite', (s) => s.put(meta, 'info'));
      return meta;
    }
  };

  /* ---------- YouVersion: panggilan & pengurai ---------- */
  function lsGet(k) { try { return JSON.parse(global.localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { global.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } }

  async function yvFetch(path) {
    const r = await fetchWithTimeout(YV.base + path, { headers: { 'X-YVP-App-Key': YV.appKey, Accept: 'application/json' } });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = { 401: 'App key YouVersion tidak valid (401).', 403: 'Versi ini belum diizinkan untuk app key Anda (403).', 404: 'Versi atau pasal tidak ditemukan di YouVersion (404).', 429: 'Batas permintaan YouVersion tercapai (429).' }[r.status];
      throw new Error(msg || `YouVersion mengembalikan status ${r.status}.`);
    }
    return j;
  }

  /** Mencari ID Alkitab TB berbahasa Indonesia yang diizinkan untuk app key ini. */
  async function yvResolveBible() {
    const cacheKey = `kb:yv-bible:${YV.appKey.slice(0, 8)}`;
    const cached = lsGet(cacheKey);
    if (cached && cached.id && Date.now() - cached.t < 7 * 864e5) return cached;
    let info = null;
    if (YV.bibleId) {
      const j = await yvFetch(`/bibles/${encodeURIComponent(YV.bibleId)}`);
      info = j && (j.data || j);
    } else {
      const j = await yvFetch('/bibles?language_ranges[]=ind');
      const list = (j && (j.data || j.bibles || j)) || [];
      const arr = Array.isArray(list) ? list : [];
      const want = YV.abbreviation.toUpperCase();
      info = arr.find((b) => String(b.abbreviation || b.local_abbreviation || '').toUpperCase() === want)
        || arr.find((b) => /terjemahan baru/i.test(`${b.title || ''} ${b.localized_title || ''}`));
      if (!info) throw new Error(`Versi ${want} belum tersedia untuk app key ini. Versi Indonesia yang tersedia: ${arr.map((b) => b.abbreviation).filter(Boolean).join(', ') || 'tidak ada'}.`);
    }
    const out = {
      id: info.id,
      abbreviation: info.abbreviation || info.local_abbreviation || YV.abbreviation,
      title: info.localized_title || info.title || 'Alkitab',
      copyright: stripTags(info.copyright || info.copyright_short || info.copyright_long || ''),
      t: Date.now()
    };
    lsSet(cacheKey, out);
    return out;
  }

  /** Memecah konten HTML pasal YouVersion menjadi daftar ayat. */
  function yvParse(html) {
    const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    let title = '';
    root.querySelectorAll('[class*="heading"], [class~="s"], [class~="s1"], [class~="ms"], h1, h2, h3, h4').forEach((h) => {
      if (!title) title = h.textContent.trim();
      h.remove();
    });
    root.querySelectorAll('[class*="note"], [class~="f"], [class~="x"], sup.fn').forEach((n) => n.remove());

    // Pola 1: elemen ayat bertanda data-usfm="JHN.1.5"
    const map = new Map();
    root.querySelectorAll('[data-usfm]').forEach((el) => {
      const m = String(el.getAttribute('data-usfm')).match(/\.(\d+)(?:\+.*)?$/);
      if (!m) return;
      el.querySelectorAll('[class~="label"], [class*="verse-num"], [class~="v"]').forEach((l) => l.remove());
      const t = el.textContent.replace(/\s+/g, ' ').trim();
      if (t) map.set(m[1], ((map.get(m[1]) || '') + ' ' + t).trim());
    });
    if (map.size) return { title, verses: [...map].map(([num, text]) => ({ num, text })) };

    // Pola 2: teks dengan nomor ayat di depan (format teks)
    const text = root.textContent.replace(/\s+/g, ' ').trim();
    const parts = text.split(/(?:^|\s)(\d{1,3})(?=\s?[A-Za-z"'“‘(\[])/);
    const verses = [];
    for (let i = 1; i < parts.length; i += 2) {
      const t = (parts[i + 1] || '').trim();
      if (t) verses.push({ num: parts[i], text: t });
    }
    if (verses.length > 1) return { title, verses };
    return { title, verses: text ? [{ num: '1–', text }] : [] };
  }

  async function yvChapter(book, chapter) {
    const bible = await yvResolveBible();
    const j = await yvFetch(`/bibles/${encodeURIComponent(bible.id)}/passages/${book.usfm}.${chapter}?format=html&include_headings=true&include_notes=false`);
    const p = (j && (j.data || j)) || {};
    const parsed = yvParse(p.content || '');
    return { ...parsed, bible };
  }

  /* ---------- Bahan renungan per pasal (bacaan-data.js) ---------- */
  const THEME_CODES = { K: 'kasih', A: 'pengampunan', I: 'iman', S: 'syukur', C: 'penciptaan', T: 'terang', F: 'firman', P: 'panggilan', H: 'pengharapan', D: 'damai' };
  function chapterInfo(slug, chapter) {
    const list = (global.KB_BACAAN || {})[slug] || [];
    const row = list[chapter - 1];
    if (!row) return {};
    const [title, code, focus, keyRef] = row.split('|');
    return { title, theme: THEME_CODES[code], focus, keyRef: keyRef || '' };
  }

  /* ---------- API publik ---------- */
  async function getStatus() {
    if (YV.appKey) return { reachable: true, configured: true, provider: 'youversion', version: YV.abbreviation };
    try {
      const r = await fetchWithTimeout(`${LAI_CONFIG.proxyUrl}?action=status`, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (j && j.version) LAI_CONFIG.version = j.version;
      return { reachable: true, configured: !!(j && j.configured), provider: 'lai', version: LAI_CONFIG.version };
    } catch (e) {
      return { reachable: false, configured: false, provider: 'none', version: LAI_CONFIG.version };
    }
  }

  async function getChapter(bookSlug, chapter, status) {
    const book = bookBySlug(bookSlug);
    const info = chapterInfo(book.slug, chapter);
    const base = { book: book.slug, bookName: book.name, chapter, fallbackTheme: book.theme, focus: info.focus || '', infoTitle: info.title || '', theme: info.theme, keyRef: info.keyRef };
    let error = '';

    const off = await Offline.chapter(book.slug, chapter);
    if (off && off.length) {
      const m = (await Offline.meta()) || {};
      const attribution = `Alkitab ${m.version || ''} (tersimpan offline di perangkat)${m.copyright ? ' — ' + m.copyright : ''}.`;
      return { ...base, source: 'api', provider: 'offline', title: '', verses: off, attribution };
    }

    if (status && status.provider === 'youversion') {
      try {
        const r = await yvChapter(book, chapter);
        if (r.verses.length) {
          const attribution = `${r.bible.title} (${r.bible.abbreviation})${r.bible.copyright ? ' — ' + r.bible.copyright : ''}. Teks ditampilkan melalui YouVersion Platform.`;
          return { ...base, source: 'api', provider: 'youversion', title: r.title, verses: r.verses, attribution };
        }
        throw new Error('Konten pasal kosong dari YouVersion.');
      } catch (e) {
        error = e && e.name === 'AbortError' ? 'Waktu permintaan habis.' : (e && e.message) || 'Gagal memuat.';
      }
    } else if (status && status.reachable && status.configured) {
      try {
        const url = `${LAI_CONFIG.proxyUrl}?action=chapter&version=${encodeURIComponent(LAI_CONFIG.version)}&book=${encodeURIComponent(book.slug)}&chapter=${chapter}`;
        const r = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error((j && (j.error || j.message)) || `HTTP ${r.status}`);
        const n = normalize(j);
        if (n.verses.length) {
          return { ...base, source: 'api', provider: 'lai', title: n.title, verses: n.verses, attribution: LAI_CONFIG.attribution };
        }
        throw new Error('Format respons API tidak dikenali (lihat normalize() di lai-api.js).');
      } catch (e) {
        error = e && e.name === 'AbortError' ? 'Waktu permintaan habis.' : (e && e.message) || 'Gagal memuat.';
      }
    }

    const s = SAMPLE[`${book.slug}:${chapter}`];
    if (s) {
      return {
        ...base,
        source: 'reference',
        error,
        title: s.title,
        theme: s.theme || base.theme,
        keyRef: s.keyRef || base.keyRef,
        summary: s.summary,
        kidSummary: s.kidSummary,
        verses: []
      };
    }
    return { ...base, source: 'none', error, title: base.infoTitle, verses: [] };
  }

  global.LAI = { CONFIG: LAI_CONFIG, YV, Offline, chapterInfo, BOOKS, SAMPLE, bookBySlug, getStatus, getChapter, normalize, yvParse };
})(window);
