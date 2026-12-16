// Текстовете в content/ се съхраняват като готов HTML (с типографски кавички и т.н.),
// затова шаблоните не ги ескейпват повторно. Функциите са оставени като точка за бъдеща промяна.
export const esc = (s) => (s == null ? '' : String(s));
export const attr = (s) => (s == null ? '' : String(s));

// Адреси във фрагментите се пишат от корена на сайта:
//   href="/narachnik/riskove/#x"   -> страница (с index.html в режим preview)
//   src="/assets/img/a.svg"        -> папката с изображенията (site.config.json: assetDir)
//   href="/media/video/a.mp4"      -> файл
// localize() ги превръща в относителни адреси за конкретната страница.
export function localize(ctx, page, html) {
  const one = (v) => {
    if (!v.startsWith('/') || v.startsWith('//')) return v;
    const p = v.slice(1);
    if (p.startsWith('assets/')) return ctx.asset(page, p.slice('assets/'.length));
    const pathPart = p.split('#')[0];
    const last = pathPart.split('/').pop();
    if (last.includes('.')) return ctx.prefixOf(page) + p;
    return ctx.link(page, p);
  };
  return html.replace(/ (href|src|srcset|data-[a-z-]+)="(\/[^"]*)"/g, (_, a, v) => {
    if (a === 'srcset') v = v.split(', ').map((part) => { const [u, ...r] = part.split(' '); return [one(u), ...r].join(' '); }).join(', ');
    else v = one(v);
    return ` ${a}="${v}"`;
  });
}
