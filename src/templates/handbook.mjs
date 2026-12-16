// Наръчник: разделите (narachnik/<раздел>/) и целият наръчник за печат (narachnik/pechat/).
// Изходен текст: content/handbook/NN-<раздел>.html с маркери:
//   [[3]]               -> препратка към източник 3 от списъка на раздела (chapters.json -> sources)
//   {{visual:v-09}}     -> фигура с визуализация v-09 (надпис = заглавието ѝ)
//   {{visual:v-09|Текст}} -> фигура с друг надпис
//   href="/narachnik/riskove/#x" -> вътрешна връзка (от корена на сайта)
import fs from 'node:fs';
import path from 'node:path';
import { localize } from './util.mjs';
import { relatedNav, shareBox, pageTitle } from './families.mjs';

const cite = (idp, n) => `<sup class="cite"><a href="#${idp}iztochnik-${n}" aria-label="Източник ${n}">${n}</a></sup>`;

export function expandBody(ctx, d, c, idp = '') {
  let body = fs.readFileSync(path.join(ctx.root, 'content/handbook', c.file), 'utf8');
  const max = c.sources.length;
  body = body.replace(/\[\[(\d+)\]\]/g, (_, n) => {
    if (+n < 1 || +n > max) throw new Error(`Наръчник ${c.slug}: няма източник [[${n}]] (има ${max})`);
    return cite(idp, n);
  });
  body = body.replace(/\{\{visual:(v-\d\d)(?:\|([^}]*))?\}\}/g, (_, id, cap) => {
    const v = d.by.visual[id];
    if (!v) throw new Error(`Наръчник ${c.slug}: няма визуализация ${id}`);
    return `<figure class="figure"><a href="/resursi/${v.id}/"><img src="/assets/img/visuals/${v.file}.svg" alt="${v.alt}" width="1080" height="1350" loading="lazy"></a><figcaption>${cap || v.name || v.title}. <a href="/resursi/${v.id}/">Отвори визуализацията</a></figcaption></figure>`;
  });
  return body;
}
const sourcesList = (c, idp = '') => `<ol class="sources">${c.sources.map((s, i) => `<li id="${idp}iztochnik-${i + 1}" data-url="${s.url}"><a href="${s.url}" rel="noopener external">${s.title}</a>${s.note}</li>`).join('')}</ol>`;
const author = (site) => ({ '@type': 'Organization', name: site.organization.name, url: 'https://ednoreshenie.bg', email: site.organization.email });

export function chapterPage(ctx, d, c, i) {
  const chapters = d.chapters;
  const page = {
    route: `narachnik/${c.slug}/`, section: 'narachnik', navCurrent: 'narachnik', tabCurrent: null, script: 'handbook', links: 'root',
    meta: {
      title: pageTitle(ctx, c.title), description: c.description, canonical: `/narachnik/${c.slug}/`,
      ogType: 'article', ogTitle: c.title, ogImage: `/og/narachnik-${c.slug}.jpg`, ogImageAlt: `${c.title} - ${ctx.site.name}`, modified: c.updated,
    },
  };
  const body = expandBody(ctx, d, c);
  const toc = [...body.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)].map((m) => `<li><a href="#${m[1]}">${m[2]}</a></li>`).join('') + '<li><a href="#iztochnitsi">Източници</a></li>';
  const nav = chapters.map((x) => `<li><a href="/narachnik/${x.slug}/"${x.slug === c.slug ? ' aria-current="page"' : ''}>${x.title}</a></li>`).join('');
  const prev = chapters[i - 1], next = chapters[i + 1];
  const pg = `<nav class="pager" aria-label="Съседни раздели">${prev ? `<a class="pager__prev" href="/narachnik/${prev.slug}/"><span>Предишен раздел</span><strong>${prev.title}</strong></a>` : '<span></span>'}${next ? `<a class="pager__next" href="/narachnik/${next.slug}/"><span>Следващ раздел</span><strong>${next.title}</strong></a>` : ''}</nav>`;
  const main = `<main id="main" tabindex="-1">
<article class="handbook">
  <div class="wrap handbook__layout">
    <aside class="handbook__nav">
      <nav aria-label="Раздели на наръчника">
        <p class="handbook__nav-title"><a href="/narachnik/">Наръчник</a></p>
        <ol>${nav}</ol>
      </nav>
    </aside>
    <div class="handbook__body">
      <header>
        <p class="scenario__meta">Раздел ${c.n} от ${chapters.length} / около ${c.readMinutes} мин. четене</p>
        <h1>${c.title}</h1>
        ${c.byline || ''}
      </header>
      <nav class="on-page on-page--list" aria-label="В този раздел">
        <h2>В този раздел</h2>
        <ul>${toc}</ul>
      </nav>
      <div class="prose">
        ${body}
<h2 id="iztochnitsi">Източници</h2>
${sourcesList(c)}
      </div>
      ${c.afterBody || ''}
      <div class="handbook__tools">
        <button type="button" class="btn btn--ghost" data-print>Отпечатай раздела</button>
        <a class="btn btn--ghost" href="/narachnik/pechat/">Целият наръчник за печат и PDF</a>
      </div>
      ${shareBox(ctx, page, c.title)}
      ${relatedNav(ctx, d, page, c.related, { label: 'Свързани ситуации и въпроси', h: 'h3' })}
      ${pg}
    </div>
  </div>
</article>

</main>
`;
  page.main = localize(ctx, page, main);
  page.ld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: c.title, description: c.description, mainEntityOfPage: `${ctx.cfg.siteUrl}/narachnik/${c.slug}/`, image: `${ctx.cfg.siteUrl}/og/narachnik-${c.slug}.jpg`, inLanguage: 'bg', articleSection: 'Наръчник', dateModified: c.updated, isAccessibleForFree: true, author: author(ctx.site), publisher: author(ctx.site) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Начало', ''], ['Наръчник', 'narachnik/'], [c.title, `narachnik/${c.slug}/`]].map(([name, r], k) => ({ '@type': 'ListItem', position: k + 1, name, item: `${ctx.cfg.siteUrl}/${r}` })) },
  ];
  return page;
}

// Целият наръчник на една страница: заглавията се свалят с едно ниво, а id-тата получават префикс на раздела.
export function printBody(ctx, d, c) {
  const p = `${c.slug}-`;
  let b = expandBody(ctx, d, c, p);
  b = b.replace(/<(\/?)h3\b/g, '<$1h4').replace(/<(\/?)h2\b/g, '<$1h3');
  b = b.replace(/ id="(?!iztochnik)([^"]+)"/g, ` id="${p}$1"`).replace(/href="#(?!iztochnik|[a-z-]+-iztochnik)([^"]+)"/g, `href="#${p}$1"`);
  return `<section class="print-section" id="${c.slug}"><p class="scenario__meta">Раздел ${c.n} от ${d.chapters.length}</p><h2>${c.title}</h2><div class="prose">${b}\n<h3 id="${p}iztochnitsi">Източници</h3>\n${sourcesList(c, p)}</div></section>`;
}
export function handbookPrint(ctx, d, page) {
  const toc = d.chapters.map((c) => `<li><a href="#${c.slug}">${c.title}</a></li>`).join('');
  const main = `<main id="main" tabindex="-1">
<article class="handbook handbook--print">
  <div class="wrap wrap--narrow">
    <header class="print-cover">
      <p class="scenario__meta"><a href="/narachnik/">Наръчник</a> / Цялото съдържание</p>
      <h1>${page.h1}</h1>
      <p class="page-head__lead">${page.lead}</p>
      ${page.coverExtra || ''}
      <div class="handbook__tools"><button type="button" class="btn btn--ink" data-print>Отпечатай или запази като PDF</button> <a class="btn btn--ghost" href="/narachnik/edno-reshenie-narachnik.pdf" download>Изтегли PDF</a></div>
    </header>
    <nav class="on-page on-page--list" aria-label="Съдържание"><h2>Съдържание</h2><ol>${toc}</ol></nav>
    ${d.chapters.map((c) => printBody(ctx, d, c)).join('\n')}
    <p class="print-colophon">${page.colophon}</p>
  </div>
</article>
</main>
`;
  page.main = localize(ctx, page, main);
}
