#!/usr/bin/env node
// Сглобява сайта от content/ + src/ + public/ в папка dist/.
//
//   node tools/build.mjs                 production: чисти адреси (../situacii/), CSP, субтитри като .vtt файлове
//   node tools/build.mjs --preview       същото като частния линк: адреси с index.html, без CSP,
//                                        субтитрите вградени, начална страница и като nachalo.html
//   --out=<папка>                        къде да се запише (по подразбиране dist/ или dist-preview/)
//   --drafts                             показва и записи със status "draft"/"review" (само за вътрешен преглед)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage } from '../src/templates/layout.mjs';
import { collectPages } from '../src/templates/pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const mode = args.preview ? 'preview' : 'production';
const OUT = path.resolve(ROOT, args.out || (mode === 'preview' ? 'dist-preview' : 'dist'));

const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const cfg = readJSON('site.config.json');
const site = readJSON('content/site.json');

// ---------- помощни функции за адреси ----------
function prefix(route) {
  const depth = route.split('/').filter(Boolean).length;
  return depth === 0 ? './' : '../'.repeat(depth);
}
// Страници с links: "absolute" (напр. 404) ползват адреси от корена, защото се показват на произволен адрес.
const prefixOf = (page) => (page.links === 'absolute' ? '/' : prefix(page.route));
function link(page, route) {
  const target = route.replace(/^\//, '');
  const [p, hash] = target.split('#');
  const base = prefixOf(page) + p;
  const isDir = p === '' || p.endsWith('/');
  let href = isDir ? (mode === 'preview' ? base + 'index.html' : base) : base;
  return hash !== undefined ? `${href}#${hash}` : href;
}
function asset(page, rel) {
  return prefixOf(page) + cfg.assetDir + '/' + rel;
}

// ---------- CSS: шрифтовете се вграждат като data URI (както досега) ----------
const cssSrc = fs.readFileSync(path.join(ROOT, 'src/styles/site.css'), 'utf8');
const css = cssSrc.replace(/url\("\.\.\/fonts\/([a-z0-9-]+\.woff2)"\)/g, (_, f) =>
  `url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'src/fonts', f)).toString('base64')})`);

const scripts = {};
function script(name) {
  if (!scripts[name]) scripts[name] = fs.readFileSync(path.join(ROOT, 'src/scripts', `${name}.min.js`), 'utf8');
  return scripts[name];
}

const ctx = { cfg, site, mode, css, link, asset, script, prefix, prefixOf, root: ROOT, readJSON, drafts: !!args.drafts };

// ---------- изход ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
function write(rel, data) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}
function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else { fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(s, d); }
  }
}

// Production: адреси без index.html (за статичните страници, които не минават през шаблоните).
function cleanLinks(html) {
  if (mode === 'preview') return html;
  return html.replace(/(href|data-share-url)="((?:\.\.?\/)+(?:[^"#]*\/)?)index\.html(#[^"]*)?"/g, (_, a, p, h) => `${a}="${p}${h || ''}"`);
}

const { pages, extraFiles } = collectPages(ctx);
let count = 0;
for (const page of pages) {
  let html = page.raw ?? renderPage(ctx, page);
  html = page.raw ? cleanLinks(html) : html;
  const file = page.outFile || page.route + 'index.html';
  write(file, html);
  if (page.route === '' && mode === 'preview') write('nachalo.html', html);
  count++;
}
for (const [rel, data] of extraFiles) write(rel, data);

// ---------- технически файлове (само production) ----------
if (mode === 'production') {
  const urls = pages.filter((p) => !p.robotsAlways && !p.outFile).map((p) => `${cfg.siteUrl}/${p.route}`);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  write('robots.txt', cfg.indexing
    ? `User-agent: *\nAllow: /\n\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`
    : `# Сайтът още не е публикуван официално (site.config.json -> indexing: false).\nUser-agent: *\nDisallow: /\n`);
  write('.nojekyll', '');
}

copyDir(path.join(ROOT, 'public/img'), path.join(OUT, cfg.assetDir, 'img'));
copyDir(path.join(ROOT, 'public/media/video'), path.join(OUT, 'media/video'));
// Субтитрите: в production са отделни .vtt файлове; в preview са вградени в страниците.
if (mode === 'production') copyDir(path.join(ROOT, 'public/media/subtitles'), path.join(OUT, 'media/subtitles'));
copyDir(path.join(ROOT, 'public/narachnik'), path.join(OUT, 'narachnik'));
if (mode === 'production') copyDir(path.join(ROOT, 'public/root'), OUT);

console.log(`[build] ${mode}: ${count} страници -> ${path.relative(ROOT, OUT)}/`);
