/* eslint-disable no-console */
// Captures sharp screenshots of the app for the public front page.
//
// Uses the LOCAL showcase school only:
//   1. scripts\dev-local.cmd sms_showcase   (backend on :3001, showcase DB)
//   2. cd frontend && npm run dev            (frontend on :5173)
//   3. node scripts/capture-landing-shots.cjs <outDir> [en|bn] [name ...]
// Desktop shots are 1440x900 @2x; phone shots are 390x844 @3x.
// Then crop/convert with scripts/build-landing-images.py.
//
// The logins below are the showcase seed's local demo accounts (see
// backend/scripts/seed-showcase.ts); they never touch a real database.
// Phone numbers are masked and the local "Demo mode" (no AI key) notice is
// hidden before each shot.

const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', 'node_modules', 'playwright'));

const BASE = process.env.SHOT_BASE || 'http://localhost:5173';
const OUT = process.argv[2] || path.join(process.cwd(), 'shots');
const LANG = process.argv[3] === 'bn' ? 'bn' : 'en';
const ONLY = process.argv.slice(4);

const ADMIN = { email: 'schooladmin@peopleit.com', password: 'admin123' };
const STUDENT = { email: 'rakib.rahman.2003@student.dhakacityschool.edu.bd', password: 'admin123' };

const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

const RUNS = [
  {
    who: ADMIN,
    device: DESKTOP,
    shots: [
      { name: 'dashboard', url: '/' },
      { name: 'attendance', url: '/attendance', scroll: 300 },
      { name: 'fees', url: '/fees' },
      { name: 'fees-trxid', url: '/fees?tab=trxids' },
      { name: 'hifz', url: '/hifz' },
      { name: 'ai-risk', url: '/ai?tab=risk' },
      { name: 'admissions', url: '/admissions/enquiries', scroll: 330 },
      { name: 'messages', url: '/messages', click: 'Golam Mostafa' },
      { name: 'website-builder', url: '/website-builder?tab=pages' },
      { name: 'analytics', url: '/analytics' },
      { name: 'result', url: '/exams/result', result: true },
      { name: 'website', url: '/s/102030/' },
      { name: 'students', url: '/students' },
    ],
  },
  { who: ADMIN, device: PHONE, shots: [{ name: 'm-today', url: '/today' }] },
  { who: STUDENT, device: PHONE, shots: [{ name: 'm-portal', url: '/' }, { name: 'm-portal-fees', url: '/fees' }] },
];

async function tidy(page, scroll) {
  await page.evaluate((scrollTop) => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (/01\d{9}/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/(01\d)\d{6}(\d{2})/g, '$1••••••$2');
    }
    document.querySelectorAll('div').forEach((d) => {
      const t = d.innerText || '';
      if (/^\s*(Demo mode|ডেমো মোড)/.test(t) && t.length < 300 && d.children.length < 6) d.style.display = 'none';
    });
    const style = document.createElement('style');
    style.textContent = '*{caret-color:transparent!important} ::-webkit-scrollbar{width:0!important;height:0!important} [data-sonner-toaster],[role=status]{display:none!important}';
    document.head.appendChild(style);
    if (scrollTop) {
      const el = [...document.querySelectorAll('*')]
        .filter((e) => e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY))
        .sort((a, b) => b.clientHeight - a.clientHeight)[0];
      if (el) el.scrollTop = scrollTop;
    }
  }, scroll || 0);
}

async function login(browser, run) {
  const ctx = await browser.newContext({ ...run.device, locale: 'en-GB', timezoneId: 'Asia/Dhaka', colorScheme: 'light' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.evaluate((lang) => {
    localStorage.setItem('ui-storage', JSON.stringify({ state: { theme: 'light', sidebarCollapsed: false, institutionLogo: null, institutionName: 'Dhaka City School' }, version: 0 }));
    const loc = JSON.parse(localStorage.getItem('locale-storage') || '{"state":{},"version":0}');
    loc.state = { ...loc.state, lang, explicit: true };
    localStorage.setItem('locale-storage', JSON.stringify(loc));
  }, LANG);
  await page.reload();
  await page.locator('input[type=password]').waitFor();
  await page.getByPlaceholder(/01700000000/).fill(run.who.email);
  await page.locator('input[type=password]').fill(run.who.password);
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const run of RUNS) {
    const todo = run.shots.filter((s) => !ONLY.length || ONLY.includes(s.name));
    if (!todo.length) continue;
    const { ctx, page } = await login(browser, run);
    for (const s of todo) {
      await page.goto(BASE + s.url);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(1500);
      if (s.click) {
        await page.getByText(s.click, { exact: true }).first().click().catch(() => {});
        await page.waitForTimeout(1200);
      }
      if (s.result) {
        const selects = page.locator('main select');
        const cls = await selects.nth(0).evaluate((el) => [...el.options].find((o) => /(Class|শ্রেণি)\s*9\s*-\s*A|৯\s*-\s*A/.test(o.text))?.value).catch(() => null);
        if (cls) await selects.nth(0).selectOption(cls).catch(() => {});
        await page.waitForTimeout(800);
        const ex = await selects.nth(1).evaluate((el) => [...el.options].find((o) => /Annual|বার্ষিক/.test(o.text))?.value).catch(() => null);
        if (ex) await selects.nth(1).selectOption(ex).catch(() => {});
        await page.locator('main button').filter({ hasText: /Search|খুঁজুন|অনুসন্ধান/ }).first().click().catch(() => {});
        await page.waitForTimeout(2500);
      }
      await tidy(page, s.scroll);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(400);
      const file = path.join(OUT, `${s.name}${LANG === 'bn' ? '-bn' : ''}.png`);
      await page.screenshot({ path: file });
      console.log('saved', path.basename(file));
    }
    await ctx.close();
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
