/* Analitik Aplikasi GPIB Eirene — panel admin (multi-aplikasi) */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BOOKS = { kejadian: 'Kejadian', mazmur: 'Mazmur', amsal: 'Amsal', matius: 'Matius', markus: 'Markus', lukas: 'Lukas', yohanes: 'Yohanes', roma: 'Roma', efesus: 'Efesus', filipi: 'Filipi', yakobus: 'Yakobus' };
  const EVENT_NAMES = { open: 'Aplikasi dibuka', chapter_done: 'Pasal selesai', prayer_done: 'Doa bersama', lesson_done: 'Pelajaran selesai', quiz_done: 'Kuis selesai', game_done: 'Permainan selesai', story_done: 'Cerita selesai' };
  const evName = (e) => EVENT_NAMES[e] || e.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const bookName = (s) => BOOKS[s] || s;
  const nf = new Intl.NumberFormat('id-ID');
  const dShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  const dLong = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const toDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const timeStr = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const state = { email: '', days: 30, app: null, apps: [], data: null, apk: {} };

  async function api(action, opts = {}) {
    const post = !!opts.body || opts.method === 'POST';
    const r = await fetch(`api.php?action=${action}${opts.query || ''}`, {
      method: post ? 'POST' : 'GET', credentials: 'same-origin',
      headers: post ? { 'Content-Type': 'application/json', 'X-KB-Panel': '1' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || `Galat ${r.status}`); e.status = r.status; throw e; }
    return j;
  }

  function iconHTML(app, size) {
    if (app.icon) return `<span class="app-icon"><img src="${esc(app.icon)}" alt=""></span>`;
    // Aplikasi tanpa ikon: inisial pada warna aplikasi
    const ini = app.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return `<span class="app-icon" style="background:${esc(app.color)}">${esc(ini)}</span>`;
  }

  /* ---------- Login ---------- */
  function msg(text, kind) { const el = $('#loginMsg'); el.hidden = !text; el.textContent = text || ''; el.className = `msg ${kind || ''}`; }
  function show(view) {
    ['loginView', 'pinSetView', 'homeView', 'dashView'].forEach((v) => { $(`#${v}`).hidden = v !== view; });
    $('#who').hidden = view === 'loginView';
    if (view === 'loginView') {
      try { const e = localStorage.getItem('gpib-analitik-email'); if (e && !$('#email').value) $('#email').value = e; } catch (err) { /* abaikan */ }
      $('#pinForm').hidden = false; $('#codeForm').hidden = true;
      setTimeout(() => ($('#email').value ? $('#pin') : $('#email')).focus(), 50);
    }
  }
  async function requestCode() {
    const email = $('#email').value.trim();
    if (!email || !$('#email').checkValidity()) { msg('Isi email admin terlebih dahulu.', 'err'); $('#email').focus(); return; }
    $('#sendBtn').disabled = $('#resendBtn').disabled = true;
    msg('Mengirim kode…');
    try {
      const j = await api('request', { body: { email } });
      state.email = email;
      $('#pinForm').hidden = true; $('#codeForm').hidden = false;
      $('#codeInfo').textContent = `Kode dikirim ke ${email}. Berlaku 10 menit.`;
      msg(j.message, 'ok');
      setTimeout(() => $('#code').focus(), 50);
    } catch (e) { msg(e.message, 'err'); }
    $('#sendBtn').disabled = $('#resendBtn').disabled = false;
  }
  $('#sendBtn').addEventListener('click', requestCode);
  $('#resendBtn').addEventListener('click', requestCode);
  $('#backBtn').addEventListener('click', () => { $('#codeForm').hidden = true; $('#pinForm').hidden = false; msg(''); });
  function remember(email) { try { localStorage.setItem('gpib-analitik-email', email); } catch (e) { /* abaikan */ } }
  $('#pinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#pinBtn').disabled = true;
    try {
      const j = await api('pin_login', { body: { email: $('#email').value.trim(), pin: $('#pin').value } });
      state.email = j.email; remember(j.email); $('#pin').value = ''; msg('');
      $('#whoEmail').textContent = state.email;
      route();
    } catch (err) { msg(err.message, 'err'); $('#pin').value = ''; }
    $('#pinBtn').disabled = false;
  });

  /* ---------- Buat / ubah PIN ---------- */
  function showPinSet(isChange) {
    $('#pinSetTitle').textContent = isChange ? 'Ubah PIN 6 angka' : 'Buat PIN 6 angka';
    $('#pinSkip').textContent = isChange ? 'Batal' : 'Nanti saja';
    $('#pinNew').value = ''; $('#pinNew2').value = ''; $('#pinSetMsg').hidden = true;
    show('pinSetView');
    setTimeout(() => $('#pinNew').focus(), 50);
  }
  $('#pinChange').addEventListener('click', () => showPinSet(true));
  $('#pinSkip').addEventListener('click', route);
  $('#pinSetForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const m = $('#pinSetMsg');
    const a = $('#pinNew').value; const b = $('#pinNew2').value;
    if (!/^\d{6}$/.test(a)) { m.hidden = false; m.className = 'msg err'; m.textContent = 'PIN harus 6 angka.'; return; }
    if (a !== b) { m.hidden = false; m.className = 'msg err'; m.textContent = 'Kedua PIN tidak sama.'; return; }
    $('#pinSetBtn').disabled = true;
    try {
      await api('pin_set', { body: { pin: a } });
      m.hidden = false; m.className = 'msg ok'; m.textContent = 'PIN tersimpan. Berikutnya masuk dengan email dan PIN ini.';
      setTimeout(route, 900);
    } catch (err) { m.hidden = false; m.className = 'msg err'; m.textContent = err.message; }
    $('#pinSetBtn').disabled = false;
  });
  $('#codeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#verifyBtn').disabled = true;
    try {
      const j = await api('verify', { body: { email: state.email, code: $('#code').value } });
      state.email = j.email; remember(j.email); $('#code').value = ''; msg('');
      $('#whoEmail').textContent = state.email;
      if (!j.hasPin) showPinSet(false); else route();
    } catch (err) { msg(err.message, 'err'); }
    $('#verifyBtn').disabled = false;
  });
  $('#logoutBtn').addEventListener('click', async () => { try { await api('logout', { method: 'POST' }); } catch (e) { /* abaikan */ } location.hash = ''; show('loginView'); });

  /* ---------- Beranda: daftar aplikasi ---------- */
  function spark(values, color) {
    const W = 260; const H = 40; const max = Math.max(1, ...values);
    const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * W},${H - 3 - (v / max) * (H - 8)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${esc(color)}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }
  async function loadHome() {
    show('homeView');
    $('#homeUpdated').textContent = 'Memuat…';
    try {
      const j = await api('apps');
      state.apps = j.apps;
      $('#homeUpdated').textContent = `Diperbarui ${dLong.format(new Date(j.generated))}, ${timeStr(j.generated)} WIB`;
      $('#appsGrid').innerHTML = j.apps.map((a) => {
        const live = !!a.lastActive;
        return `<button class="app-card" type="button" data-app="${esc(a.id)}" style="--app:${esc(a.color)}" aria-label="Buka analitik ${esc(a.name)}">
          <span class="app-head">${iconHTML(a)}<span><span class="app-name">${esc(a.name)}</span><br><span class="app-desc">${esc(a.desc)}</span></span></span>
          <span class="app-nums">
            <span><b>${nf.format(a.activeToday)}</b><span>aktif hari ini</span></span>
            <span><b>${nf.format(a.active7)}</b><span>aktif 7 hari</span></span>
            <span><b>${nf.format(a.devices14)}</b><span>perangkat</span></span>
          </span>
          ${spark(a.spark, a.color)}
          <span class="app-foot"><span class="pill ${live ? 'on' : ''}">${live ? 'Terhubung' : 'Belum ada data'}</span><span>${live ? `Terakhir aktif ${esc(dShort.format(toDate(a.lastActive)))}` : 'Menunggu statistik pertama'}</span></span>
        </button>`;
      }).join('');
    } catch (e) {
      if (e.status === 401) return show('loginView');
      $('#homeUpdated').textContent = `Gagal memuat: ${e.message}`;
    }
  }
  $('#appsGrid').addEventListener('click', (e) => { const c = e.target.closest('[data-app]'); if (c) location.hash = c.dataset.app; });
  $('#backHome').addEventListener('click', () => { location.hash = ''; });

  /* ---------- Dasbor per aplikasi ---------- */
  document.querySelectorAll('.range button').forEach((b) => b.addEventListener('click', () => {
    state.days = Number(b.dataset.days);
    document.querySelectorAll('.range button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    loadApp(state.app);
  }));

  async function loadApp(id) {
    state.app = id;
    show('dashView');
    $('#updated').textContent = 'Memuat data…';
    try {
      state.data = await api('stats', { query: `&app=${encodeURIComponent(id)}&days=${state.days}` });
      document.documentElement.style.setProperty('--accent', state.data.app.color || '#14284b');
      renderApp();
      const repo = state.data.app.repo;
      if (repo && state.apk[repo] === undefined) loadApk(repo);
    } catch (e) {
      if (e.status === 401) return show('loginView');
      $('#updated').textContent = `Gagal memuat: ${e.message}`;
    }
  }

  async function loadApk(repo) {
    state.apk[repo] = null;
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100`);
      const list = await r.json();
      state.apk[repo] = Array.isArray(list) ? list.reduce((n, rel) => n + (rel.assets || []).reduce((m, a) => m + (a.download_count || 0), 0), 0) : null;
    } catch (e) { state.apk[repo] = null; }
    if (state.data && state.data.app.repo === repo) renderTiles();
  }

  function renderTiles() {
    const d = state.data; const app = d.app;
    const apk = app.repo ? state.apk[app.repo] : null;
    const actions = Object.entries(d.events).filter(([k]) => k !== 'open').reduce((n, [, v]) => n + v, 0);
    const tiles = [
      ['Aktif hari ini', nf.format(d.activeToday), 'perangkat'],
      ['Aktif 7 hari', nf.format(d.active7), 'perangkat'],
      [`Perangkat · ${d.days} hari`, nf.format(d.devices), `${nf.format(d.platform.android)} Android · ${nf.format(d.platform.web)} web`]
    ];
    if (app.kind === 'keluarga') {
      tiles.push(['Pasal selesai', nf.format(d.events.chapter_done || 0), `dalam ${d.days} hari`],
        ['Doa bersama', nf.format(d.events.prayer_done || 0), `dalam ${d.days} hari`],
        ['Rata-rata anggota', String(d.avgMembers).replace('.', ','), 'orang per keluarga'],
        ['Mode anak', nf.format(d.kidMode), 'perangkat']);
    } else {
      tiles.push(['Aktivitas', nf.format(actions), `dalam ${d.days} hari`],
        ['Aplikasi dibuka', nf.format(d.events.open || 0), `dalam ${d.days} hari`],
        ['Jenis aktivitas', nf.format(Object.keys(d.events).filter((k) => k !== 'open').length), 'tercatat'],
        ['Rata-rata', d.devices ? String(Math.round((actions / d.devices) * 10) / 10).replace('.', ',') : '0', 'aktivitas per perangkat']);
    }
    tiles.push(['Unduhan APK', apk == null ? '–' : nf.format(apk), 'semua versi']);
    $('#tiles').innerHTML = tiles.map(([k, v, s]) => `<div class="tile"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join('');
  }

  function renderApp() {
    const d = state.data; const app = d.app; const kb = app.kind === 'keluarga';
    $('#appIcon').outerHTML = iconHTML(app).replace('class="app-icon"', 'class="app-icon" id="appIcon"');
    $('#appName').textContent = app.name;
    $('#updated').textContent = `Diperbarui ${dLong.format(new Date(d.generated))}, ${timeStr(d.generated)} WIB`;
    $('#headline').textContent = d.active7 ? `${nf.format(d.active7)} perangkat aktif dalam 7 hari terakhir` : 'Belum ada pemakaian tercatat';
    renderTiles();
    drawLine('#figActive', d.series.map((x) => ({ k: x.date, v: x.active })), 'perangkat aktif');

    $('#chart2Title').textContent = kb ? 'Pasal selesai per hari' : 'Aktivitas per hari';
    $('#chart2Sub').textContent = kb ? 'Berapa kali "Tandai selesai hari ini" ditekan.' : 'Semua aktivitas selain membuka aplikasi.';
    drawBars('#figChart2', d.series.map((x) => ({ k: x.date, v: kb ? x.chapters : x.actions })), kb ? 'pasal selesai' : 'aktivitas');

    const barData = kb ? Object.entries(d.books || {}).map(([k, n]) => [bookName(k), n])
      : Object.entries(d.events || {}).filter(([k]) => k !== 'open').map(([k, n]) => [evName(k), n]);
    $('#barsTitle').textContent = kb ? 'Kitab yang paling banyak dibaca' : 'Aktivitas teratas';
    $('#barsSub').textContent = kb ? 'Jumlah pasal selesai per kitab.' : 'Jumlah tiap jenis aktivitas dalam rentang ini.';
    const maxB = Math.max(1, ...barData.map(([, n]) => n));
    $('#bars').innerHTML = barData.length
      ? barData.map(([name, n]) => `<div class="bar-row"><span title="${esc(name)}">${esc(name)}</span><span class="bar-track"><i style="width:${(n / maxB) * 100}%"></i></span><b>${nf.format(n)}</b></div>`).join('')
      : '<p class="empty">Belum ada data dalam rentang ini.</p>';

    const top = kb ? Object.entries(d.topChapters || {}).map(([k, n]) => { const [b, c] = k.split(':'); return [`${bookName(b)} ${c}`, n]; })
      : Object.entries(d.labels || {}).map(([k, n]) => { const [e, l] = k.split(' · '); return [`${evName(e)} · ${l}`, n]; });
    $('#topTitle').textContent = kb ? 'Pasal terpopuler' : 'Rincian (kelas, mata pelajaran, dll.)';
    $('#topTable').innerHTML = top.length
      ? `<thead><tr><th>${kb ? 'Pasal' : 'Aktivitas'}</th><th class="n">Jumlah</th></tr></thead><tbody>${top.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="n">${nf.format(n)}</td></tr>`).join('')}</tbody>`
      : '<tbody><tr><td class="empty">Belum ada data.</td></tr></tbody>';

    $('#daily').innerHTML = `<thead><tr><th>Tanggal</th><th class="n">Aktif</th><th class="n">${kb ? 'Pasal' : 'Aktivitas'}</th>${kb ? '<th class="n">Doa</th>' : ''}</tr></thead><tbody>${[...d.series].reverse().map((x) => `<tr><td>${esc(dShort.format(toDate(x.date)))}</td><td class="n">${nf.format(x.active)}</td><td class="n">${nf.format(kb ? x.chapters : x.actions)}</td>${kb ? `<td class="n">${nf.format(x.prayers)}</td>` : ''}</tr>`).join('')}</tbody>`;
  }

  /* ---------- Grafik (SVG, satu seri, tooltip) ---------- */
  function niceMax(v) { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  function frame(sel) { const box = $(sel); return { box, svg: box.querySelector('svg'), tip: box.querySelector('.tip'), W: box.clientWidth, H: box.clientHeight, m: { l: 34, r: 10, t: 10, b: 26 } }; }
  function axes(f, pts, maxY) {
    const { W, H, m } = f; const ih = H - m.t - m.b;
    let g = [0, maxY / 2, maxY].map((t) => { const y = m.t + ih - (t / maxY) * ih; return `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="var(--grid)" stroke-width="1"/><text x="${m.l - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${nf.format(t)}</text>`; }).join('');
    const step = Math.max(1, Math.ceil(pts.length / (W < 520 ? 4 : 7)));
    pts.forEach((p, i) => { if (i % step && i !== pts.length - 1) return; g += `<text x="${p.x}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(dShort.format(toDate(p.k)))}</text>`; });
    return g;
  }
  function hover(f, pts, unit, mark) {
    const { svg, tip, W } = f;
    svg.onpointermove = (ev) => {
      const x = ev.clientX - svg.getBoundingClientRect().left;
      let best = pts[0]; pts.forEach((p) => { if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p; });
      svg.querySelector('.hov').innerHTML = mark(best);
      tip.style.display = 'block'; tip.style.left = `${Math.min(Math.max(best.x, 80), W - 80)}px`; tip.style.top = `${best.y}px`;
      tip.textContent = `${dLong.format(toDate(best.k))}: ${nf.format(best.v)} ${unit}`;
    };
    svg.onpointerleave = () => { tip.style.display = 'none'; svg.querySelector('.hov').innerHTML = ''; };
  }
  function drawLine(sel, data, unit) {
    const f = frame(sel); const { W, H, m } = f; if (!W || !data.length) return;
    const maxY = niceMax(Math.max(...data.map((d) => d.v), 1)); const iw = W - m.l - m.r; const ih = H - m.t - m.b;
    const pts = data.map((d, i) => ({ ...d, x: m.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw), y: m.t + ih - (d.v / maxY) * ih }));
    const last = pts[pts.length - 1];
    f.svg.innerHTML = `${axes(f, pts, maxY)}<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${last.x}" cy="${last.y}" r="4" fill="var(--accent)" stroke="#fff" stroke-width="2"/><g class="hov"></g>`;
    hover(f, pts, unit, (p) => `<line x1="${p.x}" x2="${p.x}" y1="${m.t}" y2="${H - m.b}" stroke="var(--muted)" stroke-dasharray="3 3"/><circle cx="${p.x}" cy="${p.y}" r="5" fill="var(--accent)" stroke="#fff" stroke-width="2"/>`);
  }
  function drawBars(sel, data, unit) {
    const f = frame(sel); const { W, H, m } = f; if (!W || !data.length) return;
    const maxY = niceMax(Math.max(...data.map((d) => d.v), 1)); const iw = W - m.l - m.r; const ih = H - m.t - m.b;
    const slot = iw / data.length; const bw = Math.max(2, Math.min(18, slot - 2));
    const pts = data.map((d, i) => ({ ...d, x: m.l + slot * i + slot / 2, y: m.t + ih - (d.v / maxY) * ih }));
    const bars = pts.map((p) => { const h = m.t + ih - p.y; if (!h) return ''; const r = Math.min(4, bw / 2, h); const x0 = p.x - bw / 2; const x1 = p.x + bw / 2; return `<path d="M${x0},${m.t + ih} V${p.y + r} Q${x0},${p.y} ${x0 + r},${p.y} H${x1 - r} Q${x1},${p.y} ${x1},${p.y + r} V${m.t + ih} Z" fill="var(--accent)"/>`; }).join('');
    f.svg.innerHTML = `${axes(f, pts, maxY)}${bars}<g class="hov"></g>`;
    hover(f, pts, unit, (p) => `<rect x="${p.x - slot / 2}" y="${m.t}" width="${slot}" height="${ih}" fill="var(--accent)" opacity=".08"/>`);
  }
  new ResizeObserver(() => { if (state.data && !$('#dashView').hidden) renderApp(); }).observe(document.body);

  /* ---------- Navigasi (#id-aplikasi) ---------- */
  function route() {
    const id = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (id && /^[a-z0-9-]{2,40}$/.test(id)) loadApp(id); else loadHome();
  }
  window.addEventListener('hashchange', () => { if (!$('#loginView').hidden) return; route(); });
  api('me').then((j) => { state.email = j.email; $('#whoEmail').textContent = j.email; route(); }).catch(() => show('loginView'));
})();
