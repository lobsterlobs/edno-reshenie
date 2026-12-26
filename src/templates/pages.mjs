// Събира всички страници на сайта:
//  1) страници със собствен HTML (content/pages/*.json + .html): начало, контакти, наръчник и др.;
//  2) страници, генерирани от данни (ситуации, видео, въпроси, ресурси) - виж families.mjs;
//  3) самостоятелни интерактивни ситуации (content/standalone/), копират се както са.
import fs from 'node:fs';
import path from 'node:path';
import * as F from './families.mjs';
import * as H from './handbook.mjs';
import * as R from './registry.mjs';
import { buildSearchIndex } from './search.mjs';
import { localize } from './util.mjs';
import { pickStatsText } from './stats.mjs';

export function collectPages(ctx) {
  const d = F.makeData(ctx);
  ctx.data = d;
  ctx.readFile = (rel) => fs.readFileSync(path.join(ctx.root, 'public', rel));
  const pages = [];
  const extraFiles = [];
  const dir = path.join(ctx.root, 'content/pages');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (rec.productionOnly && ctx.mode !== 'production') continue;
    if (rec.generator) (F[rec.generator] || H[rec.generator] || R[rec.generator])(ctx, d, rec);
    else rec.main = fs.readFileSync(path.join(ctx.root, 'content', rec.mainFile), 'utf8');
    // Текст според това дали статистиката е включена: <!-- stats:on --> ... / <!-- stats:off --> ... (виж stats.mjs).
    rec.main = pickStatsText(ctx, rec.main);
    if (rec.links === 'root' || rec.links === 'absolute') rec.main = localize(ctx, rec, rec.main);
    rec.slugFile = f;
    rec.searchable = rec.searchable ?? !['', 'narachnik/pechat/', 'situacii/s01-veyp-na-praznik/'].includes(rec.route);
    pages.push(rec);
  }
  d.chapters.forEach((c, i) => pages.push(H.chapterPage(ctx, d, c, i)));
  d.videos.forEach((v, i) => pages.push(F.videoPage(ctx, d, v, i)));
  d.qa.forEach((q, i) => pages.push(F.qaPage(ctx, d, q, i)));
  d.visuals.forEach((v, i) => pages.push(F.visualPage(ctx, d, v, i)));

  const sdir = path.join(ctx.root, 'content/standalone');
  const walk = (dd, rel) => {
    for (const e of fs.readdirSync(dd, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(dd, e.name), rel + e.name + '/');
      else if (e.name === 'index.html') pages.push({ route: rel, raw: fs.readFileSync(path.join(dd, e.name), 'utf8') });
    }
  };
  walk(sdir, '');
  extraFiles.push(['search-index.json', buildSearchIndex(ctx, d, pages)]);
  return { pages, extraFiles };
}
