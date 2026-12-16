// search-index.json: плосък списък на съдържанието (заглавие, кратък текст, адрес).
// Ползва се от бъдеща търсачка в сайта и от външни проверки. Генерира се изцяло от данните.
import fs from 'node:fs';
import path from 'node:path';
import { stripTags } from './families.mjs';

// Текстът на раздел от наръчника: целият изходен текст без маркерите за източници и фигури.
const bodyText = (src) => src.replace(/\[\[\d+\]\]/g, '').replace(/\{\{visual:[^}]*\}\}/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export function buildSearchIndex(ctx, d, pages) {
  const out = [];
  // 1) Отделни страници (без началната, печатната версия и генерираните страници на записи).
  // Подредба по името на последната част от адреса (както в оригиналния генератор).
  const key = (p) => (p.route.split('/').filter(Boolean).pop() || 'index') + '.json';
  const recs = pages.filter((p) => p.searchable).sort((a, b) => (key(a) < key(b) ? -1 : 1));
  for (const p of recs) out.push({ t: 'Страница', title: p.meta.ogTitle, text: p.meta.description, url: p.route });
  const th = (ids) => ids.map((t) => d.theme[t]).join(', ');
  for (const s of d.scenarios) out.push({ t: 'Ситуация', title: s.title, text: `${s.summary} ${th(s.themes)}`, url: `situacii/${s.slug}/` });
  for (const c of d.chapters) {
    const body = fs.readFileSync(path.join(ctx.root, 'content/handbook', c.file), 'utf8');
    out.push({ t: 'Наръчник', title: c.title, text: bodyText(body), url: `narachnik/${c.slug}/` });
  }
  for (const v of d.videos) out.push({ t: d.format[v.format].label, title: v.title, text: v.description, url: `video/${v.id}/` });
  for (const q of d.qa) out.push({ t: 'Въпрос', title: q.question, text: stripTags(q.answer), url: `vaprosi-i-otgovori/#q-${q.id}` });
  for (const v of d.visuals) out.push({ t: 'Визуализация', title: v.title, text: [stripTags(v.text), v.alt].join(' '), url: `resursi/${v.id}/` });
  return JSON.stringify(out);
}
