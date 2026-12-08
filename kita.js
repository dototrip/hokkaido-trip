(function () {
    
  'use strict';

  var INTERVAL_MS = 5000;
  var FADE_MS = 600;
  var SLIDE_MS = 1000;
  var TINT_MS = 1800;
  var VISIBLE = 4;
  var TINT_COLOR = '#d8e5f6';
  var GAP_PX = 10;

  var container = document.getElementById('kita-cards');
  if (!container) { return; }

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var style = document.createElement('style');
  style.textContent = [
    '#kita-cards{display:flex;flex-direction:column;gap:10px;overflow:hidden}',
    '.kita-card{border:1px solid #dfe4ee;background:#fff;border-radius:14px;padding:12px 14px;box-shadow:0 1px 3px rgba(16,42,67,.06);color:#00418e}',
    '.kita-card:hover{background:#f2f7fd}',
    '.kita-acct{display:flex;align-items:center;gap:6px;font-weight:700;font-size:.92em;flex:1 1 auto;min-width:0;}',
    '.kita-head{display:flex;justify-content:space-between;align-items:center;gap:8px}',
    '.kita-acct a{color:inherit;text-decoration:none;display:inline-flex;align-items:center;gap:6px}',
    '.kita-acct a:hover{text-decoration:underline}',
    '.kita-acct svg{width:14px;height:14px;flex:none}',
    '.kita-text{display:block;margin-top:4px;font-size:.95em;line-height:1.55;color:#55677c}',
    '.kita-time{flex:none;white-space:nowrap;font-size:.85em;color:#8a97a8}',
    '.kita-fade-out{animation:kita-fade-out .6s ease-out forwards}',
    '@keyframes kita-fade-out{from{opacity:1}to{opacity:0}}',
    '.kita-move{transition:transform 1s cubic-bezier(.22,1.16,.36,1)}',
    '.card-arrive{background-color:#d8e5f6;transition:transform 1s cubic-bezier(.22,1.16,.36,1),background-color 1.8s ease}',
    '@media (prefers-reduced-motion: reduce){.kita-fade-out{animation:none!important}.kita-move,.card-arrive{transition:none!important}}'
  ].join('\n');
  document.head.appendChild(style);

  var ICON = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3.5 2.5H2.5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V8.5M7 2h3v3M9.5 2.5L5 7"/></svg>';

  function makeCard(t) {
    var a = document.createElement('a');
    a.className = 'kita-card';
    a.href = t.url;
    a.target = '_blank';
    var head = document.createElement('div');
    head.className = 'kita-head';
    a.rel = 'noopener';
    var acct = document.createElement('span');
    acct.className = 'kita-acct';
  acct.innerHTML = '@' + String(t.acct || '').replace(/^@+/, '') + ' ' + ICON;
    var txt = document.createElement('span');
    txt.className = 'kita-text';
    txt.textContent = t.text;
    var time = document.createElement('time');
    time.className = 'kita-time';
    time.textContent = t.time;
  head.appendChild(acct);
  head.appendChild(time);
  a.appendChild(head);
    a.appendChild(txt);
    return a;
  }

  var items = [];
  var idx = 0;
  var busy = false;

  function gapPx() {
    var g = parseFloat(window.getComputedStyle(container).gap);
    return isFinite(g) && g > 0 ? g : GAP_PX;
  }

  function reserveHeight() {
    if (!items.length || !container.clientWidth) { return; }
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none;display:flex;flex-direction:column;gap:10px;';
    probe.style.width = container.clientWidth + 'px';
    document.body.appendChild(probe);
    var heights = items.map(function (it) {
      var card = makeCard(it);
      probe.appendChild(card);
      var h = card.offsetHeight;
      probe.removeChild(card);
      return h;
    });
    document.body.removeChild(probe);
    heights.sort(function (a, b) { return b - a; });
    var n = Math.min(VISIBLE, heights.length);
    var total = 0;
    for (var i = 0; i < n; i++) { total += heights[i]; }
    total += gapPx() * Math.max(0, n - 1);
    container.style.height = total + 'px';
  }

  function swapIn(next) {
    var before = [];
    Array.prototype.forEach.call(container.children, function (el) {
      before.push({ el: el, top: el.getBoundingClientRect().top });
    });
    var outgoing = container.lastElementChild;
    if (outgoing) { outgoing.remove(); }
    var card = makeCard(next);
    card.style.backgroundColor = TINT_COLOR;
    container.insertBefore(card, container.firstChild);
    var moved = [];
    card.style.transform = 'translateY(' + (-(card.offsetHeight + gapPx())) + 'px)';
    moved.push(card);
    before.forEach(function (rec) {
      if (rec.el === outgoing) { return; }
      var dy = rec.top - rec.el.getBoundingClientRect().top;
      if (dy) {
        rec.el.style.transform = 'translateY(' + dy + 'px)';
        moved.push(rec.el);
      }
    });
    requestAnimationFrame(function () {
      card.classList.add('card-arrive');
      moved.forEach(function (el) {
        if (el !== card) { el.classList.add('kita-move'); }
      });
      requestAnimationFrame(function () {
        moved.forEach(function (el) { el.style.transform = 'translateY(0)'; });
        card.style.backgroundColor = '#ffffff';
      });
    });
    window.setTimeout(function () {
      moved.forEach(function (el) {
        el.style.transform = '';
        el.classList.remove('kita-move');
      });
      busy = false;
    }, SLIDE_MS + 50);
    window.setTimeout(function () {
      card.classList.remove('card-arrive');
      card.style.backgroundColor = '';
    }, TINT_MS + 50);
  }

  function rotate() {
    if (busy || items.length <= VISIBLE) { return; }
    busy = true;
    var next = items[idx];
    idx = (idx + 1) % items.length;
    var last = container.lastElementChild;
    if (reduced || !last) {
      if (last) { last.remove(); }
      container.insertBefore(makeCard(next), container.firstChild);
      busy = false;
      return;
    }
    last.classList.add('kita-fade-out');
    window.setTimeout(function () { swapIn(next); }, FADE_MS);
  }

  fetch('tweets.json')
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (!Array.isArray(data) || !data.length) { return; }
      items = data.filter(function (t) { return t && t.text && t.acct && t.time; });
      if (!items.length) { return; }
      for (var i = 0; i < VISIBLE && i < items.length; i++) {
        container.appendChild(makeCard(items[i]));
      }
      idx = VISIBLE % items.length;
      reserveHeight();
      window.addEventListener('resize', reserveHeight);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { reserveHeight(); });
      }
      window.setInterval(rotate, INTERVAL_MS);
    })
    .catch(function () {});
})();
     
