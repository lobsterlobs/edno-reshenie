#!/usr/bin/env node
// Тест от край до край на статистиката (локално): истински Chrome -> сайт (dist-statstest) -> stats-dev -> админ панел.
// Предварително: node tools/build.mjs --stats-test=http://localhost:8788 --out=dist-statstest
//                node tools/serve.mjs dist-statstest 8080   и   node tools/stats-dev.mjs
import fs from 'node:fs';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = await import('playwright-core')); }
const SITE = 'http://localhost:8080', ST = 'http://localhost:8788';
const exe = process.env.CHROME ? { executablePath: process.env.CHROME } : {};
const results = []; const ok = (name, cond, info = '') => { results.push([cond ? 'OK ' : 'FAIL', name, info]); };
const totals = async () => {
  const r = await fetch(`${ST}/admin/api?from=2000-01-01`, { headers: { cookie } });
  const j = await r.json(); const t = {}; for (const x of j.daily) t[x.metric] = (t[x.metric] || 0) + x.n; return { t, j };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let cookie = '';
// вход в админ панела
let r = await fetch(`${ST}/admin/login`, { method: 'POST', body: new URLSearchParams({ password: 'грешна' }), redirect: 'manual' });
ok('грешна парола се отказва', r.status === 401);
r = await fetch(`${ST}/admin/api`);
ok('API без вход връща 401', r.status === 401);
r = await fetch(`${ST}/admin/login`, { method: 'POST', body: new URLSearchParams({ password: 'test' }), redirect: 'manual' });
cookie = (r.headers.get('set-cookie') || '').split(';')[0];
ok('вход с парола -> сесийна бисквитка (HttpOnly, SameSite=Strict)', r.status === 303 && /HttpOnly/.test(r.headers.get('set-cookie')) && /SameSite=Strict/.test(r.headers.get('set-cookie')));

// лимит на грешните пароли: важи само за адреса, който греши
const tryPw = (ip, password) => fetch(`${ST}/admin/login`, { method: 'POST', headers: { 'CF-Connecting-IP': ip }, body: new URLSearchParams({ password }), redirect: 'manual' });
for (let i = 0; i < 10; i++) await tryPw('203.0.113.5', 'x');
ok('след 10 грешни пароли адресът се спира (дори с вярна парола)', (await tryPw('203.0.113.5', 'test')).status === 429);
ok('екипът от друг адрес влиза нормално', (await tryPw('198.51.100.7', 'test')).status === 303);
for (let i = 0; i < 10; i++) await tryPw(`2001:db8:0:1::${i + 1}`, 'x');
ok('IPv6: смяна на адреса в същата мрежа не заобикаля лимита', (await tryPw('2001:db8:0:1:aaaa::9', 'test')).status === 429 && (await tryPw('2001:db8:0:2::1', 'test')).status === 303);

// 1) Автоматизиран браузър (navigator.webdriver = true): не се брои
const b1 = await chromium.launch(exe);
const p1 = await b1.newPage();
await p1.goto(SITE + '/'); await wait(1500);
ok('автоматизиран браузър (webdriver) не изпраща събития', ((await totals()).t.pv || 0) === 0 && !((await totals()).t.filtered));
await b1.close();

// 2) „Истински“ посетител
const b = await chromium.launch({ ...exe, args: ['--disable-blink-features=AutomationControlled', '--autoplay-policy=no-user-gesture-required'] });
// Headless Chrome се представя като „HeadlessChrome“ и сървърът го филтрира; тук се представяме като обикновен Chrome.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const UAM = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, userAgent: UA });
const page = await ctx.newPage();
const errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const reqs = []; page.on('request', (q) => { if (q.url().startsWith(ST)) reqs.push(q.url()); });
await page.goto(SITE + '/'); await wait(800);
const cookiesSite = await ctx.cookies(SITE);
const storage = await page.evaluate(() => ({ ls: localStorage.length, ss: sessionStorage.length, cookie: document.cookie }));
ok('посетителят няма бисквитки и записи в хранилището', cookiesSite.length === 0 && storage.ls === 0 && storage.ss === 0 && storage.cookie === '', JSON.stringify(storage));
await page.click('.main-nav a[href*="vaprosi-i-otgovori"]'); await page.waitForLoadState('load'); await wait(800);
await page.goto(SITE + '/video/edno-reshenie-video-01-samo-vednazh/', { referer: 'https://www.google.com/' }); await wait(500);
await page.click('[data-play]'); await page.waitForSelector('video'); await wait(1500);
await page.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.play(); v.currentTime = Math.max(0, v.duration - 1); });
await wait(2500);
let { t, j } = await totals();
ok('3 преглеждания (начало, въпроси, видео)', t.pv === 3, JSON.stringify(t));
ok('2 посещения (вътрешният преход не е ново посещение)', t.visit === 2);
ok('видео: 1 стартиране, 1 гледане докрай', t.vstart === 1 && t.vdone === 1);
ok('гледане докрай отчита ангажирано преглеждане', t.engaged === 1);
const src = j.dims.filter((x) => x.metric === 'visit' && x.dim === 'source').map((x) => x.val).sort();
ok('източници: direct и google.com', JSON.stringify(src) === JSON.stringify(['direct', 'google.com']), JSON.stringify(src));
ok('няма грешки в конзолата (CSP и др.)', errors.length === 0, errors.join(' | '));

// 3) Мобилен посетител от Instagram кампания
const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: UAM });
const mp = await mctx.newPage();
await mp.goto(SITE + '/narachnik/riskove/?utm_source=instagram'); await wait(1200);
({ t, j } = await totals());
const dev = j.dims.filter((x) => x.metric === 'visit' && x.dim === 'device').map((x) => `${x.val}:${x.n}`).sort();
ok('мобилно устройство се отчита като телефон', dev.includes('mobile:1'), dev.join(','));
ok('кампания utm_source=instagram', j.dims.some((x) => x.dim === 'source' && x.val === 'utm:instagram'));

// 3б) Интерактивни ситуации и преминаване между материали
const play = async (slug, last) => {
  const sp = await ctx.newPage(); sp.on('pageerror', (e) => errors.push(String(e)));
  await sp.goto(`${SITE}/situacii/${slug}/`); await wait(500);
  for (let i = 0; i < 90; i++) {
    const end = await sp.evaluate(() => document.querySelector('#dots,#steps')?.lastElementChild.classList.contains('now'));
    if (end || (last && i >= last)) break;
    await sp.evaluate(() => { const v = (x) => x.getBoundingClientRect().height; window.__n ||= {}; const day = [...document.querySelectorAll('.d.ev:not(.open)')].filter(v);
      const a = [...document.querySelectorAll('main button:not([disabled])')].filter((x) => v(x) && !['calm', 'tCalm', 'tTimer', 'restart'].includes(x.id) && !x.matches('.d.ev') && !/Отначало|Друг избор|Опитай друг/.test(x.textContent));
      const x = a.sort((m, n) => (__n[m.textContent] || 0) - (__n[n.textContent] || 0))[0] || day[0]; if (x) { __n[x.textContent] = (__n[x.textContent] || 0) + 1; x.click(); } });
    await wait(250);
  }
  await wait(300); return sp;
};
await (await play('s03-vsichki-piyat')).close();
let sp = await play('s08-smesvane', 1);
await sp.close();
({ t, j } = await totals());
const sit = (m) => Object.fromEntries(j.dims.filter((x) => x.metric === m && x.dim === 'situation').map((x) => [x.val.slice(0, 3), x.n]));
ok('ситуация, изиграна докрай: 1 започната, 1 завършена', sit('sstart').s03 === 1 && sit('sdone').s03 === 1, JSON.stringify([sit('sstart'), sit('sdone')]));
ok('ситуация, прекъсната след първата стъпка: започната, но не завършена', sit('sstart').s08 === 1 && !sit('sdone').s08);
const s1 = await ctx.newPage();
const s1url = (await (await fetch(SITE + '/sitemap.xml')).text()).match(/\/situacii\/(s01[^/]*)\//)[1];
await s1.goto(`${SITE}/situacii/${s1url}/`); await wait(500);
await s1.evaluate(() => { const el = document.querySelector('[data-stage]').parentElement; for (const s of ['choice', 'better', 'better']) el.dispatchEvent(new CustomEvent('scenario:stage', { detail: { stage: s } })); });
await Promise.all([s1.waitForNavigation(), s1.evaluate(() => { const a = document.createElement('a'); a.href = '../../narachnik/sotsialen-natisk/'; document.body.append(a); a.click(); })]); await wait(600);
({ t, j } = await totals());
ok('ситуация 1 се отчита по същия начин', sit('sstart').s01 === 1 && sit('sdone').s01 === 1);
ok('преминаване ситуация > наръчник', t.next === 1 && sit('next').s01 === 1 && j.dims.some((x) => x.dim === 'flow' && x.val === 'situacii>narachnik'), JSON.stringify(j.dims.filter((x) => x.metric === 'next')));
await s1.close();

// 4) Изключване на браузъра на екипа
await mp.goto(SITE + '/?er-stats=off'); await wait(600);
await mp.goto(SITE + '/kontakti/'); await wait(600);
const before = t.pv;
({ t } = await totals());
ok('?er-stats=off изключва този браузър', t.pv === before, `${before} -> ${t.pv}`);
const oc = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UAM }), op = await oc.newPage();
const oreq = []; op.on('request', (q) => { if (q.url().startsWith(ST)) oreq.push(q.url()); });
await op.goto(SITE + '/pravna-informatsiya/'); await wait(500);
const stat = () => op.$eval('[data-stats-status]', (e) => (e.hidden ? '' : e.textContent));
const s0 = await stat(); oreq.length = 0;
await op.click('a[href^="?er-stats=off"]'); await wait(700);
const s1t = await stat(), u1 = op.url(), ls1 = await op.evaluate(() => Object.entries(localStorage).join());
await op.goto(SITE + '/video/'); await wait(700);
ok('отказ от „Правна информация“: помни се и няма връзка с брояча', /включена\.$/.test(s0) && /изключена\.$/.test(s1t) && !u1.includes('er-stats') && ls1 === 'er-stats-off,1' && oreq.length === 0, [s0, s1t, u1, ls1, oreq.length].join(' | '));
await op.goto(SITE + '/pravna-informatsiya/'); await op.click('a[href^="?er-stats=on"]'); await wait(700);
ok('повторно включване: записът се изтрива и броенето тръгва', (await op.evaluate(() => localStorage.length)) === 0 && oreq.some((x) => x.endsWith('/e')));
await op.screenshot({ path: '/tmp/prav-on.png', fullPage: true }); await oc.close();
({ t } = await totals());

// 5) Публичният брояч във футъра
// нов посетител (без кеширан отговор от /public, който се кешира 5 минути)
const cctx = await b.newContext({ viewport: { width: 1280, height: 900 }, userAgent: UA });
const cp = await cctx.newPage();
await cp.goto(SITE + '/za-proekta/'); await wait(1500);
const counter = await cp.evaluate(() => { const c = document.querySelector('[data-stats-counter]'); return c && !c.hidden ? c.textContent.trim() : null; });
({ t } = await totals());
// броячът се зарежда успоредно със собственото посещение, затова може да е с 1 по-малко
ok('броячът във футъра показва реалния брой посещения', !!counter && [t.visit, t.visit - 1].some((n) => counter.endsWith(' ' + n.toLocaleString('bg-BG'))), counter);
await cp.screenshot({ path: '/tmp/footer.png', clip: await cp.evaluate(() => { const r = document.querySelector('.site-footer__legal').getBoundingClientRect(); return { x: 0, y: r.top + scrollY - 10, width: innerWidth, height: r.height + 30 }; }), fullPage: true });

// 5б) Едно идване = едно посещение; вътрешните страници и презареждането не го увеличават; ново идване = +1
const vc = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UAM }), vp = await vc.newPage();
const v0 = (await totals()).t.visit;
await vp.goto(SITE + '/'); await wait(500);
for (const q of ['a[href*="/situacii/"], a[href="situacii/"]', 'a[href*="narachnik/"]']) { await Promise.all([vp.waitForNavigation(), vp.evaluate((s) => document.querySelector(s).click(), q)]); await wait(500); }
await vp.reload(); await wait(500);
const v1 = (await totals()).t.visit;
await vp.close(); const vp2 = await vc.newPage(); await vp2.goto(SITE + '/video/'); await wait(500);
const v2 = (await totals()).t.visit;
ok('„Общо посещения“: идване с 2 вътрешни страници и презареждане = 1, повторно идване = още 1', v1 - v0 === 1 && v2 - v1 === 1, [v0, v1, v2].join(' > '));
ok('надписът е „Общо посещения“', /^Общо посещения: \d/.test(counter || ''), counter);
await vc.close(); ({ t } = await totals());

// 6) Ботове и чужди сайтове
r = await fetch(`${ST}/e`, { method: 'POST', headers: { Origin: SITE, 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' }, body: JSON.stringify({ t: 'pv', p: '/', e: 1, d: 'desktop' }) });
r = await fetch(`${ST}/e`, { method: 'POST', headers: { Origin: 'https://spam.example', 'User-Agent': 'Mozilla/5.0 Chrome/120' }, body: JSON.stringify({ t: 'pv', p: '/', e: 1, d: 'desktop' }) });
r = await fetch(`${ST}/e`, { method: 'POST', headers: { Origin: SITE, 'User-Agent': 'Mozilla/5.0 Chrome/120' }, body: '{"t":"pv","p":"<script>"}' });
const pvBefore = t.pv;
({ t, j } = await totals());
ok('бот, чужд сайт и невалидни данни се филтрират', t.pv === pvBefore && t.filtered >= 3, JSON.stringify(j.dims.filter((x) => x.metric === 'filtered')));

// 7) Админ панел и експорт
const actx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const ap = await actx.newPage();
await ap.goto(ST + '/admin');
await ap.fill('input[name=password]', 'test'); await ap.click('button[type=submit]');
await ap.waitForSelector('.kpi b'); await wait(800);
await ap.click('[data-preset=all]'); await wait(1000);
const kpi = await ap.$$eval('.kpi', (els) => els.map((e) => e.textContent.trim()));
ok('таблото показва показателите', kpi.length === 9, kpi.join(' | '));
await ap.screenshot({ path: '/tmp/admin.png', fullPage: true });
const raw = Buffer.from(await (await fetch(`${ST}/admin/export?kind=daily&from=2000-01-01`, { headers: { cookie } })).arrayBuffer());
const csv = raw.toString('utf8');
ok('CSV експорт по дни (UTF-8 с BOM за Excel)', raw[0] === 0xEF && raw[1] === 0xBB && csv.includes('Дата;Посещения') && csv.split('\r\n').length >= 3, csv.split('\r\n').slice(0, 2).join(' / '));
fs.writeFileSync('/tmp/export-summary.csv', await (await fetch(`${ST}/admin/export?kind=summary&from=2000-01-01`, { headers: { cookie } })).text());
const pub = await (await fetch(`${ST}/public`)).json();
ok('/public дава само общия брой', Object.keys(pub).join() === 'visits,since' && pub.visits === t.visit, JSON.stringify(pub));
await b.close();

for (const [s, n, i] of results) console.log(`${s} ${n}${i ? '  [' + i + ']' : ''}`);
const fails = results.filter((x) => x[0] === 'FAIL').length;
console.log(`\n${results.length - fails}/${results.length} проверки минаха`);
process.exit(fails ? 1 : 0);
