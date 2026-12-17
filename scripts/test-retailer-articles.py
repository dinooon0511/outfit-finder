from importlib.machinery import SourceFileLoader
a=SourceFileLoader('articles','scripts/collect-retailer-articles.py').load_module()
p={'url':'https://example.com/p/opaque-id','name':'Jacket'}
assert a.existing(p) is None
assert a.existing({**p,'description':'Артикул: M349TR Цвет: чёрный'})=='M349TR'
assert a.page_sku(p,b'<script type="application/ld+json">{"@type":"Product","name":"Jacket","sku":"J-123"}</script>')=='J-123'
assert a.page_sku(p,b'<script type="application/ld+json">{"@type":"Product","name":"Other","sku":"X-123"}</script>') is None
assert a.page_sku(p,b'<meta property="product:retailer_item_id" content="123">') is None
assert a.page_sku(p,b'<span itemprop="sku">A123</span><span itemprop="sku">B123</span>') is None
print('Retailer article tests passed')

assert a.page_sku(p,'<div class="product-info"><dl><dt>Артикул</dt><dd>M345-01</dd></dl></div>'.encode())=='M345-01'
assert a.page_sku(p,b'<div class="recommendations"><div data-article="R123"></div></div>') is None
assert a.page_sku(p,b'<div class="product-info"><span data-product-article="A123"></span></div>')=='A123'
