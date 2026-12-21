#!/usr/bin/env node
// Изображения за споделяне (Open Graph, 1200x630 JPG) в public/og/.
// Генерират се автоматично от готовия production изход: заглавие и раздел от страницата,
// а където има - кадър от видеото, ситуацията или самата визуализация.
//   node tools/og.mjs            само липсващите
//   node tools/og.mjs --force    всички наново
//   node tools/og.mjs --only=video-edno-reshenie-video-01-samo-vednazh
// Нужни са: готов dist/ (npm run build) и Chrome (CHROME=<път> или playwright).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'public/og');
const argv = process.argv.slice(2);
const force = argv.includes('--force');
const only = (argv.find((a) => a.startsWith('--only=')) || '').slice(7);
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
fs.mkdirSync(OUT, { recursive: true });

const SECTION = {
  home: '', situacii: 'Ситуации', 'pomogni-na-priyatel': 'Помогни на приятел', 'vaprosi-i-otgovori': 'Въпроси и отговори',
  video: 'Видео', narachnik: 'Наръчник', resursi: 'Ресурси', 'za-proekta': 'За проекта', kontakti: 'Контакти', 'pravna-informatsiya': 'Правна информация',
};
const dec = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory() && e.name !== 'assets') walk(p, out); else if (e.name === 'index.html' || e.name === '404.html') out.push(p);
  }
  return out;
}
const jobs = new Map();
for (const f of walk(DIST)) {
  const h = fs.readFileSync(f, 'utf8');
  const og = (h.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
  if (!og || !og.startsWith(cfg.siteUrl + '/og/')) continue;
  const name = og.slice((cfg.siteUrl + '/og/').length);
  if (jobs.has(name)) continue;
  const title = dec((h.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '');
  const route = path.relative(DIST, path.dirname(f)).split(path.sep).join('/');
  const seg = route.split('/').filter(Boolean);
  let section = SECTION[seg[0] || 'home'] ?? '';
  let image = null, kind = 'text';
  const asset = (rel) => path.join(DIST, cfg.assetDir, rel);
  const poster = (h.match(/class="player__poster" src="([^"]+)"/) || [])[1];
  if (seg[0] === 'video' && poster) { image = path.resolve(path.dirname(f), poster); kind = 'portrait'; }
  if (seg[0] === 'vaprosi-i-otgovori' && seg[1] && poster) { image = path.resolve(path.dirname(f), poster); kind = 'portrait'; }
  if (seg[0] === 'resursi' && seg[1]) {
    const svg = (h.match(/<figure class="visual-page__figure"><img src="([^"]+)"/) || [])[1];
    if (svg) { image = path.resolve(path.dirname(f), svg); kind = 'visual'; section = 'Визуализация'; }
  }
  if (seg[0] === 'situacii' && seg[1]) {
    const id = seg[1].split('-')[0];
    const p = asset(`img/scenarios/${id}-preview.webp`);
    if (fs.existsSync(p)) { image = p; kind = 'wide'; }
    section = 'Ситуация';
  }
  if (route === '' || name === 'default.jpg') { section = ''; }
  jobs.set(name, { name, title: name === 'default.jpg' ? 'Един момент. Един избор. Едно по-добро решение.' : title.replace(/\s*\|\s*ЕДНО РЕШЕНИЕ$/, ''), section, image, kind });
}

const font = (f) => pathToFileURL(path.join(ROOT, 'src/fonts', f)).href;
const css = `
@font-face{font-family:S;src:url(${font('source-sans-3-cyrillic.woff2')});font-weight:400 700;unicode-range:U+0400-04FF}
@font-face{font-family:S;src:url(${font('source-sans-3-latin.woff2')});font-weight:400 700}
@font-face{font-family:F;src:url(${font('source-serif-4-cyrillic.woff2')});font-weight:600 700;unicode-range:U+0400-04FF}
@font-face{font-family:F;src:url(${font('source-serif-4-latin.woff2')});font-weight:600 700}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#12172B;color:#fff;font-family:S,sans-serif;overflow:hidden;position:relative}
.l{position:absolute;left:72px;top:64px;bottom:64px;display:flex;flex-direction:column;gap:22px}
.brand{display:flex;align-items:center;gap:14px;font-weight:700;font-size:26px;letter-spacing:.04em}
.k{color:#B9C0D9;font-size:26px;font-weight:600}
.t{font-family:F,serif;font-weight:600;line-height:1.12;text-wrap:balance}
.u{margin-top:auto;display:flex;align-items:center;gap:16px;font-size:24px;color:#B9C0D9}
.u i{display:block;width:56px;height:6px;background:#F2542D;border-radius:3px}
.r{position:absolute;right:0;top:0;bottom:0;display:flex;align-items:center;justify-content:center}
.r img{display:block}
`;
const sign = (s) => `<svg viewBox="0 0 32 32" width="${s}" height="${s}"><circle cx="16" cy="16" r="13" fill="none" stroke="#fff" stroke-width="3"/><circle cx="16" cy="16" r="5" fill="#F2542D"/></svg>`;
function html(j) {
  let right = '', leftW = 1056;
  if (j.kind === 'portrait') { right = `<div class="r" style="width:400px"><img src="${pathToFileURL(j.image).href}" style="height:630px;width:auto"></div>`; leftW = 700; }
  else if (j.kind === 'visual') { right = `<div class="r" style="width:470px;background:#fff"><img src="${pathToFileURL(j.image).href}" style="height:570px;width:auto"></div>`; leftW = 640; }
  else if (j.kind === 'wide') { right = `<div class="r" style="width:520px"><img src="${pathToFileURL(j.image).href}" style="height:630px;width:520px;object-fit:cover"></div>`; leftW = 590; }
  else right = `<div class="r" style="width:420px;opacity:.9">${sign(300)}</div>`, leftW = 700;
  const len = j.title.length;
  const fs_ = leftW > 900 ? (len > 60 ? 58 : 70) : (len > 70 ? 40 : len > 45 ? 48 : 58);
  return `<!doctype html><html lang="bg"><head><meta charset="utf-8"><style>${css}</style></head><body>
${right}
<div class="l" style="width:${leftW - 120}px">
  <div class="brand">${sign(40)}<span>ЕДНО РЕШЕНИЕ</span></div>
  ${j.section ? `<div class="k">${j.section}</div>` : ''}
  <div class="t" style="font-size:${fs_}px">${j.title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>
  <div class="u"><i></i><span>${new URL(cfg.siteUrl).hostname}</span></div>
</div></body></html>`;
}

let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('playwright-core')); }
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
let made = 0;
const tmp = path.join(OUT, '.tmp.html');
for (const j of jobs.values()) {
  if (only && !j.name.startsWith(only)) continue;
  const out = path.join(OUT, j.name);
  if (fs.existsSync(out) && !force) continue;
  fs.writeFileSync(tmp, html(j));
  await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
  made++;
}
fs.rmSync(tmp, { force: true });
await browser.close();
console.log(`[og] ${made} нови изображения, общо ${jobs.size} в public/og/`);
