#!/usr/bin/env python3
"""Black-box baseline. MUTATES an isolated, freshly seeded demo instance."""
import json, os, urllib.request, urllib.error, argparse
parser=argparse.ArgumentParser(); parser.add_argument('--confirm-test-db',action='store_true',help='Confirm this is an isolated resettable base seed environment'); args=parser.parse_args()
if not args.confirm_test_db: parser.error('Use --confirm-test-db only on a fresh isolated base seed test database.')
BASE=os.getenv('BASE_URL','http://localhost:8000').rstrip('/')
def req(method,path,body=None,token=None,expect=200):
    h={'Accept':'application/json'}
    if token: h['Authorization']='Bearer '+token
    data=None if body is None else json.dumps(body).encode()
    if data is not None:h['Content-Type']='application/json'
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE+path,data=data,headers=h,method=method),timeout=15) as r: status=r.status; raw=r.read()
    except urllib.error.HTTPError as e:status=e.code;raw=e.read()
    assert status==expect, f'{method} {path}: expected {expect}, got {status}'
    return json.loads(raw)
def login(name,admin=False):return req('POST','/admin/auth/login' if admin else '/auth/login',{'username':name,'password':'DemoOnly123!'})['access_token']
def stock(s='S001-1'):return req('GET','/skus/'+s+'/stock')['stock']
assert req('GET','/health')['status']=='ok'
u=login('demo01'); other=login('demo02'); admin=login('admin',True); support=login('support',True)
assert req('GET','/products?page_size=100')['total']==6
assert req('GET','/products/P001')['name']=='通勤保温杯'
assert stock()==36 and stock('S001-3')==0
req('GET','/admin/orders',token=u,expect=403)
req('PUT','/admin/skus/S001-1/stock',{'stock':1,'reason':'forbidden'},support,expect=403)
assert stock()==36
req('PUT','/cart/items/S001-1',{'quantity':2},u)
assert req('GET','/cart',token=u)['total_cents']==15800
body={'items':[{'sku_id':'S001-1','quantity':2}]}
order=req('POST','/orders',body,u,201); oid=order['id']; path='/orders/'+oid
assert order['total_cents']==15800 and order['status']=='PENDING_PAYMENT' and stock()==34
req('GET',path,token=other,expect=404)
assert req('GET','/admin'+path,token=admin)['id']==oid
assert req('POST',path+'/pay',token=u)['status']=='PAID'
req('POST',path+'/pay',token=u,expect=409)
assert stock()==34
assert req('POST','/admin'+path+'/ship',{'carrier':'小满模拟快递','tracking_no':'TEST-'+oid},support)['status']=='SHIPPED'
assert req('POST',path+'/confirm-delivery',token=u)['status']=='DELIVERED'
case=req('POST','/after-sales',{'order_id':oid,'reason':'商品不符合预期'},u,201); cp='/admin/after-sales/'+case['id']+'/review'; review={'decision':'APPROVED','reason':'模拟收货'}
assert req('POST',cp,review,support)['status']=='APPROVED' and stock()==36
req('POST',cp,review,support,expect=409)
assert stock()==36
assert req('GET',path,token=u)['status']=='REFUNDED'
req('POST','/orders',{'items':[{'sku_id':'S001-3','quantity':1}]},u,409)
req('POST','/orders',{'items':[{'sku_id':'S001-1','quantity':0}]},u,422)
assert stock()==36
order=req('POST','/orders',{'items':[{'sku_id':'S001-1','quantity':1}]},u,201); path='/orders/'+order['id']+'/cancel'
assert stock()==35
assert req('POST',path,token=u)['status']=='CANCELLED' and stock()==36
req('POST',path,token=u,expect=409)
assert stock()==36
print('PASS: catalog, auth, cart, order, state guards, cross-user isolation, shipping, after-sales, stock, cancellation')
