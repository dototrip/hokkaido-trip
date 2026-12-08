(function () {
  var container = document.getElementById('kita-cards');
  if (!container) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // カードの見た目:白背景カード、枠線と文字は濃い青 #00418e 系、角丸、控えめな余白
  var style = document.createElement('style');
  style.textContent = [
    '#kita-cards{display:flex;flex-direction:column;gap:10px;overflow:hidden}',
    '.kita-card{display:block;background:#fff;border:1px solid #00418e;color:#00418e;border-radius:10px;padding:10px 12px;text-decoration:none;overflow:hidden}',
    '.kita-card:hover{background:#f2f7fd}',
    '.kita-acct{display:flex;align-items:center;gap:4px;font-weight:700;font-size:.92em}',
    '.kita-acct svg{width:.85em;height:.85em;flex:none}',
    '.kita-text{display:block;margin-top:4px;font-size:.95em;line-height:1.55}',
    '.kita-time{display:block;text-align:right;font-size:.8em;opacity:.75;margin-top:4px}',
    '.kita-out{opacity:0!important;transition:opacity .5s ease}',
    '.kita-in{transition:margin-top 1.1s ease-out,opacity 1.1s ease-out}',
    '@media (prefers-reduced-motion: reduce){.kita-out,.kita-in{transition:none!important}}'
  ].join('\n');
  document.head.appendChild(style);

  // 小さな外部リンクアイコン (SVG)
  var ICON = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 2.5h5v5M9.5 2.5 3 9"/></svg>';

  function makeCard(t) {
    var a = document.createElement('a');
    a.className = 'kita-card';
    a.href = t.url;
    a.target = '_blank';
    a.rel = 'noopener';
    var acct = document.createElement('span');
    acct.className = 'kita-acct';
    acct.textContent = t.acct;
    acct.insertAdjacentHTML('beforeend', ICON);
    var text = document.createElement('span');
    text.className = 'kita-text';
    text.textContent = t.text;
    var time = document.createElement('span');
    time.className = 'kita-time';
    time.textContent = t.time;
    a.appendChild(acct);
    a.appendChild(text);
    a.appendChild(time);
    return a;
  }

  var VISIBLE = 4;
  var INTERVAL = 4500;
  var FADE_MS = 500;
  var SLIDE_MS = 1100;
  var items = [];
  var next = 0;
  var busy = false;

  function rotate() {
    if (busy || !items.length || !container.childElementCount) return;
    busy = true;
    var last = container.lastElementChild;
    var incoming = items[next % items.length];
    next += 1;

    function insertNew() {
      var card = makeCard(incoming);
      if (reduced) {
        container.insertBefore(card, container.firstChild);
        busy = false;
        return;
      }
      // (2) 新しいカードが上からスライドして入り、既存を押し出す
      card.classList.add('kita-in');
      container.insertBefore(card, container.firstChild);
      var h = card.offsetHeight;
      card.style.marginTop = (-h) + 'px';
      card.style.opacity = '0';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          card.style.marginTop = '0px';
          card.style.opacity = '1';
        });
      });
      setTimeout(function () {
        card.classList.remove('kita-in');
        card.style.marginTop = '';
        card.style.opacity = '';
        busy = false;
      }, SLIDE_MS + 50);
    }

    if (reduced) {
      last.remove();
      insertNew();
      return;
    }
    // (1) 一番下のカードが約0.5秒でフェードアウトして消える
    last.classList.add('kita-out');
    setTimeout(function () {
      last.remove();
      insertNew();
    }, FADE_MS);
  }

  fetch('tweets.json')
    .then(function (res) {
      if (!res.ok) throw new Error('fetch failed');
      return res.json();
    })
    .then(function (data) {
      if (!Array.isArray(data) || !data.length) return;
      items = data;
      var n = Math.min(VISIBLE, items.length);
      for (var i = 0; i < n; i++) {
        container.appendChild(makeCard(items[i]));
      }
      next = n % items.length;
      if (items.length > VISIBLE) {
        setInterval(rotate, INTERVAL);
      }
    })
    .catch(function () {
      // 読み込みに失敗したら何も表示しない
    });
})();
