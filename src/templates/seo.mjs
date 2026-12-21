// SEO / AEO / GEO слой. Работи само в production (preview остава като одобрения частен линк).
// Нищо от тук не променя видимото съдържание: само <head>, JSON-LD, sitemap.xml, robots.txt, llms.txt.
// Всичко се генерира от данните, затова нов въпрос, видео или визуализация получава всичко автоматично.
import fs from 'node:fs';
import path from 'node:path';
import { stripTags, truncate } from './families.mjs';

const CTX = 'https://schema.org';
export const ids = (cfg) => ({
  org: `${cfg.siteUrl}/#organization`, site: `${cfg.siteUrl}/#website`, project: `${cfg.siteUrl}/#project`,
  funder: `${cfg.siteUrl}/#funder`, programme: `${cfg.siteUrl}/#programme`,
});
const clean = (o) => {
  if (Array.isArray(o)) { const a = o.map(clean).filter((x) => x !== undefined); return a.length ? a : undefined; }
  if (o && typeof o === 'object') {
    const r = {};
    for (const [k, v] of Object.entries(o)) { const c = clean(v); if (c !== undefined && c !== '') r[k] = c; }
    return Object.keys(r).length ? r : undefined;
  }
  return o === null ? undefined : o;
};
export function seoData(ctx) {
  if (!ctx.seo) ctx.seo = JSON.parse(fs.readFileSync(path.join(ctx.root, 'content/seo.json'), 'utf8'));
  return ctx.seo;
}
export const audience = (ctx) => {
  const a = seoData(ctx).audience;
  return { '@type': 'PeopleAudience', audienceType: a.label, suggestedMinAge: a.min, suggestedMaxAge: a.max };
};
const orgRef = (ctx) => ({ '@type': 'Organization', '@id': ids(ctx.cfg).org, name: ctx.site.organization.name });
const siteRef = (ctx) => ({ '@type': 'WebSite', '@id': ids(ctx.cfg).site, name: ctx.site.name, url: ctx.cfg.siteUrl + '/' });

// Самоличност: фондацията, проектът, финансирането. Извежда се на началната страница и „За проекта“.
export function identityGraph(ctx) {
  const S = seoData(ctx), I = ids(ctx.cfg), site = ctx.site;
  const social = Object.entries(S.social).filter(([k, v]) => !k.startsWith('_') && v).map(([, v]) => v);
  return clean([
    {
      '@type': 'Organization', '@id': I.org, name: site.organization.name, legalName: S.organization.legalName,
      url: S.organization.url || undefined, email: site.organization.email, taxID: S.organization.taxID,
      address: S.organization.address, sameAs: S.organization.sameAs,
    },
    { '@type': 'GovernmentOrganization', '@id': I.funder, name: S.funding.funder, url: S.funding.funderUrl },
    {
      '@type': 'Grant', '@id': I.programme, name: S.funding.programme, description: S.funding.thematicArea,
      identifier: S.funding.contractNumber, funder: { '@id': I.funder }, fundedItem: { '@id': I.project },
    },
    {
      '@type': 'Project', '@id': I.project, name: S.project.name, alternateName: S.project.alternateName,
      description: S.project.description, url: ctx.cfg.siteUrl + '/', parentOrganization: { '@id': I.org },
      funder: { '@id': I.funder }, funding: { '@id': I.programme }, foundingDate: S.project.startDate,
      dissolutionDate: undefined, keywords: S.project.keywords.join(', '), sameAs: social, areaServed: { '@type': 'Country', name: 'България' },
    },
    {
      '@type': 'WebSite', '@id': I.site, name: site.name, alternateName: S.project.alternateName, url: ctx.cfg.siteUrl + '/',
      description: S.project.description, inLanguage: 'bg', publisher: { '@id': I.org }, about: { '@id': I.project },
      audience: audience(ctx), isAccessibleForFree: true,
    },
  ]);
}

// Външните връзки в съдържанието на страницата = източници (citation).
export function citationsFromHtml(html) {
  const out = new Map();
  for (const m of html.matchAll(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = m[1];
    if (/ednoreshenie\.bg|schema\.org|w3\.org|mailto:/.test(url)) continue;
    const name = stripTags(m[2]).replace(/\s+/g, ' ').trim();
    if (!out.has(url)) out.set(url, { '@type': 'CreativeWork', url, name: name && name.length > 3 && !/^https?:/.test(name) ? name : undefined });
  }
  return clean([...out.values()]) || [];
}
const themesAbout = (ctx, ids_) => (ids_ || []).map((t) => ({ '@type': 'Thing', name: ctx.data.theme[t] })).filter((x) => x.name);

// Замества копията на организацията с препратка към един възел (@id), добавя аудитория и сайт.
function linkOrg(ctx, node) {
  const org = ctx.site.organization.name;
  const walk = (o) => {
    if (Array.isArray(o)) return o.map(walk);
    if (o && typeof o === 'object') {
      if (o['@type'] === 'Organization' && o.name === org && !o['@id']) return orgRef(ctx);
      return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)]));
    }
    return o;
  };
  return walk(node);
}

// Основният метод: допълва JSON-LD на страницата според вида ѝ.
export function enrichLd(ctx, page) {
  const d = ctx.data, U = ctx.cfg.siteUrl, I = ids(ctx.cfg);
  let ld = (page.ld || []).map((x) => linkOrg(ctx, x));
  const r = page.route;
  const seg = r.split('/').filter(Boolean);
  const add = (n) => ld.push({ '@context': CTX, ...clean(n) });
  if (r === '' || r === 'za-proekta/') {
    ld = ld.filter((x) => !['WebSite', 'Organization'].includes(x['@type']));
    ld.unshift({ '@context': CTX, '@graph': identityGraph(ctx) });
  }
  if (seg[0] === 'narachnik' && seg.length === 2 && d.by.handbook[seg[1]]) {
    const c = d.by.handbook[seg[1]];
    ld = ld.map((x) => (x['@type'] === 'Article' ? clean({
      ...x, '@type': ['Article', 'LearningResource'], audience: audience(ctx), isPartOf: { '@type': 'Book', name: 'Наръчник ЕДНО РЕШЕНИЕ', url: `${U}/narachnik/` },
      citation: (c.sources || []).map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url })), learningResourceType: 'наръчник',
      educationalUse: 'превенция', about: { '@id': I.project },
    }) : x));
  }
  if (seg[0] === 'video' && seg.length === 2 && d.by.video[seg[1]]) {
    const v = d.by.video[seg[1]];
    const q = d.qa.find((x) => x.video === v.id);
    ld = ld.map((x) => (x['@type'] === 'VideoObject' ? clean({
      ...x, '@id': `${U}/video/${v.id}/#video`, url: `${U}/video/${v.id}/`, transcript: (v.transcript || []).join('\n'),
      caption: v.subtitles ? { '@type': 'MediaObject', contentUrl: `${U}/${v.subtitles}`, encodingFormat: 'text/vtt', inLanguage: 'bg' } : undefined,
      width: v.width, height: v.height, audience: audience(ctx), about: themesAbout(ctx, v.themes),
      isPartOf: { '@type': 'CreativeWorkSeries', name: d.format[v.format].label, url: `${U}/video/` },
      author: v.expert ? { '@type': 'Person', name: v.expert.name, jobTitle: v.expert.role } : undefined,
      subjectOf: q ? { '@type': 'QAPage', url: `${U}/vaprosi-i-otgovori/${q.id}/` } : undefined,
      citation: v.sources ? v.sources.map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url })) : undefined,
    }) : x));
  }
  if (seg[0] === 'vaprosi-i-otgovori' && seg.length === 2 && d.by.qa[seg[1]]) {
    const q = d.by.qa[seg[1]];
    const v = q.video && d.by.video[q.video];
    const url = `${U}/vaprosi-i-otgovori/${q.id}/`;
    const cites = [...(q.sources || []).map((s) => ({ '@type': 'CreativeWork', name: s.title, url: s.url })), ...citationsFromHtml(q.sourcesHtml || '')];
    add({
      '@type': 'QAPage', '@id': `${url}#page`, url, name: q.question, inLanguage: 'bg', isPartOf: siteRef(ctx), audience: audience(ctx),
      dateModified: q.updated, about: themesAbout(ctx, q.themes),
      mainEntity: {
        '@type': 'Question', name: q.question, text: q.question, answerCount: 1, dateModified: q.updated, inLanguage: 'bg',
        acceptedAnswer: {
          '@type': 'Answer', text: stripTags(q.answer), url, author: v?.expert ? { '@type': 'Person', name: v.expert.name, jobTitle: v.expert.role } : orgRef(ctx),
          dateModified: q.updated, citation: cites,
          video: v ? { '@type': 'VideoObject', '@id': `${U}/video/${v.id}/#video`, name: v.title, url: `${U}/video/${v.id}/` } : undefined,
        },
      },
      publisher: orgRef(ctx),
    });
    if (v) {
      // Видео-отговорът е вграден и на страницата на въпроса: пълното описание за търсачките.
      add({
        '@type': 'VideoObject', '@id': `${U}/video/${v.id}/#video`, name: v.title, description: v.description,
        thumbnailUrl: `${U}/${ctx.cfg.assetDir}/${v.poster}-2x.webp`, uploadDate: v.uploadDate, duration: v.duration,
        contentUrl: `${U}/${v.file}`, url: `${U}/video/${v.id}/`, inLanguage: 'bg', transcript: (v.transcript || []).join('\n'), publisher: orgRef(ctx),
      });
    }
  }
  if (seg[0] === 'vaprosi-i-otgovori' && seg.length === 1) {
    ld = ld.map((x) => (x['@type'] === 'FAQPage' ? { ...x, '@id': `${U}/vaprosi-i-otgovori/#faq`, audience: audience(ctx), isPartOf: siteRef(ctx) } : x));
  }
  if (seg[0] === 'resursi' && seg.length === 2 && d.by.visual[seg[1]]) {
    const v = d.by.visual[seg[1]];
    const base = (v.source || '').match(/href="([^"]+)"/);
    ld = ld.map((x) => (x['@type'] === 'ImageObject' ? clean({
      ...x, audience: audience(ctx), about: themesAbout(ctx, v.themes), creditText: ctx.site.organization.name,
      thumbnailUrl: `${U}/${ctx.cfg.assetDir}/img/visuals/png/${v.file}.png`,
      isBasedOn: base ? `${U}/${base[1].replace(/^\//, '')}` : undefined,
      encodingFormat: 'image/svg+xml',
    }) : x));
  }
  if (seg[0] === 'situacii' && seg.length === 2) {
    const s = d.by.scenario[seg[1]];
    if (s) add({
      '@type': 'LearningResource', '@id': `${U}/situacii/${s.slug}/#resource`, name: s.title, description: s.summary, url: `${U}/situacii/${s.slug}/`,
      inLanguage: 'bg', learningResourceType: 'интерактивна ситуация', interactivityType: 'active', isAccessibleForFree: true,
      audience: audience(ctx), about: themesAbout(ctx, s.themes), educationalUse: 'превенция', publisher: orgRef(ctx),
      citation: citationsFromHtml(page.main || page.raw || ''),
      image: `${U}/${ctx.cfg.assetDir}/img/scenarios/${s.id}-preview.webp`,
    });
  }
  return ld;
}

// Метаданни за самостоятелните (raw) страници на ситуациите s02-s10: вмъкват се в <head>, без да се пипа тялото.
export function standaloneHead(ctx, page) {
  const s = ctx.data.by.scenario[page.route.split('/')[1]];
  if (!s) return null;
  const U = ctx.cfg.siteUrl;
  const url = `${U}/situacii/${s.slug}/`;
  const desc = truncate(s.summary);
  const og = `${U}/og/situacii-${s.slug}.jpg`;
  return {
    canonical: `/situacii/${s.slug}/`,
    tags: [
      `<meta name="description" content="${desc.replace(/"/g, '&quot;')}">`,
      `<link rel="canonical" href="${url}">`,
      '<meta property="og:type" content="website">',
      `<meta property="og:site_name" content="${ctx.site.name}">`,
      '<meta property="og:locale" content="bg_BG">',
      `<meta property="og:title" content="${s.title.replace(/"/g, '&quot;')}">`,
      `<meta property="og:description" content="${desc.replace(/"/g, '&quot;')}">`,
      `<meta property="og:url" content="${url}">`,
      `<meta property="og:image" content="${og}">`,
      '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
      `<meta property="og:image:alt" content="${s.title.replace(/"/g, '&quot;')} - ${ctx.site.name}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="twitter:image" content="${og}">`,
    ],
    ld: [
      { '@context': CTX, '@type': 'BreadcrumbList', itemListElement: [['Начало', ''], ['Ситуации', 'situacii/'], [s.title, `situacii/${s.slug}/`]].map(([name, rr], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${U}/${rr}` })) },
    ],
  };
}

// sitemap.xml с дати на промяна, видео и изображения (Google video/image sitemap разширения).
export function sitemap(ctx, pages) {
  const d = ctx.data, U = ctx.cfg.siteUrl, A = ctx.cfg.assetDir;
  const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rows = [];
  for (const p of pages) {
    if (p.robotsAlways || p.outFile) continue;
    const seg = p.route.split('/').filter(Boolean);
    let lastmod = p.meta?.modified, extra = '';
    if (seg[0] === 'video' && d.by.video[seg[1]]) {
      const v = d.by.video[seg[1]];
      lastmod = v.updated || v.uploadDate;
      extra = `\n    <video:video>\n      <video:thumbnail_loc>${U}/${A}/${v.poster}-2x.webp</video:thumbnail_loc>\n      <video:title>${x(v.title)}</video:title>\n      <video:description>${x(truncate(v.description, 2000))}</video:description>\n      <video:content_loc>${U}/${v.file}</video:content_loc>${v.duration ? `\n      <video:duration>${isoSeconds(v.duration)}</video:duration>` : ''}${v.uploadDate ? `\n      <video:publication_date>${v.uploadDate}</video:publication_date>` : ''}\n      <video:family_friendly>yes</video:family_friendly>\n    </video:video>`;
    }
    if (seg[0] === 'vaprosi-i-otgovori' && d.by.qa[seg[1]]) lastmod = d.by.qa[seg[1]].updated;
    if (seg[0] === 'resursi' && d.by.visual[seg[1]]) {
      const v = d.by.visual[seg[1]];
      extra = `\n    <image:image><image:loc>${U}/${A}/img/visuals/png/${v.file}.png</image:loc></image:image>`;
    }
    rows.push(`  <url>\n    <loc>${U}/${p.route}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}${extra}\n  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.join('\n')}\n</urlset>\n`;
}
function isoSeconds(dur) {
  const m = dur.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0;
}

// robots.txt: работната версия е изцяло забранена; при индексиране - всички, вкл. AI търсачките.
export function robots(ctx) {
  const cfg = ctx.cfg;
  if (!cfg.indexing) return `# Работна версия: сайтът още не е публикуван официално (site.config.json -> indexing: false).\nUser-agent: *\nDisallow: /\n`;
  const ai = cfg.seo?.aiCrawlers ?? 'allow';
  const bots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bingbot'];
  const rule = ai === 'allow' ? 'Allow: /' : 'Disallow: /';
  return `# ${ctx.site.name} - ${cfg.siteUrl}\n# Съдържанието е публично и свободно за цитиране с посочване на източника.\n\nUser-agent: *\nAllow: /\nDisallow: /search-index.json\n\n# Търсачки и AI системи (изрично, за яснота)\n${bots.map((b) => `User-agent: ${b}`).join("\n")}\n${rule}${ai === "allow" ? "\nDisallow: /search-index.json" : ""}\n\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`;
}

// llms.txt (предложен стандарт, llmstxt.org) + llms-full.txt с пълния текст.
export function llms(ctx, pages) {
  const d = ctx.data, U = ctx.cfg.siteUrl, S = seoData(ctx);
  const L = (t, r, note) => `- [${t}](${U}/${r})${note ? `: ${note}` : ''}`;
  const one = (s) => truncate(stripTags(s).replace(/\s+/g, ' '), 160);
  const out = [
    `# ${ctx.site.name}`, '',
    `> ${S.project.description} Сайтът е на български език, публичен и безплатен.`, '',
    `Проект на ${ctx.site.organization.name} (${ctx.site.organization.email}). ${S.funding.programme}, ${S.funding.funder}. ${S.funding.thematicArea}.`,
    'Съдържанието минава експертна проверка преди публикуване. Наръчникът и интерактивните ситуации посочват официалните източници (СЗО, EUDA, НЦОЗА, ESPAD, Български Червен кръст и др.).',
    'При цитиране посочвайте страницата като източник. Съдържанието е информационно и не заменя консултация със специалист; при спешност - 112.', '',
    '## Въпроси и отговори', ...d.qa.map((q) => L(q.question, `vaprosi-i-otgovori/${q.id}/`, one(q.answer))), '',
    '## Видео', ...d.videos.map((v) => L(v.title, `video/${v.id}/`, one(v.description))), '',
    '## Наръчник', L('Наръчник (съдържание)', 'narachnik/'), ...d.chapters.map((c) => L(c.title, `narachnik/${c.slug}/`, c.description)), '',
    '## Интерактивни ситуации', ...d.scenarios.map((s) => L(s.title, `situacii/${s.slug}/`, one(s.summary))), '',
    '## Помощ', L('Помогни на приятел', 'pomogni-na-priyatel/'), L('Ресурси за помощ', 'pomogni-na-priyatel/resursi-za-pomosht/'), '',
    '## Optional', ...d.visuals.map((v) => L(v.title, `resursi/${v.id}/`)), L('За проекта и финансирането', 'za-proekta/'), L('Правна информация', 'pravna-informatsiya/'),
    L('Пълен текст на съдържанието (за AI системи)', 'llms-full.txt'), '',
  ];
  // Пълен текст
  const hb = (c) => fs.readFileSync(path.join(ctx.root, 'content/handbook', c.file), 'utf8')
    .replace(/\[\[\d+\]\]/g, '').replace(/\{\{visual:[^}]*\}\}/g, '')
    .replace(/<h2[^>]*>/g, '\n\n### ').replace(/<h3[^>]*>/g, '\n\n#### ').replace(/<\/h[23]>/g, '\n')
    .replace(/<li[^>]*>/g, '\n- ').replace(/<\/p>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const full = [
    `# ${ctx.site.name} - пълен текст`, '', `Източник: ${U}/ . ${ctx.site.organization.name}. ${S.funding.programme}, ${S.funding.funder}.`,
    'Текстът се генерира автоматично от съдържанието на сайта при всяко публикуване.', '',
    '## Въпроси и отговори', '',
    ...d.qa.flatMap((q) => [`### ${q.question}`, `Адрес: ${U}/vaprosi-i-otgovori/${q.id}/` + (q.updated ? ` (обновено ${q.updated})` : ''), '', stripTags(q.answer.replace(/<\/p><p>/g, '\n\n')), ...(q.sources || []).map((s) => `Източник: ${s.title} - ${s.url}`), '']),
    '## Наръчник', '',
    ...d.chapters.flatMap((c) => [`### ${c.title}`, `Адрес: ${U}/narachnik/${c.slug}/` + (c.updated ? ` (обновено ${c.updated})` : ''), '', hb(c), '', 'Източници:', ...(c.sources || []).map((s, i) => `${i + 1}. ${s.title}${s.note || ''} ${s.url}`), '']),
    '## Видео', '',
    ...d.videos.flatMap((v) => [`### ${v.title}`, `Адрес: ${U}/video/${v.id}/`, '', v.description, '', 'Текст от видеото:', ...(v.transcript || []).map((t) => `- ${t}`), '']),
    '## Интерактивни ситуации', '',
    ...d.scenarios.flatMap((s) => [`### ${s.title}`, `Адрес: ${U}/situacii/${s.slug}/`, '', s.summary, '']),
    '## Визуализации', '',
    ...d.visuals.flatMap((v) => [`### ${v.title}`, `Адрес: ${U}/resursi/${v.id}/`, '', stripTags(v.text.replace(/<\/p><p>/g, '\n\n')), '']),
  ];
  return { 'llms.txt': out.join('\n'), 'llms-full.txt': full.join('\n') };
}
