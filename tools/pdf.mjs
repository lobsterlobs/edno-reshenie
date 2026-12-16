#!/usr/bin/env node
// PDF на наръчника (A4) от страницата narachnik/pechat/ на сглобения сайт.
//   node tools/build.mjs --preview && node tools/pdf.mjs
//   node tools/pdf.mjs --site=dist-preview --out=public/narachnik/edno-reshenie-narachnik.pdf
// Нужен е Chromium: `npx playwright install chromium` или път до Chrome в променливата CHROME.
// Вътрешните относителни връзки се махат (в PDF те биха станали file:// адреси); връзките към
// източници (https://) и котвите (#) остават.
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const site = path.resolve(args.site || 'dist-preview');
const out = path.resolve(args.out || 'public/narachnik/edno-reshenie-narachnik.pdf');
const page = path.join(site, 'narachnik/pechat/index.html');
if (!fs.existsSync(page)) { console.error('Липсва ' + page + ' - първо пусни build.'); process.exit(1); }

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('playwright-core')); }
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await browser.newPage();
await p.goto(pathToFileURL(page).href, { waitUntil: 'load' });
await p.evaluate(() => {
  for (const a of document.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href');
    if (!/^(https?:|mailto:|tel:|#)/.test(h)) a.removeAttribute('href');
  }
});
await p.evaluate(() => document.fonts.ready);
fs.mkdirSync(path.dirname(out), { recursive: true });
await p.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log('[pdf] ' + path.relative(process.cwd(), out));
