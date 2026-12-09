(function () {
  'use strict';

  // 「北のみなさんのつぶやき」の表示シーケンス。
  // 表示直後は一番新しいツイート1件だけを表示し、5秒ごとに次の
  // ツイートが一番上から入って既存カードを下へ押し出す。4枚に
  // 達するまでは下のカードを消さずに増やし（1→2→3→4枚）、
  // 4枚に達した後は一番下のカードを opacity だけのフェードアウト
  // （0.6秒）で先に消してから、新しいカードを上からスライド
  // させて押し出す2段階の巡回を行う。リストの最後まで行ったら
  // 先頭に戻ってループする。新しいカードのスライドは transform
  // だけの FLIP で行う。コンテナの高さは最も高い4枚分で常時固定
  // するので、1枚の間もページがズレない。
  // キーワード切替：keywords.json が読めた場合のみ、#kita-cards の
  // 直前に「すべて」「阿寒岳」「阿寒」「釧路」のチップ行を出す。
  // ボタンを押すと対象のリストに切り替え、ローテーションを最初
  // （1件表示）からやり直す。keywords.json が読めなければ
  // ボタン行を出さず、従来どおり tweets.json のみで表示する。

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
    '.kita-acct{display:flex;align-items:center;gap:6px;font-weight:700;font-size:.92em;flex:1 1 auto;min-width:0}',
    '.kita-head{display:flex;justify-content:space-between;align-items:center;gap:8px}',
    '.kita-acct a{color:inherit;text-decoration:none;display:inline-flex;align-items:center;gap:6px}',
    '.kita-acct a:hover{text-decoration:underline}',
    '.kita-acct svg{width:14px;height:14px;flex:none}',
    '.kita-text{display:block;margin-top:4px;font-size:.95em;line-height:1.55;color:#55677c}',
    '.kita-time{flex:none;white-space:nowrap;font-size:.85em;color:#8a97a8}',
    '.kita-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}',
    '.kita-chip{border:1px solid #648cba;background:#fff;color:#648cba;border-radius:999px;padding:4px 14px;font-size:.9em;cursor:pointer}',
    '.kita-chip.is-active{background:#648cba;color:#fff}',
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
  var allItems = [];
  var keywordLists = null;
  var idx = 0;
  var busy = false;
  var timer = null;
  var runId = 0;
  var resizeBound = false;
  var chips = [];

  function gapPx() {
    var gap = window.getComputedStyle(container).columnGap;
    return gap ? parseFloat(gap) || GAP_PX : GAP_PX;
  }

  // 最も高い4枚分の高さを測り、コンテナの高さを常時固定する。
  function reserveHeight() {
    var probe = container.cloneNode(false);
    probe.style.visibility = 'hidden';
    probe.style.position = 'absolute';
    probe.style.pointerEvents = 'none';
    probe.style.height = 'auto';
    probe.style.width = container.clientWidth + 'px';
    document.body.appendChild(probe);
    var heights = [];
    items.forEach(function (t) {
      var card = makeCard(t);
      probe.appendChild(card);
      heights.push(card.offsetHeight);
    });
    document.body.removeChild(probe);
    heights.sort(function (a, b) { return b - a; });
    var top = heights.slice(0, VISIBLE);
    var total = top.reduce(function (sum, h) { return sum + h; }, 0);
    var h = total + gapPx() * (top.length - 1);
    container.style.height = h + 'px';
  }

  // 新しいカードを一番上から入れる。transform だけの FLIP で、
  // 既存カードを下へ押し出す。入ったカードには薄いネイビーの
  // 色味が付き、約1.8秒で白に戻る。
  function prependTop(next) {
    var card = makeCard(next);
    if (reduced) {
      container.insertBefore(card, container.firstChild);
      busy = false;
      return;
    }
    var existing = Array.prototype.slice.call(container.children);
    card.style.backgroundColor = TINT_COLOR;
    container.insertBefore(card, container.firstChild);
    var shift = card.offsetHeight + gapPx();
    // FLIP: 既存カードを「入る前の見た目の位置」に留める。
    existing.forEach(function (el) {
      el.style.transform = 'translateY(' + (-shift) + 'px)';
    });
    // 新しいカードはコンテナの上端の外側から入ってくる。
    card.style.transform = 'translateY(' + (-shift) + 'px)';
    requestAnimationFrame(function () {
      existing.forEach(function (el) { el.classList.add('kita-move'); });
      card.classList.add('card-arrive');
      requestAnimationFrame(function () {
        existing.forEach(function (el) { el.style.transform = 'translateY(0)'; });
        card.style.transform = 'translateY(0)';
        card.style.backgroundColor = '#ffffff';
      });
    });
    window.setTimeout(function () {
      existing.forEach(function (el) {
        el.classList.remove('kita-move');
        el.style.transform = '';
      });
      card.style.transform = '';
      busy = false;
    }, SLIDE_MS + 50);
    window.setTimeout(function () {
      card.classList.remove('card-arrive');
      card.style.backgroundColor = '';
    }, TINT_MS + 50);
  }

  // 4枚に満たない間は下のカードを消さずに増やし、4枚に達した
  // 後は一番下のカードを先にフェードアウトさせてから新しい
  // カードを上から入れる2段階の巡回を行う。
  function rotate() {
    if (busy || items.length <= 1) { return; }
    busy = true;
    var myRun = runId;
    var next = items[idx];
    idx = (idx + 1) % items.length;
    if (container.children.length < VISIBLE && container.children.length < items.length) {
      prependTop(next);
      return;
    }
    var last = container.lastElementChild;
    if (reduced || !last) {
      if (last) { last.remove(); }
      prependTop(next);
      return;
    }
    last.classList.add('kita-fade-out');
    window.setTimeout(function () {
      if (myRun !== runId) { return; }
      if (last.parentNode === container) { last.remove(); }
      prependTop(next);
    }, FADE_MS);
  }

  // ツイートの時刻を新しい順に並べるための値。date があればそれを、
  // 無ければ time（MM/DD HH:mm）を使う。
  function tweetTime(t) {
    if (t.date) { return new Date(t.date).getTime() || 0; }
    var m = /^(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(t.time || '');
    if (!m) { return 0; }
    return new Date(new Date().getFullYear(), +m[1] - 1, +m[2], +m[3], +m[4]).getTime();
  }

  function sortList(list) {
    return list.slice().sort(function (a, b) {
      return tweetTime(b) - tweetTime(a);
    });
  }

  // 指定したリストで表示を最初からやり直す（1件表示から開始）。
  function startList(list) {
    runId += 1;
    busy = false;
    items = list;
    if (timer) { window.clearInterval(timer); timer = null; }
    container.innerHTML = '';
    if (!items.length) { return; }
    if (reduced) {
      // アニメーションなしで最初から4枚表示する。
      items.slice(0, VISIBLE).forEach(function (t) {
        container.appendChild(makeCard(t));
      });
      idx = VISIBLE % items.length;
      reserveHeight();
      timer = window.setInterval(rotate, INTERVAL_MS);
      return;
    }
    // 表示直後は一番新しいツイート1件だけ。
    container.appendChild(makeCard(items[0]));
    idx = 1 % items.length;
    reserveHeight();
    if (!resizeBound) {
      window.addEventListener('resize', reserveHeight);
      resizeBound = true;
    }
    timer = window.setInterval(rotate, INTERVAL_MS);
  }

  function setActiveChip(key) {
    chips.forEach(function (c) {
      var active = c.key === key;
      c.button.classList.toggle('is-active', active);
      c.button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  // #kita-cards の直前にキーワードのチップ行を挿入する。
  function buildChips() {
    var defs = [
      { key: 'all', label: 'すべて' },
      { key: 'akandake', label: '阿寒岳' },
      { key: 'akan', label: '阿寒' },
      { key: 'kushiro', label: '釧路' }
    ];
    var row = document.createElement('div');
    row.className = 'kita-chips';
    defs.forEach(function (def) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'kita-chip';
      button.textContent = def.label;
      button.setAttribute('aria-pressed', def.key === 'all' ? 'true' : 'false');
      if (def.key === 'all') { button.classList.add('is-active'); }
      button.addEventListener('click', function () {
        if (!keywordLists) { return; }
        var list = keywordLists[def.key];
        if (!list || !list.length) { list = allItems; }
        setActiveChip(def.key);
        startList(list);
      });
      chips.push({ key: def.key, button: button });
      row.appendChild(button);
    });
    container.parentNode.insertBefore(row, container);
  }

  fetch('tweets.json')
    .then(function (res) { return res.json(); })
    .then(function (data) {
      // tweets.json は配列そのものか {tweets:[...]} のどちらでも読む。
      var list = Array.isArray(data) ? data : (data.tweets || []);
      allItems = sortList(list);
      if (!allItems.length) { return; }
      fetch('keywords.json')
        .then(function (res) {
          if (!res.ok) { throw new Error('keywords.json not found'); }
          return res.json();
        })
        .then(function (kw) {
          keywordLists = { all: allItems };
          ['akandake', 'akan', 'kushiro'].forEach(function (key) {
            var arr = kw ? kw[key] : null;
            keywordLists[key] = Array.isArray(arr) ? sortList(arr) : [];
          });
          buildChips();
          startList(allItems);
        })
        .catch(function () { startList(allItems); })
    })
    .catch(function () { /* tweets.json が読めなければ表示なし */ });
})();
