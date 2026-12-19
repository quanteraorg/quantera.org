/* Google Analytics 4, only after the visitor accepts (founder decision, 19 Dec 2026). Loaded by every page.
   - Nothing is requested from Google and no cookie is set until the visitor presses Accept.
   - The choice is kept in localStorage (q_ga: "yes" or "no") and can be changed in Settings on any later visit.
   - Global Privacy Control and Do Not Track always win: no prompt, no Google Analytics. Visitors who already turned
     statistics off (q_priv: "essential") are not asked either.
   - Advertising features are off. Page addresses are rebuilt from a short list of safe parts, because the app keeps
     its page in the part after "#" (which Google ignores) and sign-in links can carry tokens there. */
(function () {
  'use strict';
  var ID = 'G-M6882Y55Z5', LIVE = 'quanteraorg.vercel.app', OFF = 'ga-disable-' + ID;
  // App pages whose second part is public content (a ticker, a lesson, a study). Any other second part is dropped.
  var DETAIL = { asset: 1, trade: 1, report: 1, valuation: 1, lesson: 1, research: 1 };
  var loaded = false, last = '', bar = null;

  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function signal() { return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1'; }
  function choice() { var v = read('q_ga'); return v === 'yes' || v === 'no' ? v : null; }
  function allowed() { return !signal() && choice() === 'yes'; }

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
  function title(p) { return p.indexOf('/app/') === 0 ? 'App: ' + p.slice(5) : document.title; }
  function gtag() { window.dataLayer.push(arguments); }

  function load() {
    if (loaded || location.hostname !== LIVE) return; // previews and local copies never count as visits
    loaded = true; last = path();
    window.dataLayer = window.dataLayer || [];
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    // The address must be set before "js": Google sends the first page view as soon as it starts.
    gtag('set', { page_location: location.origin + last + campaign(), page_title: title(last), page_referrer: document.referrer.split(/[?#]/)[0] });
    gtag('js', new Date());
    gtag('config', ID, { allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: 34128000, cookie_flags: 'SameSite=Lax;Secure' });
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
    try { localStorage.setItem('q_ga', JSON.stringify(v)); } catch (e) { /* storage blocked: the choice lasts for this page only */ }
    if (bar) { bar.remove(); bar = null; }
    if (v === 'yes' && !signal()) {
      window[OFF] = false;
      if (loaded) gtag('consent', 'update', { analytics_storage: 'granted' }); else load();
    } else {
      window[OFF] = true;
      if (loaded) gtag('consent', 'update', { analytics_storage: 'denied' });
      clearCookies();
    }
  }

  function ask() {
    var st = document.createElement('style');
    st.textContent = '.qga{position:fixed;z-index:55;left:50%;bottom:16px;transform:translateX(-50%);width:min(680px,calc(100% - 24px));box-sizing:border-box;display:flex;align-items:center;gap:12px 18px;padding:14px 16px;border-radius:14px;background:var(--s1);color:var(--tx);border:1px solid var(--ln);box-shadow:0 10px 34px rgba(0,0,0,.22);font-size:14px;line-height:1.5}' +
      '.qga p{margin:0;flex:1}.qga div{display:flex;gap:8px;flex:none}.qga a{color:inherit;text-decoration:underline}' +
      '.qga button{font:inherit;font-weight:600;min-height:44px;min-width:92px;padding:8px 16px;border-radius:10px;border:1px solid var(--mu);background:transparent;color:var(--tx);cursor:pointer}.qga button:hover{border-color:var(--tx)}' +
      'html.is-phone .qga{bottom:calc(84px + env(safe-area-inset-bottom,0px))}@media(max-width:560px){.qga{flex-direction:column;align-items:stretch}.qga button{flex:1}}@media print{.qga{display:none}}';
    document.head.appendChild(st);
    bar = document.createElement('section'); bar.className = 'qga'; bar.setAttribute('aria-label', 'Analytics cookies');
    bar.innerHTML = '<p>Can we use Google Analytics cookies to see how Quantera is used? No ads. The site works the same either way. <a href="/cookies">Details</a></p><div><button type="button" data-v="no">Decline</button><button type="button" data-v="yes">Accept</button></div>';
    bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) set(b.getAttribute('data-v')); });
    document.body.appendChild(bar);
  }

  window.QGA = { allowed: allowed, set: set };
  if (allowed()) load();
  else if (signal()) clearCookies();
  else if (!choice() && read('q_priv') !== 'essential') ask();
})();
