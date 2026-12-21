// Generates the PWA / Android app icons from the logo in frontend/public/favicon.svg.
// Run once after the logo changes:  node scripts/make-icons.cjs
// - pwa-192.png, pwa-512.png, apple-touch-icon.png: the logo as is (red rounded square).
// - pwa-maskable-512.png: full-bleed red, the bars inside the 80% safe zone, so
//   Android's circle/squircle masks never cut them.
// - pwa-badge-96.png: white bars on transparent (Android status-bar badge must be one colour).
const path = require('path');
const sharp = require('sharp');

const out = path.join(__dirname, '..', 'frontend', 'public');
const RED = '#E5241D';

const bars = (fill) => `
  <rect x="7" y="17" width="4" height="8" rx="1.5" fill="${fill}"/>
  <rect x="14" y="12" width="4" height="13" rx="1.5" fill="${fill}"/>
  <rect x="21" y="8" width="4" height="17" rx="1.5" fill="${fill}"/>
  <circle cx="23" cy="5" r="1.8" fill="${fill}"/>`;

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="${RED}"/>${bars('white')}</svg>`;
// Bars span roughly x 7–25, y 3–25 of 32; scale them to 80% and centre (corner radius 11.4 < 12.8 safe circle), well inside the 80% safe zone.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${RED}"/><g transform="translate(16 16) scale(0.8) translate(-16 -14)">${bars('white')}</g></svg>`;
const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g transform="translate(16 16) scale(1.1) translate(-16 -15)">${bars('white')}</g></svg>`;

const jobs = [
  ['pwa-192.png', logo, 192],
  ['pwa-512.png', logo, 512],
  ['apple-touch-icon.png', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${RED}"/>${bars('white')}</svg>`, 180],
  ['pwa-maskable-512.png', maskable, 512],
  ['pwa-badge-96.png', badge, 96],
  // Android app notification icon (Bubblewrap monochromeIconUrl).
  ['pwa-monochrome-512.png', badge, 512],
];

(async () => {
  for (const [name, svg, size] of jobs) {
    await sharp(Buffer.from(svg), { density: 2400 }).resize(size, size).png().toFile(path.join(out, name));
    const m = await sharp(path.join(out, name)).metadata();
    console.log(`${name} ${m.width}x${m.height}`);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
