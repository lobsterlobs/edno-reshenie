// Обща рамка на всяка страница: <head>, хедър, футър, долна навигация (таббар), панели „Помощ“ и „Още“.
// Всички стойности идват от content/site.json и от записа на страницата.
import { esc, attr } from './util.mjs';
import { enrichLd } from './seo.mjs';

const NAV_ICONS = {
  situacii: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M3 12h5m0 0c3 0 3-6 7-6h6M8 12c3 0 3 6 7 6h6M8 12h13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  'pomogni-na-priyatel': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="8" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  video: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/></svg>',
  more: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>',
};
const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
const BRAND_SIGN = '<svg class="brand__sign" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="16" cy="16" r="5" fill="#F2542D"/></svg>';

function cur(on) { return on ? ' aria-current="page"' : ''; }

function head(ctx, page) {
  const { site, cfg } = ctx;
  const m = page.meta;
  const url = cfg.siteUrl + m.canonical;
  const robots = page.robotsAlways || !cfg.indexing
    ? `<meta name="robots" content="noindex, nofollow"${page.robotsAlways ? ' data-always' : ''}>\n` : '';
  const ogImg = m.ogImage.startsWith('http') ? m.ogImage : cfg.siteUrl + m.ogImage;
  const lines = [
    '<!doctype html>',
    `<html lang="bg" class="no-js" data-section="${page.section}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${attr(m.description)}">`,
    `<link rel="canonical" href="${url}">`,
  ];
  let out = lines.join('\n') + '\n' + robots;
  out += [
    `<meta property="og:type" content="${m.ogType}">`,
    `<meta property="og:site_name" content="${attr(site.name)}">`,
    '<meta property="og:locale" content="bg_BG">',
    `<meta property="og:title" content="${attr(m.ogTitle)}">`,
    `<meta property="og:description" content="${attr(m.description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${ogImg}">`,
  ].join('\n') + '\n';
  if (m.ogImageSize !== false) out += '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n';
  out += `<meta property="og:image:alt" content="${attr(m.ogImageAlt)}">\n`;
  if (m.modified) out += `<meta property="article:modified_time" content="${m.modified}">\n`;
  out += [
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${attr(m.twitterTitle ?? m.ogTitle)}">`,
    `<meta name="twitter:description" content="${attr(m.description)}">`,
    `<meta name="twitter:image" content="${ogImg}">`,
    `<meta name="twitter:image:alt" content="${attr(m.ogImageAlt)}">`,
    '<meta name="theme-color" content="#12172B">',
  ].join('\n') + '\n';
  // Слот за CSP: в режим „преглед“ остава празен ред (както в частния линк).
  out += (ctx.mode === 'preview' || !cfg.csp ? '' : `<meta http-equiv="Content-Security-Policy" content="${attr(cfg.csp)}">`) + '\n\n';
  if (ctx.mode === 'production') {
    // Production: стиловете и шрифтовете са отделни файлове (кешират се веднъж за целия сайт).
    for (const f of ctx.fontPreload) out += `<link rel="preload" href="${ctx.asset(page, 'fonts/' + f)}" as="font" type="font/woff2" crossorigin>\n`;
    out += `<link rel="stylesheet" href="${ctx.asset(page, ctx.cssFile)}">\n`;
    const v = cfg.verification || {};
    if (v.google) out += `<meta name="google-site-verification" content="${attr(v.google)}">\n`;
    if (v.bing) out += `<meta name="msvalidate.01" content="${attr(v.bing)}">\n`;
    out += `<link rel="alternate" type="text/plain" title="llms.txt" href="${ctx.prefixOf(page)}llms.txt">\n`;
  } else out += `<style>${ctx.css}</style>\n`;
  out += `<link rel="icon" href="${ctx.asset(page, 'img/favicon.svg')}" type="image/svg+xml">\n`;
  const lds = ctx.mode === 'production' ? enrichLd(ctx, page) : (page.ld || []);
  for (const ld of lds) out += `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n`;
  // Някои страници имат допълнителен слот в <head> (празен в момента).
  if (page.extraHead !== undefined) out += page.extraHead + '\n';
  if (ctx.statsTag) out += ctx.statsTag(page) + '\n';
  out += '\n\n</head>\n';
  return out;
}

function header(ctx, page) {
  const { site } = ctx;
  const L = (r) => ctx.link(page, r);
  const items = site.mainNav.map((n) => `        <li><a href="${L(n.route)}"${cur(page.navCurrent === n.id)}>${esc(n.label)}</a></li>`).join('\n');
  return `<body>
<a class="skip-link" href="#main">Към съдържанието</a>

<header class="site-header">
  <div class="wrap site-header__bar">
    <a class="brand" href="${L('')}" aria-label="${attr(site.name)} - начало">
      ${BRAND_SIGN}
      <span class="brand__name">${esc(site.name)}</span>
    </a>
    <nav class="main-nav" aria-label="Основна навигация">
      <ul>
${items}
      </ul>
    </nav>
    <a class="btn btn--signal help-button" href="${L(site.helpRoute)}" data-dialog-open="help-panel">Помощ</a>
  </div>
</header>

`;
}

function footer(ctx, page) {
  const { site } = ctx;
  const L = (r) => ctx.link(page, r);
  const list = (arr) => arr.map((n) => `        <li><a href="${L(n.route)}">${esc(n.label)}</a></li>`).join('\n');
  const f = site.footer;
  return `
<footer class="site-footer" id="podnozhie">
  <div class="wrap site-footer__grid">
    <div class="site-footer__about">
      <p class="site-footer__name">${esc(site.name)}</p>
      <p>${esc(site.tagline)}</p>
      <p>${esc(site.organization.name)}<br><a href="mailto:${site.organization.email}">${site.organization.email}</a></p>
    </div>
    <nav aria-label="Раздели">
      <h2 class="site-footer__title">Раздели</h2>
      <ul>
${list(site.mainNav)}
      </ul>
    </nav>
    <nav aria-label="За сайта">
      <h2 class="site-footer__title">За сайта</h2>
      <ul>
${list(f.aboutLinks)}
      </ul>
    </nav>
  </div>
  <div class="wrap site-footer__legal">
    <div class="site-footer__funding">
      <span class="site-footer__gerb"><img src="${ctx.asset(page, f.funding.logo)}" alt="${esc(f.funding.logoAlt)}" width="52" height="52" loading="lazy" decoding="async"></span>
      <p><strong>${esc(f.funding.institution)}</strong><br>${esc(f.funding.programme)}</p>
    </div>
    <p>${esc(f.funding.note)}</p>
${f.legal.map((p) => `    <p>${esc(p)}</p>`).join('\n')}
${ctx.counterHtml || ''}  </div>
</footer>
`;
}

function tabbar(ctx, page) {
  const L = (r) => ctx.link(page, r);
  const tabs = ctx.site.tabbar.map((t) => {
    const href = t.dialog ? '#podnozhie' : L(t.route);
    const extra = t.dialog ? ` data-dialog-open="${t.dialog}"` : '';
    return `  <a href="${href}"${extra}${cur(!t.dialog && page.tabCurrent === t.id)}>
    ${NAV_ICONS[t.icon]}
    <span>${esc(t.label)}</span>
  </a>`;
  }).join('\n');
  return `
<nav class="tabbar" aria-label="Бърза навигация">
${tabs}
</nav>
`;
}

export function helpLinesHtml(ctx, page) {
  return `<ul class="help-lines">${ctx.site.helpLines.map((h) => `<li><a href="tel:${h.tel}"><span class="help-lines__number">${esc(h.number)}</span><span class="help-lines__text"><strong>${esc(h.name)}</strong>${esc(h.note)}</span></a></li>`).join('')}</ul>`;
}

function dialogs(ctx, page) {
  const { site } = ctx;
  const L = (r) => ctx.link(page, r);
  const e = site.emergency;
  const helpLinks = site.helpPanelLinks.map((l) => `    <li><a href="${L(l.route)}"><strong>${esc(l.label)}</strong><span>${esc(l.note)}</span></a></li>`).join('\n');
  const moreLinks = site.morePanelLinks.map((l) => `    <li><a href="${L(l.route)}"><strong>${esc(l.label)}</strong></a></li>`).join('\n');
  return `
<dialog class="sheet sheet--help" id="help-panel" aria-labelledby="help-panel-title">
  <div class="sheet__head">
    <h2 id="help-panel-title">Помощ</h2>
    <button type="button" class="icon-button" data-dialog-close aria-label="Затвори">
      ${CLOSE_ICON}
    </button>
  </div>
  <a class="emergency" href="tel:${e.number}">
    <span class="emergency__number">${e.number}</span>
    <span class="emergency__text"><strong>${esc(e.title)}</strong> ${esc(e.text)}</span>
  </a>
  ${helpLinesHtml(ctx, page)}
  <ul class="sheet__links">
${helpLinks}
  </ul>
  <p class="sheet__note">${esc(site.helpPanelNote)}</p>
</dialog>

<dialog class="sheet sheet--more" id="more-panel" aria-labelledby="more-panel-title">
  <div class="sheet__head">
    <h2 id="more-panel-title">Още</h2>
    <button type="button" class="icon-button" data-dialog-close aria-label="Затвори">
      ${CLOSE_ICON}
    </button>
  </div>
  <ul class="sheet__links">
${moreLinks}
  </ul>
</dialog>
`;
}

export function renderPage(ctx, page) {
  return head(ctx, page)
    + header(ctx, page)
    + page.main
    + footer(ctx, page)
    + tabbar(ctx, page)
    + dialogs(ctx, page)
    + `<script>${ctx.script(page.script)}</script>\n</body>\n</html>\n`;
}
