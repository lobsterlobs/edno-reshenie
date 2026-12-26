/* ЕДНО РЕШЕНИЕ - статистика без бисквитки.
 * Не ползва бисквитки, не създава идентификатори; записва в браузъра само отказа, ако посетителят го избере,
 * и не събира цифрови отпечатъци. Изпраща само обобщаеми събития:
 *   pv  - разглеждане на страница (адрес, дали е начало на посещение, домейн на източника, вид устройство)
 *   en  - ангажирано разглеждане (поне 30 s видима страница или превъртане до края)
 *   ss  - започната интерактивна ситуация;  sc - стигнат последният ѝ етап
 *   vs  - стартирано видео;  vc - видео, изгледано поне 90%
 * Работи само на домейните от data-domains (работната версия и тестовете не се броят).
 * Отказ в този браузър: ?er-stats=off (включване: ?er-stats=on) - връзките са в „Правна информация“; ползва се и от екипа.
 */
(function () {
  'use strict';
  var me = document.currentScript;
  if (!me || !window.fetch) return;
  var EP = (me.getAttribute('data-endpoint') || '').replace(/\/$/, '');
  // Основа на адресите (напр. /edno-reshenie при GitHub Pages без домейн): маха се, за да са еднакви числата и след домейна.
  var BASE = me.getAttribute('data-base') || '';
  function clean(p) { p = p.replace(/index\.html$/, ''); return BASE && p.indexOf(BASE + '/') === 0 ? p.slice(BASE.length) : p; }
  var DOMAINS = (me.getAttribute('data-domains') || '').split(',');
  var host = location.hostname;
  var counter = document.querySelector('[data-stats-counter]');

  // Публичният брояч във футъра (само показване, без никакво събиране на данни).
  function showCounter() {
    if (!counter || !EP) return;
    fetch(EP + '/public', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || typeof j.visits !== 'number' || j.visits < 1) return;
      var out = counter.querySelector('[data-stats-total]');
      if (out) out.textContent = j.visits.toLocaleString('bg-BG');
      counter.hidden = false;
    }).catch(function () {});
  }
  if (DOMAINS.indexOf(host) === -1) return;            // работна версия, localhost, тестове

  // Отказ от статистиката (за всеки посетител, от „Правна информация“). Помни се само в този браузър.
  // При отказ няма никаква връзка с брояча - нито събития, нито общото число във футъра.
  var off = false, saved = true, q = null;
  try {
    q = new URLSearchParams(location.search).get('er-stats');
    if (q === 'off') { off = true; localStorage.setItem('er-stats-off', '1'); }
    if (q === 'on') localStorage.removeItem('er-stats-off');
    off = localStorage.getItem('er-stats-off') === '1';
  } catch (e) { saved = false; }
  if (q === 'off' || q === 'on') {                     // за да не се сподели адресът с настройката
    try { var cu = new URL(location.href); cu.searchParams.delete('er-stats'); history.replaceState(history.state, '', cu.href); } catch (e) {}
  }
  var status = document.querySelector('[data-stats-status]');
  if (status) {
    status.textContent = off && !saved ? 'Браузърът не позволи отказът да се запомни. Статистиката е изключена само за това отваряне на страницата.'
      : off ? 'В този браузър статистиката е изключена.' : 'В този браузър статистиката е включена.';
    status.hidden = false;
  }
  if (off) return;
  showCounter();
  if (navigator.webdriver) return;                     // автоматизирани браузъри и тестове

  var path = clean(location.pathname);
  function send(o) {
    o.p = o.p || path;
    var body = JSON.stringify(o);
    if (navigator.sendBeacon && navigator.sendBeacon(EP + '/e', new Blob([body], { type: 'text/plain' }))) return;
    fetch(EP + '/e', { method: 'POST', body: body, keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain' } }).catch(function () {});
  }

  function device() {
    var coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    var w = Math.min(screen.width, screen.height);
    return coarse ? (w < 600 ? 'mobile' : 'tablet') : 'desktop';
  }
  function navType() {
    try { var n = performance.getEntriesByType('navigation')[0]; return n ? n.type : 'navigate'; } catch (e) { return 'navigate'; }
  }

  function start() {
    // Начало на посещение = дошъл отвън (търсачка, социална мрежа, директно), а не от друга страница на сайта.
    var ref = '', from = '', entry = 1;
    try { if (document.referrer) { var ru = new URL(document.referrer); ref = ru.hostname; if (ref === host) from = clean(ru.pathname); } } catch (e) {}
    if (ref === host) entry = 0;
    var nt = navType();
    if (nt === 'reload' || nt === 'back_forward') { entry = 0; from = ''; }
    var src = '';
    try { var u = new URLSearchParams(location.search); src = u.get('utm_source') || u.get('ref') || ''; } catch (e) {}
    send({ t: 'pv', e: entry, r: entry ? ref : '', s: entry ? src.slice(0, 40) : '', f: from === path ? '' : from, d: device() });

    // Ангажираност: 30 s видимо време или превъртане до края на страницата.
    var shown = 0, last = Date.now(), done = false;
    function tick() {
      if (done) return;
      if (document.visibilityState === 'visible') shown += Date.now() - last;
      last = Date.now();
      if (shown >= 30000) engaged();
    }
    function engaged() { if (done) return; done = true; send({ t: 'en' }); }
    var timer = setInterval(function () { tick(); if (done) clearInterval(timer); }, 2000);
    document.addEventListener('visibilitychange', function () { last = Date.now(); });
    window.addEventListener('scroll', function () {
      var h = document.documentElement;
      if (h.scrollHeight > h.clientHeight * 1.5 && h.scrollTop + h.clientHeight >= h.scrollHeight - 40 && shown > 8000) engaged();
    }, { passive: true });

    situation();

    // Видео: събитията на <video> не се разпространяват нагоре, затова се слушат във фазата на прихващане.
    if (!window.WeakSet) return;
    var started = new WeakSet(), finished = new WeakSet();
    function vid(el) {
      var box = el.closest && el.closest('[data-video-file]');
      var f = (box && box.getAttribute('data-video-file')) || el.currentSrc || el.src || '';
      return f.split('/').pop().replace(/\.(mp4|webm|m3u8)(\?.*)?$/, '').slice(0, 80);
    }
    document.addEventListener('play', function (ev) {
      var el = ev.target; if (!el || el.tagName !== 'VIDEO' || started.has(el)) return;
      started.add(el); send({ t: 'vs', v: vid(el), d: device() });
    }, true);
    // Епизод от YouTube: отчита се само пускането (бутонът „Пусни“). Гледането докрай се вижда в YouTube Studio.
    var ytStarted = false;
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-play]');
      if (!b || ytStarted || !b.closest('[data-video]')) return;
      ytStarted = true; send({ t: 'vs', v: path.split('/')[2] || 'youtube', d: device() });
    }, true);
    function maybeDone(ev) {
      var el = ev.target; if (!el || el.tagName !== 'VIDEO' || finished.has(el) || !started.has(el)) return;
      if (ev.type === 'ended' || (el.duration && el.currentTime / el.duration >= 0.9)) {
        finished.add(el); send({ t: 'vc', v: vid(el) }); engaged();
      }
    }
    document.addEventListener('timeupdate', maybeDone, true);
    document.addEventListener('ended', maybeDone, true);
  }

  // Интерактивни ситуации: по едно „започната“ и „завършена“ на отваряне. Чете се само на кой етап е историята;
  // кой избор е направен НЕ се изпраща.
  function situation() {
    if (!/^\/situacii\/[a-z0-9-]+\/$/.test(path)) return;
    var began = false, ended = false;
    function begin() { if (!began) { began = true; send({ t: 'ss', d: device() }); } }
    function finish() { if (!ended) { begin(); ended = true; send({ t: 'sc' }); } }
    var steps = document.querySelector('#dots, #steps');
    if (steps && steps.children.length) {              // ситуации 2-10: точките за етапите
      document.addEventListener('click', function (ev) {
        var b = ev.target.closest && ev.target.closest('main button');
        if (b && ['calm', 'tCalm', 'tTimer', 'restart'].indexOf(b.id) === -1) begin();
      }, true);
      new MutationObserver(function () {
        if (steps.lastElementChild && steps.lastElementChild.classList.contains('now')) finish();
      }).observe(steps, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    }
    document.addEventListener('scenario:stage', function (ev) {   // ситуация 1
      var s = ev.detail && ev.detail.stage;
      if (s && s !== 'situation') begin();
      if (s === 'better') finish();
    }, true);
  }

  if (document.prerendering) document.addEventListener('prerenderingchange', start, { once: true });
  else start();
})();
