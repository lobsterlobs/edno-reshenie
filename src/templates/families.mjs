// Шаблони за страниците, които се генерират от данни:
// ситуации (списък), видео (библиотека + страница на видео), въпроси и отговори (списък + страница),
// ресурси (библиотека + страница на визуализация).
// Всяка функция връща HTML на <main> и метаданните на страницата.

export const lower = (s) => String(s).toLowerCase();
export const stripTags = (h) => String(h).replace(/<\/p><p>/g, ' ').replace(/<[^>]+>/g, '').trim();
export function truncate(s, n = 155) {
  if (s.length <= n) return s;
  let t = s.slice(0, n);
  t = t.slice(0, t.lastIndexOf(' '));
  return t.replace(/[\s.,;:!?]+$/, '') + '...';
}

export function makeData(ctx) {
  const r = ctx.readJSON;
  const d = {
    taxonomy: r('content/taxonomy.json'),
    scenarios: r('content/scenarios.json'),
    videos: r('content/videos.json'),
    qa: r('content/qa.json'),
    visuals: r('content/visuals.json'),
    chapters: r('content/handbook/chapters.json').chapters,
  };
  // Само публикуваните записи отиват в сайта (освен при --drafts).
  const visible = (x) => ctx.drafts || !x.status || x.status === 'published';
  d.videos = d.videos.filter(visible);
  d.qa = d.qa.filter(visible);
  // Отделни страници, към които може да сочи „Виж още“.
  d.pages = {
    'pomogni-na-priyatel': { route: 'pomogni-na-priyatel/', title: 'Помогни на приятел' },
    'resursi-za-pomosht': { route: 'pomogni-na-priyatel/resursi-za-pomosht/', title: 'Ресурси за помощ' },
  };
  d.theme = Object.fromEntries(d.taxonomy.themes.map((t) => [t.id, t.label]));
  d.topic = Object.fromEntries(d.taxonomy.qaTopics.map((t) => [t.id, t.label]));
  d.format = Object.fromEntries(d.taxonomy.videoFormats.map((t) => [t.id, t]));
  d.by = {
    scenario: Object.fromEntries(d.scenarios.map((x) => [x.slug, x])),
    video: Object.fromEntries(d.videos.map((x) => [x.id, x])),
    qa: Object.fromEntries(d.qa.map((x) => [x.id, x])),
    visual: Object.fromEntries(d.visuals.map((x) => [x.id, x])),
    handbook: Object.fromEntries(d.chapters.map((x) => [x.slug, x])),
  };
  return d;
}

// Към заглавието се добавя „ | ЕДНО РЕШЕНИЕ“, само ако общата дължина остава до 63 знака.
export const pageTitle = (ctx, t) => (t.length + 3 + ctx.site.name.length <= 63 ? `${t} | ${ctx.site.name}` : t);
const themeLabels = (d, ids) => ids.map((t) => d.theme[t]).join(', ');

// ---------- общи части ----------
export function resolveRelated(ctx, d, item) {
  const L = { friend: 'Модул', help: 'Помощ', scenario: 'Ситуация', handbook: 'Наръчник', qa: 'Въпрос', video: 'Видео', visual: 'Визуализация', page: 'Страница' };
  let route, title;
  switch (item.type) {
    case 'scenario': { const s = d.by.scenario[item.ref]; route = `situacii/${s.slug}/`; title = s.title; break; }
    case 'handbook': { const c = d.by.handbook[item.ref]; route = `narachnik/${c.slug}/` + (item.anchor ? '#' + item.anchor : ''); title = c.title; break; }
    case 'qa': { const q = d.by.qa[item.ref]; if (!q) return null; route = item.via === 'index' ? `vaprosi-i-otgovori/#q-${q.id}` : `vaprosi-i-otgovori/${q.id}/`; title = q.question; break; }
    case 'video': { const v = d.by.video[item.ref]; if (!v) return null; route = `video/${v.id}/`; title = v.title; break; }
    case 'visual': { const v = d.by.visual[item.ref]; route = `resursi/${v.id}/`; title = v.name || v.title; break; }
    // Отделни страници на сайта (модул „Помогни на приятел“, „Ресурси за помощ“ и др.).
    case 'friend': case 'help': case 'page': { const pg = d.pages[item.ref]; route = pg.route; title = pg.title; break; }
    default: throw new Error('Непознат вид свързан материал: ' + item.type);
  }
  return { route, title: item.title || title, label: item.label || L[item.type], type: item.type };
}
export function relatedNav(ctx, d, page, items, { label, h = 'h2' }) {
  const list = (items || []).map((x) => resolveRelated(ctx, d, x)).filter(Boolean);
  if (!list.length) return '';
  return `<nav class="related" aria-label="${label}"><${h} class="related__title">${label}</${h}><ul class="link-list link-list--compact">${list.map((x) => `<li><a href="${ctx.link(page, x.route)}" data-related="${x.type}"><span>${x.label}</span><strong>${x.title}</strong></a></li>`).join('')}</ul></nav>`;
}
export function shareBox(ctx, page, title, btn = 'btn--ghost') {
  const u = ctx.link(page, page.route);
  return `<div class="share" data-share-box hidden>
    <button type="button" class="btn ${btn}" data-copy-link data-share-url="${u}">Копирай връзката</button>
    <button type="button" class="btn ${btn}" data-share="native" data-share-title="${title}" data-share-url="${u}">Сподели</button>
    <p class="share-status" data-share-status role="status"></p>
  </div>`;
}
function chips(key, items, allLabel, ariaLabel, cls = 'filters') {
  return `<div class="${cls}" role="group" aria-label="${ariaLabel}"><button type="button" class="chip" data-filter-key="${key}" data-filter-value="" aria-pressed="true">${allLabel}</button>${items.map((t) => `<button type="button" class="chip" data-filter-key="${key}" data-filter-value="${t.id}" aria-pressed="false">${t.label}</button>`).join('')}</div>`;
}
function pager(ctx, page, prev, next, aria, cls, prevLabel, nextLabel, routeOf, titleOf, endSpacer = false) {
  const a = (x, c, lab) => `<a class="${c}" href="${ctx.link(page, routeOf(x))}"><span>${lab}</span><strong>${titleOf(x)}</strong></a>`;
  return `<nav class="${cls}" aria-label="${aria}">${prev ? a(prev, cls.split(' ')[0] + '__prev', prevLabel) : '<span></span>'}${next ? a(next, cls.split(' ')[0] + '__next', nextLabel) : (endSpacer ? '<span></span>' : '')}</nav>`;
}
const crumbs = (cfg, list) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map(([name, r], i) => ({ '@type': 'ListItem', position: i + 1, name, item: cfg.siteUrl + '/' + r })) });
const publisher = (site) => ({ '@type': 'Organization', name: site.organization.name, url: 'https://ednoreshenie.bg', email: site.organization.email });

// ---------- Ситуации: списък ----------
export function situationsIndex(ctx, d, page) {
  const cards = d.scenarios.map((s) => `<a class="card card--scenario" href="${ctx.link(page, `situacii/${s.slug}/`)}" data-item data-a="${s.themes.join(' ')}" data-search="${lower(s.title + ' ' + themeLabels(d, s.themes))}">
  <img src="${ctx.asset(page, `img/scenarios/${s.id}-preview.webp`)}" alt="" width="800" height="400" loading="lazy">
  <span class="card__kicker">Ситуация ${s.n}</span>
  <strong class="card__title">${s.title}</strong>
  <span class="card__meta">${themeLabels(d, s.themes)}</span>
</a>`).join('\n');
  page.main = `<main id="main" tabindex="-1">

<section class="page-head">
  <div class="wrap">
    <h1>${page.h1}</h1>
    <p class="page-head__lead">${page.lead}</p>
  </div>
</section>
<section class="band band--flush">
  <div class="wrap" data-filter-root data-filter-param="tema">
    ${chips('a', d.taxonomy.themes, 'Всички теми', 'Филтър по тема')}
    <p class="filter-count" data-filter-count role="status"></p>
    <div class="grid grid--3" data-filter-list>${cards}</div>
    <p class="empty" data-filter-empty hidden>Няма ситуации по тази тема. <button type="button" class="link-button" data-filter-reset>Покажи всички</button></p>
  </div>
</section>

</main>
`;
  page.ld = [
    { '@context': 'https://schema.org', '@type': 'ItemList', name: page.meta.ogTitle, numberOfItems: d.scenarios.length, itemListElement: d.scenarios.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.title, url: `${ctx.cfg.siteUrl}/situacii/${s.slug}/` })) },
    crumbs(ctx.cfg, [['Начало', ''], [page.meta.ogTitle, 'situacii/']]),
  ];
}

// ---------- Видео: библиотека ----------
function posterImg(ctx, page, v, w, h) {
  return `<img src="${ctx.asset(page, v.poster + '.webp')}" srcset="${ctx.asset(page, v.poster + '.webp')} 1x, ${ctx.asset(page, v.poster + '-2x.webp')} 2x" alt="" width="${w}" height="${h}" loading="lazy">`;
}
// Картите на видео-отговорите под текстовите въпроси.
export function qaVideos(ctx, d, page) {
  const list = d.videos.filter((v) => v.format === 'qa');
  if (!list.length) return '';
  return `<section class="band" id="video-otgovori">
  <div class="wrap">
    <h2>Видео-отговори</h2>
    <div class="grid grid--videos">${list.map((v) => `<a class="card card--video ${v.height > v.width ? 'card--short' : 'card--wide'}" href="${ctx.link(page, `video/${v.id}/`)}">
  <span class="card__poster">${posterImg(ctx, page, v, v.width > v.height ? 640 : 360, v.width > v.height ? 360 : 640)}</span>
  <span class="card__kicker">${v.kicker}</span>
  <strong class="card__title">${v.title}</strong>
  <span class="card__meta">Със субтитри</span>
</a>`).join('\n')}</div>
  </div>
</section>`;
}
export function videoIndex(ctx, d, page) {
  const used = d.taxonomy.videoFormats.filter((f) => d.videos.some((v) => v.format === f.id));
  const cards = d.videos.map((v) => {
    const f = d.format[v.format];
    const cardCls = v.height > v.width ? 'card--short' : 'card--wide';
    const kicker = v.format === 'short' ? `Видео ${v.n}` : (v.kicker || `${f.label}, ${v.n}`);
    return `<a class="card card--video ${cardCls}" href="${ctx.link(page, `video/${v.id}/`)}" data-item data-a="${v.format}" data-b="${v.themes.join(' ')}" data-search="${lower(v.title + ' ' + themeLabels(d, v.themes))}">
  <span class="card__poster">${posterImg(ctx, page, v, v.width > v.height ? 640 : 360, v.width > v.height ? 360 : 640)}</span>
  <span class="card__kicker">${kicker}</span>
  <strong class="card__title">${v.title}</strong>
  <span class="card__meta">${v.cardMeta || 'Със субтитри'}</span>
</a>`;
  }).join('\n');
  page.main = `<main id="main" tabindex="-1">

<section class="page-head">
  <div class="wrap">
    <h1>${page.h1}</h1>
    <p class="page-head__lead">${page.lead}</p>
  </div>
</section>
<section class="band band--flush">
  <div class="wrap" data-filter-root data-filter-param="format" data-filter-param2="tema">
    ${chips('a', used, 'Всички формати', 'Филтър по формат')}
${chips('b', d.taxonomy.themes, 'Всички теми', 'Филтър по тема', 'filters filters--secondary')}
<p class="filter-count" data-filter-count role="status"></p>
<div class="grid grid--videos" data-filter-list>${cards}</div>
<p class="empty" data-filter-empty hidden>Няма видеа с тези филтри. <button type="button" class="link-button" data-filter-reset>Изчисти филтрите</button></p>
  </div>
</section>

</main>
`;
  page.ld = [
    { '@context': 'https://schema.org', '@type': 'ItemList', name: page.meta.ogTitle, numberOfItems: d.videos.length, itemListElement: d.videos.map((v, i) => ({ '@type': 'ListItem', position: i + 1, name: v.title, url: `${ctx.cfg.siteUrl}/video/${v.id}/` })) },
    crumbs(ctx.cfg, [['Начало', ''], [page.meta.ogTitle, 'video/']]),
  ];
}

// ---------- Видео: страница ----------
function subtitlesAttr(ctx, page, v) {
  if (!v.subtitles) return '';
  if (ctx.mode === 'preview') {
    const raw = ctx.readFile(v.subtitles);
    return 'data:text/vtt;base64,' + Buffer.from(raw).toString('base64');
  }
  return ctx.prefix(page.route) + v.subtitles;
}
export function playerHtml(ctx, d, page, v) {
  // Вертикално видео (9:16) ползва оформлението на кратките видеа; хоризонталното - стандартния плейър (16:9).
  const cls = v.height > v.width ? 'player--short' : 'player--wide';
  const pw = v.width > v.height ? 640 : 360, ph = v.width > v.height ? 360 : 640;
  if (v.youtube) {
    return `<div class="player ${cls}" data-video="${v.youtube}" data-title="${v.title}">
      <img class="player__poster" src="${ctx.asset(page, v.poster + '-2x.webp')}" alt="" width="${pw}" height="${ph}">
      <button type="button" class="player__play" data-play><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor"/></svg><span>Пусни видеото</span></button>
    </div>
    <p class="player__privacy">Видеото е в YouTube и се зарежда едва след като натиснеш „Пусни“. Тогава YouTube може да обработва технически данни по своите правила.</p>`;
  }
  return `<div class="player ${cls}" data-video-file="${ctx.prefix(page.route) + v.file}" data-subtitles="${subtitlesAttr(ctx, page, v)}" data-width="${v.width}" data-height="${v.height}" data-title="${v.title}">
      <img class="player__poster" src="${ctx.asset(page, v.poster + '-2x.webp')}" alt="" width="${pw}" height="${ph}">
      <button type="button" class="player__play" data-play><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z" fill="currentColor"/></svg><span>Пусни видеото</span></button>
    </div>
    <p class="player__privacy">Видеото се зарежда едва след като натиснеш „Пусни“. Не се изпращат данни към външни услуги.</p>`;
}
// Видео-отговор: страницата на видеото автоматично сочи към текстовия отговор.
function withQa(d, v) {
  const q = d.qa.find((x) => x.video === v.id);
  if (!q || (v.related || []).some((r) => r.type === 'qa' && r.ref === q.id)) return v.related;
  return [{ type: 'qa', ref: q.id, label: 'Отговор в текст' }, ...(v.related || [])];
}
export function videoPage(ctx, d, v, idx) {
  const page = {
    route: `video/${v.id}/`, section: 'video', navCurrent: 'video', tabCurrent: 'video', script: 'video',
    meta: {
      title: pageTitle(ctx, v.title), description: v.metaDescription || v.description, canonical: `/video/${v.id}/`,
      ogType: 'video.other', ogTitle: v.title,
      // Production: JPG 1200x630 (tools/og.mjs) - WebP не се показва навсякъде при споделяне.
      ogImage: ctx.mode === 'production' ? `/og/video-${v.id}.jpg` : `/${ctx.cfg.assetDir}/${v.poster}-2x.webp`,
      ogImageAlt: `Кадър от видеото „${v.title}“`, ogImageSize: ctx.mode === 'production' ? undefined : false,
    },
  };
  const total = d.videos.filter((x) => x.format === v.format).length;
  const sameFormat = d.videos.filter((x) => x.format === v.format);
  const i = sameFormat.indexOf(v);
  const meta = v.format === 'qa'
    ? `${v.kicker} <span aria-hidden="true">/</span> със субтитри`
    : v.format === 'short'
    ? `Видео ${v.n} от ${total} <span aria-hidden="true">/</span> със субтитри`
    : `${d.format[v.format].label}, ${v.n} от ${total} <span aria-hidden="true">/</span> със субтитри`;
  const expert = v.expert ? `<p class="video-page__expert">${v.expert.name}${v.expert.role ? ', ' + v.expert.role : ''}</p>` : '';
  page.main = `<main id="main" tabindex="-1">
<article class="video-page">
  <div class="wrap wrap--narrow">
    <nav class="crumbs" aria-label="Път"><a href="${ctx.link(page, 'video/')}">Всички видеа</a></nav>
    <header>
      <p class="scenario__meta">${meta}</p>
      <h1>${v.title}</h1>
      ${expert}
    </header>
    ${playerHtml(ctx, d, page, v)}
    ${v.download ? `<p class="player__download"><a class="btn btn--ink" href="${ctx.cfg.videoDownloads}${v.download.file}" download>Изтегли видеото <span>MP4, 1080x1920, ${v.download.size}</span></a></p>` : ''}
    ${v.afterPlayer || ''}
    <noscript><p class="notice">За да гледаш видеото, е нужен включен JavaScript или <a href="${v.youtube ? `https://www.youtube.com/watch?v=${v.youtube}` : ctx.prefix(page.route) + v.file}">${v.youtube ? 'отвори го в YouTube' : 'отвори файла директно'}</a>.</p></noscript>
    <div class="prose">
      <p>${v.description}</p>
      ${v.body || ''}
    </div>
    <details class="transcript"><summary>Текст от видеото</summary><ol>${v.transcript.map((t) => `<li>${t}</li>`).join('')}</ol></details>
    ${relatedNav(ctx, d, page, withQa(d, v), { label: 'Свързани материали' })}
    ${pager(ctx, page, sameFormat[i - 1], sameFormat[i + 1], 'Други видеа', 'video-nav', 'Предишно', 'Следващо', (x) => `video/${x.id}/`, (x) => x.title, true)}
    ${shareBox(ctx, page, v.title, 'btn--ink')}
  </div>
</article>

</main>
`;
  page.ld = [
    { '@context': 'https://schema.org', '@type': 'VideoObject', name: v.title, description: v.description, thumbnailUrl: `${ctx.cfg.siteUrl}/${ctx.cfg.assetDir}/${v.poster}-2x.webp`, uploadDate: v.uploadDate, duration: v.duration, ...(v.youtube ? { embedUrl: `https://www.youtube-nocookie.com/embed/${v.youtube}` } : { contentUrl: `${ctx.cfg.siteUrl}/${v.file}` }), inLanguage: 'bg', isAccessibleForFree: true, publisher: publisher(ctx.site) },
    crumbs(ctx.cfg, [['Начало', ''], ['Видео', 'video/'], [v.title, `video/${v.id}/`]]),
  ];
  return page;
}

// ---------- Въпроси и отговори ----------
export function qaVideoSlot(ctx, d, page, q) {
  // Видео-отговор към въпроса (QA-01..QA-30). Показва се само ако видеото е публикувано.
  const v = q.video && d.by.video[q.video];
  if (!v) return '';
  return `<div class="qa__video">${playerHtml(ctx, d, page, v)}<p class="qa__video-meta"><a href="${ctx.link(page, `video/${v.id}/`)}">Отговор във видео</a>${v.expert ? `: ${v.expert.name}${v.expert.role ? ', ' + v.expert.role : ''}` : ''}</p></div>`;
}
export function qaIndex(ctx, d, page) {
  const groups = d.taxonomy.qaTopics.map((t) => {
    const items = d.qa.filter((q) => q.topic === t.id);
    if (!items.length) return '';
    return `<section class="qa-group" data-filter-group><h2>${t.label}</h2>${items.map((q) => `<details class="qa" id="q-${q.id}" data-item data-a="${q.topic}" data-search="${lower(q.question + ' ' + stripTags(q.answer))}">
  <summary><h3>${q.question}</h3></summary>
  <div class="qa__body">
    ${q.answer}
    ${qaVideoSlot(ctx, d, page, q)}
    ${q.sourcesHtml || ''}
    ${relatedNav(ctx, d, page, q.relatedIndex || q.related, { label: 'Виж още', h: 'h3' })}
    <p class="qa__share"><a href="${ctx.link(page, `vaprosi-i-otgovori/${q.id}/`)}">Отделна страница за този въпрос</a> <button type="button" class="link-button" data-copy-link data-share-url="${ctx.link(page, `vaprosi-i-otgovori/${q.id}/`)}" hidden>Копирай връзката</button> <span class="share-status" data-share-status role="status"></span></p>
  </div>
</details>`).join('\n')}</section>`;
  }).join('\n');
  page.main = `<main id="main" tabindex="-1">

<section class="page-head">
  <div class="wrap">
    <h1>${page.h1}</h1>
    <p class="page-head__lead">${page.lead}</p>
    ${page.leadExtra || ''}
  </div>
</section>
<section class="band band--flush">
  <div class="wrap wrap--narrow" data-filter-root data-filter-param="tema" data-filter-search-param="q">
    <div class="search">
      <label for="qa-search">Търси във въпросите</label>
      <input type="search" id="qa-search" data-filter-search autocomplete="off" placeholder="например: вейп, отказ, приятел">
    </div>
    ${chips('a', d.taxonomy.qaTopics, 'Всички теми', 'Филтър по тема')}
    <p class="filter-count" data-filter-count role="status"></p>
    <div data-filter-list class="qa-list">${groups}</div>
    <p class="empty" data-filter-empty hidden>Няма въпроси, които отговарят на търсенето. <button type="button" class="link-button" data-filter-reset>Изчисти филтрите</button></p>
  </div>
</section>
${qaVideos(ctx, d, page)}

</main>
`;
  page.ld = [
    { '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: 'bg', mainEntity: d.qa.map((q) => ({ '@type': 'Question', name: q.question, url: `${ctx.cfg.siteUrl}/vaprosi-i-otgovori/${q.id}/`, acceptedAnswer: { '@type': 'Answer', text: stripTags(q.answer) } })) },
    crumbs(ctx.cfg, [['Начало', ''], [page.meta.ogTitle, 'vaprosi-i-otgovori/']]),
  ];
}
export function qaPage(ctx, d, q, i) {
  const page = {
    route: `vaprosi-i-otgovori/${q.id}/`, section: 'vaprosi-i-otgovori', navCurrent: 'vaprosi-i-otgovori', tabCurrent: null,
    // С видео-отговор страницата зарежда и кода на плейъра (bundle „video“ = core + плейър).
    script: q.video && d.by.video[q.video] ? 'video' : 'core',
    meta: {
      title: pageTitle(ctx, q.question), description: truncate(stripTags(q.answer)), canonical: `/vaprosi-i-otgovori/${q.id}/`,
      ogType: 'article', ogTitle: q.question, ogImage: `/og/vaprosi-i-otgovori-${q.id}.jpg`, ogImageAlt: `${q.question} - ${ctx.site.name}`,
      modified: q.updated,
    },
  };
  page.main = `<main id="main" tabindex="-1">
<article>
<section class="page-head">
  <div class="wrap wrap--narrow">
    <p class="scenario__meta"><a href="${ctx.link(page, 'vaprosi-i-otgovori/')}">Въпроси и отговори</a> / ${d.topic[q.topic]}</p>
    <h1>${q.question}</h1>
    ${q.byline || ''}
  </div>
</section>
<section class="band band--flush">
  <div class="wrap wrap--narrow qa-page">
    <div class="prose">${q.answer}</div>
    ${qaVideoSlot(ctx, d, page, q)}
    ${q.sourcesHtml || ''}
    ${shareBox(ctx, page, q.question)}
    ${relatedNav(ctx, d, page, q.related, { label: 'Виж още' })}
    ${pager(ctx, page, d.qa[i - 1], d.qa[i + 1], 'Съседни въпроси', 'pager', 'Предишен въпрос', 'Следващ въпрос', (x) => `vaprosi-i-otgovori/${x.id}/`, (x) => x.question)}
    <p><a class="more-link" href="${ctx.link(page, 'vaprosi-i-otgovori/')}">Всички въпроси и отговори</a></p>
  </div>
</section>
</article>
</main>
`;
  page.ld = [crumbs(ctx.cfg, [['Начало', ''], ['Въпроси и отговори', 'vaprosi-i-otgovori/'], [q.question, `vaprosi-i-otgovori/${q.id}/`]])];
  return page;
}

// ---------- Ресурси ----------
const visName = (v) => v.name || v.title;
// Реалните размери на изображението (за да няма „подскачане“ при зареждане). CSS-ът определя видимия формат.
function dims(rel) {
  const m = rel.match(/scenarios\/.*-preview\.webp$/) ? [1200, 600] : rel.match(/posters\/.*-2x\.webp$/) ? [720, 1280] : null;
  return m ? ` width="${m[0]}" height="${m[1]}"` : '';
}
export function resourcesIndex(ctx, d, page) {
  const A = (r) => ctx.asset(page, r);
  const vis = d.visuals.map((v) => `<figure class="card card--visual" id="${v.id}" data-item data-a="visual" data-b="${v.themes.join(' ')}" data-search="${lower(visName(v) + ' ' + stripTags(v.text) + ' ' + themeLabels(d, v.themes))}">
  <button type="button" class="card__zoom" data-lightbox="${A(`img/visuals/${v.file}.svg`)}" data-lightbox-file="${A(`img/visuals/png/${v.file}.png`)}" data-lightbox-alt="${v.alt}" data-lightbox-name="${visName(v)}" data-lightbox-url="${ctx.link(page, `resursi/${v.id}/`)}" aria-label="Увеличи: ${visName(v)}">
    <img src="${A(`img/visuals/${v.file}.svg`)}" alt="${v.alt}" width="1080" height="1350" loading="lazy">
  </button>
  <figcaption><span class="card__kicker">Визуализация</span><a class="card__title" href="${ctx.link(page, `resursi/${v.id}/`)}">${visName(v)}</a>
  <span class="card__meta">${themeLabels(d, v.themes)}</span>
  <span class="card__downloads"><a class="card__download" href="${A(`img/visuals/${v.file}.svg`)}" download>SVG (векторен)</a><a class="card__download" href="${A(`img/visuals/png/${v.file}.png`)}" download>PNG</a></span></figcaption>
</figure>`);
  const res = (route, kind, themes, search, shot, kicker, title, meta) => `<a class="card card--res" href="${ctx.link(page, route)}" data-item data-a="${kind}" data-b="${themes.join(' ')}" data-search="${lower(search)}">${shot ? `<span class="card__shot"><img src="${A(shot)}" alt=""${ctx.mode === 'production' ? dims(shot) : ''} loading="lazy"></span>` : ''}<span class="card__kicker">${kicker}</span><strong class="card__title">${title}</strong><span class="card__meta">${meta}</span></a>`;
  const sc = d.scenarios.map((s) => res(`situacii/${s.slug}/`, 'scenario', s.themes, `${s.title} ${s.summary} ${themeLabels(d, s.themes)}`, `img/scenarios/${s.id}-preview.webp`, 'Ситуация', s.title, themeLabels(d, s.themes)));
  const vi = d.videos.map((v) => res(`video/${v.id}/`, 'video', v.themes, `${v.title} ${v.description} ${themeLabels(d, v.themes)}`, `${v.poster}-2x.webp`, d.format[v.format].label, v.title, themeLabels(d, v.themes)));
  const qa = d.qa.map((q) => res(`vaprosi-i-otgovori/#q-${q.id}`, 'qa', q.themes, `${q.question} ${stripTags(q.answer)} ${themeLabels(d, q.themes)}`, null, 'Въпрос', q.question, d.topic[q.topic]));
  page.main = `<main id="main" tabindex="-1">

<section class="page-head">
  <div class="wrap">
    <h1>${page.h1}</h1>
    <p class="page-head__lead">${page.lead}</p>
  </div>
</section>
<section class="band band--flush">
  <div class="wrap" data-filter-root data-filter-param="vid" data-filter-param2="tema" data-filter-search-param="q">
    <div class="search">
      <label for="res-search">Търси в ресурсите</label>
      <input type="search" id="res-search" data-filter-search autocomplete="off" placeholder="например: алкохол, натиск, помощ">
    </div>
    ${chips('a', d.taxonomy.resourceKinds, 'Всички видове', 'Филтър по вид')}
    ${chips('b', d.taxonomy.themes, 'Всички теми', 'Филтър по тема', 'filters filters--secondary')}
    <p class="filter-count" data-filter-count role="status"></p>
    <div class="grid grid--3" data-filter-list>${[...vis, ...sc, ...vi, ...qa].join('\n')}</div>
    <p class="empty" data-filter-empty hidden>Няма ресурси с тези филтри. Визуализациите и видеата се добавят поетапно. <button type="button" class="link-button" data-filter-reset>Изчисти филтрите</button></p>
  </div>
</section>
<dialog class="lightbox" id="lightbox" aria-labelledby="lightbox-title">
  <div class="sheet__head">
    <h2 id="lightbox-title" data-lightbox-title></h2>
    <button type="button" class="icon-button" data-dialog-close aria-label="Затвори">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>
    </button>
  </div>
  <img data-lightbox-image src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" alt="">
  <div class="stage__actions">
    <a class="btn btn--ink" data-lightbox-svg download>Изтегли SVG (векторен)</a>
    <a class="btn btn--ink" data-lightbox-download download>Изтегли PNG</a>
    <button type="button" class="btn btn--ghost" data-share data-lightbox-share>Сподели</button>
  </div>
  <p class="share-status" data-share-status role="status"></p>
</dialog>

</main>
`;
  page.ld = [crumbs(ctx.cfg, [['Начало', ''], [page.meta.ogTitle, 'resursi/']])];
}
export function visualPage(ctx, d, v, i) {
  const page = {
    route: `resursi/${v.id}/`, section: 'resursi', navCurrent: 'resursi', tabCurrent: null, script: 'core',
    meta: {
      title: pageTitle(ctx, v.title), description: truncate(stripTags(v.text)), canonical: `/resursi/${v.id}/`,
      ogType: 'website', ogTitle: v.title, ogImage: v.ogImage || `/og/resursi-${v.id}.jpg`, ogImageAlt: v.alt,
    },
  };
  const A = (r) => ctx.asset(page, r);
  page.main = `<main id="main" tabindex="-1">
<article>
<section class="page-head">
  <div class="wrap wrap--narrow">
    <p class="scenario__meta"><a href="${ctx.link(page, 'resursi/')}">Ресурси</a> / Визуализация / ${themeLabels(d, v.themes)}</p>
    <h1>${v.title}</h1>
    ${v.subtitle || ''}
  </div>
</section>
<section class="band band--flush">
  <div class="wrap visual-page">
    <figure class="visual-page__figure"><img src="${A(`img/visuals/${v.file}.svg`)}" alt="${v.alt}" width="1080" height="1350"></figure>
    <div class="visual-page__text">
      <div class="prose">${v.text}</div>
      ${v.goal ? `<p class="visual-page__goal">${v.goal}</p>` : ''}
      <div class="stage__actions">
        <a class="btn btn--ink" href="${A(`img/visuals/${v.file}.svg`)}" download>Изтегли SVG (векторен)</a>
        <a class="btn btn--ink" href="${A(`img/visuals/png/${v.file}.png`)}" download>Изтегли PNG (за социални мрежи)</a>
      </div>
      ${shareBox(ctx, page, v.title)}
      ${v.extra || ''}
      ${relatedNav(ctx, d, page, v.related, { label: 'Към темата' })}
      ${v.source ? `<p class="visual-page__source">${v.source.replace(/href="([^"]+)"/g, (_, h) => `href="${ctx.link(page, h)}"`)}</p>` : ''}
    </div>
    ${pager(ctx, page, d.visuals[i - 1], d.visuals[i + 1], 'Съседни визуализации', 'pager visual-page__pager', 'Предишна', 'Следваща', (x) => `resursi/${x.id}/`, (x) => x.title)}
    <p><a class="more-link" href="${ctx.link(page, 'resursi/')}">Всички ресурси и визуализации</a></p>
  </div>
</section>
</article>
</main>
`;
  page.ld = [
    { '@context': 'https://schema.org', '@type': 'ImageObject', name: v.title, description: stripTags(v.text), contentUrl: `${ctx.cfg.siteUrl}/${ctx.cfg.assetDir}/img/visuals/${v.file}.svg`, url: `${ctx.cfg.siteUrl}/resursi/${v.id}/`, inLanguage: 'bg', creator: publisher(ctx.site), copyrightHolder: publisher(ctx.site) },
    crumbs(ctx.cfg, [['Начало', ''], ['Ресурси', 'resursi/'], [v.title, `resursi/${v.id}/`]]),
  ];
  return page;
}
