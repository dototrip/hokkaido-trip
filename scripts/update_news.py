#!/usr/bin/env python3
"""道東ニュース自動更新スクリプト（GitHub Actions用）

Google News RSSを取得し、サイト内蔵の更新ボタンと同じルールで
選別・整形して、index.html のニュース節を書き換える。
標準ライブラリのみ使用。
"""
import html
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

JST = timezone(timedelta(hours=9))

PLACES = ['道東', '釧路', '阿寒', '知床', '網走', '女満別']
EXCLUDE = ['死亡', '死去', '訃報', '逝去', '遺体', '殺人', '殺害', '逮捕', '容疑',
           '強盗', '窃盗', '詐欺', '暴行', 'ひき逃げ', '葬儀', '告別式', '書類送検',
           '起訴', '事件で', '事件の']
TRAVEL = ['観光', '旅行', '旅', 'イベント', '祭', 'イルミネーション', 'クリスマス',
          'グルメ', '味覚', '温泉', 'ホテル', '空港', '列車', '鉄道', 'JR', '道路',
          '通行止め', '天気', '雪', '積雪', '流氷', 'タンチョウ', 'マリモ', '登山',
          '湖', '湿原', '動物園', '市場', '朝市', '開催', '営業', '初出荷', '水揚げ',
          'ツアー', 'ガイド', 'カヌー', '運休', '遅延']
QUERIES = [
    '道東 OR 釧路 OR 阿寒 OR 知床 OR 網走 OR 女満別 when:7d',
    '(道東 OR 釧路 OR 阿寒 OR 知床 OR 網走 OR 女満別) (観光 OR イベント OR 天気 OR 雪 OR 交通 OR グルメ) when:7d',
]


def fetch_rss(query):
    url = ('https://news.google.com/rss/search?q=' + urllib.parse.quote(query)
           + '&hl=ja&gl=JP&ceid=JP:ja')
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def parse_items(xml_bytes):
    root = ET.fromstring(xml_bytes)
    items = []
    for it in root.iter('item'):
        def txt(tag):
            el = it.find(tag)
            return (el.text or '').strip() if el is not None and el.text else ''
        items.append({'title': txt('title'), 'link': txt('link'), 'date': txt('pubDate')})
    return items


def clean_title(raw):
    t = re.sub(r'\s+', ' ', raw or '').strip()
    dash = t.rfind(' - ')
    if dash > 10:
        t = t[:dash]
    pipe = t.rfind(' | ')
    if pipe > 10:
        t = t[:pipe]
    return t.strip()


def short_title(t):
    return t[:20] + '…' if len(t) > 22 else t


def travel_score(t):
    s = 0
    for w in TRAVEL:
        if w in t:
            s += 2
    for p in PLACES:
        if p in t:
            s += 1
    return s


def main(path='index.html'):
    merged = []
    seen = set()
    for q in QUERIES:
        try:
            items = parse_items(fetch_rss(q))
        except Exception as e:
            print(f'RSS取得失敗: {e}', file=sys.stderr)
            continue
        for it in items:
            title = clean_title(it['title'])
            if not title:
                continue
            if any(w in title for w in EXCLUDE):
                continue
            if not any(p in title for p in PLACES):
                continue
            key = re.sub(r'[\s、。・「」『』（）()]', '', title)
            if key in seen:
                continue
            seen.add(key)
            try:
                dt = parsedate_to_datetime(it['date']) if it['date'] else None
            except Exception:
                dt = None
            merged.append({'title': title, 'link': it['link'], 'dt': dt,
                           'score': travel_score(title)})
    if len(merged) < 3:
        print(f'記事が少なすぎるため更新しません（{len(merged)}件）', file=sys.stderr)
        return 1
    merged.sort(key=lambda x: (x['score'], x['dt'].timestamp() if x['dt'] else 0),
                reverse=True)
    top = merged[:15]

    lis = []
    for it in top:
        meta = ''
        if it['dt']:
            d = it['dt'].astimezone(JST)
            meta = f'<span class="news-meta">{d.month}/{d.day}</span>'
        title_e = html.escape(short_title(it['title']), quote=True)
        if it['link']:
            link_e = html.escape(it['link'], quote=True)
            a = f'<a href="{link_e}" target="_blank" rel="noopener">{title_e}</a>'
        else:
            a = f'<a>{title_e}</a>'
        lis.append(f'<li class="news-item">{a}{meta}</li>')
    new_block = '\n' + '\n'.join(lis) + '\n'

    with open(path, encoding='utf-8') as f:
        s = f.read()
    pat = re.compile(r'(<ul class="news-list is-collapsed" id="newsListUl">).*?(</ul>)',
                     re.S)
    if not pat.search(s):
        print('ニュース一覧の置換対象が見つかりません', file=sys.stderr)
        return 1
    s = pat.sub(lambda m: m.group(1) + new_block + m.group(2), s, count=1)

    now = datetime.now(JST)
    stamp = f'{now.year}年{now.month}月{now.day}日 {now.hour}:{now.minute:02d}更新'
    pat2 = re.compile(r'(<span class="live-updated" id="newsUpdated">).*?(</span>)', re.S)
    if pat2.search(s):
        s = pat2.sub(lambda m: m.group(1) + stamp + m.group(2), s, count=1)
    else:
        # 更新ボタン削除後の版では日時表示が無いので、見出し直後に挿入する
        anchor = '<h2 id="news">道東ニュース</h2>'
        if anchor not in s:
            print('ニュース見出しが見つかりません', file=sys.stderr)
            return 1
        ins = (anchor + '\n<div class="live-actions">'
               f'<span class="live-updated" id="newsUpdated">{stamp}</span></div>')
        s = s.replace(anchor, ins, 1)

    with open(path, 'w', encoding='utf-8') as f:
        f.write(s)
    print(f'ニュースを{len(top)}件に更新しました（{stamp}）')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'index.html'))
