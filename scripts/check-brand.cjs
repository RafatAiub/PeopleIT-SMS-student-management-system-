#!/usr/bin/env node
/*
 * Brand guard: fails while any retired orange brand value is left in
 * PeopleNIT chrome. School-owned colours (site builder, print designs,
 * ID cards) are allowed to keep orange defaults.
 *
 *   node scripts/check-brand.cjs   → exit 1 with file:line list, or exit 0
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'frontend', 'src');
const PATTERN = /#f57722|#c2550a|#a3460b|#fb8d45|#ffb27a|#ff9d2a|245 119 34|\borange-\d/i;
const ALLOW = [
  'site/modules/fieldControls.tsx',
  'pages/settings/print/',
  'pages/hifz/__tests__/',
  'pages/idcards/',
];

const hits = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(full); continue; }
    if (!/\.(tsx?|css)$/.test(entry.name)) continue;
    const rel = path.relative(ROOT, full).split(path.sep).join('/');
    if (ALLOW.some((a) => rel.startsWith(a))) continue;
    fs.readFileSync(full, 'utf8').split('\n').forEach((line, i) => {
      if (PATTERN.test(line)) hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
}
walk(ROOT);

if (hits.length) {
  console.log(hits.join('\n'));
  console.log(`\ncheck-brand: ${hits.length} old orange value(s) left`);
  process.exit(1);
}
console.log('check-brand: clean');
