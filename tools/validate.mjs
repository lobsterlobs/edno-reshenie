#!/usr/bin/env node
// Проверка на данните и на сглобения сайт. Не променя нищо, само докладва.
//   node tools/validate.mjs                 проверява content/ + public/ и сглобения сайт в dist/ (ако го има)
//   node tools/validate.mjs --site=dist-preview
// Изход: ГРЕШКИ (спират публикуване) и ПРЕДУПРЕЖДЕНИЯ (за преглед от човек). Код 1 при грешки.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const errors = [], warns = [];
const E = (m) => errors.push(m), W = (m) => warns.push(m);
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const tax = J('content/taxonomy.json');
const themes = new Set(tax.themes.map((t) => t.id));
const topics = new Set(tax.qaTopics.map((t) => t.id));
const formats = new Set(tax.videoFormats.map((t) => t.id));
const STATUS = new Set(['draft', 'review', 'published']);
const scen = J('content/scenarios.json'), videos = J('content/videos.json'), qa = J('content/qa.json'), vis = J('content/visuals.json');
const chapters = J('content/handbook/chapters.json').chapters;
const ids = { scenario: new Set(scen.map((x) => x.slug)), video: new Set(videos.map((x) => x.id)), qa: new Set(qa.map((x) => x.id)), visual: new Set(vis.map((x) => x.id)), handbook: new Set(chapters.map((x) => x.slug)), friend: new Set(['pomogni-na-priyatel']), help: new Set(['resursi-za-pomosht']), page: new Set(['pomogni-na-priyatel', 'resursi-za-pomosht']) };

function uniq(list, key, name) { const s = new Set(); for (const x of list) { if (s.has(x[key])) E(`${name}: повторен id ${x[key]}`); s.add(x[key]); } }
function checkThemes(where, arr) { for (const t of arr || []) if (!themes.has(t)) E(`${where}: непозната тема "${t}"`); }
function checkRelated(where, arr) { for (const r of arr || []) if (!ids[r.type] || !ids[r.type].has(r.ref)) E(`${where}: свързан материал ${r.type}:${r.ref} не съществува`); }
function need(where, obj, fields) { for (const f of fields) if (obj[f] === undefined || obj[f] === null || obj[f] === '') E(`${where}: липсва поле "${f}"`); }

uniq(scen, 'slug', 'ситуации'); uniq(videos, 'id', 'видеа'); uniq(qa, 'id', 'въпроси'); uniq(vis, 'id', 'визуализации');
for (const s of scen) { checkThemes(`ситуация ${s.id}`, s.themes); checkRelated(`ситуация ${s.id}`, s.related); if (!exists(`public/img/scenarios/${s.id}-preview.webp`)) E(`ситуация ${s.id}: липсва снимка за картата`); }

for (const v of videos) {
  const w = `видео ${v.id}`;
  need(w, v, ['n', 'format', 'title', 'description', 'width', 'height', 'poster', 'uploadDate', 'duration']);
  if (!formats.has(v.format)) E(`${w}: непознат формат "${v.format}"`);
  if (v.status && !STATUS.has(v.status)) E(`${w}: непознат статус "${v.status}"`);
  checkThemes(w, v.themes); checkRelated(w, v.related);
  if (v.file && !exists('public/' + v.file)) E(`${w}: липсва файл ${v.file}`);
  if (v.subtitles && !exists('public/' + v.subtitles)) E(`${w}: липсват субтитри ${v.subtitles}`);
  if (!v.file === !v.youtube) E(`${w}: трябва да има точно едно от двете - "file" (файл в сайта) или "youtube" (11-знаков код)`);
  if (v.youtube && !/^[A-Za-z0-9_-]{11}$/.test(v.youtube)) E(`${w}: невалиден код на YouTube "${v.youtube}"`);
  if (v.youtube && (v.status || 'published') === 'published' && /без YouTube/.test(fs.readFileSync(path.join(ROOT, 'content/pages/pravna-informatsiya.html'), 'utf8'))) E(`${w}: преди публикуване „Правна информация“ трябва да се обнови (сега пише, че видеата са без YouTube)`);
  if (!v.subtitles && !v.youtube && !v.captionsInPicture) W(`${w}: няма субтитри`);
  for (const sfx of ['.webp', '-2x.webp']) if (v.poster && !exists(`public/${v.poster}${sfx}`)) E(`${w}: липсва постер ${v.poster}${sfx}`);
  if (v.file && exists('public/' + v.file)) {
    const mb = fs.statSync(path.join(ROOT, 'public', v.file)).size / 1048576;
    if (mb > 95) E(`${w}: файлът е ${mb.toFixed(0)} MB - GitHub не приема файлове над 100 MB`);
    else if (mb > 45) W(`${w}: файлът е ${mb.toFixed(0)} MB - над 50 MB GitHub предупреждава; помисли за външен хостинг`);
  }
  if (v.format === 'qa') { if (v.qa && !ids.qa.has(v.qa)) E(`${w}: видео-отговорът трябва да сочи съществуващ въпрос (поле "qa")`); if (!v.expert || !v.expert.name) W(`${w}: няма посочен експерт`); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v.uploadDate || '') === false) E(`${w}: uploadDate трябва да е ГГГГ-ММ-ДД`);
  if (!/^PT(\d+H)?(\d+M)?(\d+S)?$/.test(v.duration || '')) E(`${w}: duration трябва да е във вид PT1M30S`);
}
// Двупосочна връзка въпрос <-> видео
for (const q of qa) {
  const w = `въпрос ${q.id}`;
  need(w, q, ['topic', 'question', 'answer']);
  if (!topics.has(q.topic)) E(`${w}: непозната тема на въпроса "${q.topic}"`);
  if (q.status && !STATUS.has(q.status)) E(`${w}: непознат статус "${q.status}"`);
  checkThemes(w, q.themes); checkRelated(w, q.related);
  if (q.video) {
    const v = videos.find((x) => x.id === q.video);
    if (!v) E(`${w}: видео ${q.video} не съществува`);
    else { if (v.qa !== q.id) E(`${w}: видео ${q.video} сочи друг въпрос (${v.qa})`); if ((q.status || 'published') === 'published' && (v.status || 'published') !== 'published') W(`${w}: видеото ${q.video} още не е публикувано - няма да се покаже`); }
  }
}
for (const v of vis) {
  const w = `визуализация ${v.id}`;
  need(w, v, ['file', 'title', 'alt', 'text']);
  checkThemes(w, v.themes); checkRelated(w, v.related);
  if (!exists(`public/img/visuals/${v.file}.svg`)) E(`${w}: липсва SVG`);
  if (!exists(`public/img/visuals/png/${v.file}.png`)) E(`${w}: липсва PNG`);
  else if (exists(`public/img/visuals/${v.file}.svg`) && fs.statSync(path.join(ROOT, `public/img/visuals/${v.file}.svg`)).size > 300 * 1024) W(`${w}: SVG е над 300 KB`);
}
for (const c of chapters) {
  const w = `наръчник ${c.slug}`;
  const body = fs.readFileSync(path.join(ROOT, 'content/handbook', c.file), 'utf8');
  for (const m of body.matchAll(/\[\[(\d+)\]\]/g)) if (+m[1] < 1 || +m[1] > c.sources.length) E(`${w}: [[${m[1]}]] няма такъв източник`);
  for (const m of body.matchAll(/\{\{visual:(v-\d\d)/g)) if (!ids.visual.has(m[1])) E(`${w}: няма визуализация ${m[1]}`);
  const used = new Set([...body.matchAll(/\[\[(\d+)\]\]/g)].map((m) => +m[1]));
  c.sources.forEach((s, i) => { if (!used.has(i + 1)) W(`${w}: източник ${i + 1} не е цитиран в текста`); if (!/^https:\/\//.test(s.url)) W(`${w}: източник ${i + 1} не е https`); });
  checkRelated(w, c.related);
  const words = body.replace(/\{\{[^}]*\}\}|\[\[\d+\]\]/g, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  const est = Math.round(words / 180);
  if (Math.abs(est - c.readMinutes) > 1) W(`${w}: "около ${c.readMinutes} мин." а по брой думи излиза около ${est} мин.`);
}

// ---------- сглобеният сайт ----------
const BASE = String(args.site || '').includes('preview') ? '' : new URL(J('site.config.json').siteUrl).pathname.replace(/\/$/, '');
const siteDir = path.resolve(ROOT, args.site || 'dist');
// Фрази, които не трябва да се виждат публично (служебни бележки).
const SERVICE = [/Работна версия/i, /Работен вариант/i, /работен текст/i, /Проверено на/i, /проверени на/i, /предстои експертна проверка/i, /Прототип/, /предстои да бъдат създадени/i];
if (fs.existsSync(siteDir)) {
  const files = [];
  const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name), rel + e.name + '/'); else files.push(rel + e.name); } };
  walk(siteDir, '');
  const set = new Set(files);
  let links = 0, broken = 0;
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(siteDir, f), 'utf8');
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    const visible = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
    for (const rx of SERVICE) { const m = visible.match(rx); if (m) W(`${f}: служебен текст се вижда публично: „${m[0]}“`); }
    for (const m of html.matchAll(/ (?:href|src|data-video-file|data-lightbox|data-lightbox-file)="([^"]+)"/g)) {
      let u = m[1];
      if (/^(https?:|mailto:|tel:|data:|\$\{)/.test(u)) continue;
      links++;
      const hash = u.split('#')[1], p = u.split('#')[0].split('?')[0];   // ?настройка сочи към същата страница
      if (p === '') { if (hash && !ids.has(decodeURIComponent(hash))) { W(`${f}: котва #${hash} не съществува`); } continue; }
      let t = u.startsWith('/') ? (p + '/').startsWith(BASE + '/') ? p.slice(BASE.length + 1) : '!извън-сайта' + p : path.posix.normalize(path.posix.join(path.posix.dirname(f), p));
      t = t.replace(/^\.\/?/, '');
      if (p.endsWith('/') && t && !t.endsWith('/')) t += '/';
      if (t === '' || t.endsWith('/')) t += 'index.html';
      if (!set.has(t)) { broken++; E(`${f}: счупена връзка ${u}`); }
    }
  }
  for (const f of files) {
    const mb = fs.statSync(path.join(siteDir, f)).size / 1048576;
    if (mb > 50) W(`${f}: ${mb.toFixed(0)} MB (над препоръката на GitHub)`);
  }
  for (const f of files.filter((x) => x.endsWith('.svg'))) {
    const t = fs.readFileSync(path.join(siteDir, f), 'utf8');
    for (const rx of SERVICE) { const m = t.match(rx); if (m) W(`${f}: служебен текст във визуализацията: „${m[0]}“`); }
  }
  console.log(`Сайт ${path.relative(ROOT, siteDir)}/: ${files.length} файла, ${links} вътрешни връзки, ${broken} счупени.`);
} else {
  console.log(`(Няма сглобен сайт в ${path.relative(ROOT, siteDir)}/ - проверени са само данните.)`);
}

const uniqW = [...new Set(warns)];
console.log(`\nГРЕШКИ: ${errors.length}`); errors.forEach((e) => console.log('  - ' + e));
console.log(`ПРЕДУПРЕЖДЕНИЯ: ${uniqW.length}`); uniqW.forEach((e) => console.log('  - ' + e));
process.exit(errors.length ? 1 : 0);
