#!/usr/bin/env python3
"""Възстановява изходния вид на наръчника: content/handbook/NN-<раздел>.html
   - цитатите   <sup class="cite">...N...</sup>  ->  [[N]]
   - фигурите   <figure>...v-09...</figure>      ->  {{visual:v-09}}  (или {{visual:v-09|Друг надпис}})
и метаданните на разделите (източници, свързани материали, дата) в content/handbook/chapters.json."""
import json, re, os

C = 'content'
vis = {v['file']: v for v in json.load(open(f'{C}/visuals.json', encoding='utf-8'))}
chap = json.load(open(f'{C}/handbook/chapters.json', encoding='utf-8'))

def rel(html):
    out = []
    for href, kind in re.findall(r'<li><a href="([^"]*)" data-related="([a-z]+)">', html):
        if kind == 'qa' and '#q-' in href:
            out.append({'type': 'qa', 'ref': href.split('#q-')[1], 'via': 'index'})
        elif kind == 'scenario':
            out.append({'type': 'scenario', 'ref': href.strip('/').split('/')[-1]})
        else:
            out.append({'type': kind, 'ref': href.strip('/').split('/')[-1]})
    return out

for c in chap['chapters']:
    slug = c['slug']
    rec = json.load(open(f'{C}/pages/narachnik--{slug}.json', encoding='utf-8'))
    m = open(f'{C}/pages/narachnik--{slug}.html', encoding='utf-8').read()
    a = m.find('<div class="prose">\n        ') + len('<div class="prose">\n        ')
    b = m.find('\n<h2 id="iztochnitsi">')
    body = m[a:b]
    body = re.sub(r'<sup class="cite"><a href="#iztochnik-(\d+)" aria-label="Източник \1">\1</a></sup>', r'[[\1]]', body)
    def fig(mm):
        f = re.search(r'/img/visuals/([^"]+)\.svg" alt="([^"]*)"', mm.group(0))
        cap = re.search(r'<figcaption>(.*?)\. <a ', mm.group(0)).group(1)
        v = vis[f.group(1)]
        assert f.group(2) == v['alt'], slug
        title = v.get('name') or v['title']
        return '{{visual:%s}}' % v['id'] if cap == title else '{{visual:%s|%s}}' % (v['id'], cap)
    body = re.sub(r'<figure class="figure">.*?</figure>', fig, body, flags=re.S)
    srcs = []
    for n, url, url2, title, note in re.findall(r'<li id="iztochnik-(\d+)" data-url="([^"]*)"><a href="([^"]*)" rel="noopener external">(.*?)</a>(.*?)</li>', m):
        assert url == url2
        srcs.append({'url': url, 'title': title, 'note': note})
    c.update({
        'file': f'{c["n"]:02d}-{slug}.html',
        'description': rec['meta']['description'],
        'updated': rec['meta'].get('modified'),
        'readMinutes': int(re.search(r'около (\d+) мин', m).group(1)),
        'sources': srcs,
        'related': rel(m[m.find('<nav class="related"'):]),
    })
    open(f'{C}/handbook/{c["file"]}', 'w', encoding='utf-8').write(body)
json.dump(chap, open(f'{C}/handbook/chapters.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('ok', [c['file'] for c in chap['chapters']])
