/* =============================================================
   family-features.js — Data & logika fitur keluarga
   -------------------------------------------------------------
   Berisi:
   - Penyimpanan (adapter localStorage, mudah diganti Supabase/Firebase)
   - Rencana baca (1 pasal/hari), riwayat, anggota keluarga
   - Mesin tema: renungan, pertanyaan diskusi, doa otomatis
   - Pokok doa, papan syukur, catatan, ayat favorit, hafalan anak
   - Laporan mingguan & pengingat
   Tidak ada manipulasi DOM di file ini (kecuali Notification API).
   ============================================================= */
(function (global) {
  'use strict';

  /* ---------------- Utilitas ---------------- */
  const pad = (n) => String(n).padStart(2, '0');
  function dateKey(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function parseKey(k) {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function addDays(k, n) {
    const d = parseKey(k);
    d.setDate(d.getDate() + n);
    return dateKey(d);
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function initials(name) {
    const p = String(name || '?').trim().split(/\s+/).filter(Boolean);
    return (((p[0] || '?')[0] || '?') + ((p[1] || '')[0] || '')).toUpperCase();
  }
  const COLORS = ['#1f7a74', '#e07a5f', '#3d85b0', '#b8901f', '#8a6fb0', '#4a9464', '#c9587f', '#6b7f3a', '#2f6f8f', '#c56a3d', '#5d6bb5', '#3e8c86'];

  /* ---------------- Penyimpanan ----------------
     Seluruh data disimpan sebagai satu dokumen JSON. Untuk pindah ke
     database, buat adapter baru dengan method read/write/remove yang sama,
     atau petakan tiap koleksi ke tabel (lihat README: "Migrasi ke database"). */
  const memory = {};
  const LocalStorageAdapter = {
    name: 'localStorage',
    read(key) {
      try {
        const raw = global.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return memory[key] ? JSON.parse(memory[key]) : null;
      }
    },
    write(key, value) {
      const raw = JSON.stringify(value);
      try {
        global.localStorage.setItem(key, raw);
        return true;
      } catch (e) {
        memory[key] = raw; // fallback sementara bila localStorage diblokir
        return false;
      }
    },
    remove(key) {
      try { global.localStorage.removeItem(key); } catch (e) { /* abaikan */ }
      delete memory[key];
    }
  };

  const STORAGE_KEY = 'keluarga-bertumbuh:v1';

  function defaultMembers() {
    return [
      { id: uid(), name: 'Ayah', role: 'dewasa', color: COLORS[0] },
      { id: uid(), name: 'Ibu', role: 'dewasa', color: COLORS[1] },
      { id: uid(), name: 'Kakak', role: 'anak', color: COLORS[2] },
      { id: uid(), name: 'Adik', role: 'anak', color: COLORS[3] }
    ];
  }

  function defaultState() {
    return {
      schema: 1,
      settings: { familyName: '', onboarded: false, statsOptOut: false, deviceId: '', statsOpenSent: '', kidMode: false, reminderTime: '19:00', reminderOn: false, lastReminder: '' },
      plan: { book: 'yohanes', startChapter: 1, chapter: 1, date: '', done: false },
      members: defaultMembers(),
      history: [],      // {date, book, bookName, chapter, title, theme, members[]}
      memberReads: {},  // { 'YYYY-MM-DD': [memberId] }
      prayers: [],      // pokok doa {id, date, text, memberId, status, answeredDate}
      prayerLog: [],    // doa bersama yang sudah dilakukan {date, theme, ref}
      gratitude: [],    // {id, date, memberId, text}
      notes: [],        // {id, date, key:'kitab:pasal', ref, scope, memberId, text}
      favorites: [],    // {id, date, key, ref, verse, text}
      memory: []        // hafalan {id, date, ref, memberId}
    };
  }

  function mergeState(base, saved) {
    const out = { ...base };
    Object.keys(saved || {}).forEach((k) => {
      const v = saved[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
        out[k] = { ...base[k], ...v };
      } else if (v !== undefined) {
        out[k] = v;
      }
    });
    if (!Array.isArray(out.members) || !out.members.length) out.members = defaultMembers();
    return out;
  }

  const Store = {
    adapter: LocalStorageAdapter,
    state: null,
    persisted: true,
    load() {
      this.state = mergeState(defaultState(), this.adapter.read(STORAGE_KEY));
      return this.state;
    },
    save() {
      this.persisted = this.adapter.write(STORAGE_KEY, this.state);
    },
    update(fn) {
      fn(this.state);
      this.save();
    },
    reset() {
      this.adapter.remove(STORAGE_KEY);
      this.state = defaultState();
      this.save();
    },
    exportJSON() {
      return JSON.stringify(this.state, null, 2);
    }
  };

  /* ---------------- Rencana baca ---------------- */
  const Plan = {
    /** Dipanggil saat aplikasi dibuka / hari berganti. Mengembalikan true bila ada perubahan hari. */
    ensureToday(books) {
      const p = Store.state.plan;
      const t = dateKey();
      if (p.date === t) return false;
      if (p.date && p.done) Plan.advance(books);
      p.date = t;
      p.done = false;
      Store.save();
      return true;
    },
    advance(books) {
      const p = Store.state.plan;
      const b = books.find((x) => x.slug === p.book) || books[0];
      if (p.chapter < b.chapters) {
        p.chapter += 1;
      } else {
        const next = books[(books.indexOf(b) + 1) % books.length];
        p.book = next.slug;
        p.chapter = 1;
      }
    },
    setBook(slug, start) {
      Store.update((s) => {
        s.plan.book = slug;
        s.plan.startChapter = start;
        s.plan.chapter = start;
        s.plan.date = dateKey();
        s.plan.done = false;
      });
    },
    markDone(info) {
      Store.update((s) => {
        const t = dateKey();
        s.plan.done = true;
        s.history = s.history.filter((h) => h.date !== t || h.imported);
        s.history.push({
          date: t,
          book: info.book,
          bookName: info.bookName,
          chapter: info.chapter,
          title: info.title || '',
          theme: info.theme || '',
          members: [...(s.memberReads[t] || [])]
        });
      });
    },
    undo() {
      Store.update((s) => {
        const t = dateKey();
        s.plan.done = false;
        s.history = s.history.filter((h) => h.date !== t || h.imported);
      });
    },
    /** Menambahkan bacaan sebelum memakai aplikasi. rows: [{date, book, bookName, chapter, title, theme}] */
    importPast(rows, opts = {}) {
      Store.update((s) => {
        const ids = opts.allMembers ? s.members.map((m) => m.id) : [];
        rows.forEach((r) => {
          s.history = s.history.filter((h) => !(h.imported && h.date === r.date && h.book === r.book && h.chapter === r.chapter));
          s.history.push({ date: r.date, book: r.book, bookName: r.bookName, chapter: r.chapter, title: r.title || '', theme: r.theme || '', members: ids, imported: true });
          if (ids.length) s.memberReads[r.date] = [...new Set([...(s.memberReads[r.date] || []), ...ids])];
        });
      });
    },
    removeHistory(date, book, chapter) {
      Store.update((s) => {
        s.history = s.history.filter((h) => !(h.date === date && h.book === book && String(h.chapter) === String(chapter)));
        if (date === dateKey() && !s.history.some((h) => h.date === date && !h.imported)) s.plan.done = false;
      });
    },
    streak() {
      const dates = new Set(Store.state.history.map((h) => h.date));
      let d = dateKey();
      if (!dates.has(d)) d = addDays(d, -1);
      let n = 0;
      while (dates.has(d)) {
        n += 1;
        d = addDays(d, -1);
      }
      return n;
    }
  };

  /* ---------------- Anggota keluarga ---------------- */
  const Members = {
    list() {
      return Store.state.members;
    },
    byId(id) {
      return Store.state.members.find((m) => m.id === id);
    },
    replaceAll(rows) {
      Store.update((s) => {
        s.members = rows.map((r, i) => ({
          id: r.id || uid(),
          name: (r.name || '').trim() || `Anggota ${i + 1}`,
          role: r.role === 'anak' ? 'anak' : 'dewasa',
          color: r.color || COLORS[i % COLORS.length]
        }));
      });
    },
    readsOn(date = dateKey()) {
      return Store.state.memberReads[date] || [];
    },
    toggleRead(id, date = dateKey()) {
      Store.update((s) => {
        const set = new Set(s.memberReads[date] || []);
        set.has(id) ? set.delete(id) : set.add(id);
        s.memberReads[date] = [...set];
        const h = s.history.find((x) => x.date === date);
        if (h) h.members = [...set];
      });
    },
    nextColor() {
      return COLORS[Store.state.members.length % COLORS.length];
    },
    COLORS
  };

  /* ---------------- Tema, renungan & doa ---------------- */
  const CLOSING = 'Dalam nama Tuhan Yesus kami berdoa. Amin.';
  const THEMES = {
    kasih: {
      label: 'Kasih',
      keywords: ['kasih', 'mengasihi', 'dikasihi', 'kekasih', 'cinta', 'belas kasihan'],
      summary: 'Pasal ini mengingatkan bahwa Allah lebih dahulu mengasihi kita, dan kasih-Nya memampukan kita mengasihi sesama — dimulai dari rumah.',
      kidSummary: 'Tuhan sayang sekali kepada kita. Karena itu kita juga bisa sayang kepada Ayah, Ibu, kakak, adik, dan teman-teman.',
      questions: ['Di bagian mana dalam {ref} kita melihat kasih Allah dengan jelas?', 'Bagaimana kita bisa menunjukkan kasih secara nyata kepada satu sama lain minggu ini?', 'Siapa di luar keluarga kita yang perlu merasakan kasih hari ini?'],
      kidQuestions: ['Apa satu cara kamu menunjukkan sayang kepada keluarga hari ini?', 'Kapan kamu merasa disayang Tuhan?', 'Siapa teman yang bisa kamu bantu besok?'],
      prayer: ['Bapa yang penuh kasih, terima kasih karena Engkau lebih dahulu mengasihi kami, seperti yang kami baca dalam {ref}.', 'Ajarlah keluarga kami saling mengasihi dengan sabar dan rendah hati, saling mendengarkan, dan saling mendahulukan.', 'Biarlah rumah kami menjadi tempat yang hangat, dan biarlah kasih-Mu mengalir melalui kami kepada orang-orang di sekitar kami.'],
      kidPrayer: ['Tuhan Yesus, terima kasih karena Engkau sayang kami.', 'Tolong kami supaya bisa sayang kepada Ayah, Ibu, kakak, adik, dan teman-teman.', 'Ajari kami berbagi dan berkata baik.']
    },
    pengampunan: {
      label: 'Pengampunan',
      keywords: ['ampun', 'mengampuni', 'pengampunan', 'diampuni', 'dosa', 'bertobat', 'tobat', 'pendamaian'],
      summary: 'Pasal ini menunjukkan hati Allah yang mau mengampuni, dan mengundang kita untuk bertobat serta belajar mengampuni orang lain.',
      kidSummary: 'Kalau kita salah, Tuhan mau memaafkan kita. Tuhan juga mau kita belajar memaafkan orang lain.',
      questions: ['Apa yang {ref} ajarkan tentang cara Allah memperlakukan orang yang bersalah?', 'Adakah hal yang perlu kita bereskan atau maafkan di keluarga kita?', 'Mengapa mengampuni kadang terasa sulit, dan bagaimana Tuhan menolong kita?'],
      kidQuestions: ['Pernahkah kamu minta maaf hari ini? Bagaimana rasanya?', 'Apa yang bisa kamu katakan kalau temanmu berbuat salah kepadamu?', 'Kenapa Tuhan mau memaafkan kita?'],
      prayer: ['Tuhan yang penuh rahmat, terima kasih atas pengampunan-Mu yang kami renungkan dalam {ref}.', 'Ampunilah kesalahan kami — kata-kata yang melukai, sikap yang egois, dan kebaikan yang lupa kami lakukan.', 'Ajarlah keluarga kami belajar mengampuni seperti Engkau mengampuni, dan pulihkanlah setiap hubungan yang retak.'],
      kidPrayer: ['Tuhan Yesus, maafkan aku kalau hari ini aku nakal atau berkata tidak baik.', 'Tolong aku supaya mau minta maaf dan mau memaafkan.', 'Terima kasih karena Engkau selalu mau memaafkan aku.']
    },
    iman: {
      label: 'Iman',
      keywords: ['iman', 'percaya', 'beriman', 'kepercayaan', 'setia', 'kesetiaan', 'Injil'],
      summary: 'Pasal ini mengajak kita menaruh kepercayaan penuh kepada Tuhan, bahkan ketika jalan di depan belum terlihat jelas.',
      kidSummary: 'Percaya kepada Tuhan artinya yakin Tuhan baik dan selalu menolong kita, walaupun kita tidak melihat-Nya.',
      questions: ['Apa yang {ref} katakan tentang percaya kepada Tuhan?', 'Di bagian hidup mana kita sedang belajar lebih percaya kepada Tuhan?', 'Bagaimana kita bisa saling menguatkan iman sebagai keluarga?'],
      kidQuestions: ['Apa artinya percaya kepada Tuhan menurutmu?', 'Kapan kamu perlu berani karena Tuhan menolongmu?', 'Apa yang ingin kamu ceritakan kepada Tuhan hari ini?'],
      prayer: ['Tuhan yang setia, terima kasih untuk firman-Mu dalam {ref} yang menguatkan iman kami.', 'Tambahkanlah iman keluarga kami, supaya kami semakin percaya kepada-Mu dalam keadaan mudah maupun sulit.', 'Ketika kami ragu atau takut, ingatkan kami bahwa Engkau memegang hidup kami.'],
      kidPrayer: ['Tuhan Yesus, aku mau percaya kepada-Mu.', 'Kalau aku takut atau bingung, ingatkan aku bahwa Engkau selalu ada.', 'Terima kasih karena Engkau baik.']
    },
    syukur: {
      label: 'Syukur',
      keywords: ['syukur', 'bersyukur', 'terima kasih', 'memuji', 'pujian', 'puji', 'bersorak', 'nyanyian', 'haleluya'],
      summary: 'Pasal ini mengajak kita memuji Tuhan dan mengingat kebaikan-Nya, sehingga hati keluarga dipenuhi ucapan syukur.',
      kidSummary: 'Tuhan sudah memberi kita banyak hal baik. Yuk, kita bilang terima kasih kepada Tuhan!',
      questions: ['Kebaikan Tuhan apa yang terlihat dalam {ref}?', 'Tiga hal apa yang paling kita syukuri minggu ini?', 'Bagaimana ucapan syukur mengubah cara kita menghadapi hari yang berat?'],
      kidQuestions: ['Sebutkan tiga hal yang kamu syukuri hari ini!', 'Bagaimana cara kamu berterima kasih kepada Tuhan?', 'Siapa yang ingin kamu ucapkan terima kasih hari ini?'],
      prayer: ['Tuhan yang baik, kami memuji Engkau atas kebaikan-Mu yang kami baca dalam {ref}.', 'Terima kasih untuk rumah, makanan, kesehatan, dan satu sama lain dalam keluarga ini.', 'Ajarlah kami selalu bersyukur, bukan hanya saat semuanya lancar, tetapi juga saat kami belajar bersabar.'],
      kidPrayer: ['Tuhan, terima kasih untuk keluargaku, makananku, dan teman-temanku.', 'Terima kasih untuk hari ini.', 'Aku mau memuji Engkau dengan hatiku.']
    },
    penciptaan: {
      label: 'Allah Sang Pencipta',
      keywords: ['menciptakan', 'diciptakan', 'ciptaan', 'menjadikan', 'dijadikan', 'langit dan bumi', 'mencipta'],
      summary: 'Pasal ini memperlihatkan Allah sebagai Pencipta yang bijaksana dan baik, yang menjadikan dunia dengan teratur dan menyertakan manusia untuk merawatnya.',
      kidSummary: 'Tuhan yang membuat langit, laut, hewan, dan kita semua. Semua buatan Tuhan itu baik!',
      questions: ['Apa yang {ref} tunjukkan tentang sifat Allah sebagai Pencipta?', 'Apa artinya manusia dibuat menurut gambar Allah bagi cara kita memperlakukan orang lain?', 'Bagaimana keluarga kita bisa ikut merawat ciptaan Tuhan?'],
      kidQuestions: ['Ciptaan Tuhan apa yang paling kamu sukai?', 'Bagaimana cara kita menjaga tanaman, hewan, atau lingkungan?', 'Kalau Tuhan membuat kamu dengan istimewa, apa artinya untukmu?'],
      prayer: ['Allah Pencipta, kami kagum akan karya-Mu yang kami renungkan dalam {ref}.', 'Terima kasih karena Engkau menjadikan setiap anggota keluarga kami dengan istimewa, menurut gambar-Mu.', 'Ajarlah kami merawat bumi, menghargai sesama, dan memuliakan Engkau melalui hidup kami.'],
      kidPrayer: ['Tuhan, terima kasih untuk matahari, hujan, bunga, dan hewan-hewan.', 'Terima kasih karena Engkau membuat aku istimewa.', 'Tolong aku menjaga ciptaan-Mu.']
    },
    terang: {
      label: 'Terang Tuhan',
      keywords: ['terang', 'gelap', 'kegelapan', 'cahaya', 'bersinar', 'pelita'],
      summary: 'Pasal ini menghadirkan Tuhan sebagai terang yang menyingkapkan, menuntun, dan mengalahkan kegelapan, serta mengajak kita hidup di dalam terang itu.',
      kidSummary: 'Yesus seperti lampu yang menerangi tempat gelap. Bersama Yesus, kita tidak perlu takut.',
      questions: ['Apa yang dimaksud dengan "terang" dalam {ref}?', 'Bagian hidup mana yang perlu kita bawa ke dalam terang Tuhan?', 'Bagaimana keluarga kita bisa menjadi terang bagi tetangga atau teman?'],
      kidQuestions: ['Apa yang terjadi kalau lampu dinyalakan di ruangan gelap?', 'Bagaimana kamu bisa menjadi "lampu kecil" bagi temanmu?', 'Kapan kamu merasa takut, dan apa yang bisa kamu katakan kepada Tuhan?'],
      prayer: ['Tuhan Yesus, Terang dunia, terima kasih karena firman-Mu dalam {ref} menerangi hati kami.', 'Singkirkanlah kegelapan dari rumah kami: kekhawatiran, kemarahan, dan ketidakjujuran.', 'Jadikanlah keluarga kami terang yang memancarkan kebaikan-Mu kepada orang lain.'],
      kidPrayer: ['Tuhan Yesus, Engkau terangku.', 'Kalau aku takut gelap atau takut sendirian, ingatkan aku bahwa Engkau dekat.', 'Tolong aku bersinar dengan berbuat baik.']
    },
    firman: {
      label: 'Hidup oleh Firman',
      keywords: ['firman', 'taurat', 'hukum', 'perintah', 'ketetapan', 'merenungkan', 'hikmat', 'didikan'],
      summary: 'Pasal ini mengajak kita mencintai firman Tuhan, merenungkannya setiap hari, dan membiarkannya membentuk keputusan-keputusan kita.',
      kidSummary: 'Firman Tuhan seperti makanan untuk hati. Kalau kita membaca dan melakukannya, kita tumbuh kuat.',
      questions: ['Gambaran apa dalam {ref} yang paling menolong kita memahami pentingnya firman Tuhan?', 'Kebiasaan apa yang bisa membantu keluarga kita lebih dekat dengan firman?', 'Satu hal apa dari bacaan ini yang ingin kita lakukan minggu ini?'],
      kidQuestions: ['Kalau hidup kita seperti pohon, apa "airnya"?', 'Apa satu hal dari bacaan hari ini yang mau kamu lakukan?', 'Kapan waktu favoritmu untuk mendengar cerita Alkitab?'],
      prayer: ['Tuhan, terima kasih untuk firman-Mu yang kami baca bersama dalam {ref}.', 'Tanamkanlah firman itu dalam hati kami seperti pohon yang berakar di tepi aliran air.', 'Tolong kami bukan hanya mendengar, tetapi juga melakukannya di rumah, sekolah, dan tempat kerja.'],
      kidPrayer: ['Tuhan, terima kasih untuk cerita Alkitab hari ini.', 'Tolong aku ingat dan melakukan firman-Mu.', 'Buat aku tumbuh kuat seperti pohon.']
    },
    panggilan: {
      label: 'Mengikut Yesus',
      keywords: ['ikutlah', 'mengikut', 'memanggil', 'dipanggil', 'murid', 'diutus', 'mengutus', 'pelayanan', 'memberitakan'],
      summary: 'Pasal ini memperlihatkan Yesus yang memanggil orang biasa untuk mengikut Dia dan ikut serta dalam pekerjaan-Nya.',
      kidSummary: 'Yesus mengajak kita menjadi sahabat-Nya dan mengikut Dia setiap hari.',
      questions: ['Bagaimana orang-orang dalam {ref} menanggapi panggilan Yesus?', 'Apa yang perlu kita "tinggalkan" supaya bisa mengikut Yesus lebih sungguh?', 'Bagaimana keluarga kita bisa melayani orang lain bersama-sama?'],
      kidQuestions: ['Kalau Yesus mengajakmu jalan bersama, apa yang akan kamu lakukan?', 'Bagaimana cara kamu mengikut Yesus di sekolah?', 'Siapa yang bisa kamu tolong minggu ini?'],
      prayer: ['Tuhan Yesus, terima kasih karena Engkau memanggil kami untuk mengikut Engkau, seperti dalam {ref}.', 'Berikanlah kami hati yang siap menjawab panggilan-Mu dan mau meninggalkan apa pun yang menghalangi.', 'Pakailah keluarga kami untuk menolong dan melayani orang lain dengan kasih-Mu.'],
      kidPrayer: ['Tuhan Yesus, aku mau ikut Engkau.', 'Tolong aku taat dan suka menolong.', 'Pakai aku untuk membuat orang lain senang.']
    },
    pengharapan: {
      label: 'Pengharapan',
      keywords: ['harap', 'pengharapan', 'berharap', 'penghiburan', 'janji', 'menanti', 'menantikan', 'kebangkitan'],
      summary: 'Pasal ini menguatkan kita dengan janji-janji Tuhan, sehingga keluarga dapat menghadapi masa depan dengan pengharapan.',
      kidSummary: 'Tuhan selalu menepati janji-Nya. Karena itu kita bisa tenang dan berharap kepada-Nya.',
      questions: ['Janji Tuhan apa yang kita temukan dalam {ref}?', 'Hal apa yang sedang kita nantikan atau khawatirkan sebagai keluarga?', 'Bagaimana kita bisa saling menghibur ketika ada yang sedang sedih?'],
      kidQuestions: ['Apa janji Tuhan yang kamu ingat?', 'Apa yang sedang kamu tunggu-tunggu?', 'Bagaimana kamu bisa menghibur teman yang sedih?'],
      prayer: ['Tuhan sumber pengharapan, terima kasih atas janji-Mu yang kami temukan dalam {ref}.', 'Kami serahkan kekhawatiran keluarga kami kepada-Mu — pekerjaan, sekolah, kesehatan, dan masa depan.', 'Penuhilah kami dengan sukacita dan damai sejahtera dalam pengharapan.'],
      kidPrayer: ['Tuhan, terima kasih karena Engkau selalu menepati janji.', 'Kalau aku sedih, hiburlah aku.', 'Aku percaya Engkau menjaga hari esokku.']
    },
    damai: {
      label: 'Damai & Perlindungan',
      keywords: ['damai', 'takut', 'gentar', 'tenang', 'perlindungan', 'gembala', 'aman', 'menjaga', 'kubu', 'benteng'],
      summary: 'Pasal ini mengingatkan bahwa Tuhan menjaga dan menenangkan umat-Nya, sehingga kita tidak perlu dikuasai rasa takut.',
      kidSummary: 'Tuhan seperti gembala yang menjaga domba-domba-Nya. Kita aman bersama Tuhan.',
      questions: ['Bagaimana {ref} menggambarkan penjagaan Tuhan?', 'Apa yang paling sering membuat kita cemas akhir-akhir ini?', 'Bagaimana rumah kita bisa menjadi tempat yang damai bagi semua anggota?'],
      kidQuestions: ['Apa yang membuatmu merasa aman?', 'Apa yang bisa kamu lakukan saat merasa takut?', 'Bagaimana kamu bisa membuat rumah lebih damai?'],
      prayer: ['Tuhan, Gembala kami, terima kasih karena Engkau menjaga kami, seperti yang kami renungkan dalam {ref}.', 'Tenangkanlah hati setiap anggota keluarga yang sedang cemas atau lelah.', 'Lindungilah kami di rumah, di jalan, di sekolah, dan di tempat kerja, dan jadikan kami pembawa damai.'],
      kidPrayer: ['Tuhan, jagalah aku dan keluargaku.', 'Kalau aku takut, peluk aku dengan kasih-Mu.', 'Tolong aku tidur dengan tenang malam ini.']
    }
  };
  const DEFAULT_THEME = 'firman';

  function themeLabel(key) {
    return (THEMES[key] && THEMES[key].label) || '';
  }

  function scoreText(text, keywords) {
    const t = ` ${String(text).toLowerCase()} `;
    return keywords.reduce((n, k) => {
      const re = new RegExp(k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      return n + (t.match(re) || []).length;
    }, 0);
  }

  function detectTheme(text, fallback) {
    let best = null;
    let bestScore = 0;
    Object.entries(THEMES).forEach(([key, th]) => {
      const sc = scoreText(text, th.keywords);
      if (sc > bestScore) {
        best = key;
        bestScore = sc;
      }
    });
    return best || fallback || DEFAULT_THEME;
  }

  const Devotion = {
    THEMES,
    themeLabel,
    detectTheme,
    /** Menyusun renungan, pertanyaan, doa & hafalan dari data pasal. */
    build(ch, opts = {}) {
      const kid = !!opts.kid;
      const ref = `${ch.bookName} ${ch.chapter}`;
      const allText = ch.verses.map((v) => v.text).join(' ');
      const theme = ch.theme || (ch.verses.length ? detectTheme(allText, ch.fallbackTheme) : ch.fallbackTheme || DEFAULT_THEME);
      const th = THEMES[theme] || THEMES[DEFAULT_THEME];
      const fill = (s) => s.replace(/\{ref\}/g, ref);

      let keyVerse = null;
      if (!ch.verses.length && ch.keyRef) {
        keyVerse = { num: ch.keyRef, text: '' }; // hanya referensi; teks dibaca di Alkitab
      } else if (ch.verses.length) {
        keyVerse = ch.keyRef ? ch.verses.find((v) => v.num === ch.keyRef) : null;
        if (!keyVerse) {
          keyVerse = ch.verses
            .map((v) => ({ v, s: scoreText(v.text, th.keywords) }))
            .sort((a, b) => b.s - a.s)[0].v;
        }
      }

      const focus = ch.focus || '';
      const n = Number(ch.chapter) || 0;
      let summary = kid ? ch.kidSummary || th.kidSummary : ch.summary || th.summary;
      if (focus && !(kid ? ch.kidSummary : ch.summary)) {
        summary = kid ? `Hari ini kita belajar tentang ${focus}. ${th.kidSummary}` : `${ref} mengajak kita merenungkan ${focus}. ${th.summary}`;
      }

      const themeQs = (kid ? th.kidQuestions : th.questions).map(fill);
      const questions = focus
        ? [kid ? `Apa yang kamu ingat dari bacaan tentang ${focus}?` : `Apa yang ${ref} ajarkan kepada kita tentang ${focus}?`, ...themeQs.slice(1)]
        : themeQs;

      // Doa mengikuti pasal hari ini: kalimat khusus pasal + tema + (di app.js) pokok doa & nama anggota.
      const base = (kid ? th.kidPrayer : th.prayer).map(fill);
      if (focus) {
        const lines = kid
          ? [`Tuhan, hari ini kami belajar tentang ${focus}. Tolong kami mengingat dan melakukannya.`,
             `Terima kasih untuk bacaan ${ref} tentang ${focus}. Bantu kami hidup seperti yang Engkau ajarkan.`,
             `Tuhan, lewat ${ref} kami belajar tentang ${focus}. Ajari kami menurut kepada-Mu.`]
          : [`Hari ini kami belajar dari ${ref} tentang ${focus}. Tanamkanlah firman ini dalam hati kami.`,
             `Terima kasih untuk bacaan ${ref} tentang ${focus}. Tolong kami menghidupinya di rumah, sekolah, dan tempat kerja.`,
             `Lewat ${ref} Engkau mengingatkan kami tentang ${focus}. Ubahlah kami supaya semakin hidup sesuai kehendak-Mu.`];
        base.splice(1, 0, lines[n % 3]);
      }
      const prayer = [...base, CLOSING];

      return {
        ref,
        theme,
        themeLabel: th.label,
        title: ch.infoTitle || ch.title || th.label,
        summary,
        keyVerse: keyVerse ? { ref: `${ref}:${keyVerse.num}`, num: keyVerse.num, text: keyVerse.text } : null,
        questions,
        prayer
      };
    }
  };

  /* ---------------- Doa bersama & pokok doa ---------------- */
  const Prayers = {
    list() {
      return [...Store.state.prayers].sort((a, b) => (a.status === b.status ? b.date.localeCompare(a.date) : a.status === 'aktif' ? -1 : 1));
    },
    add(text, memberId) {
      Store.update((s) => s.prayers.push({ id: uid(), date: dateKey(), text: text.trim(), memberId: memberId || '', status: 'aktif', answeredDate: '' }));
    },
    toggleAnswered(id) {
      Store.update((s) => {
        const p = s.prayers.find((x) => x.id === id);
        if (!p) return;
        p.status = p.status === 'aktif' ? 'terjawab' : 'aktif';
        p.answeredDate = p.status === 'terjawab' ? dateKey() : '';
      });
    },
    remove(id) {
      Store.update((s) => { s.prayers = s.prayers.filter((x) => x.id !== id); });
    },
    prayedToday() {
      return Store.state.prayerLog.some((l) => l.date === dateKey());
    },
    logPrayed(theme, ref) {
      Store.update((s) => {
        const t = dateKey();
        s.prayerLog = s.prayerLog.filter((l) => l.date !== t);
        s.prayerLog.push({ date: t, theme, ref });
      });
    },
    unlogToday() {
      Store.update((s) => { s.prayerLog = s.prayerLog.filter((l) => l.date !== dateKey()); });
    }
  };

  /* ---------------- Papan syukur ---------------- */
  const Gratitude = {
    list() {
      return [...Store.state.gratitude].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    },
    add(text, memberId) {
      Store.update((s) => s.gratitude.push({ id: uid(), date: dateKey(), memberId: memberId || '', text: text.trim() }));
    },
    remove(id) {
      Store.update((s) => { s.gratitude = s.gratitude.filter((x) => x.id !== id); });
    }
  };

  /* ---------------- Catatan & favorit ---------------- */
  const chapterKey = (book, chapter) => `${book}:${chapter}`;
  const Notes = {
    list(filterKey) {
      const all = [...Store.state.notes].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
      return filterKey ? all.filter((n) => n.key === filterKey) : all;
    },
    add({ book, chapter, ref, scope, memberId, text }) {
      Store.update((s) => s.notes.push({ id: uid(), date: dateKey(), key: chapterKey(book, chapter), ref, scope: scope === 'pribadi' ? 'pribadi' : 'keluarga', memberId: memberId || '', text: text.trim() }));
    },
    remove(id) {
      Store.update((s) => { s.notes = s.notes.filter((x) => x.id !== id); });
    }
  };

  const Favorites = {
    list() {
      return [...Store.state.favorites].sort((a, b) => b.date.localeCompare(a.date));
    },
    is(book, chapter, verse) {
      return Store.state.favorites.some((f) => f.key === chapterKey(book, chapter) && f.verse === String(verse));
    },
    toggle({ book, bookName, chapter, verse, text }) {
      const key = chapterKey(book, chapter);
      Store.update((s) => {
        const i = s.favorites.findIndex((f) => f.key === key && f.verse === String(verse));
        if (i >= 0) s.favorites.splice(i, 1);
        else s.favorites.push({ id: uid(), date: dateKey(), key, verse: String(verse), ref: `${bookName} ${chapter}:${verse}`, text: String(text).slice(0, 400) });
      });
    },
    remove(id) {
      Store.update((s) => { s.favorites = s.favorites.filter((x) => x.id !== id); });
    }
  };

  /* ---------------- Hafalan anak ---------------- */
  const Memory = {
    add(ref, memberId) {
      Store.update((s) => {
        if (s.memory.some((m) => m.ref === ref && m.memberId === memberId)) return;
        s.memory.push({ id: uid(), date: dateKey(), ref, memberId });
      });
    },
    forRef(ref) {
      return Store.state.memory.filter((m) => m.ref === ref);
    }
  };

  /* ---------------- Laporan mingguan ---------------- */
  const Reports = {
    weekly() {
      const s = Store.state;
      const end = dateKey();
      const start = addDays(end, -6);
      const inRange = (d) => d >= start && d <= end;
      const hist = s.history.filter((h) => inRange(h.date)).sort((a, b) => a.date.localeCompare(b.date));
      const days = new Set(hist.map((h) => h.date));
      const memberCounts = {};
      Object.entries(s.memberReads).forEach(([d, ids]) => {
        if (inRange(d)) ids.forEach((id) => { memberCounts[id] = (memberCounts[id] || 0) + 1; });
      });
      const themeKeys = [...new Set([...s.prayerLog.filter((p) => inRange(p.date)).map((p) => p.theme), ...hist.map((h) => h.theme)].filter(Boolean))];
      return {
        start,
        end,
        chapters: hist.length,
        consistentDays: days.size,
        streak: Plan.streak(),
        hist,
        memberCounts,
        prayerThemes: themeKeys.map(themeLabel).filter(Boolean),
        prayersDone: s.prayerLog.filter((p) => inRange(p.date)).length,
        newRequests: s.prayers.filter((p) => inRange(p.date)).length,
        answered: s.prayers.filter((p) => p.answeredDate && inRange(p.answeredDate)).length,
        gratitude: s.gratitude.filter((g) => inRange(g.date)).length,
        favorites: s.favorites.filter((f) => inRange(f.date))
      };
    },
    weekDots() {
      // Senin – Minggu pekan ini
      const today = new Date();
      const t = dateKey(today);
      const monday = addDays(t, -((today.getDay() + 6) % 7));
      const done = new Set(Store.state.history.map((h) => h.date));
      return Array.from({ length: 7 }, (_, i) => {
        const d = addDays(monday, i);
        return { date: d, done: done.has(d), today: d === t, future: d > t };
      });
    }
  };

  /* ---------------- Pengingat ---------------- */
  const Reminders = {
    timer: null,
    supported() {
      return 'Notification' in global;
    },
    permission() {
      return this.supported() ? global.Notification.permission : 'unsupported';
    },
    /** Hanya dipanggil dari klik pengguna. */
    async request() {
      if (!this.supported()) return 'unsupported';
      if (global.Notification.permission === 'granted') return 'granted';
      try {
        return await global.Notification.requestPermission();
      } catch (e) {
        return 'denied';
      }
    },
    start(onDue) {
      clearInterval(this.timer);
      const tick = () => {
        const st = Store.state.settings;
        if (!st.reminderOn || !st.reminderTime) return;
        const now = new Date();
        const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
        const t = dateKey(now);
        if (hhmm >= st.reminderTime && st.lastReminder !== t) {
          Store.update((s) => { s.settings.lastReminder = t; });
          if (!Store.state.plan.done) onDue();
        }
      };
      tick();
      this.timer = setInterval(tick, 30000);
    },
    async notify(title, body) {
      if (this.permission() !== 'granted') return false;
      try {
        if (global.navigator.serviceWorker && global.navigator.serviceWorker.controller) {
          const reg = await global.navigator.serviceWorker.ready;
          await reg.showNotification(title, { body, icon: 'icon.svg', tag: 'kb-reminder' });
          return true;
        }
        new global.Notification(title, { body, icon: 'icon.svg', tag: 'kb-reminder' });
        return true;
      } catch (e) {
        return false;
      }
    }
  };

  global.Family = {
    dateKey, parseKey, addDays, uid, esc, initials,
    Store, Plan, Members, Devotion, Prayers, Gratitude, Notes, Favorites, Memory, Reports, Reminders
  };
})(window);
