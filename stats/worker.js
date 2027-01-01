// ЕДНО РЕШЕНИЕ - услуга за статистика без бисквитки (Cloudflare Worker + D1).
//
//   POST /e              събитие от сайта (pv, en, ss, sc, vs, vc) -> +1 в дневните броячи
//   GET  /public         общ брой посещения (за брояча във футъра)
//   GET  /admin          защитен панел (парола -> сесийна бисквитка само за администратора)
//   GET  /admin/api      обобщени данни за период (JSON)
//   GET  /admin/export   CSV за отчет (daily | summary | all)
//
// Променливи (wrangler.toml / secrets): DB (D1), ALLOWED_ORIGINS, SITE_URL, ADMIN_PASSWORD, SESSION_SECRET.
// Не се пазят IP адреси, User-Agent, идентификатори или сурови събития - само броячи по ден.
import { adminPage, loginPage } from './admin-page.js';

const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|preview|facebookexternalhit|whatsapp|telegram|discord|skype|curl|wget|python|node-fetch|undici|axios|go-http|java\/|okhttp|phantom|selenium|puppeteer|playwright|cypress|scrapy|httpclient/i;
const PATH_RE = /^\/[a-z0-9\-._~\/%]*$/i;
const ID_RE = /^[a-z0-9-]{1,80}$/;
const DEVICES = ['mobile', 'tablet', 'desktop'];
const RATE = new Map();                 // само в паметта на процеса; IP не се записва никъде
const RATE_MAX = 240, RATE_WINDOW = 10 * 60 * 1000;
let swept = 0;                          // адресите с изтекъл интервал се махат при следващите заявки

const sofiaDay = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sofia' }).format(d);
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...h } });
const origins = (env) => (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
function cors(req, env) {
  const o = req.headers.get('Origin');
  return o && origins(env).includes(o) ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {};
}

function incr(env, day, list) {
  const st = env.DB.prepare('INSERT INTO counts (day, metric, dim, val, n) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT(day, metric, dim, val) DO UPDATE SET n = n + 1');
  return env.DB.batch(list.map(([m, d, v]) => st.bind(day, m, d || '', String(v ?? '').slice(0, 200))));
}
function normSource(ref, utm) {
  if (utm) return 'utm:' + utm.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
  if (!ref) return 'direct';
  let h = String(ref).toLowerCase().replace(/[^a-z0-9.-]/g, '');
  h = h.replace(/^(www|m|l|lm|mobile|out)\./, '');
  return h.slice(0, 80) || 'direct';
}
function ratelimited(ip) {
  if (!ip) return false;
  const now = Date.now();
  if (now - swept > 60 * 1000) { swept = now; for (const [k, v] of RATE) if (now - v.t > RATE_WINDOW) RATE.delete(k); }
  const r = RATE.get(ip);
  if (!r || now - r.t > RATE_WINDOW) { RATE.set(ip, { t: now, n: 1 }); if (RATE.size > 50000) RATE.clear(); return false; }
  r.n++;
  return r.n > RATE_MAX;
}

// Конкретен материал (не списък): ситуация, въпрос, видео, раздел от наръчника, визуализация, страниците за помощ.
const SECTIONS = ['situacii', 'vaprosi-i-otgovori', 'video', 'narachnik', 'resursi'];
function material(path) {
  const s = path.split('/').filter(Boolean);
  if (s[0] === 'pomogni-na-priyatel') return s[0];
  return SECTIONS.includes(s[0]) && s.length === 2 ? s[0] : '';
}

async function collect(req, env) {
  const day = sofiaDay();
  const ua = req.headers.get('User-Agent') || '';
  const origin = req.headers.get('Origin') || '';
  const filtered = (reason) => incr(env, day, [['filtered', '', ''], ['filtered', 'reason', reason]]).then(() => new Response(null, { status: 204, headers: cors(req, env) }));
  // Прекалено много заявки от един адрес не се записват изобщо (защита и на лимита на базата).
  if (ratelimited(req.headers.get('CF-Connecting-IP'))) return new Response(null, { status: 204 });
  if (!origins(env).includes(origin)) return filtered('origin');
  if (!ua || BOT_UA.test(ua)) return filtered('bot');
  let e;
  try { const t = await req.text(); if (t.length > 2000) throw 0; e = JSON.parse(t); } catch { return filtered('invalid'); }
  const p = typeof e.p === 'string' ? e.p.replace(/index\.html$/, '').slice(0, 200) : '';
  if (!PATH_RE.test(p)) return filtered('invalid');
  const dev = DEVICES.includes(e.d) ? e.d : 'desktop';
  const L = [];
  switch (e.t) {
    case 'pv':
      L.push(['pv', '', ''], ['pv', 'path', p], ['pv', 'device', dev]);
      if (e.e === 1) L.push(['visit', '', ''], ['visit', 'source', normSource(e.r, e.s)], ['visit', 'device', dev], ['visit', 'landing', p]);
      // преминаване между материали: раздел > раздел, а от ситуация - и коя е тя
      if (e.e !== 1 && typeof e.f === 'string' && PATH_RE.test(e.f)) {
        const a = material(e.f), b = material(p);
        if (a && b && e.f !== p) {
          L.push(['next', '', ''], ['next', 'flow', `${a}>${b}`]);
          if (a === 'situacii') L.push(['next', 'situation', e.f.split('/')[2]]);
        }
      }
      break;
    case 'ss': case 'sc': {
      const m = p.match(/^\/situacii\/([a-z0-9-]{1,80})\/$/);
      if (!m) return filtered('invalid');
      const k = e.t === 'ss' ? 'sstart' : 'sdone';
      L.push([k, '', ''], [k, 'situation', m[1]]);
      if (e.t === 'ss') L.push([k, 'device', dev]);
      break;
    }
    case 'en': L.push(['engaged', '', ''], ['engaged', 'path', p]); break;
    case 'vs': if (!ID_RE.test(e.v || '')) return filtered('invalid'); L.push(['vstart', '', ''], ['vstart', 'video', e.v], ['vstart', 'device', dev]); break;
    case 'vc': if (!ID_RE.test(e.v || '')) return filtered('invalid'); L.push(['vdone', '', ''], ['vdone', 'video', e.v]); break;
    default: return filtered('invalid');
  }
  await incr(env, day, L);
  return new Response(null, { status: 204, headers: cors(req, env) });
}

async function publicTotal(req, env) {
  const r = await env.DB.prepare("SELECT COALESCE(SUM(n), 0) AS n, MIN(day) AS since FROM counts WHERE metric = 'visit' AND dim = ''").first();
  return json({ visits: r?.n || 0, since: r?.since || null }, 200, { ...cors(req, env), 'Cache-Control': 'public, max-age=300' });
}

// ---------- администратор ----------
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}
async function sha(s) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
function eq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const COOKIE = 'er_admin';
async function sessionOk(req, env) {
  const c = (req.headers.get('Cookie') || '').split(/;\s*/).find((x) => x.startsWith(COOKIE + '='));
  if (!c || !env.SESSION_SECRET) return false;
  const [exp, sig] = c.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || +exp < Date.now()) return false;
  return eq(sig, await hmac(env.SESSION_SECRET, exp));
}
const LOGIN_MAX = 10, LOGIN_WINDOW = 10 * 60 * 1000;
// IPv6: един потребител разполага с цяла /64 мрежа, затова се брои мрежата.
function netOf(ip) {
  if (!ip) return 'unknown';
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.split('::');
  const l = a ? a.split(':') : [], r = b ? b.split(':') : [];
  const full = b === undefined ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r];
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}
async function login(req, env, url) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return new Response('Админ панелът не е настроен (ADMIN_PASSWORD, SESSION_SECRET).', { status: 503 });
  // Лимитът е за отделния адрес, за да не може чужд човек да заключи екипа. Самият IP не се записва:
  // ключът е HMAC, различен за всеки 10-минутен интервал, и старите кодове се изтриват при следващ неуспешен опит.
  const slot = Math.floor(Date.now() / LOGIN_WINDOW);
  const bucket = 'fail:' + (await hmac(env.SESSION_SECRET, `login:${slot}:${netOf(req.headers.get('CF-Connecting-IP'))}`)).slice(0, 22);
  const f = await env.DB.prepare('SELECT v FROM meta WHERE k = ?1').bind(bucket).first();
  if (f && +f.v >= LOGIN_MAX) return html(loginPage('Твърде много неуспешни опити от този адрес. Опитай след 10 минути.'), 429);
  const form = await req.formData();
  const ok = eq(await sha(String(form.get('password') || '')), await sha(env.ADMIN_PASSWORD));
  if (!ok) {
    await env.DB.prepare('INSERT INTO meta (k, v, t) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET v = v + 1').bind(bucket, Date.now()).run();
    await env.DB.prepare("DELETE FROM meta WHERE k LIKE 'fail:%' AND t < ?1").bind(Date.now() - 3600 * 1000).run();
    return html(loginPage('Грешна парола.'), 401);
  }
  const exp = String(Date.now() + 8 * 3600 * 1000);
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return new Response(null, { status: 303, headers: { Location: '/admin', 'Set-Cookie': `${COOKIE}=${exp}.${await hmac(env.SESSION_SECRET, exp)}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=28800${secure}` } });
}
const html = (s, status = 200, connect = '') => new Response(s, { status, headers: {
  'content-type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' ${connect}; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
  'Referrer-Policy': 'no-referrer',
} });

function range(url) {
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const to = ok(url.searchParams.get('to')) ? url.searchParams.get('to') : sofiaDay();
  const from = ok(url.searchParams.get('from')) ? url.searchParams.get('from') : '2000-01-01';
  return [from, to];
}
async function data(env, from, to) {
  const daily = await env.DB.prepare("SELECT day, metric, n FROM counts WHERE dim = '' AND day BETWEEN ?1 AND ?2 ORDER BY day").bind(from, to).all();
  const dims = await env.DB.prepare("SELECT metric, dim, val, SUM(n) AS n FROM counts WHERE dim != '' AND day BETWEEN ?1 AND ?2 GROUP BY metric, dim, val ORDER BY n DESC").bind(from, to).all();
  const first = await env.DB.prepare("SELECT MIN(day) AS d FROM counts WHERE metric = 'visit'").first();
  return { from, to, generated: new Date().toISOString(), firstDay: first?.d || null, daily: daily.results, dims: dims.results };
}
const METRICS = [['visit', 'Посещения'], ['pv', 'Преглеждания на страници'], ['engaged', 'Ангажирани преглеждания'], ['sstart', 'Започнати ситуации'], ['sdone', 'Завършени ситуации'], ['next', 'Преминавания към друг материал'], ['vstart', 'Стартирани видеа'], ['vdone', 'Изгледани видеа (90%+)'], ['filtered', 'Филтриран автоматичен трафик']];
const bg = (day) => day.split('-').reverse().join('.');   // ГГГГ-ММ-ДД -> ДД.ММ.ГГГГ
function csv(rows) {
  const q = (v) => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + rows.map((r) => r.map(q).join(';')).join('\r\n') + '\r\n';
}
async function exportCsv(env, url) {
  const [from, to] = range(url);
  const kind = url.searchParams.get('kind') || 'daily';
  const d = await data(env, from, to);
  const first = bg(from === '2000-01-01' && d.firstDay ? d.firstDay : from), last = bg(to);   // както в панела
  let rows;
  if (kind === 'daily') {
    const by = {};
    for (const r of d.daily) (by[r.day] ||= {})[r.metric] = r.n;
    rows = [['Дата', ...METRICS.map((m) => m[1])], ...Object.keys(by).sort().map((day) => [bg(day), ...METRICS.map(([m]) => by[day][m] || 0)])];
  } else if (kind === 'summary') {
    const tot = {}; for (const r of d.daily) tot[r.metric] = (tot[r.metric] || 0) + r.n;
    rows = [['Период', `${first} - ${last}`], [], ['Показател', 'Стойност'], ...METRICS.map(([m, l]) => [l, tot[m] || 0]), [],
      ['Показател', 'Разрез', 'Стойност', 'Брой'], ...d.dims.map((r) => [METRICS.find((m) => m[0] === r.metric)?.[1] || r.metric, r.dim, r.val, r.n])];
  } else {
    const all = await env.DB.prepare('SELECT day, metric, dim, val, n FROM counts WHERE day BETWEEN ?1 AND ?2 ORDER BY day, metric, dim, val').bind(from, to).all();
    rows = [['day', 'metric', 'dim', 'val', 'n'], ...all.results.map((r) => [bg(r.day), r.metric, r.dim, r.val, r.n])];
  }
  return new Response(csv(rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="ednoreshenie-statistika-${kind}-${first}-${last}.csv"`, 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors(req, env), 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' } });
    if (p === '/e' && req.method === 'POST') return collect(req, env);
    if (p === '/public' && req.method === 'GET') return publicTotal(req, env);
    if (p === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
    if (p === '/admin/login' && req.method === 'POST') return login(req, env, url);
    if (p === '/admin/logout') return new Response(null, { status: 303, headers: { Location: '/admin', 'Set-Cookie': `${COOKIE}=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0` } });
    if (p.startsWith('/admin')) {
      if (!(await sessionOk(req, env))) return p === '/admin' ? html(loginPage('')) : json({ error: 'unauthorized' }, 401);
      if (p === '/admin') return html(adminPage({ siteUrl: env.SITE_URL || '' }));
      if (p === '/admin/api') { const [f, t] = range(url); return json(await data(env, f, t), 200, { 'Cache-Control': 'no-store' }); }
      if (p === '/admin/export') return exportCsv(env, url);
      if (p === '/admin/titles') {
        // Заглавията на страниците от самия сайт (публичен файл, генериран при сглобяването).
        try { const r = await fetch((env.SITE_URL || '') + '/stats-titles.json', { cf: { cacheTtl: 3600 } }); if (r.ok) return json(await r.json(), 200, { 'Cache-Control': 'private, max-age=600' }); } catch {}
        return json({});
      }
    }
    return new Response('Not found', { status: 404 });
  },
};
