/* =============================================================
   app.js — Tampilan & interaksi Keluarga Bertumbuh
   Bergantung pada: lai-api.js (window.LAI), family-features.js (window.Family)
   ============================================================= */
(function () {
  'use strict';

  const L = window.LAI;
  const F = window.Family;
  const { Store, Plan, Members, Devotion, Prayers, Gratitude, Notes, Favorites, Memory, Reports, Reminders, esc, initials, dateKey, parseKey } = F;

  const $ = (s, r = document) => r.querySelector(s);
  const ui = { chapter: null, devotion: null, api: { reachable: false, configured: false }, hideWords: true, loading: true };

  const fmtLong = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
  const fmtDay = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
  const shortDate = (k) => fmtShort.format(parseKey(k));

  /* ---------- Platform: Android (Capacitor) ---------- */
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const LocalNotif = isNative && Cap.Plugins ? Cap.Plugins.LocalNotifications : null;

  const AlkitabLauncher = isNative && Cap ? (Cap.Plugins && Cap.Plugins.AlkitabLauncher) || (Cap.registerPlugin ? Cap.registerPlugin('AlkitabLauncher') : null) : null;
  const PLAY_ALKITAB = 'https://play.google.com/store/apps/details?id=yuku.alkitab';
  const isAndroid = /Android/i.test(navigator.userAgent);

  /** Membuka pasal hari ini (TB) di aplikasi Alkitab Yuku — teks tampil di aplikasi itu, bisa offline. */
  async function openInAlkitab() {
    const p = Store.state.plan;
    const book = L.bookBySlug(p.book);
    const ari = (book.alkitabId << 16) | (p.chapter << 8) | 1;
    const ref = `${book.name} ${p.chapter}`;
    if (AlkitabLauncher) {
      try {
        await AlkitabLauncher.open({ ari });
        return;
      } catch (e) {
        if (confirm(`Aplikasi Alkitab belum terpasang. Pasang dari Google Play sekarang? Setelah terpasang, ${ref} akan terbuka dalam TB dan bisa dibaca offline.`)) {
          window.open(PLAY_ALKITAB, '_system');
        }
        return;
      }
    }
    if (isAndroid) {
      // Chrome Android: intent URL; bila aplikasi belum ada, diarahkan ke Google Play
      window.location.href = `intent:#Intent;action=yuku.alkitab.action.VIEW;package=yuku.alkitab;i.ari=${ari};S.browser_fallback_url=${encodeURIComponent(PLAY_ALKITAB)};end`;
      return;
    }
    toast(`Buka ${ref} di Alkitab Anda. Tombol ini langsung membuka aplikasi Alkitab di HP Android.`);
  }

  /* ---------- Statistik anonim (bisa dimatikan di pengaturan) ---------- */
  const Stats = {
    id() {
      let id = Store.state.settings.deviceId;
      if (!id) {
        const a = new Uint8Array(12);
        (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; });
        id = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
        Store.update((s) => { s.settings.deviceId = id; });
      }
      return id;
    },
    send(e, extra = {}) {
      if (Store.state.settings.statsOptOut || !/^https?:$/.test(location.protocol)) return;
      const body = JSON.stringify({ d: this.id(), e, p: isNative ? 'android' : 'web', m: Members.list().length, k: Store.state.settings.kidMode ? 1 : 0, ...extra });
      try {
        fetch('api/stats.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
      } catch (err) { /* abaikan */ }
    },
    openToday() {
      const t = dateKey();
      if (Store.state.settings.statsOpenSent === t) return;
      Store.update((s) => { s.settings.statsOpenSent = t; });
      this.send('open');
    }
  };

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function avatar(m, sm) {
    if (!m) return '';
    return `<span class="avatar${sm ? ' sm' : ''}" style="background:${esc(m.color)}" aria-hidden="true">${esc(initials(m.name))}</span>`;
  }
  function memberName(id) {
    const m = Members.byId(id);
    return m ? m.name : 'Keluarga';
  }
  function memberOptions(selected, withFamily) {
    const opts = withFamily ? [`<option value="">Seluruh keluarga</option>`] : [];
    Members.list().forEach((m) => opts.push(`<option value="${esc(m.id)}"${m.id === selected ? ' selected' : ''}>${esc(m.name)}</option>`));
    return opts.join('');
  }

  /* ---------- Nama keluarga ---------- */
  function cleanFam(v) {
    return String(v || '').trim().replace(/^keluarga\s+/i, '');
  }
  function fam() {
    return cleanFam(Store.state.settings.familyName);
  }
  /** "Keluarga Eirene" atau, bila kosong, kata pengganti (mis. "keluarga kami"). */
  function famLabel(fallback = 'keluarga kami') {
    return fam() ? `Keluarga ${fam()}` : fallback;
  }
  function joinNames(names) {
    if (names.length <= 1) return names.join('');
    return `${names.slice(0, -1).join(', ')} dan ${names[names.length - 1]}`;
  }
  function salam() {
    const h = new Date().getHours();
    return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
  }
  function greetingFor(name) {
    const n = cleanFam(name);
    return n ? `${salam()}, Keluarga ${n}!` : `${salam()}, keluarga!`;
  }

  /* ---------- Header / sapaan ---------- */
  function renderHeader() {
    const now = new Date();
    $('#greeting').textContent = greetingFor(fam());
    $('#familyEdit').textContent = fam() ? 'Ubah nama keluarga' : '✎ Tulis nama keluarga Anda';
    document.title = fam() ? `Keluarga ${fam()} · Keluarga Bertumbuh` : 'Keluarga Bertumbuh';
    $('#todayDate').textContent = fmtLong.format(now);

    // Kalimat pembuka yang menyebut nama anggota
    const all = Members.list();
    const readIds = new Set(Members.readsOn());
    const sudah = all.filter((m) => readIds.has(m.id)).map((m) => m.name);
    const belum = all.filter((m) => !readIds.has(m.id)).map((m) => m.name);
    let lead;
    if (Store.state.plan.done && !belum.length) lead = `Seluruh ${famLabel('keluarga')} sudah membaca hari ini. Puji Tuhan, terima kasih sudah bertumbuh bersama!`;
    else if (sudah.length && belum.length) lead = `${joinNames(sudah)} sudah membaca. Yuk, ajak ${joinNames(belum)} ikut membaca hari ini.`;
    else if (sudah.length) lead = `${joinNames(sudah)} sudah membaca. Tinggal tandai bacaan hari ini selesai.`;
    else if (Store.state.plan.done) lead = 'Bacaan hari ini sudah selesai. Tandai siapa saja yang ikut membaca di daftar anggota.';
    else lead = `Satu pasal hari ini untuk ${joinNames(all.map((m) => m.name))} — dibaca, direnungkan, dan didoakan bersama.`;
    $('#heroLead').textContent = lead;
    const reads = Members.readsOn().length;
    $('#heroStats').innerHTML = `
      <div><dt>Hari beruntun</dt><dd>${Plan.streak()}</dd></div>
      <div><dt>Pasal selesai</dt><dd>${Store.state.history.length}</dd></div>
      <div><dt>Sudah membaca</dt><dd>${reads}/${Members.list().length}</dd></div>`;
    $('#year').textContent = now.getFullYear();
  }

  function renderBanner() {
    const el = $('#apiBanner');
    const a = ui.api;
    el.className = 'banner';
    const ch = ui.chapter;
    if (ch && ch.provider === 'offline') {
      el.className = 'banner show ok';
      el.innerHTML = 'Teks Alkitab dibaca dari penyimpanan perangkat ini — tidak perlu internet.';
    } else if (ch && ch.error && a.configured) {
      // Hanya muncul bila sumber teks sudah diatur pengelola tetapi gagal dimuat.
      el.className = 'banner show warn';
      el.innerHTML = `Teks Alkitab online belum bisa dimuat (${esc(ch.error)}). Silakan baca dari Alkitab Anda.`;
    }
  }

  /* ---------- Bacaan ---------- */
  function fillBookSelects() {
    const opts = L.BOOKS.map((b) => `<option value="${b.slug}">${esc(b.name)}</option>`).join('');
    $('#bookSelect').innerHTML = opts;
    $('#settingsBook').innerHTML = opts;
    $('#bookSelect').value = Store.state.plan.book;
  }

  async function loadChapter() {
    ui.loading = true;
    renderReading();
    const p = Store.state.plan;
    ui.chapter = await L.getChapter(p.book, p.chapter, ui.api);
    ui.loading = false;
    buildDevotion();
    renderBanner();
    $('#footerAttribution').textContent = ui.chapter.source === 'api' && ui.chapter.attribution ? ui.chapter.attribution : L.CONFIG.attribution;
    renderReading();
    renderDevotion();
    renderPrayer();
    renderMemory();
    renderNotes();
  }

  function buildDevotion() {
    if (!ui.chapter) return;
    const kid = Store.state.settings.kidMode;
    const d = Devotion.build(ui.chapter, { kid });
    const names = joinNames(Members.list().map((m) => m.name));
    const label = famLabel();
    // Doa menyebut nama keluarga dan setiap anggota
    d.prayer = d.prayer.map((l) => l.replace(/keluarga kami/gi, label));
    const blessing = kid
      ? `Tuhan, jagalah ${names} ya. Kami sayang Engkau.`
      : `Berkatilah ${names}, supaya ${label} terus bertumbuh bersama di dalam Engkau.`;
    const requests = Prayers.list().filter((p) => p.status === 'aktif').slice(0, 6).map((p) => p.text.replace(/[.\s]+$/, ''));
    if (requests.length) {
      d.prayer.splice(d.prayer.length - 1, 0, kid
        ? `Tuhan, kami juga berdoa untuk ${joinNames(requests)}.`
        : `Kami juga membawa pokok doa ${label}: ${joinNames(requests)}. Engkau tahu yang terbaik.`);
    }
    d.prayer.splice(d.prayer.length - 1, 0, blessing);
    d.questions = d.questions.map((q) => (fam() ? q.replace(/keluarga kita/gi, `Keluarga ${fam()}`) : q));
    ui.devotion = d;
  }

  function renderReading() {
    const p = Store.state.plan;
    const book = L.bookBySlug(p.book);
    $('#bookSelect').value = p.book;
    $('#readingTitle').textContent = `${book.name} ${p.chapter}`;
    const scr = $('#scripture');
    const note = $('#sourceNote');
    if (ui.loading || !ui.chapter) {
      $('#readingSub').textContent = 'Memuat bacaan…';
      scr.innerHTML = '<div class="skeleton"></div><div class="skeleton" style="width:85%"></div><div class="skeleton" style="width:92%"></div>';
      note.hidden = true;
      return;
    }
    const ch = ui.chapter;
    const d = ui.devotion;
    $('#readingSub').textContent = `${ch.infoTitle || ch.title || d.title} · Tema: ${d.themeLabel} · Pasal ${p.chapter} dari ${book.chapters}`;

    note.hidden = true;

    if (!ch.verses.length) {
      scr.innerHTML = `<div class="read-prompt">
          <p class="read-ref">${esc(book.name)} ${p.chapter}</p>
          <p>Bacalah pasal ini bersama dari Alkitab Terjemahan Baru (TB) — lewat tombol di bawah untuk membuka aplikasi Alkitab di HP, atau dari Alkitab keluarga.</p>
          <p class="muted small">Setelah membaca, kembali ke sini untuk renungan, diskusi, dan doa bersama.</p>
        </div>`;
    } else {
      const keyNum = d.keyVerse && d.keyVerse.num;
      scr.innerHTML = ch.verses.map((v) => {
        const fav = Favorites.is(ch.book, ch.chapter, v.num);
        return `<p class="verse${fav ? ' is-fav' : ''}${v.num === keyNum ? ' is-key' : ''}">
          <button class="fav" type="button" data-action="fav" data-verse="${esc(v.num)}" aria-pressed="${fav}" aria-label="${fav ? 'Hapus' : 'Tandai'} ayat ${esc(v.num)} sebagai favorit">${fav ? '★' : '☆'}</button>
          <span class="vnum">${esc(v.num)}</span><span class="vtext">${esc(v.text)}</span></p>`;
      }).join('');
    }
    $('#attribution').textContent = ch.source === 'api' ? ch.attribution || L.CONFIG.attribution : '';
    $('#attribution').hidden = ch.source !== 'api';
    $('#tbNote').hidden = !ch.verses.length;

    $('#openAlkitabLabel').textContent = `Baca ${book.name} ${p.chapter} (TB) di aplikasi Alkitab`;
    const btn = $('#markDone');
    btn.classList.toggle('done', p.done);
    btn.textContent = p.done ? '✓ Selesai hari ini (batalkan)' : 'Tandai selesai hari ini';
    btn.setAttribute('aria-pressed', String(p.done));
  }

  /* ---------- Ceklis harian (kalender bulan) ---------- */
  const fmtMonth = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
  function renderCalendar() {
    if (!ui.calMonth) { const n = new Date(); ui.calMonth = new Date(n.getFullYear(), n.getMonth(), 1); }
    const m = ui.calMonth;
    const today = dateKey();
    const byDate = {};
    Store.state.history.forEach((h) => { (byDate[h.date] = byDate[h.date] || []).push(h); });
    $('#calTitle').textContent = fmtMonth.format(m);
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const lead = (m.getDay() + 6) % 7; // Senin di kolom pertama
    const cells = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => `<span class="dow">${d}</span>`);
    for (let i = 0; i < lead; i++) cells.push('<span class="day blank-day"></span>');
    let count = 0;
    for (let d = 1; d <= days; d++) {
      const k = dateKey(new Date(m.getFullYear(), m.getMonth(), d));
      const list = byDate[k] || [];
      if (list.length) count++;
      const allPast = list.length && list.every((h) => h.imported);
      const cls = ['day', list.length ? (allPast ? 'past-read' : 'read') : '', k === today ? 'today' : '', k > today ? 'future' : ''].join(' ');
      const label = list.length ? `${d}: ${list.map((h) => `${h.bookName} ${h.chapter}`).join(', ')}` : `${d}: belum ada bacaan`;
      cells.push(`<span class="${cls}" title="${esc(label)}" aria-label="${esc(label)}">${d}</span>`);
    }
    $('#calGrid').innerHTML = cells.join('');
    $('#calSummary').textContent = `${count} hari membaca di bulan ini. Hijau tua: dicatat di aplikasi · hijau muda: bacaan sebelum aplikasi.`;
  }

  /* ---------- Bacaan sebelum memakai aplikasi ---------- */
  function openPast() {
    const p = Store.state.plan;
    $('#pastBook').innerHTML = L.BOOKS.map((b) => `<option value="${b.slug}">${esc(b.name)}</option>`).join('');
    $('#pastBook').value = p.book;
    const to = Math.max(1, p.chapter - 1);
    $('#pastFrom').value = 1;
    $('#pastTo').value = to;
    $('#pastStart').value = F.addDays(dateKey(), -to);
    $('#pastList').hidden = true;
    openSettings();
    setTimeout(() => $('#pastBox').scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  }
  /** Tanggal mulai bawaan: pasal terakhir jatuh pada hari kemarin. */
  function defaultPastStart() {
    const from = Math.max(1, parseInt($('#pastFrom').value, 10) || 1);
    const to = Math.max(from, parseInt($('#pastTo').value, 10) || from);
    return F.addDays(dateKey(), -(to - from + 1));
  }
  function buildPastRows() {
    const book = L.bookBySlug($('#pastBook').value);
    let from = Math.max(1, parseInt($('#pastFrom').value, 10) || 1);
    let to = Math.min(book.chapters, Math.max(from, parseInt($('#pastTo').value, 10) || from));
    from = Math.min(from, to);
    $('#pastFrom').value = from;
    $('#pastTo').value = to;
    if (!ui.pastStartTouched || !$('#pastStart').value) $('#pastStart').value = defaultPastStart();
    const start = $('#pastStart').value;
    const rows = [];
    for (let c = from; c <= to; c++) {
      const date = F.addDays(start, c - from);
      const info = L.chapterInfo(book.slug, c);
      rows.push(`<li data-chapter="${c}">
        <input type="checkbox" class="past-check" checked aria-label="${esc(book.name)} ${c} sudah dibaca">
        <input type="date" class="past-date" value="${date}" max="${dateKey()}" aria-label="Tanggal membaca ${esc(book.name)} ${c}">
        <span class="past-ref"><strong>${esc(book.name)} ${c}</strong>${info.title ? ` <span class="muted small">· ${esc(info.title)}</span>` : ''}</span></li>`);
    }
    $('#pastRows').innerHTML = rows.join('');
    $('#pastCount').textContent = `${to - from + 1} pasal · satu pasal per hari mulai ${shortDate(start)}. Ubah tanggal atau hapus centang bila ada hari yang terlewat.`;
    $('#pastList').hidden = false;
  }
  function savePast() {
    const book = L.bookBySlug($('#pastBook').value);
    const today = dateKey();
    const rows = [...document.querySelectorAll('#pastRows li')]
      .filter((li) => $('.past-check', li).checked)
      .map((li) => {
        const c = Number(li.dataset.chapter);
        const info = L.chapterInfo(book.slug, c);
        const date = $('.past-date', li).value || today;
        return { date: date > today ? today : date, book: book.slug, bookName: book.name, chapter: c, title: info.title, theme: info.theme };
      });
    if (!rows.length) { toast('Belum ada hari yang dicentang.'); return; }
    Plan.importPast(rows, { allMembers: $('#pastAllMembers').checked });
    const last = Math.max(...rows.map((r) => r.chapter));
    let moved = '';
    if ($('#pastContinue').checked && !Store.state.plan.done) {
      if (last < book.chapters) {
        Plan.setBook(book.slug, last + 1);
        moved = ` Rencana baca dilanjutkan dari ${book.name} ${last + 1}.`;
      } else {
        const next = L.BOOKS[(L.BOOKS.indexOf(book) + 1) % L.BOOKS.length];
        Plan.setBook(next.slug, 1);
        moved = ` Rencana baca dilanjutkan dari ${next.name} 1.`;
      }
      loadChapter();
    }
    $('#pastList').hidden = true;
    renderAll();
    toast(`${rows.length} pasal ditambahkan ke riwayat.${moved}`);
  }

  /* ---------- Progres & anggota ---------- */
  function renderProgress() {
    $('#weekDots').innerHTML = Reports.weekDots().map((d) => `
      <li class="${d.done ? 'done' : ''} ${d.today ? 'today' : ''} ${d.future ? 'future' : ''}">
        ${esc(fmtDay.format(parseKey(d.date)))}
        <span class="dot" aria-label="${d.done ? 'selesai' : 'belum'}">✓</span>
      </li>`).join('');
    const w = Reports.weekly();
    $('#progressStats').innerHTML = `
      <div><strong>${w.chapters}</strong><span>pasal / 7 hari</span></div>
      <div><strong>${w.streak}</strong><span>hari beruntun</span></div>
      <div><strong>${Store.state.history.length}</strong><span>total pasal</span></div>`;
    const hist = [...Store.state.history].sort((a, b) => b.date.localeCompare(a.date) || b.chapter - a.chapter).slice(0, 60);
    renderCalendar();
    $('#historyList').innerHTML = hist.length
      ? hist.map((h) => `<li><span>${esc(h.bookName)} ${h.chapter}${h.theme ? ` · <span class="muted">${esc(Devotion.themeLabel(h.theme))}</span>` : ''}${h.imported ? '<span class="tag">sebelum aplikasi</span>' : ''}</span>
          <span><time datetime="${h.date}">${esc(shortDate(h.date))}</time><button class="del hist-del" type="button" data-action="history-delete" data-date="${h.date}" data-book="${esc(h.book)}" data-chapter="${h.chapter}" aria-label="Hapus ${esc(h.bookName)} ${h.chapter} dari riwayat">✕</button></span></li>`).join('')
      : '<li class="empty-li">Belum ada riwayat. Tandai bacaan pertama hari ini!</li>';
  }

  function renderMembers() {
    const reads = new Set(Members.readsOn());
    $('#memberList').innerHTML = Members.list().map((m) => {
      const on = reads.has(m.id);
      return `<li class="member">${avatar(m)}
        <span class="member-name"><strong>${esc(m.name)}</strong><span>${m.role === 'anak' ? 'Anak' : 'Dewasa'}</span></span>
        <button class="read-toggle" type="button" data-action="toggle-read" data-id="${esc(m.id)}" aria-pressed="${on}">${on ? '✓ Sudah baca' : 'Belum'}</button></li>`;
    }).join('');
    ['#prayerMember', '#gratitudeMember', '#noteMember'].forEach((sel) => {
      const el = $(sel);
      const cur = el.value;
      el.innerHTML = memberOptions(cur, sel !== '#gratitudeMember');
      if (cur && Members.byId(cur)) el.value = cur;
    });
  }

  /* ---------- Renungan ---------- */
  function renderDevotion() {
    const d = ui.devotion;
    if (!d) return;
    $('#devotionTitle').textContent = Store.state.settings.kidMode ? `Cerita hari ini: ${d.title}` : `Renungan: ${d.title}`;
    $('#themePill').textContent = `Tema hari ini: ${d.themeLabel}`;
    $('#devotionSummary').textContent = d.summary;
    const kv = d.keyVerse;
    $('#keyVerse').innerHTML = kv && kv.text
      ? `${esc(kv.text)}<cite>Ayat utama · ${esc(kv.ref)}</cite>`
      : `Cari dan baca bersama ayat utama hari ini di Alkitab Anda.<cite>Ayat utama · ${esc(kv ? kv.ref : d.ref)}</cite>`;
    $('#questionList').innerHTML = d.questions.map((q) => `<li>${esc(q)}</li>`).join('');
  }

  /* ---------- Doa ---------- */
  function renderPrayer() {
    buildDevotion(); // doa selalu mengikuti pasal, nama keluarga, dan pokok doa terbaru
    const d = ui.devotion;
    if (d) {
      $('#prayerTitle').textContent = fam() ? `Doa Keluarga ${fam()} · ${d.themeLabel}` : `Doa bersama · ${d.themeLabel}`;
      $('#prayerText').innerHTML = d.prayer.map((l) => `<p>${esc(l)}</p>`).join('');
    }
    const prayed = Prayers.prayedToday();
    const btn = $('#prayedBtn');
    btn.classList.toggle('done', prayed);
    btn.textContent = prayed ? '✓ Sudah didoakan hari ini (batalkan)' : 'Doa ini sudah dilakukan';
    btn.setAttribute('aria-pressed', String(prayed));

    const list = Prayers.list();
    $('#prayerList').innerHTML = list.length
      ? list.map((p) => `<li class="item${p.status === 'terjawab' ? ' answered' : ''}">
          ${avatar(Members.byId(p.memberId), true) || '<span class="avatar sm" style="background:#9aa7a4">K</span>'}
          <div class="item-body"><span class="item-text">${esc(p.text)}</span>
            <span class="item-meta">${esc(memberName(p.memberId))} · ${esc(shortDate(p.date))}${p.status === 'terjawab' ? ` · <span class="tag">Terjawab ${esc(shortDate(p.answeredDate))}</span>` : ''}</span></div>
          <div class="item-actions">
            <button class="chip-btn${p.status === 'terjawab' ? ' on' : ''}" type="button" data-action="prayer-answered" data-id="${esc(p.id)}">${p.status === 'terjawab' ? 'Aktifkan lagi' : 'Terjawab'}</button>
            <button class="del" type="button" data-action="prayer-delete" data-id="${esc(p.id)}" aria-label="Hapus pokok doa">✕</button>
          </div></li>`).join('')
      : '<li class="empty-li">Belum ada pokok doa. Tambahkan yang ingin didoakan bersama.</li>';
  }

  /* ---------- Hafalan anak ---------- */
  function renderMemory() {
    const kid = Store.state.settings.kidMode;
    const card = $('#hafalan');
    card.hidden = !kid;
    if (!kid || !ui.devotion) return;
    const kv = ui.devotion.keyVerse;
    const kids = Members.list();
    if (!kv || !kv.text) {
      const ref = kv ? kv.ref : ui.devotion.ref;
      const doneRef = Memory.forRef(ref);
      $('#memoryBody').innerHTML = `
        <p class="memory-verse">${esc(ref)}</p>
        <ol class="questions">
          <li>Cari ayat ini di Alkitab (TB).</li>
          <li>Baca keras-keras bersama tiga kali.</li>
          <li>Tutup Alkitab, lalu coba ucapkan tanpa melihat. Siapa yang bisa?</li>
        </ol>
        <div class="memory-actions">
          <select id="memoryMember" aria-label="Siapa yang sudah hafal">${kids.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select>
          <button class="btn primary" type="button" data-action="memory-done">Aku sudah hafal! ⭐</button>
        </div>
        <div class="badges">${doneRef.map((m) => `<span class="badge">${avatar(Members.byId(m.memberId), true)}${esc(memberName(m.memberId))} hafal ⭐</span>`).join('')}</div>`;
      return;
    }
    const words = kv.text.split(/\s+/);
    const shown = words.map((w, i) => (ui.hideWords && i % 3 === 1 && w.replace(/[^\p{L}]/gu, '').length > 2 ? `<span class="blank" aria-label="kata tersembunyi">${esc(w)}</span>` : esc(w))).join(' ');
    const done = Memory.forRef(kv.ref);
    $('#memoryBody').innerHTML = `
      <p class="muted">Baca ayat ini bersama. Lalu coba ucapkan dengan kata yang hilang — siapa yang bisa?</p>
      <p class="memory-verse">${shown}</p>
      <p class="small muted">${esc(kv.ref)}</p>
      <div class="memory-actions">
        <button class="btn soft" type="button" data-action="memory-reveal">${ui.hideWords ? 'Tampilkan semua kata' : 'Sembunyikan beberapa kata'}</button>
        <select id="memoryMember" aria-label="Siapa yang sudah hafal">${kids.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select>
        <button class="btn primary" type="button" data-action="memory-done">Aku sudah hafal! ⭐</button>
      </div>
      <div class="badges">${done.map((m) => `<span class="badge">${avatar(Members.byId(m.memberId), true)}${esc(memberName(m.memberId))} hafal ⭐</span>`).join('')}</div>`;
  }

  /* ---------- Syukur ---------- */
  function renderGratitude() {
    const list = Gratitude.list().slice(0, 40);
    $('#gratitudeList').innerHTML = list.length
      ? list.map((g) => `<li class="sticky">${esc(g.text)}
          <span class="who">${avatar(Members.byId(g.memberId), true)}${esc(memberName(g.memberId))} · ${esc(shortDate(g.date))}</span>
          <button class="del" type="button" data-action="gratitude-delete" data-id="${esc(g.id)}" aria-label="Hapus catatan syukur">✕</button></li>`).join('')
      : '<li class="empty-li">Papan masih kosong. Apa yang kalian syukuri hari ini?</li>';
  }

  /* ---------- Catatan & favorit ---------- */
  function renderNotes() {
    const p = Store.state.plan;
    const key = `${p.book}:${p.chapter}`;
    const filter = $('#noteFilter').value;
    const notes = Notes.list(filter === 'chapter' ? key : null);
    $('#noteList').innerHTML = notes.length
      ? notes.map((n) => `<li class="item">
          ${n.memberId ? avatar(Members.byId(n.memberId), true) : '<span class="avatar sm" style="background:#9aa7a4">K</span>'}
          <div class="item-body"><span class="tag${n.scope === 'pribadi' ? ' coral' : ''}">${n.scope === 'pribadi' ? 'Pribadi' : 'Keluarga'}</span><span class="tag">${esc(n.ref)}</span>
            <div>${esc(n.text).replace(/\n/g, '<br>')}</div>
            <span class="item-meta">${esc(n.memberId ? memberName(n.memberId) : 'Keluarga')} · ${esc(shortDate(n.date))}</span></div>
          <button class="del" type="button" data-action="note-delete" data-id="${esc(n.id)}" aria-label="Hapus catatan">✕</button></li>`).join('')
      : `<li class="empty-li">${filter === 'chapter' ? 'Belum ada catatan untuk pasal ini.' : 'Belum ada catatan.'}</li>`;

    const favs = Favorites.list().slice(0, 30);
    $('#favoriteList').innerHTML = favs.length
      ? favs.map((f) => `<li class="item"><span aria-hidden="true">★</span>
          <div class="item-body"><strong>${esc(f.ref)}</strong><div class="small">${esc(f.text)}</div><span class="item-meta">${esc(shortDate(f.date))}</span></div>
          <button class="del" type="button" data-action="fav-delete" data-id="${esc(f.id)}" aria-label="Hapus favorit">✕</button></li>`).join('')
      : '<li class="empty-li">Belum ada ayat favorit.</li>';
  }

  /* ---------- Laporan mingguan ---------- */
  function renderWeekly() {
    const w = Reports.weekly();
    const members = Members.list();
    const maxCount = Math.max(1, ...members.map((m) => w.memberCounts[m.id] || 0));
    $('#weeklyTitle').textContent = `${fam() ? `Keluarga ${fam()} · ` : ''}7 hari terakhir · ${shortDate(w.start)} – ${shortDate(w.end)}`;
    $('#weeklyBody').innerHTML = `
      <div class="stat"><strong>${w.chapters}</strong><span>pasal selesai</span></div>
      <div class="stat"><strong>${w.consistentDays}/7</strong><span>hari konsisten</span></div>
      <div class="stat"><strong>${w.prayersDone}</strong><span>doa bersama</span></div>
      <div class="stat"><strong>${w.gratitude}</strong><span>catatan syukur</span></div>
      <div class="weekly-block"><h3>Anggota yang ikut membaca</h3><ul>
        ${members.map((m) => {
          const c = w.memberCounts[m.id] || 0;
          return `<li class="member-row-stat">${avatar(m, true)}<span>${esc(m.name)}<span class="bar"><i style="width:${Math.round((c / maxCount) * 100)}%"></i></span></span><strong>${c}×</strong></li>`;
        }).join('')}</ul></div>
      <div class="weekly-block"><h3>Tema doa minggu ini</h3>
        ${w.prayerThemes.length ? `<ul>${w.prayerThemes.map((t) => `<li><span class="tag coral">${esc(t)}</span></li>`).join('')}</ul>` : '<p class="small muted">Belum ada doa bersama minggu ini.</p>'}
        <p class="small muted">${w.newRequests} pokok doa baru · ${w.answered} terjawab</p></div>
      <div class="weekly-block" style="grid-column:1/-1"><h3>Ayat favorit minggu ini</h3>
        ${w.favorites.length ? `<ul>${w.favorites.map((f) => `<li><strong>${esc(f.ref)}</strong> — <span class="small">${esc(f.text.slice(0, 140))}${f.text.length > 140 ? '…' : ''}</span></li>`).join('')}</ul>` : '<p class="small muted">Tandai ayat dengan ☆ di kartu bacaan.</p>'}</div>`;
  }

  /* ---------- Pengingat ---------- */
  function renderReminder() {
    const st = Store.state.settings;
    $('#reminderTime').value = st.reminderTime;
    $('#reminderBtn').textContent = st.reminderOn ? 'Matikan pengingat' : 'Aktifkan pengingat';
    let msg;
    if (!st.reminderOn) msg = 'Pengingat belum aktif.';
    else if (isNative) msg = `Aktif: notifikasi Android setiap hari pukul ${st.reminderTime}.`;
    else if (Reminders.permission() === 'granted') msg = `Aktif: notifikasi browser pukul ${st.reminderTime} (saat aplikasi terbuka di browser).`;
    else msg = `Aktif sebagai pengingat di layar pukul ${st.reminderTime}. Notifikasi browser tidak diizinkan atau tidak didukung.`;
    $('#reminderStatus').textContent = msg;
  }

  async function scheduleNative(on, time) {
    if (!LocalNotif) return false;
    try {
      await LocalNotif.cancel({ notifications: [{ id: 1001 }] }).catch(() => {});
      if (!on) return true;
      const perm = await LocalNotif.requestPermissions();
      if (perm.display !== 'granted') return false;
      const [hour, minute] = time.split(':').map(Number);
      await LocalNotif.schedule({
        notifications: [{
          id: 1001,
          title: fam() ? `Keluarga ${fam()}, waktunya baca Alkitab` : 'Waktunya baca Alkitab bersama',
          body: 'Satu pasal hari ini menunggu keluarga. Yuk berkumpul!',
          schedule: { on: { hour, minute }, allowWhileIdle: true }
        }]
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function onReminderDue() {
    const p = Store.state.plan;
    const ref = `${L.bookBySlug(p.book).name} ${p.chapter}`;
    if (isNative) return; // Android sudah menjadwalkan notifikasi sendiri
    Reminders.notify(fam() ? `Keluarga ${fam()}, waktunya baca Alkitab` : 'Waktunya baca Alkitab bersama', `Bacaan hari ini: ${ref}.`).then((ok) => {
      if (!ok) toast(`⏰ Waktunya baca bersama: ${ref}`);
    });
  }

  /* ---------- Dialog pengaturan ---------- */
  function memberRowsHTML(rows) {
    return rows.map((m, i) => `
      <div class="member-row" data-id="${esc(m.id || '')}" data-color="${esc(m.color || '')}">
        <span class="avatar" style="background:${esc(m.color || Members.COLORS[i % Members.COLORS.length])}">${esc(initials(m.name))}</span>
        <input type="text" class="m-name" maxlength="30" value="${esc(m.name)}" aria-label="Nama anggota ${i + 1}">
        <select class="m-role" aria-label="Peran anggota ${i + 1}">
          <option value="dewasa"${m.role !== 'anak' ? ' selected' : ''}>Dewasa</option>
          <option value="anak"${m.role === 'anak' ? ' selected' : ''}>Anak</option>
        </select>
      </div>`).join('');
  }
  function readRows() {
    return [...document.querySelectorAll('#memberRows .member-row')].map((r) => ({
      id: r.dataset.id,
      color: r.dataset.color,
      name: $('.m-name', r).value,
      role: $('.m-role', r).value
    }));
  }
  function openSettings() {
    const s = Store.state;
    $('#familyName').value = s.settings.familyName;
    $('#statsOn').checked = !s.settings.statsOptOut;
    $('#settingsTitle').textContent = fam() ? `Pengaturan Keluarga ${fam()}` : 'Pengaturan keluarga';
    $('#memberCount').value = s.members.length;
    $('#memberRows').innerHTML = memberRowsHTML(s.members);
    $('#settingsBook').value = s.plan.book;
    $('#settingsChapter').value = s.plan.chapter;
    $('#settingsChapter').max = L.bookBySlug(s.plan.book).chapters;
    const dlg = $('#settingsDialog');
    if (!$('#pastBook').options.length) {
      $('#pastBook').innerHTML = L.BOOKS.map((b) => `<option value="${b.slug}">${esc(b.name)}</option>`).join('');
      $('#pastBook').value = s.plan.book;
      $('#pastTo').value = Math.max(1, s.plan.chapter - 1);
      $('#pastStart').value = F.addDays(dateKey(), -Math.max(1, s.plan.chapter - 1));
    }
    renderOfflineStatus();
    if (dlg.open) return;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function applySettings() {
    const rows = readRows().filter((r) => r.name.trim() || r.id);
    Members.replaceAll(rows.length ? rows : [{ name: 'Anggota 1', role: 'dewasa' }]);
    Store.update((s) => { s.settings.familyName = cleanFam($('#familyName').value); s.settings.onboarded = true; s.settings.statsOptOut = !$('#statsOn').checked; });
    const book = $('#settingsBook').value;
    const max = L.bookBySlug(book).chapters;
    const chap = Math.min(max, Math.max(1, parseInt($('#settingsChapter').value, 10) || 1));
    const p = Store.state.plan;
    if (book !== p.book || chap !== p.chapter) {
      Plan.setBook(book, chap);
      loadChapter();
    }
    buildDevotion();
    if (isNative && Store.state.settings.reminderOn) scheduleNative(true, Store.state.settings.reminderTime);
    renderAll();
    toast(fam() ? `Pengaturan Keluarga ${fam()} tersimpan.` : 'Pengaturan keluarga tersimpan.');
  }

  /* ---------- Alkitab offline ---------- */
  async function renderOfflineStatus() {
    const m = await L.Offline.meta();
    $('#offlineStatus').textContent = m
      ? `Tersimpan: ${m.version} — ${m.books} kitab, ${m.chapters} pasal, ${m.verses.toLocaleString('id-ID')} ayat (diimpor ${shortDate(m.importedAt.slice(0, 10))}${m.fileName ? ', ' + m.fileName : ''}).`
      : 'Belum ada teks Alkitab tersimpan di perangkat ini.';
    if (m) {
      $('#offlineVersion').value = m.version || 'TB';
      $('#offlineCopyright').value = m.copyright || '';
    }
  }
  async function importOffline() {
    const f = $('#offlineFile').files[0];
    if (!f) { toast('Pilih file teks Alkitab terlebih dahulu.'); return; }
    $('#offlineStatus').textContent = 'Mengimpor… mohon tunggu.';
    try {
      const text = await f.text();
      const m = await L.Offline.importText(text, { version: $('#offlineVersion').value.trim() || 'TB', copyright: $('#offlineCopyright').value.trim(), fileName: f.name });
      toast(`Alkitab offline siap: ${m.chapters} pasal, ${m.verses.toLocaleString('id-ID')} ayat.`);
      $('#offlineFile').value = '';
      await renderOfflineStatus();
      await loadChapter();
    } catch (e) {
      $('#offlineStatus').textContent = `Gagal mengimpor: ${e.message}`;
    }
  }

  /* ---------- Sambutan & nama keluarga ---------- */
  function openWelcome() {
    const input = $('#welcomeName');
    input.value = fam();
    $('#welcomePreview').textContent = greetingFor(input.value);
    $('#welcomeSave').textContent = Store.state.settings.onboarded ? 'Simpan nama' : 'Lanjut atur anggota';
    const dlg = $('#welcomeDialog');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    setTimeout(() => input.focus(), 50);
  }
  function closeWelcome(e) {
    const firstTime = !Store.state.settings.onboarded;
    const rv = e.target.returnValue;
    Store.update((s) => {
      s.settings.onboarded = true;
      if (rv === 'save') s.settings.familyName = cleanFam($('#welcomeName').value);
    });
    buildDevotion();
    renderAll();
    if (rv === 'save') {
      if (fam()) toast(`Selamat bertumbuh bersama, Keluarga ${fam()}! 🌱`);
      if (firstTime) openSettings();
    }
  }

  /* ---------- Render semua ---------- */
  function renderAll() {
    document.body.classList.toggle('kid', Store.state.settings.kidMode);
    document.body.classList.toggle('native', isNative);
    $('#kidToggle').checked = Store.state.settings.kidMode;
    $('#footerAttribution').textContent = ui.chapter && ui.chapter.source === 'api' && ui.chapter.attribution ? ui.chapter.attribution : L.CONFIG.attribution;
    renderHeader();
    renderMembers();
    renderProgress();
    renderReading();
    renderDevotion();
    renderPrayer();
    renderMemory();
    renderGratitude();
    renderNotes();
    renderWeekly();
    renderReminder();
    if (!Store.persisted) toast('Penyimpanan perangkat tidak tersedia — data hanya bertahan selama halaman terbuka.');
  }

  /* ---------- Event ---------- */
  function bindEvents() {
    $('#kidToggle').addEventListener('change', (e) => {
      Store.update((s) => { s.settings.kidMode = e.target.checked; });
      buildDevotion();
      renderAll();
      toast(e.target.checked ? 'Mode anak aktif 🌈' : 'Mode anak dimatikan');
    });

    $('#bookSelect').addEventListener('change', (e) => {
      const name = L.bookBySlug(e.target.value).name;
      if (Store.state.plan.done && !confirm(`Bacaan hari ini sudah selesai. Mulai rencana baru dari ${name} 1?`)) {
        e.target.value = Store.state.plan.book;
        return;
      }
      Plan.setBook(e.target.value, 1);
      loadChapter();
      renderAll();
      toast(`Rencana baca dimulai dari ${name} 1.`);
    });

    $('#markDone').addEventListener('click', () => {
      if (Store.state.plan.done) {
        Plan.undo();
        toast('Tanda selesai dibatalkan.');
      } else {
        const ch = ui.chapter || {};
        Stats.send('chapter_done', { b: Store.state.plan.book, c: Store.state.plan.chapter });
        Plan.markDone({ book: Store.state.plan.book, bookName: L.bookBySlug(Store.state.plan.book).name, chapter: Store.state.plan.chapter, title: ch.title || (ui.devotion && ui.devotion.title), theme: ui.devotion && ui.devotion.theme });
        toast(Members.readsOn().length ? `Puji Tuhan, ${famLabel('keluarga')}! Bacaan hari ini selesai. 🎉` : 'Selesai! Jangan lupa tandai siapa saja yang ikut membaca.');
      }
      renderAll();
    });

    $('#openAlkitab').addEventListener('click', openInAlkitab);

    $('#listenBtn').addEventListener('click', () => {
      const n = $('#audioNote');
      n.hidden = !n.hidden;
      $('#listenBtn').setAttribute('aria-expanded', String(!n.hidden));
    });

    $('#prayedBtn').addEventListener('click', () => {
      if (Prayers.prayedToday()) {
        Prayers.unlogToday();
      } else {
        Prayers.logPrayed(ui.devotion ? ui.devotion.theme : '', ui.devotion ? ui.devotion.ref : '');
        Stats.send('prayer_done');
        toast(`Amin. Doa ${famLabel('bersama')} hari ini tercatat. 🙏`);
      }
      renderPrayer();
      renderWeekly();
    });

    $('#prayerForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('#prayerInput').value.trim();
      if (!v) return;
      Prayers.add(v, $('#prayerMember').value);
      $('#prayerInput').value = '';
      renderPrayer();
      renderWeekly();
    });

    $('#gratitudeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('#gratitudeInput').value.trim();
      if (!v) return;
      Gratitude.add(v, $('#gratitudeMember').value);
      $('#gratitudeInput').value = '';
      renderGratitude();
      renderWeekly();
    });

    $('#noteForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('#noteInput').value.trim();
      if (!v) return;
      const p = Store.state.plan;
      Notes.add({ book: p.book, chapter: p.chapter, ref: `${L.bookBySlug(p.book).name} ${p.chapter}`, scope: $('#noteScope').value, memberId: $('#noteMember').value, text: v });
      $('#noteInput').value = '';
      renderNotes();
      toast('Catatan tersimpan.');
    });
    $('#noteFilter').addEventListener('change', renderNotes);

    $('#reminderTime').addEventListener('change', async (e) => {
      Store.update((s) => { s.settings.reminderTime = e.target.value || '19:00'; s.settings.lastReminder = ''; });
      if (Store.state.settings.reminderOn && isNative) await scheduleNative(true, Store.state.settings.reminderTime);
      renderReminder();
    });

    // Izin notifikasi HANYA diminta di sini, setelah pengguna menekan tombol.
    $('#reminderBtn').addEventListener('click', async () => {
      const st = Store.state.settings;
      if (st.reminderOn) {
        Store.update((s) => { s.settings.reminderOn = false; });
        if (isNative) await scheduleNative(false);
        toast('Pengingat dimatikan.');
      } else {
        if (isNative) {
          const ok = await scheduleNative(true, st.reminderTime);
          if (!ok) toast('Izin notifikasi Android belum diberikan.');
        } else {
          const perm = await Reminders.request();
          if (perm !== 'granted') toast('Notifikasi tidak diizinkan; pengingat tampil di layar saat aplikasi terbuka.');
        }
        const now = new Date();
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        // Jika jam pengingat hari ini sudah lewat, mulai besok (jangan langsung berbunyi).
        Store.update((s) => { s.settings.reminderOn = true; s.settings.lastReminder = hhmm >= s.settings.reminderTime ? dateKey() : ''; });
        toast(`Pengingat aktif pukul ${st.reminderTime}.`);
      }
      renderReminder();
    });

    $('#openSettings').addEventListener('click', openSettings);
    ['#pastFrom', '#pastTo'].forEach((sel) => $(sel).addEventListener('input', () => { if (!ui.pastStartTouched) $('#pastStart').value = defaultPastStart(); }));
    $('#pastBook').addEventListener('change', () => { $('#pastTo').max = L.bookBySlug($('#pastBook').value).chapters; });
    $('#pastStart').addEventListener('input', () => { ui.pastStartTouched = true; });
    $('#welcomeName').addEventListener('input', (e) => { $('#welcomePreview').textContent = greetingFor(e.target.value); });
    $('#welcomeDialog').addEventListener('close', closeWelcome);
    $('#familyName').addEventListener('input', (e) => { $('#settingsTitle').textContent = cleanFam(e.target.value) ? `Pengaturan Keluarga ${cleanFam(e.target.value)}` : 'Pengaturan keluarga'; });
    $('#memberCount').addEventListener('input', (e) => {
      const n = Math.min(12, Math.max(1, parseInt(e.target.value, 10) || 1));
      const rows = readRows();
      while (rows.length < n) rows.push({ id: '', color: Members.COLORS[rows.length % Members.COLORS.length], name: `Anggota ${rows.length + 1}`, role: 'anak' });
      rows.length = n;
      $('#memberRows').innerHTML = memberRowsHTML(rows);
    });
    $('#memberRows').addEventListener('input', (e) => {
      if (!e.target.classList.contains('m-name')) return;
      const row = e.target.closest('.member-row');
      $('.avatar', row).textContent = initials(e.target.value);
    });
    $('#settingsBook').addEventListener('change', (e) => {
      $('#settingsChapter').max = L.bookBySlug(e.target.value).chapters;
      $('#settingsChapter').value = 1;
    });
    $('#settingsDialog').addEventListener('close', (e) => {
      if (e.target.returnValue === 'save') applySettings();
    });

    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-action]');
      if (!t) return;
      const id = t.dataset.id;
      switch (t.dataset.action) {
        case 'open-settings':
          openSettings();
          break;
        case 'apply-update':
          applyUpdate(t.dataset.version);
          break;
        case 'open-past':
          openPast();
          break;
        case 'past-build':
          buildPastRows();
          break;
        case 'past-all':
        case 'past-none':
          document.querySelectorAll('#pastRows .past-check').forEach((c) => { c.checked = t.dataset.action === 'past-all'; });
          break;
        case 'past-save':
          savePast();
          break;
        case 'history-delete':
          if (confirm(`Hapus ${t.closest('li').querySelector('span').textContent.trim().split(' ·')[0]} (${shortDate(t.dataset.date)}) dari riwayat?`)) {
            Plan.removeHistory(t.dataset.date, t.dataset.book, t.dataset.chapter);
            renderAll();
          }
          break;
        case 'cal-prev':
        case 'cal-next':
          ui.calMonth = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() + (t.dataset.action === 'cal-next' ? 1 : -1), 1);
          renderCalendar();
          break;
        case 'offline-import':
          importOffline();
          break;
        case 'offline-clear':
          if (confirm('Hapus teks Alkitab offline dari perangkat ini?')) {
            L.Offline.clear().then(() => { renderOfflineStatus(); loadChapter(); toast('Teks offline dihapus.'); });
          }
          break;
        case 'edit-family':
          openWelcome();
          break;
        case 'toggle-read':
          Members.toggleRead(id);
          renderMembers();
          renderHeader();
          renderWeekly();
          break;
        case 'fav': {
          const ch = ui.chapter;
          const v = ch.verses.find((x) => x.num === t.dataset.verse);
          if (!v) break;
          Favorites.toggle({ book: ch.book, bookName: ch.bookName, chapter: ch.chapter, verse: v.num, text: v.text });
          renderReading();
          renderNotes();
          renderWeekly();
          break;
        }
        case 'prayer-answered':
          Prayers.toggleAnswered(id);
          renderPrayer();
          renderWeekly();
          break;
        case 'prayer-delete':
          if (confirm('Hapus pokok doa ini?')) { Prayers.remove(id); renderPrayer(); renderWeekly(); }
          break;
        case 'gratitude-delete':
          if (confirm('Hapus catatan syukur ini?')) { Gratitude.remove(id); renderGratitude(); renderWeekly(); }
          break;
        case 'note-delete':
          if (confirm('Hapus catatan ini?')) { Notes.remove(id); renderNotes(); }
          break;
        case 'fav-delete':
          Favorites.remove(id);
          renderReading();
          renderNotes();
          renderWeekly();
          break;
        case 'memory-reveal':
          ui.hideWords = !ui.hideWords;
          renderMemory();
          break;
        case 'memory-done': {
          const m = $('#memoryMember').value;
          Memory.add(ui.devotion.keyVerse ? ui.devotion.keyVerse.ref : ui.devotion.ref, m);
          renderMemory();
          toast(`Hebat, ${memberName(m)}! ⭐`);
          break;
        }
        case 'export': {
          const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `keluarga-bertumbuh-${dateKey()}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          break;
        }
        case 'reset':
          if (confirm('Hapus SEMUA data keluarga (anggota, progres, doa, syukur, catatan)? Tindakan ini tidak dapat dibatalkan.')) {
            Store.reset();
            $('#settingsDialog').close('cancel');
            Plan.ensureToday(L.BOOKS);
            fillBookSelects();
            loadChapter();
            renderAll();
            toast('Semua data telah dihapus.');
            openWelcome();
          }
          break;
        default:
      }
    });
  }

  /* ---------- Pembaruan otomatis ----------
     Versi halaman ini (meta app-version) dibandingkan dengan www/version.json di server.
     Bila berbeda: cache aplikasi dihapus lalu halaman dimuat ulang. Data keluarga
     (localStorage & Alkitab offline di IndexedDB) TIDAK ikut terhapus. */
  const APP_VERSION = (document.querySelector('meta[name="app-version"]') || {}).content || '';
  let updateChecking = false;

  function userBusy() {
    if ([...document.querySelectorAll('dialog')].some((d) => d.open)) return true;
    const el = document.activeElement;
    return !!(el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && el.value && el.type !== 'checkbox');
  }

  async function applyUpdate(version) {
    try { sessionStorage.setItem(`kb-reloaded-${version}`, '1'); } catch (e) { /* abaikan */ }
    toast('Memperbarui aplikasi ke versi terbaru…');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('kb-')).map((k) => caches.delete(k)));
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch (e) { /* tetap muat ulang */ }
    setTimeout(() => location.replace(`${location.pathname}?v=${encodeURIComponent(version)}${location.hash}`), 400);
  }

  function showUpdateBar(version) {
    const el = $('#apiBanner');
    el.className = 'banner show ok';
    el.innerHTML = `Versi baru aplikasi tersedia. <button class="btn link" type="button" data-action="apply-update" data-version="${esc(version)}">Perbarui sekarang</button>`;
  }

  async function checkForUpdate() {
    if (updateChecking || !APP_VERSION || !/^https?:$/.test(location.protocol)) return;
    updateChecking = true;
    try {
      const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return;
      const { version } = await r.json();
      if (!version || version === APP_VERSION) return;
      let tried = false;
      try { tried = !!sessionStorage.getItem(`kb-reloaded-${version}`); } catch (e) { /* abaikan */ }
      if (tried) { showUpdateBar(version); return; } // cegah muat ulang berulang
      if (userBusy()) showUpdateBar(version);
      else await applyUpdate(version);
    } catch (e) {
      /* offline: coba lagi nanti */
    } finally {
      updateChecking = false;
    }
  }

  function startUpdateChecks() {
    // Rapikan alamat setelah pembaruan (?v=...)
    if (/[?&]v=/.test(location.search) && history.replaceState) history.replaceState(null, '', location.pathname + location.hash);
    setTimeout(checkForUpdate, 1500);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });
    window.addEventListener('online', checkForUpdate);
    setInterval(checkForUpdate, 30 * 60 * 1000);
  }

  function registerSW() {
    if (isNative || !('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol) || window.self !== window.top) return;
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  /* ---------- Mulai ---------- */
  async function init() {
    Store.load();
    Plan.ensureToday(L.BOOKS);
    fillBookSelects();
    bindEvents();
    renderAll();
    if (!Store.state.settings.onboarded) openWelcome();
    ui.api = await L.getStatus();
    await loadChapter();
    Reminders.start(onReminderDue);
    registerSW();
    startUpdateChecks();
    setTimeout(() => Stats.openToday(), 2500);
    // Saat aplikasi dibiarkan terbuka melewati tengah malam
    setInterval(() => {
      if (Plan.ensureToday(L.BOOKS)) {
        loadChapter();
        renderAll();
      }
    }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
