"""Client integration tests with a mocked Supabase API. No credentials or live backend."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
import json, time, re
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(root)))
thread=Thread(target=server.serve_forever,daemon=True);thread.start()
origin=f'http://127.0.0.1:{server.server_port}'
seed={'id':'11111111-1111-4111-8111-111111111111','title':'Korean — Version 1','language':'Korean','version':'Version 1','broadcaster':'','credits':'','description':'Unverified version','lyrics':'','subtitles':'','legacy_url':'https://example.com/one.opus','asset_path':None,'published':True,'sort_order':1,'created_at':'2026-01-01T00:00:00Z','updated_at':'2026-01-01T00:00:00Z'}
rows=[dict(seed)];state={'admin':True};serial=0;storage_ops=[]
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS'}
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    # Allow Playwright's test-only evaluation helpers; production pages retain CSP.
    context=browser.new_context(bypass_csp=True)
    context.route('**/config.js',lambda route:route.fulfill(status=200,content_type='text/javascript',body='export const CONFIG={supabaseUrl:"https://mock.supabase.co",publicKey:"sb_publishable_mock"};'))
    def api(route):
        global serial
        req=route.request;url=req.url;method=req.method
        def send(value,status=200):route.fulfill(status=status,content_type='application/json',headers=headers,body=json.dumps(value))
        if method=='OPTIONS':route.fulfill(status=204,headers=headers);return
        if '/auth/v1/token?' in url:send({'access_token':'mock-admin-token','refresh_token':'mock-refresh','expires_in':3600,'user':{'id':'mock-user'}});return
        if '/auth/v1/logout' in url:send({});return
        if '/rpc/is_admin' in url:send(state['admin']);return
        if '/functions/v1/audio-link' in url:send({'url':'https://example.com/one.opus','expiresIn':3600});return
        if '/rest/v1/dubs' in url:
            if method=='GET':send(rows);return
            if method=='POST':
                data=json.loads(req.post_data)
                if isinstance(data,list):
                    for r in data:
                        if not any(x['id']==r['id'] for x in rows):rows.append({**r,'updated_at':'2026-01-01T00:00:00Z'})
                    send(None);return
                serial+=1;data['updated_at']=f'2026-01-02T00:00:{serial:02d}Z';rows.append(data);send([data]);return
            m=re.search(r'id=eq\.([0-9a-f-]+)',url);item=next((r for r in rows if m and r['id']==m.group(1)),None)
            if method=='PATCH':
                if not item:send([]);return
                item.update(json.loads(req.post_data));serial+=1;item['updated_at']=f'2026-01-03T00:00:{serial:02d}Z';send([item]);return
            if method=='DELETE':
                if item:rows.remove(item)
                send([item] if item else []);return
        if '/storage/v1/object/' in url:storage_ops.append((method,url));send({});return
        send({'message':'Unexpected test request '+url},500)
    context.route('https://mock.supabase.co/**',api)
    page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(origin+'/admin.html');page.locator('#email').fill('admin@example.com');page.locator('#password').fill('test-password');page.locator('#login-form button').click();page.locator('#workspace').wait_for(state='visible')
    page.get_by_role('button',name='Korean — Version 1',exact=True).click();page.locator('#title').fill('Korean — EBS (test label)');page.locator('#lyrics').fill('<img src=x onerror=alert(1)> reviewed text');page.locator('#subtitles').fill('WEBVTT\n\n00:00.000 --> 00:02.000\nHello there.');page.locator('#rights').check();page.get_by_role('button',name='Save recording',exact=True).click();page.wait_for_function("document.querySelector('#status').textContent.includes('Saved as published')")
    assert rows[0]['title']=='Korean — EBS (test label)'
    page.get_by_role('button',name='Unpublish saved recording',exact=True).click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('Unpublished.')");assert not rows[0]['published']
    page.locator('#new').click();page.locator('#title').fill('Test fandub');page.locator('#language').fill('Indonesian');page.locator('#audio-file').set_input_files({'name':'test.opus','mimeType':'audio/ogg','buffer':b'OggS-test-fixture'});page.locator('#rights').check();page.get_by_role('button',name='Save recording',exact=True).click();page.wait_for_function("document.querySelector('#status').textContent.includes('Saved as draft')");assert len(rows)==2 and rows[1]['published'] is False
    first_asset=rows[1]['asset_path'];assert first_asset.endswith('.opus') and rows[1]['legacy_url'] is None
    page.locator('#audio-file').set_input_files({'name':'replacement.opus','mimeType':'audio/ogg','buffer':b'OggS-replacement-fixture'});page.locator('#rights').check();page.get_by_role('button',name='Save recording',exact=True).click();page.wait_for_function("document.querySelector('#audio-file').value === ''");assert rows[1]['asset_path']!=first_asset
    assert len([x for x in storage_ops if x[0]=='POST'])==2
    assert len([x for x in storage_ops if x[0]=='DELETE'])==1
    page.once('dialog',lambda dialog:dialog.accept('DELETE'));page.get_by_role('button',name='Delete saved recording…',exact=True).click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('Recording deleted.')");assert len(rows)==1
    # Public rendering must treat text as text and synchronize captions.
    rows[0]['published']=True
    public=context.new_page();public.on('pageerror',lambda e:errors.append(str(e)));public.goto(origin+'/index.html');public.get_by_role('heading',name='Korean — EBS (test label)',exact=True).wait_for()
    public.get_by_text('Lyrics / transcript',exact=True).click();assert public.locator('#catalog img').count()==0
    assert '<img src=x' in public.locator('#catalog details').inner_text()
    public.eval_on_selector('#catalog audio','a=>{a.currentTime=1;a.dispatchEvent(new Event("timeupdate"));}')
    assert public.get_by_label('Current subtitle',exact=True).inner_text()=='Hello there.'
    # Configured catalog failures must never reveal the static 35-entry fallback.
    public.route('https://mock.supabase.co/rest/v1/dubs**',lambda route:route.fulfill(status=503,headers=headers,content_type='application/json',body='{"message":"Test unavailable"}'))
    public.reload();public.wait_for_function("document.querySelector('#catalog-status').textContent.includes('could not be loaded')");assert public.locator('#catalog audio').count()==0
    page.locator('#logout').click();page.locator('#signin').wait_for(state='visible')
    state['admin']=False;page.locator('#email').fill('not-admin@example.com');page.locator('#password').fill('test-password');page.locator('#login-form button').click();page.wait_for_function("document.querySelector('#status').textContent.includes('not an administrator')");assert page.locator('#workspace').is_hidden()
    assert not errors,errors
    browser.close()
server.shutdown();server.server_close()
print('PASS: login, admin membership check, update, draft creation, unpublish, delete, safe text rendering, subtitle timing, configured-catalog failure, sign-out and non-admin rejection (mock API).')
