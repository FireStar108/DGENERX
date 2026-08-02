#!/usr/bin/env python3
"""Пересборка каталога из выгрузки retail.dgenerx.com.

Запуск из папки dgenerx-new:
    python3 tools/extract.py

Читает JSON-LD из ../retail.dgenerx.com/products/*.html,
пишет data/products.json и assets/js/products.js,
докачивает недостающие фото в assets/img/products/.
"""
import re, json, glob, os, hashlib, urllib.request, concurrent.futures

SRC = '../retail.dgenerx.com/products'
IMG = 'assets/img/products'

def parse():
    out = []
    for f in sorted(glob.glob(SRC + '/*.html')):
        if '?variant=' in f:            # дубли вариантов одного товара
            continue
        s = open(f, encoding='utf-8', errors='ignore').read()
        prod = None
        for m in re.finditer(r'type="application/ld\+json"[^>]*>(.*?)</script>', s, re.S):
            try: d = json.loads(m.group(1))
            except Exception: continue
            if d.get('@type') == 'Product': prod = d
        if not prod: continue
        cat = (prod.get('category') or '').split('/')
        off = prod.get('offers') or {}
        out.append({
            'slug': os.path.basename(f)[:-5],
            'name': prod.get('name', ''),
            'description': prod.get('description', ''),
            'brand': (prod.get('brand') or {}).get('name', ''),
            'sku': prod.get('sku', ''),
            'price': int(float(off.get('price') or 0)),
            'inStock': 'InStock' in (off.get('availability') or ''),
            'images': prod.get('image') or [],
            'category': cat[0] if cat else '',
            'subcategory': cat[1] if len(cat) > 1 else '',
        })
    return out

def fname(url): return hashlib.md5(url.encode()).hexdigest()[:16] + '.jpg'

def download(urls):
    os.makedirs(IMG, exist_ok=True)
    def grab(u):
        path = os.path.join(IMG, fname(u))
        if os.path.exists(path) and os.path.getsize(path): return
        req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})
        open(path, 'wb').write(urllib.request.urlopen(req, timeout=30).read())
    with concurrent.futures.ThreadPoolExecutor(12) as ex:
        list(ex.map(grab, urls))

if __name__ == '__main__':
    prods = parse()
    download(sorted({u for p in prods for u in p['images']}))
    for p in prods:
        p['localImages'] = [IMG + '/' + fname(u) for u in p['images']]
    os.makedirs('data', exist_ok=True)
    json.dump(prods, open('data/products.json', 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    slim = [{'slug': x['slug'], 'name': x['name'], 'desc': x['description'],
             'sku': x['sku'], 'price': x['price'], 'cat': x['category'],
             'sub': x['subcategory'], 'imgs': x['localImages'], 'stock': x['inStock']}
            for x in prods]
    open('assets/js/products.js', 'w', encoding='utf-8').write(
        'window.PRODUCTS = ' + json.dumps(slim, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('товаров:', len(prods))
