(function () {
  var container = document.getElementById('kita-cards');
  if (!container) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // カードの見た目:白背景カード、枠線と文字は濃い青 #00418e 系、角丸、控えめな余白
  var style = document.createElement('style');
  style.textContent = [
    '#kita-cards{display:flex;flex-direction:column;gap:10px;overflow:hidden}',
    '.kita-card{display:block;box-sizing:border-box;background:#fff;border:1px solid #00418e;color:#00418e;border-radius:10px;padding:10px 12px;text-decoration:none;overflow:hidden}',
    '.kita-card:hover{background:#f2f7fd}',
    '.kita-acct{display:flex;align-items:center;gap:4px;font-weight:700;font-size:.92em}',
    '.kita-acct svg{width:.85em;height:.85em;flex:none}',
    '.kita-text{display:block;margin-top:4px;font-size:.95em;line-height:1.55}',
    '.kita-time{display:block;text-align:right;font-size:.8em;opacity:.75;margin-top:4px}',
    '.kita-flip{transform-origin:bottom;animation:kita-flip .75s ease-in forwards}',
    '@keyframes kita-flip{0%{transform:perspective(700px) rotateX(0deg);opacity:1}55%{transform:perspective(700px) rotateX(56deg);opacity:1}100%{transform:perspective(700px) rotateX(84deg);opacity:0}}',
    '.kita-collapse{overflow:hidden;transition:height 1s cubic-bezier(.25,.9,.3,1.18)}',
    '.kita-in{transition:margin-top 1s cubic-bezier(.25,.9,.3,1.18),opacity 1s ease,background-color 1.8s ease}',
    '@media (prefers-reduced-motion: reduce){.kita-flip{animation:none!important}.kita-collapse,.kita-in{transition:none!important}}'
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
  var INTERVAL = 5000;
  var FLIP_MS = 750;
  var SLIDE_MS = 1000;
  var TINT_MS = 1800;
  var TINT_COLOR = '#d8e5f6';
  var items = [];
  var next = 0;
  var busy = false;

  // 切り替え中、コンテナの高さを現在の値で固定し、セクションの高さを一定に保つ
  function lockHeight() {
    container.style.height = container.offsetHeight + 'px';
  }
  function unlockHeight() {
    container.style.height = '';
  }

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
      // 新しいカードが上からスライドして入るのと同時に、
      // めくり済みのカードの高さを同じ速さで畳む。
      // 入場時は薄いネイビーの色味が付き、約1.8秒かけて白に戻る。
      card.classList.add('kita-in');
      card.style.backgroundColor = TINT_COLOR;
      container.insertBefore(card, container.firstChild);
      var hNew = card.offsetHeight;
      var hOld = last.offsetHeight;
      card.style.marginTop = (-hNew) + 'px';
      card.style.opacity = '0';
      last.classList.add('kita-collapse');
      last.style.height = hOld + 'px';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          card.style.marginTop = '0px';
          card.style.opacity = '1';
          card.style.backgroundColor = '#ffffff';
          last.style.height = '0px';
        });
      });
      setTimeout(function () {
        last.remove();
        card.style.marginTop = '';
        card.style.opacity = '';
        // 切り替え完了後にコンテナの高さの固定を解除する
        unlockHeight();
        busy = false;
      }, SLIDE_MS + 50);
      setTimeout(function () {
        card.classList.remove('kita-in');
        card.style.backgroundColor = '';
      }, TINT_MS + 50);
    }

    if (reduced) {
      // アニメーションなしで即時入れ替え
      last.remove();
      insertNew();
      return;
    }
    // 切り替え開始前にコンテナの高さを測って明示的に固定する
    lockHeight();
    // 一番下のカードが「めくり」で退場する。底辺を軸に奥へ倒れ込む。
    // 55%までは不透明のまま 56deg まで回転し、最後に 84deg＋透明になる。
    last.classList.add('kita-flip');
    setTimeout(function () {
      insertNew();
    }, FLIP_MS);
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
