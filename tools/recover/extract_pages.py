#!/usr/bin/env python3
"""Еднократно възстановяване: чете готовия сайт от частния линк (папка preview/)
и записва данните за общата рамка (content/site.json) и записи за всяка страница.
Пуска се от корена на проекта:  python3 tools/recover/extract_pages.py <preview-dir>
"""
import json, os, re, sys, glob, html

PREV = sys.argv[1].rstrip('/') + '/'
OUT = 'content'
SITE = 'https://ednoreshenie.bg'

def rd(p):
    return open(PREV + p, encoding='utf-8').read()

def route_of(path):
    if path == 'nachalo.html':
        return ''
    return path[:-len('index.html')]

def meta(f, name, prop=False):
    k = 'property' if prop else 'name'
    m = re.search(r'<meta %s="%s" content="([^"]*)"' % (k, re.escape(name)), f)
    return m.group(1) if m else None

BUNDLES = {}
for name in os.listdir('src/scripts'):
    BUNDLES[open('src/scripts/' + name, encoding='utf-8').read()] = name[:-len('.min.js')]

def page_record(path):
    f = rd(path)
    r = route_of(path)
    rec = {'route': r}
    rec['section'] = re.search(r'data-section="([^"]*)"', f).group(1)
    hdr = f[f.find('<header class="site-header"'):f.find('</header>')]
    m = re.search(r'<a href="[^"]*?([a-z-]*)/index\.html" aria-current="page">', hdr)
    rec['navCurrent'] = m.group(1) if m else None
    tb = f[f.find('<nav class="tabbar"'):]
    tb = tb[:tb.find('</nav>')]
    m = re.search(r'<a href="[^"]*?([a-z-]*)/index\.html" aria-current="page">', tb)
    rec['tabCurrent'] = m.group(1) if m else None
    title = re.search(r'<title>(.*?)</title>', f, re.S).group(1)
    md = {
        'title': title,
        'description': meta(f, 'description'),
        'canonical': re.search(r'<link rel="canonical" href="([^"]*)"', f).group(1)[len(SITE):],
        'ogType': meta(f, 'og:type', True),
        'ogTitle': meta(f, 'og:title', True),
        'ogImage': meta(f, 'og:image', True).replace(SITE, ''),
        'ogImageAlt': meta(f, 'og:image:alt', True),
    }
    tw = meta(f, 'twitter:title')
    if tw != md['ogTitle']:
        md['twitterTitle'] = tw
    if meta(f, 'og:image:width', True) is None:
        md['ogImageSize'] = False
    mt = meta(f, 'article:modified_time', True)
    if mt:
        md['modified'] = mt
    rec['meta'] = md
    if 'data-always' in f[:f.find('</head>')]:
        rec['robotsAlways'] = True
    rec['ld'] = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', f, re.S)]
    js = re.findall(r'<script>(.*?)</script>', f, re.S)[-1]
    rec['script'] = BUNDLES[js]
    a = f.find('<main')
    b = f.find('</main>') + len('</main>\n')
    rec['main'] = f[a:b]
    return rec

def site_json():
    f = rd('kontakti/index.html')
    nav = re.findall(r'<li><a href="\.\./([^"]*)index\.html">([^<]*)</a></li>', f[f.find('<nav class="main-nav"'):f.find('</nav>', f.find('<nav class="main-nav"'))])
    ids = [r.rstrip('/') for r, _ in nav]
    foot = f[f.find('<footer'):f.find('</footer>')]
    about_nav = foot[foot.find('aria-label="За сайта"'):]
    about = re.findall(r'<li><a href="\.\./([^"]*)index\.html">([^<]*)</a></li>', about_nav)
    legal = re.findall(r'<p>(.*?)</p>', foot[foot.find('site-footer__legal'):])
    org = re.search(r'<p>([^<]*)<br><a href="mailto:([^"]*)">', foot)
    tag = re.findall(r'<p>(.*?)</p>', foot)[0]
    helpd = f[f.find('<dialog class="sheet sheet--help"'):f.find('</dialog>')]
    em = re.search(r'<a class="emergency" href="tel:(\d+)">\s*<span class="emergency__number">[^<]*</span>\s*<span class="emergency__text"><strong>(.*?)</strong> (.*?)</span>', helpd, re.S)
    lines = re.findall(r'<li><a href="tel:([^"]*)"><span class="help-lines__number">(.*?)</span><span class="help-lines__text"><strong>(.*?)</strong>(.*?)</span></a></li>', helpd)
    hl = re.findall(r'<li><a href="\.\./([^"]*)index\.html"><strong>(.*?)</strong><span>(.*?)</span></a></li>', helpd)
    note = re.search(r'<p class="sheet__note">(.*?)</p>', helpd).group(1)
    mored = f[f.find('<dialog class="sheet sheet--more"'):]
    ml = re.findall(r'<li><a href="\.\./([^"]*)index\.html"><strong>(.*?)</strong></a></li>', mored)
    tb = f[f.find('<nav class="tabbar"'):]
    tb = tb[:tb.find('</nav>')]
    tabs = re.findall(r'<a href="([^"]*)"( data-dialog-open="([^"]*)")?>\s*<svg.*?</svg>\s*<span>(.*?)</span>', tb, re.S)
    tabbar = []
    for href, _, dlg, label in tabs:
        if dlg:
            tabbar.append({'id': 'more', 'icon': 'more', 'label': label, 'dialog': dlg})
        else:
            r = href[3:-len('index.html')]
            tabbar.append({'id': r.rstrip('/'), 'icon': r.rstrip('/'), 'label': label, 'route': r})
    help_route = re.search(r'class="btn btn--signal help-button" href="\.\./([^"]*)index\.html"', f).group(1)
    return {
        'name': 'ЕДНО РЕШЕНИЕ',
        'tagline': tag,
        'organization': {'name': org.group(1), 'email': org.group(2)},
        'mainNav': [{'id': i, 'route': r, 'label': l} for i, (r, l) in zip(ids, nav)],
        'helpRoute': help_route,
        'footer': {'aboutLinks': [{'route': r, 'label': l} for r, l in about], 'legal': legal},
        'tabbar': tabbar,
        'emergency': {'number': em.group(1), 'title': em.group(2), 'text': em.group(3)},
        'helpLines': [{'tel': t, 'number': n, 'name': nm, 'note': no} for t, n, nm, no in lines],
        'helpPanelLinks': [{'route': r, 'label': l, 'note': n} for r, l, n in hl],
        'helpPanelNote': note,
        'morePanelLinks': [{'route': r, 'label': l} for r, l in ml],
    }

if __name__ == '__main__':
    os.makedirs(OUT + '/pages', exist_ok=True)
    json.dump(site_json(), open(OUT + '/site.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    paths = ['nachalo.html'] + sorted(p[len(PREV):] for p in glob.glob(PREV + '**/index.html', recursive=True) if p != PREV + 'index.html')
    n = 0
    for p in paths:
        f = rd(p)
        if 'site-header' not in f:
            continue
        rec = page_record(p)
        slug = rec['route'].strip('/').replace('/', '--') or 'home'
        main = rec.pop('main')
        open(OUT + '/pages/%s.html' % slug, 'w', encoding='utf-8').write(main)
        rec['mainFile'] = 'pages/%s.html' % slug
        json.dump(rec, open(OUT + '/pages/%s.json' % slug, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
        n += 1
    print('pages', n)
