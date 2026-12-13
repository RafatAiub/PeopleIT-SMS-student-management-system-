#!/usr/bin/env node
/**
 * Bangla coverage check.
 *
 *   node scripts/i18n-missing.cjs              -> counts + missing keys (first 50)
 *   node scripts/i18n-missing.cjs --json out   -> write all missing keys to a JSON file
 *   node scripts/i18n-missing.cjs --hardcoded  -> also list hard-coded English UI text
 *
 * Extracts every string literal passed to the i18n helpers (t, translate, appT,
 * mt) across src/, loads every Bangla dictionary and lists the keys with no
 * Bangla. Calls inside files using useSmsT() also see smsBn; mt() calls also
 * see the Modules dictionary.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const SRC = path.resolve(__dirname, '../src');
const HELPERS = new Set(['t', 'translate', 'appT', 'mt']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '__tests__') continue;
      walk(p, out);
    } else if (/\.(tsx?|jsx?)$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')) {
      out.push(p);
    }
  }
  return out;
}

const parse = (file) =>
  ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

const strOf = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null);

/** All `'key': 'value'` pairs in object literals of a file. */
function dictOf(file) {
  const d = {};
  const visit = (n) => {
    if (ts.isPropertyAssignment(n)) {
      const k = strOf(n.name) ?? (ts.isIdentifier(n.name) ? n.name.text : null);
      const v = strOf(n.initializer);
      if (k !== null && v !== null) d[k] = v;
    }
    ts.forEachChild(n, visit);
  };
  visit(parse(file));
  return d;
}

function loadDicts() {
  const i18nDir = path.join(SRC, 'i18n');
  const bn = {};
  for (const f of fs.readdirSync(i18nDir)) if (/^bn.*\.ts$/.test(f)) Object.assign(bn, dictOf(path.join(i18nDir, f)));
  Object.assign(bn, dictOf(path.join(SRC, 'pages/legal/legal.i18n.ts')));
  const sms = dictOf(path.join(SRC, 'pages/sms/sms.i18n.ts'));
  const mod = dictOf(path.join(SRC, 'pages/website/modules/modules.i18n.ts'));
  return { bn, sms, mod };
}

function extract(files) {
  const keys = new Map(); // key -> { where, scope }
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const usesSms = src.includes('useSmsT()');
    // `const t = pageBuilder(...)` (site templates) is not the i18n t.
    const tIsOther = /\bconst t = (?!use\w*\(|translate\b)\w+\(/.test(src) && !/\buse(Sms|M)?T\(\)/.test(src);
    const sf = parse(file);
    const visit = (n) => {
      if (ts.isCallExpression(n) && n.arguments.length) {
        const c = n.expression;
        const name = ts.isIdentifier(c) ? c.text : ts.isPropertyAccessExpression(c) ? c.name.text : null;
        if (name && HELPERS.has(name) && !(name === 't' && tIsOther)) {
          const k = strOf(n.arguments[0]);
          if (k !== null && /[A-Za-z]/.test(k)) {
            const scope = name === 'mt' ? 'mod' : usesSms && name === 't' ? 'sms' : 'bn';
            const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
            const rel = path.relative(path.resolve(SRC, '..'), file).replace(/\\/g, '/');
            const prev = keys.get(k);
            if (!prev) keys.set(k, { where: `${rel}:${line + 1}`, scopes: new Set([scope]) });
            else prev.scopes.add(scope);
          }
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return keys;
}

/** Hard-coded English in JSX text and common UI attributes. */
function hardcoded(files) {
  const ATTRS = new Set(['placeholder', 'title', 'aria-label', 'label', 'alt', 'description', 'emptyMessage']);
  const hits = [];
  const looksEnglish = (s) => /[A-Za-z]{2,}/.test(s) && /\s|^[A-Z][a-z]+$/.test(s.trim()) && !/^[\w.-]+\.(png|svg|jpg)$/.test(s) && !/^[a-z0-9-]+$/.test(s.trim());
  for (const file of files) {
    if (!file.endsWith('.tsx')) continue;
    if (/[\\/](site|legal)[\\/]/.test(file)) continue; // public site + legal copy handled separately
    const sf = parse(file);
    const rel = path.relative(path.resolve(SRC, '..'), file).replace(/\\/g, '/');
    const push = (n, s) => hits.push({ at: `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, text: s.trim().replace(/\s+/g, ' ') });
    const visit = (n) => {
      if (ts.isJsxText(n)) {
        const s = n.text.trim();
        if (s && looksEnglish(s)) push(n, s);
      } else if (ts.isJsxAttribute(n) && n.initializer && ATTRS.has(n.name.getText())) {
        const s = strOf(n.initializer);
        if (s && looksEnglish(s)) push(n, s);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return hits;
}

const args = process.argv.slice(2);
const files = walk(SRC);
const { bn, sms, mod } = loadDicts();
const keys = extract(files);
const missing = [];
for (const [k, info] of keys) {
  const ok = [...info.scopes].every((s) => k in bn || (s === 'sms' && k in sms) || (s === 'mod' && k in mod));
  if (!ok) missing.push({ key: k, where: info.where });
}
console.log(`files scanned:      ${files.length}`);
console.log(`translatable keys:  ${keys.size}`);
console.log(`bn dictionary keys: ${Object.keys(bn).length} (+ sms ${Object.keys(sms).length}, modules ${Object.keys(mod).length})`);
console.log(`missing Bangla:     ${missing.length}`);
const ji = args.indexOf('--json');
if (ji >= 0) fs.writeFileSync(args[ji + 1], JSON.stringify(missing, null, 1));
else for (const m of missing.slice(0, 50)) console.log(`  ${m.where}  ${JSON.stringify(m.key)}`);
if (args.includes('--hardcoded')) {
  const h = hardcoded(files);
  console.log(`\nhard-coded English UI text: ${h.length}`);
  const hi = args.indexOf('--hardcoded-json');
  if (hi >= 0) fs.writeFileSync(args[hi + 1], JSON.stringify(h, null, 1));
  for (const x of h.slice(0, 50)) console.log(`  ${x.at}  ${JSON.stringify(x.text)}`);
}
