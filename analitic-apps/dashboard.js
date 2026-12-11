/* Analitik Keluarga Bertumbuh — panel admin */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BOOKS = { kejadian: 'Kejadian', mazmur: 'Mazmur', amsal: 'Amsal', matius: 'Matius', markus: 'Markus', lukas: 'Lukas', yohanes: 'Yohanes', roma: 'Roma', efesus: 'Efesus', filipi: 'Filipi', yakobus: 'Yakobus' };
  const bookName = (s) => BOOKS[s] || s;
  const nf = new Intl.NumberFormat('id-ID');
  const dShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  const dLong = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const toDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  let state = { email: '', days: 30, data: null, apk: null };

  async function api(action, opts = {}) {
    const r = await fetch(`api.php?action=${action}${opts.query || ''}`, {
      method: opts.body ? 'POST' : (opts.method || 'GET'),
      credentials: 'same-origin',
      headers: opts.body || opts.method === 'POST' ? { 'Content-Type': 'application/json', 'X-KB-Panel': '1' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || `Galat ${r.status}`); e.status = r.status; throw e; }
    return j;
  }

  /* ---------- Login ---------- */
  function msg(text, kind) { const el = $('#loginMsg'); el.hidden = !text; el.textContent = text || ''; el.className = `msg ${kind || ''}`; }
  function showLogin() { $('#loginView').hidden = false; $('#dashView').hidden = true; $('#who').hidden = true; setTimeout(() => $('#email').focus(), 50); }
  async function requestCode() {
    const email = $('#email').value.trim();
    if (!email) return;
    $('#sendBtn').disabled = $('#resendBtn').disabled = true;
    msg('Mengirim kode…');
    try {
      const j = await api('request', { body: { email } });
      state.email = email;
      $('#emailForm').hidden = true; $('#codeForm').hidden = false;
      $('#codeInfo').textContent = `Kode dikirim ke ${email}. Berlaku 10 menit.`;
      msg(j.message, 'ok');
      setTimeout(() => $('#code').focus(), 50);
    } catch (e) { msg(e.message, 'err'); }
    $('#sendBtn').disabled = $('#resendBtn').disabled = false;
  }
  $('#emailForm').addEventListener('submit', (e) => { e.preventDefault(); requestCode(); });
  $('#resendBtn').addEventListener('click', requestCode);
  $('#backBtn').addEventListener('click', () => { $('#codeForm').hidden = true; $('#emailForm').hidden = false; msg(''); });
  $('#codeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#verifyBtn').disabled = true;
    try {
      const j = await api('verify', { body: { email: state.email, code: $('#code').value } });
      state.email = j.email; $('#code').value = ''; msg('');
      showDash();
    } catch (err) { msg(err.message, 'err'); }
    $('#verifyBtn').disabled = false;
  });
  $('#logoutBtn').addEventListener('click', async () => { try { await api('logout', { method: 'POST' }); } catch (e) { /* abaikan */ } showLogin(); });

  /* ---------- Dasbor ---------- */
  function showDash() {
    $('#loginView').hidden = true; $('#dashView').hidden = false; $('#who').hidden = false;
    $('#whoEmail').textContent = state.email;
    load();
  }
  document.querySelectorAll('.range button').forEach((b) => b.addEventListener('click', () => {
    state.days = Number(b.dataset.days);
    document.querySelectorAll('.range button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    load();
  }));

  async function load() {
    $('#updated').textContent = 'Memuat data…';
    try {
      state.data = await api('stats', { query: `&days=${state.days}` });
      render();
    } catch (e) {
      if (e.status === 401) return showLogin();
      $('#updated').textContent = `Gagal memuat: ${e.message}`;
    }
    if (!state.apk) loadApk();
  }

  async function loadApk() {
    try {
      const r = await fetch('https://api.github.com/repos/ronald2103-bit/keluarga-bertumbuh/releases?per_page=100');
      const list = await r.json();
      state.apk = Array.isArray(list) ? list.reduce((n, rel) => n + (rel.assets || []).reduce((m, a) => m + (a.download_count || 0), 0), 0) : null;
    } catch (e) { state.apk = null; }
    if (state.data) renderTiles();
  }

  function renderTiles() {
    const d = state.data;
    const tiles = [
      ['Aktif hari ini', nf.format(d.activeToday), 'perangkat'],
      ['Aktif 7 hari terakhir', nf.format(d.active7), 'perangkat'],
      [`Pasal selesai (${d.days} hari)`, nf.format(d.events.chapter_done), 'tanda "selesai hari ini"'],
      [`Doa bersama (${d.days} hari)`, nf.format(d.events.prayer_done), 'kali didoakan'],
      [`Perangkat (${d.days} hari)`, nf.format(d.devices), `${nf.format(d.platform.android)} Android · ${nf.format(d.platform.web)} web`],
      ['Rata-rata anggota', String(d.avgMembers).replace('.', ','), 'orang per keluarga'],
      ['Memakai mode anak', nf.format(d.kidMode), 'perangkat'],
      ['Unduhan APK', state.apk == null ? '–' : nf.format(state.apk), 'semua versi (GitHub)']
    ];
    $('#tiles').innerHTML = tiles.map(([k, v, s]) => `<div class="tile"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join('');
  }

  function render() {
    const d = state.data;
    $('#updated').textContent = `Diperbarui ${dLong.format(new Date(d.generated))}, ${new Date(d.generated).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    $('#headline').textContent = d.active7
      ? `${nf.format(d.active7)} keluarga aktif dalam 7 hari terakhir`
      : 'Belum ada pemakaian tercatat';
    renderTiles();
    drawLine('#figActive', d.series.map((x) => ({ k: x.date, v: x.active })), 'perangkat aktif');
    drawBars('#figChapters', d.series.map((x) => ({ k: x.date, v: x.chapters })), 'pasal selesai');

    const books = Object.entries(d.books || {});
    const maxB = Math.max(1, ...books.map(([, n]) => n));
    $('#books').innerHTML = books.length
      ? books.map(([b, n]) => `<div class="bar-row"><span>${esc(bookName(b))}</span><span class="bar-track"><i style="width:${(n / maxB) * 100}%"></i></span><b>${nf.format(n)}</b></div>`).join('')
      : '<p class="empty">Belum ada pasal selesai dalam rentang ini.</p>';

    const tc = Object.entries(d.topChapters || {});
    $('#topChapters').innerHTML = tc.length
      ? `<thead><tr><th>Pasal</th><th class="n">Selesai</th></tr></thead><tbody>${tc.map(([k, n]) => { const [b, c] = k.split(':'); return `<tr><td>${esc(bookName(b))} ${esc(c)}</td><td class="n">${nf.format(n)}</td></tr>`; }).join('')}</tbody>`
      : '<tbody><tr><td class="empty">Belum ada data.</td></tr></tbody>';

    $('#daily').innerHTML = `<thead><tr><th>Tanggal</th><th class="n">Aktif</th><th class="n">Pasal</th><th class="n">Doa</th></tr></thead><tbody>${[...d.series].reverse().map((x) => `<tr><td>${esc(dShort.format(toDate(x.date)))}</td><td class="n">${nf.format(x.active)}</td><td class="n">${nf.format(x.chapters)}</td><td class="n">${nf.format(x.prayers)}</td></tr>`).join('')}</tbody>`;
  }

  /* ---------- Grafik (SVG, satu seri, tooltip saat disentuh) ---------- */
  function niceMax(v) { if (v <= 4) return 4; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  function frame(sel) {
    const box = $(sel); const svg = box.querySelector('svg');
    const W = box.clientWidth; const H = box.clientHeight;
    return { box, svg, tip: box.querySelector('.tip'), W, H, m: { l: 34, r: 10, t: 10, b: 26 } };
  }
  function axes(f, pts, maxY) {
    const { W, H, m } = f; const ih = H - m.t - m.b;
    const ticks = [0, maxY / 2, maxY];
    let g = ticks.map((t) => { const y = m.t + ih - (t / maxY) * ih; return `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="var(--grid)" stroke-width="1"/><text x="${m.l - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${nf.format(t)}</text>`; }).join('');
    const step = Math.max(1, Math.ceil(pts.length / (W < 520 ? 4 : 7)));
    pts.forEach((p, i) => {
      if (i % step && i !== pts.length - 1) return;
      g += `<text x="${p.x}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--muted)">${esc(dShort.format(toDate(p.k)))}</text>`;
    });
    return g;
  }
  function hover(f, pts, unit, drawMark) {
    const { svg, tip, W, m } = f;
    svg.onpointermove = (ev) => {
      const r = svg.getBoundingClientRect(); const x = ev.clientX - r.left;
      let best = pts[0]; pts.forEach((p) => { if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p; });
      svg.querySelector('.hov').innerHTML = drawMark(best);
      tip.style.display = 'block'; tip.style.left = `${Math.min(Math.max(best.x, 70), W - 70)}px`; tip.style.top = `${best.y}px`;
      tip.textContent = `${dLong.format(toDate(best.k))}: ${nf.format(best.v)} ${unit}`;
    };
    svg.onpointerleave = () => { tip.style.display = 'none'; svg.querySelector('.hov').innerHTML = ''; };
  }
  function drawLine(sel, data, unit) {
    const f = frame(sel); const { W, H, m } = f; if (!W) return;
    const maxY = niceMax(Math.max(...data.map((d) => d.v), 1));
    const iw = W - m.l - m.r; const ih = H - m.t - m.b;
    const pts = data.map((d, i) => ({ ...d, x: m.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw), y: m.t + ih - (d.v / maxY) * ih }));
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
    const last = pts[pts.length - 1];
    f.svg.innerHTML = `${axes(f, pts, maxY)}<path d="${path}" fill="none" stroke="var(--teal)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${last.x}" cy="${last.y}" r="4" fill="var(--teal)" stroke="var(--card)" stroke-width="2"/><g class="hov"></g>`;
    hover(f, pts, unit, (p) => `<line x1="${p.x}" x2="${p.x}" y1="${m.t}" y2="${H - m.b}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 3"/><circle cx="${p.x}" cy="${p.y}" r="5" fill="var(--teal)" stroke="var(--card)" stroke-width="2"/>`);
  }
  function drawBars(sel, data, unit) {
    const f = frame(sel); const { W, H, m } = f; if (!W) return;
    const maxY = niceMax(Math.max(...data.map((d) => d.v), 1));
    const iw = W - m.l - m.r; const ih = H - m.t - m.b;
    const slot = iw / data.length; const bw = Math.max(2, Math.min(18, slot - 2));
    const pts = data.map((d, i) => ({ ...d, x: m.l + slot * i + slot / 2, y: m.t + ih - (d.v / maxY) * ih }));
    const bars = pts.map((p) => { const h = m.t + ih - p.y; if (!h) return ''; const r = Math.min(4, bw / 2, h); return `<path d="M${p.x - bw / 2},${m.t + ih} V${p.y + r} Q${p.x - bw / 2},${p.y} ${p.x - bw / 2 + r},${p.y} H${p.x + bw / 2 - r} Q${p.x + bw / 2},${p.y} ${p.x + bw / 2},${p.y + r} V${m.t + ih} Z" fill="var(--teal)"/>`; }).join('');
    f.svg.innerHTML = `${axes(f, pts, maxY)}${bars}<g class="hov"></g>`;
    hover(f, pts, unit, (p) => `<rect x="${p.x - slot / 2}" y="${m.t}" width="${slot}" height="${ih}" fill="var(--teal)" opacity=".08"/>`);
  }
  const ro = new ResizeObserver(() => { if (state.data && !$('#dashView').hidden) render(); });
  ro.observe(document.body);

  /* ---------- Mulai ---------- */
  api('me').then((j) => { state.email = j.email; showDash(); }).catch(() => showLogin());
})();
