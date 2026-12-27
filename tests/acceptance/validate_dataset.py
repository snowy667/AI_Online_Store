#!/usr/bin/env python3
"""Validate packaged base seed without dependencies."""
import json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
d=json.loads((root/'datasets/base-commerce/seed.json').read_text(encoding='utf-8'))
for key,count in {'products':6,'skus':18,'users':12,'orders':20,'order_items':20,'shipments':10,'after_sales':0}.items():
    assert len(d[key])==count, key
    assert len({r['id'] for r in d[key]})==count, key
u={r['id']:r for r in d['users']}; p={r['id']:r for r in d['products']}; s={r['id']:r for r in d['skus']}; o={r['id']:r for r in d['orders']}
assert sum(x['role']=='CUSTOMER' for x in u.values())==10
assert len({x['username'] for x in u.values()})==12
assert s['S001-1']['stock']==36 and s['S001-1']['price_cents']==7900
assert all(x['product_id'] in p and x['stock']>=0 and x['price_cents']>=0 for x in s.values())
assert sum(x['stock']==0 for x in s.values())==6
assert sum(0<x['stock']<=5 for x in s.values())==6
for item in d['order_items']:
    assert item['order_id'] in o and item['sku_id'] in s and item['quantity']>0
    assert item['product_name']==p[s[item['sku_id']]['product_id']]['name']
for order in o.values():
    assert u[order['user_id']]['role']=='CUSTOMER'
    assert order['total_cents']==sum(i['quantity']*i['unit_price_cents'] for i in d['order_items'] if i['order_id']==order['id'])
    shipments=[x for x in d['shipments'] if x['order_id']==order['id']]
    assert len(shipments)==int(order['status'] in ('SHIPPED','DELIVERED'))
    if shipments: assert bool(shipments[0]['delivered_at'])==(order['status']=='DELIVERED')
for state in ['PENDING_PAYMENT','PAID','SHIPPED','DELIVERED']: assert sum(x['status']==state for x in o.values())==5
for product in p.values(): assert (root/'datasets/base-commerce'/product['image_url'].lstrip('/')).is_file()
print('PASS: base seed counts, IDs, foreign keys, order amounts, statuses, stock, assets')
