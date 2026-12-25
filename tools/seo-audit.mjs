#!/usr/bin/env node
// SEO/AEO проверка на готовия production изход (dist/).
//   node tools/seo-audit.mjs [папка]        отчет; изход с код 1 при грешки
// Проверява всяка HTML страница: заглавие, описание, canonical, robots, H1 и реда на заглавията,
// Open Graph (и дали изображението съществува), атрибути на изображенията, JSON-LD (валиден JSON,
// задължителни полета за VideoObject/Article), CSP, <main> и връзка към съдържанието,, и sitemap.xml срещу реалните страници.
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(process.argv[2] || 'dist');
const cfgOverride = process.argv.includes('--indexing=true');
const cfg = JSON.parse(fs.readFileSync(path.resolve(DIST, '..', 'site.config.json'), 'utf8'));
if (cfgOverride) cfg.indexing = true;
const errors = [], warns = [];
const E = (f, m) => errors.push(`${f}: ${m}`);
const Wn = (f, m) => warns.push(`${f}: ${m}`);

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
const meta = (h, k, v) => { const m = h.match(new RegExp(`<meta ${k}="${v}" content="([^"]*)"`)); return m ? decode(m[1]) : null; };
const fileOfUrl = (u) => {
  if (!u.startsWith(cfg.siteUrl)) return null;
  let p = decodeURI(u.slice(cfg.siteUrl.length)).split('#')[0] || '/';
  if (p.endsWith('/')) p += 'index.html';
  return path.join(DIST, p);
};

const pages = walk(DIST).filter((f) => !f.includes(`${path.sep}assets${path.sep}`));
const titles = new Map(), descs = new Map();
const stats = { pages: 0, ld: {}, bytes: 0 };
for (const f of pages) {
  const rel = path.relative(DIST, f);
  const h = fs.readFileSync(f, 'utf8');
  stats.pages++; stats.bytes += h.length;
  const is404 = rel === '404.html';
  const title = (h.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title) { E(rel, 'няма <title>'); continue; }
  const t = decode(title);
  if (t.length > 65) Wn(rel, `заглавието е ${t.length} знака (>65): ${t}`);
  if (t.length < 15) Wn(rel, `заглавието е много кратко: ${t}`);
  titles.set(t, [...(titles.get(t) || []), rel]);
  const desc = meta(h, 'name', 'description');
  if (!desc) E(rel, 'няма meta description');
  else {
    if (desc.length > 170) Wn(rel, `описанието е ${desc.length} знака (>170)`);
    if (desc.length < 60) Wn(rel, `описанието е ${desc.length} знака (<60)`);
    descs.set(desc, [...(descs.get(desc) || []), rel]);
  }
  const canon = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  if (!canon && !is404) E(rel, 'няма canonical');
  if (canon) {
    if (!canon.startsWith(cfg.siteUrl + '/')) E(rel, `canonical не е към ${cfg.siteUrl}: ${canon}`);
    const cf = fileOfUrl(canon);
    if (cf && !fs.existsSync(cf)) E(rel, `canonical сочи несъществуваща страница: ${canon}`);
  }
  const robots = meta(h, 'name', 'robots');
  if (!cfg.indexing && !robots?.includes('noindex')) E(rel, 'indexing=false, а страницата няма noindex');
  // заглавия
  const hs = [...h.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  const h1 = hs.filter((x) => x === 1).length;
  if (h1 !== 1) E(rel, `${h1} броя H1`);
  // пропуснато ниво само преди <footer> (футърът е отделна навигационна зона)
  const mainPart = h.split('<footer')[0];
  const hm = [...mainPart.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  for (let i = 1; i < hm.length; i++) if (hm[i] > hm[i - 1] + 1) { Wn(rel, `пропуснато ниво на заглавие: H${hm[i - 1]} -> H${hm[i]}`); break; }
  // сигурност и достъпност: важи и за самостоятелните страници
  if (cfg.csp && !h.includes('http-equiv="Content-Security-Policy"')) E(rel, 'няма Content-Security-Policy');
  if ((h.match(/<main\b/g) || []).length !== 1) E(rel, 'трябва да има точно един <main>');
  const skip = (h.match(/class="skip-link" href="#([^"]+)"/) || [])[1];
  if (!skip || !h.includes(`id="${skip}"`)) E(rel, 'няма работеща връзка „Към съдържанието“');
  // Open Graph
  for (const k of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type']) if (!meta(h, 'property', k)) E(rel, `няма ${k}`);
  const ogi = meta(h, 'property', 'og:image');
  if (ogi) { const of = fileOfUrl(ogi); if (of && !fs.existsSync(of)) E(rel, `og:image липсва като файл: ${ogi}`); }
  // изображения
  for (const m of h.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    if (!/\salt="/.test(tag)) E(rel, `<img> без alt: ${tag.slice(0, 90)}`);
    if (!/\swidth="/.test(tag) || !/\sheight="/.test(tag)) Wn(rel, `<img> без width/height: ${tag.slice(0, 90)}`);
  }
  // JSON-LD
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let j; try { j = JSON.parse(m[1]); } catch { E(rel, 'невалиден JSON-LD'); continue; }
    for (const node of (j['@graph'] || [j])) {
      const ty = [].concat(node['@type']).join(',');
      stats.ld[ty] = (stats.ld[ty] || 0) + 1;
      if (ty === 'VideoObject') for (const k of ['name', 'description', 'thumbnailUrl', 'uploadDate']) if (!node[k]) E(rel, `VideoObject без ${k}`);
      if (ty === 'QAPage') E(rel, 'QAPage е само за страници, където посетителите добавят отговори (Google)');
      if (/^Article/.test(ty) && !node.headline) E(rel, 'Article без headline');
    }
  }
}
for (const [t, fs_] of titles) if (fs_.length > 1) Wn(fs_.join(', '), `еднакво заглавие: ${t}`);
for (const [d, fs_] of descs) if (fs_.length > 1) Wn(fs_.join(', '), `еднакво описание: ${d.slice(0, 60)}...`);

// sitemap
const smf = path.join(DIST, 'sitemap.xml');
if (!fs.existsSync(smf)) E('sitemap.xml', 'липсва');
else {
  const locs = [...fs.readFileSync(smf, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => !/\.(webp|png|jpg|svg|mp4)$/.test(u));
  for (const u of locs) { const f = fileOfUrl(u); if (!f || !fs.existsSync(f)) E('sitemap.xml', `несъществуващ адрес: ${u}`); }
  const canonSet = new Set();
  for (const f of pages) {
    const h = fs.readFileSync(f, 'utf8');
    const c = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    const noindexAlways = /data-always/.test(h);
    if (c && !noindexAlways) canonSet.add(c);
  }
  for (const c of canonSet) if (!locs.includes(c)) Wn('sitemap.xml', `страницата не е в sitemap: ${c}`);
}

// Данни: всеки публикуван запис трябва да има полетата, от които се правят метаданните.
const R = (f) => JSON.parse(fs.readFileSync(path.resolve(DIST, '..', f), 'utf8'));
const pub = (x) => !x.status || x.status === 'published';
for (const v of R('content/videos.json').filter(pub)) {
  for (const k of ['title', 'description', 'uploadDate', 'duration', 'poster', 'width', 'height']) if (!v[k]) E(`videos.json ${v.id}`, `липсва ${k}`);
  if (!v.file && !v.youtube) E(`videos.json ${v.id}`, 'липсва file или youtube');
  if (!v.transcript?.length) Wn(`videos.json ${v.id}`, 'няма текст от видеото (transcript)');
  if (!v.subtitles && !v.youtube && !v.captionsInPicture) Wn(`videos.json ${v.id}`, 'няма субтитри');
  if (v.format === 'qa' && !R('content/qa.json').some((q) => q.video === v.id)) Wn(`videos.json ${v.id}`, 'видео-отговорът не е свързан с въпрос (qa.json -> video)');
}
for (const q of R('content/qa.json').filter(pub)) {
  if (!q.updated) Wn(`qa.json ${q.id}`, 'няма дата updated');
  if (!q.sources?.length && !q.sourcesHtml) Wn(`qa.json ${q.id}`, 'отговорът няма посочени източници (sources)');
}

console.log(`Страници: ${stats.pages}, общо HTML: ${(stats.bytes / 1048576).toFixed(1)} MB (средно ${(stats.bytes / stats.pages / 1024).toFixed(0)} KB)`);
console.log('JSON-LD типове:', JSON.stringify(stats.ld));
console.log(`\nГрешки: ${errors.length}`); errors.slice(0, 80).forEach((x) => console.log('  ✗ ' + x));
console.log(`\nПредупреждения: ${warns.length}`); warns.slice(0, 120).forEach((x) => console.log('  ! ' + x));
process.exit(errors.length ? 1 : 0);
