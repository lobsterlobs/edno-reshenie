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
import { resolveRelated } from '../src/templates/families.mjs';
import { sitemap, robots, llms, standaloneHead, enrichLd } from '../src/templates/seo.mjs';
import { statsSetup } from '../src/templates/stats.mjs';
import { registryFiles } from '../src/templates/registry.mjs';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const mode = args.preview ? 'preview' : 'production';
const OUT = path.resolve(ROOT, args.out || (mode === 'preview' ? 'dist-preview' : 'dist'));

const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const cfg = readJSON('site.config.json');
// Проверка как ще изглежда официалната версия, без да се променя site.config.json: --indexing=true
if (args.indexing !== undefined) cfg.indexing = args.indexing === true || args.indexing === 'true';
// Само за локален тест на статистиката: --stats-test=http://localhost:8788 (броят се посещенията на localhost).
if (args['stats-test']) cfg.analytics = { ...(cfg.analytics || {}), enabled: true, endpoint: args['stats-test'], domains: ['localhost', '127.0.0.1'] };
const site = readJSON('content/site.json');

// ---------- помощни функции за адреси ----------
function prefix(route) {
  const depth = route.split('/').filter(Boolean).length;
  return depth === 0 ? './' : '../'.repeat(depth);
}
// Страници с links: "absolute" (напр. 404) ползват адреси от корена, защото се показват на произволен адрес.
// При GitHub Pages без собствен домейн коренът е /edno-reshenie/, затова основата идва от siteUrl.
const basePath = mode === 'production' ? new URL(cfg.siteUrl).pathname.replace(/\/$/, '') : '';
const prefixOf = (page) => (page.links === 'absolute' ? basePath + '/' : prefix(page.route));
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

const ctx = { cfg, site, mode, css, link, asset, script, prefix, prefixOf, root: ROOT, readJSON, drafts: !!args.drafts, basePath };

// Production: CSS като отделен файл с хеш в името; шрифтовете - отделни woff2 (кеш за целия сайт).
let prodCss = null, fontByHash = {};
if (mode === 'production') {
  prodCss = cssSrc.replace(/url\("\.\.\/fonts\/([a-z0-9-]+\.woff2)"\)/g, (_, f) => `url("../fonts/${f}")`);
  const h = crypto.createHash('sha256').update(prodCss).digest('hex').slice(0, 10);
  ctx.cssFile = `css/site.${h}.css`;
  // Кирилските подмножества се зареждат предварително (основният текст е на български).
  ctx.fontPreload = fs.readdirSync(path.join(ROOT, 'src/fonts')).filter((f) => f.includes('cyrillic'));
  // CSP: добавя адреса на статистиката, ако е включена.
  const st = cfg.analytics || {};
  if (cfg.csp && st.enabled && st.endpoint) {
    const origin = new URL(st.endpoint).origin;
    cfg.csp = cfg.csp.replace("connect-src 'self'", `connect-src 'self' ${origin}`);
  }
  // CSP: плейърът на YouTube се разрешава само ако има публикуван тематичен епизод там.
  const hasYt = readJSON('content/videos.json').some((v) => v.youtube && (args.drafts || !v.status || v.status === 'published'));
  if (cfg.csp && hasYt) cfg.csp += '; frame-src https://www.youtube-nocookie.com';
  statsSetup(ctx);
  fontByHash = Object.fromEntries(fs.readdirSync(path.join(ROOT, 'src/fonts')).map((f) => [crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'src/fonts', f))).digest('hex'), f]));
  ctx.enrich = (page) => enrichLd(ctx, { ...page, ld: [] });
}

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

// Самостоятелните страници (ситуации s02-s10) имат собствен HTML: в production им се добавят
// описание, canonical, Open Graph и JSON-LD в <head>; robots следва site.config.json. Тялото не се пипа.
function rawHeadSeo(page, html) {
  const m = standaloneHead(ctx, page);
  if (!m) return html;
  page.seoMeta = true;
  page.meta = { canonical: m.canonical };
  html = html.replace(/<meta name="robots"[^>]*>\s*/g, '');
  const robotsTag = cfg.indexing ? '' : '<meta name="robots" content="noindex, nofollow">\n';
  const lds = (m.ld || []).concat(ctx.enrich ? ctx.enrich(page) : []);
  const block = robotsTag + m.tags.join('\n') + '\n' + lds.map((l) => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('\n') + '\n'
    + (ctx.statsTag ? ctx.statsTag(page) + '\n' : '');
  return standaloneBase(page, html.replace(/<\/head>/, () => block + '</head>'));
}

// „Свързани материали“ на последния екран („Твоят път“) на ситуации 2-10. Мястото е отбелязано с <!--er:related-->
// вътре в скрипта на ситуацията, а връзките идват от content/scenarios.json -> related.
function situationLinks(page, html) {
  const MARK = '<!--er:related-->';
  const s = ctx.data.scenarios.find((x) => `situacii/${x.slug}/` === page.route);
  if (!s || s.layout !== 'standalone') return html;
  if (html.split(MARK).length !== 2 || !(s.related || []).length) throw new Error(`${page.route}: няма място или връзки за „Свързани материали“`);
  const items = s.related.map((r) => resolveRelated(ctx, ctx.data, r)).map((x) => {
    const [dir, hash] = x.route.split('#');
    return `<li><a href="../../${dir}${mode === 'preview' ? 'index.html' : ''}${hash ? '#' + hash : ''}"><span>${x.label}</span><strong>${x.title}</strong></a></li>`;
  }).join('');
  const nav = `<nav class="er-rel" aria-label="Свързани материали"><p>Свързани материали</p><ul>${items}</ul></nav>`;
  if (/['`\\]|\$\{/.test(nav)) throw new Error(`${page.route}: знак в „Свързани материали“, който би счупил скрипта`);
  const css = '<style>.er-rel{margin:4px 0 0;color:inherit}.er-rel p{margin:0 0 4px;font-weight:700;font-size:15px}.er-rel ul{list-style:none;margin:0;padding:0;border-top:1px solid color-mix(in srgb,currentColor 24%,transparent)}'
    + '.er-rel li{margin:0;padding:0;border-bottom:1px solid color-mix(in srgb,currentColor 24%,transparent)}.er-rel li::before{content:none}.er-rel a{display:grid;gap:2px;align-content:center;min-height:52px;padding:8px 0;color:inherit;text-decoration:none}'
    + '.er-rel a span{font-size:14px;line-height:1.2}.er-rel a strong{font-size:16px;line-height:1.25;text-decoration:underline;text-underline-offset:3px}</style>\n';
  return html.replace(MARK, () => nav).replace('</head>', () => css + '</head>');
}

// Общата основа, която останалите страници получават от шаблона: CSP, икона, общи кеширани шрифтове,
// връзка „Към съдържанието“, <main> и по-голяма зона за докосване на горните връзки (без видима промяна).
function standaloneBase(page, html) {
  const must = (ok, what) => { if (!ok) throw new Error(`${page.route}: ${what}`); };
  // шрифтове: вградените копия са същите файлове като в src/fonts
  html = html.replace(/url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g, (all, b64) => {
    const f = fontByHash[crypto.createHash('sha256').update(Buffer.from(b64, 'base64')).digest('hex')];
    return f ? `url("${ctx.asset(page, 'fonts/' + f)}")` : all;
  });
  // основно съдържание
  let id = (html.match(/<main\b[^>]*\bid="([^"]+)"/) || [])[1];
  if (!id) {
    must(!/<main\b/.test(html), '<main> без id');
    const open = '<div class="app">', close = /<\/div>(\s*<script\b(?:(?!<script\b)[\s\S])*<\/body>)/;
    must(html.split(open).length === 2 && close.test(html), 'не е намерен контейнерът .app');
    html = html.replace(open, '<main class="app" id="main">').replace(close, (_, tail) => '</main>' + tail);
    id = 'main';
  }
  const head = (cfg.csp ? `<meta http-equiv="Content-Security-Policy" content="${cfg.csp.replace(/"/g, '&quot;')}">\n` : '')
    + ctx.fontPreload.map((f) => `<link rel="preload" href="${ctx.asset(page, 'fonts/' + f)}" as="font" type="font/woff2" crossorigin>\n`).join('')
    + `<link rel="icon" href="${ctx.asset(page, 'img/favicon.svg')}" type="image/svg+xml">\n`;
  const css = '<style>.skip-link{position:absolute;left:8px;top:-100px;z-index:100;background:#12172B;color:#fff;padding:12px 16px;border-radius:8px;font:700 16px/1.2 system-ui,sans-serif}.skip-link:focus{top:8px}'
    + '.demo-bar a{position:relative}.demo-bar a::after{content:"";position:absolute;inset:-12px -8px}</style>\n';
  must(html.includes('<meta charset="utf-8">') && html.includes('<body>'), 'неочаквана структура');
  return html.replace('<meta charset="utf-8">', () => '<meta charset="utf-8">\n' + head)
    .replace('</head>', () => css + '</head>')
    .replace('<body>', () => `<body><a class="skip-link" href="#${id}">Към съдържанието</a>`);
}
// Production: последна обработка на всяка страница.
// 1) Данните пишат адресите с бъдещия домейн; тук стават с действащия (siteUrl).
// 2) CSP: вместо 'unsafe-inline' за скриптовете - точен код (sha256) на всеки вграден скрипт в страницата.
const DOMAIN = 'https://ednoreshenie.bg';
function finish(html) {
  if (mode !== 'production') return html;
  if (cfg.siteUrl !== DOMAIN) html = html.split(DOMAIN).join(cfg.siteUrl);
  const hashes = new Set();
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/application\/(ld\+)?json/.test(m[1])) continue;
    hashes.add(`'sha256-${crypto.createHash('sha256').update(m[2].replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
  }
  return html.replace(/(<meta http-equiv="Content-Security-Policy" content="[^"]*?script-src 'self') 'unsafe-inline'/, (_, a) => [a, ...hashes].join(' '));
}
let count = 0;
for (const page of pages) {
  let html = page.raw ?? renderPage(ctx, page);
  html = page.raw ? situationLinks(page, cleanLinks(html)) : html;
  if (page.raw && mode === 'production') html = rawHeadSeo(page, html);
  html = finish(html);
  const file = page.outFile || page.route + 'index.html';
  write(file, html);
  if (page.route === '' && mode === 'preview') write('nachalo.html', html);
  count++;
}
for (const [rel, data] of extraFiles) write(rel, data);

// ---------- технически файлове (само production) ----------
if (mode === 'production') {
  for (const [rel, data] of registryFiles(ctx)) write(rel, data);
  write('sitemap.xml', sitemap(ctx, pages.filter((p) => !p.raw || p.seoMeta)));
  write('robots.txt', robots(ctx));
  for (const [f, txt] of Object.entries(llms(ctx, pages))) write(f, txt);
  write(ctx.cfg.assetDir + '/' + ctx.cssFile, prodCss);
  copyDir(path.join(ROOT, 'src/fonts'), path.join(OUT, cfg.assetDir, 'fonts'));
  copyDir(path.join(ROOT, 'public/og'), path.join(OUT, 'og'));
  if (ctx.statsFiles) {
    for (const [rel, data] of ctx.statsFiles) write(rel, data);
    // Заглавия за админ панела на статистиката (адрес -> заглавие; видео -> заглавие). Само публично съдържание.
    const t = {};
    for (const p of pages) { const tt = p.meta?.ogTitle || (p.raw && (p.raw.match(/<title>([^<|]+)/) || [])[1]?.trim()); if (tt) t['/' + p.route] = tt; }
    for (const v of ctx.data.videos) t['video:' + v.id] = v.title;
    write('stats-titles.json', JSON.stringify(t));
  }
  write('.nojekyll', '');
}

copyDir(path.join(ROOT, 'public/img'), path.join(OUT, cfg.assetDir, 'img'));
copyDir(path.join(ROOT, 'public/media/video'), path.join(OUT, 'media/video'));
// Субтитрите: в production са отделни .vtt файлове; в preview са вградени в страниците.
if (mode === 'production') copyDir(path.join(ROOT, 'public/media/subtitles'), path.join(OUT, 'media/subtitles'));
copyDir(path.join(ROOT, 'public/narachnik'), path.join(OUT, 'narachnik'));
if (mode === 'production') copyDir(path.join(ROOT, 'public/root'), OUT);

console.log(`[build] ${mode}: ${count} страници -> ${path.relative(ROOT, OUT)}/`);
