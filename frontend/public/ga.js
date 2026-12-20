/* Google Analytics 4 without cookies, on unless refused (founder decision, 19 Dec 2026, replacing the Accept / Decline
   question of earlier that day). Loaded by every page.
   - Nothing is stored on the visitor's device: Google's _ga cookies are kept in this page's memory only (see
     memoryCookies), so a returning visitor, or one who opens a separate page, counts as new.
   - Off in Settings, for anyone who declined earlier (q_ga: "no") or turned statistics off (q_priv: "essential"),
     and whenever the browser sends Global Privacy Control or Do Not Track.
   - Advertising features are off. Page addresses are rebuilt from a short list of safe parts, because the app keeps
     its page in the part after "#" (which Google ignores) and sign-in links can carry tokens there. */
(function () {
  'use strict';
  var ID = 'G-M6882Y55Z5', LIVE = 'quanteraorg.vercel.app', OFF = 'ga-disable-' + ID;
  // App pages whose second part is public content (a ticker, a lesson, a study). Any other second part is dropped.
  var DETAIL = { asset: 1, trade: 1, report: 1, valuation: 1, lesson: 1, research: 1 };
  var loaded = false, last = '', now = null;

  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function signal() { return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1'; }
  function choice() { var v = now || read('q_ga'); return v === 'yes' || v === 'no' ? v : null; }
  function allowed() { var c = choice(); return !signal() && (c ? c === 'yes' : read('q_priv') !== 'essential'); }

  function path() {
    if (location.pathname !== '/') return location.pathname;
    var p = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
    if (!/^[a-z][a-z-]{0,30}$/.test(p[0])) return '/';
    return '/app/' + p[0] + (DETAIL[p[0]] && /^[\w.^=-]{1,90}$/.test(p[1] || '') ? '/' + p[1] : '');
  }
  function campaign() {
    var out = [];
    try {
      new URLSearchParams(location.search).forEach(function (v, k) {
        if (/^utm_(source|medium|campaign|content|term)$/.test(k)) out.push(k + '=' + encodeURIComponent(v.slice(0, 100)));
      });
    } catch (e) { /* very old browser */ }
    return out.length ? '?' + out.join('&') : '';
  }
  // The app changes document.title after the address, so on app pages it can still be the previous page's title.
  function title(p) { return p === '/' ? 'Home' : p.indexOf('/app/') === 0 ? 'App: ' + p.slice(5) : document.title; }
  function gtag() { window.dataLayer.push(arguments); }

  // Google's tag sends nothing if it can't write its cookies, so for names starting "_ga" document.cookie reads and
  // writes a plain object instead. Every other cookie goes to the browser as usual.
  function memoryCookies() {
    var real = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie'), mem = {};
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: function () {
        var r = real.get.call(document), m = Object.keys(mem).map(function (k) { return k + '=' + mem[k]; });
        return (r ? [r] : []).concat(m).join('; ');
      },
      set: function (v) {
        v = String(v); var i = v.indexOf('='), n = v.slice(0, i).trim();
        if (!/^_ga(_|$)/.test(n)) { real.set.call(document, v); return; }
        var ex = v.match(/;\s*expires=[^;]+/gi), age = /;\s*max-age=(-?\d+)/i.exec(v);
        var gone = age ? +age[1] <= 0 : !!ex && new Date(ex[ex.length - 1].split('=')[1]) < new Date();
        if (gone) delete mem[n]; else mem[n] = v.slice(i + 1).split(';')[0];
      }
    });
  }

  function load() {
    if (loaded || location.hostname !== LIVE) return; // previews and local copies never count as visits
    loaded = true; last = path();
    memoryCookies();
    window.dataLayer = window.dataLayer || [];
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    // The address must be set before "js": Google sends the first page view as soon as it starts.
    gtag('set', { page_location: location.origin + last + campaign(), page_title: title(last), page_referrer: document.referrer.split(/[?#]/)[0] });
    gtag('js', new Date());
    gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(s);
  }
  addEventListener('hashchange', function () {
    if (!loaded || !allowed()) return;
    var p = path(); if (p === last) return;
    gtag('set', { page_location: location.origin + p, page_title: title(p), page_referrer: location.origin + last });
    last = p;
    gtag('event', 'page_view');
  });

  function clearCookies() {
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (!/^_ga(_|$)/.test(n)) return;
      ['', ';domain=' + location.hostname, ';domain=.' + location.hostname].forEach(function (d) { document.cookie = n + '=;path=/;max-age=0' + d; });
    });
  }
  function set(v) {
    now = v;
    try { localStorage.setItem('q_ga', JSON.stringify(v)); } catch (e) { /* storage blocked: the choice lasts for this page only */ }
    if (allowed()) {
      window[OFF] = false;
      if (loaded) gtag('consent', 'update', { analytics_storage: 'granted' }); else load();
    } else {
      window[OFF] = true;
      if (loaded) gtag('consent', 'update', { analytics_storage: 'denied' });
    }
  }

  window.QGA = { allowed: allowed, set: set };
  clearCookies(); // left on the device by the version that asked first
  if (allowed()) load();
})();
