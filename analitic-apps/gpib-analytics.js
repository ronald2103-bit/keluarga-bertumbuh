/* =============================================================
   gpib-analytics.js — pencatat statistik ANONIM untuk aplikasi jemaat GPIB Eirene.
   Hasilnya tampil di panel gpib-eirene.org/analitic-apps.

   Pasang (aplikasi di domain gpib-eirene.org, termasuk APK yang memuat halaman dari sana):
     <script src="/analitic-apps/gpib-analytics.js"></script>
     <script>
       GPIBAnalytics.init('daniel-learning-sd');            // id harus terdaftar di analitic-apps/apps.php
       // lalu catat aktivitas penting (nama: huruf kecil + garis bawah; label opsional, tanpa data pribadi):
       GPIBAnalytics.track('lesson_done', 'kelas-3');
       GPIBAnalytics.track('quiz_done', 'matematika');
     </script>
   'open' dicatat otomatis sekali sehari. Pengguna bisa menolak:
     GPIBAnalytics.setEnabled(false)  /  GPIBAnalytics.isEnabled()
   Tidak mengirim nama, email, jawaban, atau isi apa pun — hanya jenis aktivitas & label singkat.
   ============================================================= */
(function (global) {
  'use strict';
  const ENDPOINT = '/analitic-apps/collect.php';
  const PREFIX = 'gpib-analytics:';
  let appId = '';

  function ls(k, v) {
    try {
      if (v === undefined) return global.localStorage.getItem(PREFIX + k);
      if (v === null) global.localStorage.removeItem(PREFIX + k); else global.localStorage.setItem(PREFIX + k, v);
    } catch (e) { return null; }
    return v;
  }
  function deviceId() {
    let id = ls('device');
    if (!id || !/^[a-z0-9]{16,40}$/.test(id)) {
      const a = new Uint8Array(12);
      if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(a); else for (let i = 0; i < a.length; i++) a[i] = Math.random() * 256;
      id = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
      ls('device', id);
    }
    return id;
  }
  function platform() {
    const C = global.Capacitor;
    return C && C.isNativePlatform && C.isNativePlatform() ? 'android' : 'web';
  }
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function isEnabled() { return ls('optout') !== '1'; }

  function track(event, label) {
    if (!appId || !isEnabled() || !/^https?:$/.test(global.location.protocol)) return;
    const e = String(event || '').toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,29}$/.test(e)) return;
    const body = { d: deviceId(), e, p: platform() };
    const x = String(label || '').toLowerCase().trim().slice(0, 30);
    if (x && /^[a-z0-9][a-z0-9 _-]*$/.test(x)) body.x = x;
    try {
      global.fetch(`${ENDPOINT}?app=${encodeURIComponent(appId)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true
      }).catch(() => {});
    } catch (err) { /* abaikan */ }
  }

  function init(id) {
    if (!/^[a-z0-9-]{2,40}$/.test(String(id || ''))) return;
    appId = id;
    if (ls(`open:${appId}`) !== today()) {
      ls(`open:${appId}`, today());
      setTimeout(() => track('open'), 1500);
    }
  }

  global.GPIBAnalytics = {
    init, track, isEnabled,
    setEnabled(on) { ls('optout', on ? null : '1'); }
  };
})(window);
