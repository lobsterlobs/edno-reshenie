#!/usr/bin/env python3
"""Еднократно възстановяване на структурираните данни (ситуации, видеа, въпроси, визуализации)
от записите на страниците в content/pages/. Пуска се от корена на проекта след extract_pages.py.
"""
import json, re, os, base64, urllib.parse

C = 'content'
def page(slug):
    d = json.load(open(f'{C}/pages/{slug}.json', encoding='utf-8'))
    d['main'] = open(f'{C}/{d["mainFile"]}', encoding='utf-8').read()
    return d
def dump(name, obj):
    json.dump(obj, open(f'{C}/{name}', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    open(f'{C}/{name}', 'a').write('\n')

def one(rx, s, flags=re.S):
    m = re.search(rx, s, flags)
    if not m:
        raise ValueError('no match: ' + rx[:80])
    return m.group(1)

# ---------- таксономия ----------
sit = page('situacii')
themes = re.findall(r'data-filter-value="([a-z0-9]+)" aria-pressed="false">([^<]*)</button>', sit['main'])
qa_idx = page('vaprosi-i-otgovori')
qa_topics = re.findall(r'data-filter-value="([a-z]+)" aria-pressed="false">([^<]*)</button>', qa_idx['main'])
res = page('resursi')
res_kinds = re.findall(r'data-filter-key="a" data-filter-value="([a-z]+)" aria-pressed="false">([^<]*)</button>', res['main'])
taxonomy = {
    'themes': [{'id': i, 'label': l} for i, l in themes],
    'qaTopics': [{'id': i, 'label': l} for i, l in qa_topics],
    'resourceKinds': [{'id': i, 'label': l} for i, l in res_kinds],
    'videoFormats': [
        {'id': 'short', 'label': 'Кратки видеа', 'cardClass': 'card--short', 'playerClass': 'player--short'},
        {'id': 'qa', 'label': 'Отговори от специалисти', 'cardClass': 'card--qa', 'playerClass': 'player--qa', '_note': 'Нов формат за 30-те видеа с отговори. Етикетът е работен и подлежи на одобрение.'},
        {'id': 'episode', 'label': 'Тематични епизоди', 'cardClass': 'card--episode', 'playerClass': 'player--episode', '_note': 'Нов формат за 4-те епизода. Етикетът е работен и подлежи на одобрение.'},
    ],
}
label_of = {i: l for i, l in themes}
id_of_label = {l: i for i, l in themes}
dump('taxonomy.json', taxonomy)

# ---------- търсачка (за описания) ----------
search = json.load(open(f'{C}/search-index.json', encoding='utf-8'))
search_by_url = {x['url']: x for x in search}

# ---------- ситуации ----------
scen = []
for m in re.finditer(r'<a class="card card--scenario" href="\.\./situacii/([^/]+)/index\.html" data-item data-a="([^"]*)" data-search="[^"]*">\s*<img src="[^"]*/scenarios/(s\d\d)-preview\.webp" alt="" width="(\d+)" height="(\d+)" loading="lazy">\s*<span class="card__kicker">Ситуация (\d+)</span>\s*<strong class="card__title">(.*?)</strong>', sit['main'], re.S):
    slug, a, sid, w, h, n, title = m.groups()
    s = search_by_url[f'situacii/{slug}/']
    meta = ', '.join(label_of[t] for t in a.split())
    summary = s['text'][:-(len(meta) + 1)] if s['text'].endswith(meta) else s['text']
    scen.append({'id': sid, 'slug': slug, 'n': int(n), 'title': title, 'themes': a.split(), 'summary': summary,
                 'layout': 'site' if sid == 's01' else 'standalone'})
dump('scenarios.json', scen)
scen_by_slug = {s['slug']: s for s in scen}

# ---------- свързани материали ----------
KIND = {'Ситуация': 'scenario', 'Наръчник': 'handbook', 'Въпрос': 'qa', 'Видео': 'video', 'Визуализация': 'visual', 'Страница': 'page'}
def related(html):
    out = []
    for href, kind, label, title in re.findall(r'<li><a href="([^"]*)" data-related="([a-z]+)"><span>([^<]*)</span><strong>(.*?)</strong></a></li>', html):
        p = re.sub(r'^(\.\./|\./)+', '', href)
        item = {'type': kind}
        if kind == 'qa' and '#q-' in p:
            item['ref'] = p.split('#q-')[1]
            item['via'] = 'index'
        else:
            item['ref'] = p.replace('index.html', '').strip('/').split('/')[-1]
            if kind == 'handbook' and '#' in p:
                item['ref'] = p.split('/')[1]
                item['anchor'] = p.split('#')[1]
        item['_label'] = label
        item['_title'] = title
        out.append(item)
    return out

# ---------- видеа ----------
vid_idx = page('video')
videos = []
for m in re.finditer(r'<a class="card card--video card--short" href="\.\./video/([^/]+)/index\.html" data-item data-a="([^"]*)" data-b="([^"]*)"', vid_idx['main']):
    slug, fmt, b = m.groups()
    p = page('video--' + slug)
    mm = p['main']
    pl = re.search(r'<div class="player player--short" data-video-file="[^"]*/media/video/([^"]+)" data-subtitles="([^"]*)" data-width="(\d+)" data-height="(\d+)" data-title="([^"]*)">', mm)
    vtt = pl.group(2)
    sub_file = None
    if vtt.startswith('data:text/vtt'):
        head, data = vtt.split(',', 1)
        raw = base64.b64decode(data) if ';base64' in head else urllib.parse.unquote(data).encode('utf-8')
        os.makedirs('public/media/subtitles', exist_ok=True)
        sub_file = slug + '.bg.vtt'
        open('public/media/subtitles/' + sub_file, 'wb').write(raw)
    ld = p['ld'][0]
    transcript = re.findall(r'<li>(.*?)</li>', one(r'<details class="transcript"><summary>Текст от видеото</summary><ol>(.*?)</ol></details>', mm))
    prose = one(r'<div class="prose">\s*<p>(.*?)</p>', mm)
    n = int(one(r'<p class="scenario__meta">Видео (\d+) от', mm))
    v = {
        'id': slug, 'n': n, 'format': fmt, 'status': 'published',
        'title': one(r'<h1>(.*?)</h1>', mm), 'description': prose,
        'themes': b.split(),
        'file': 'media/video/' + pl.group(1),
        'subtitles': 'media/subtitles/' + sub_file if sub_file else None,
        'width': int(pl.group(3)), 'height': int(pl.group(4)),
        'poster': 'img/posters/' + slug,
        'uploadDate': ld['uploadDate'], 'duration': ld['duration'],
        'transcript': transcript,
        'related': related(mm),
    }
    if p['meta']['description'] != prose:
        v['metaDescription'] = p['meta']['description']
    s = search_by_url.get(f'video/{slug}/')
    videos.append(v)
dump('videos.json', videos)

# ---------- въпроси и отговори ----------
qa = []
for grp in re.finditer(r'<section class="qa-group" data-filter-group><h2>(.*?)</h2>(.*?)</section>', qa_idx['main'], re.S):
    for d in re.finditer(r'<details class="qa" id="q-([^"]+)" data-item data-a="([^"]*)" data-search="[^"]*">\s*<summary><h3>(.*?)</h3></summary>\s*<div class="qa__body">\s*(.*?)\n    \n    \n    (<nav class="related".*?</nav>)?', grp.group(2), re.S):
        slug, topic, q, ans, rel = d.groups()
        p = page('vaprosi-i-otgovori--' + slug)
        item = {'id': slug, 'topic': topic, 'status': 'published', 'question': q, 'answer': ans,
                'updated': p['meta'].get('modified'), 'related': related(p['main']),
                'video': None}
        if related(rel or '') != item['related']:
            item['relatedIndex'] = related(rel or '')
        qa.append(item)
# Оригиналният ред (по него са FAQ-данните и „предишен/следващ“), а не редът по групи.
order = [e['url'].rstrip('/').split('/')[-1] for e in qa_idx['ld'][0]['mainEntity']]
qa.sort(key=lambda x: order.index(x['id']))
for x in qa:
    x['themes'] = one(r'href="\.\./vaprosi-i-otgovori/index\.html#q-%s" data-item data-a="qa" data-b="([^"]*)"' % x['id'], res['main']).split()
dump('qa.json', qa)

# ---------- визуализации ----------
visuals = []
cards = re.findall(r'(<figure class="card card--visual" id="(v-\d\d)" data-item data-a="visual" data-b="([^"]*)" data-search="([^"]*)">.*?</figure>)', res['main'], re.S)
for html, vid, b, srch in cards:
    p = page('resursi--' + vid)
    mm = p['main']
    img = one(r'<figure class="visual-page__figure"><img src="[^"]*/img/visuals/([^"]+)\.svg" alt="([^"]*)"', mm)
    alt = one(r'<figure class="visual-page__figure"><img src="[^"]*" alt="([^"]*)"', mm)
    name = one(r'data-lightbox-name="([^"]*)"', html)
    meta_line = one(r'<p class="scenario__meta"><a href="[^"]*">Ресурси</a> / (.*?)</p>', mm)
    text = one(r'<div class="visual-page__text">\s*<div class="prose">(.*?)</div>', mm)
    goal = re.search(r'<p class="visual-page__goal">(.*?)</p>', mm)
    source = re.search(r'<p class="visual-page__source">(.*?)</p>', mm)
    v = {
        'id': vid, 'file': img, 'title': one(r'<h1>(.*?)</h1>', mm), 'themes': b.split(),
        'alt': alt, 'text': text,
        'goal': goal.group(1) if goal else None,
        'related': related(mm),
        'source': source.group(1) if source else None,
        'kicker': meta_line,
    }
    if name != v['title']:
        v['name'] = name
    visuals.append(v)
dump('visuals.json', visuals)
print('themes', len(themes), 'scenarios', len(scen), 'videos', len(videos), 'qa', len(qa), 'visuals', len(visuals))
