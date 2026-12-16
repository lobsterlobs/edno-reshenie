#!/usr/bin/env python3
"""Превръща относителните адреси във фрагментите (content/pages/*.html) в адреси от корена:
   ../../narachnik/riskove/index.html#x  ->  /narachnik/riskove/#x
   ../assets/v-91d0cc2ad8/img/a.svg      ->  /assets/img/a.svg
Така един фрагмент не зависи от дълбочината на страницата и от режима (preview/production)."""
import json, re, os, sys
ASSET = 'assets/v-91d0cc2ad8/'
def conv(prefix, v):
    if not v.startswith(prefix):
        return v
    p = v[len(prefix):]
    if p.startswith(ASSET):
        return '/assets/' + p[len(ASSET):]
    p = re.sub(r'(^|/)index\.html(?=$|#)', r'\1', p)
    return '/' + p
for f in sorted(os.listdir('content/pages')):
    if not f.endswith('.json'):
        continue
    rec = json.load(open('content/pages/' + f, encoding='utf-8'))
    if 'mainFile' not in rec:
        continue
    depth = len([x for x in rec['route'].split('/') if x])
    prefix = './' if depth == 0 else '../' * depth
    path = 'content/' + rec['mainFile']
    html = open(path, encoding='utf-8').read()
    def rep(m):
        attr, val = m.group(1), m.group(2)
        if attr == 'srcset':
            val = ', '.join(' '.join([conv(prefix, part.split(' ')[0])] + part.split(' ')[1:]) for part in val.split(', '))
        else:
            val = conv(prefix, val)
        return f' {attr}="{val}"'
    html2 = re.sub(r' (href|src|srcset|data-[a-z-]+)="([^"]*)"', rep, html)
    open(path, 'w', encoding='utf-8').write(html2)
    rec['links'] = 'root'
    json.dump(rec, open('content/pages/' + f, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('ok')
