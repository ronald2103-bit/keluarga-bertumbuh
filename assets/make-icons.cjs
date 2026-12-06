// Membuat ikon & layar pembuka Android dari logo (dijalankan otomatis oleh GitHub Actions).
const sharp = require('sharp');
(async () => {
  const d = __dirname;
  await sharp(`${d}/logo.svg`, { density: 400 }).resize(1024, 1024).png().toFile(`${d}/icon-only.png`);
  await sharp(`${d}/logo-foreground.svg`, { density: 400 }).resize(1024, 1024).png().toFile(`${d}/icon-foreground.png`);
  await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#1f7a74' } }).png().toFile(`${d}/icon-background.png`);
  const mark = await sharp(`${d}/logo.svg`, { density: 400 }).resize(700, 700).png().toBuffer();
  for (const f of ['splash.png', 'splash-dark.png'])
    await sharp({ create: { width: 2732, height: 2732, channels: 4, background: '#fbf6ee' } })
      .composite([{ input: mark, gravity: 'center' }]).png().toFile(`${d}/${f}`);
  console.log('Ikon Keluarga Bertumbuh siap');
})().catch((e) => { console.error(e); process.exit(1); });
