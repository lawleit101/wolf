"""Test private bookmarks offline. All values are intentionally dummy credentials."""
import os
from types import SimpleNamespace
from playwright.sync_api import sync_playwright
from run import URL, Fake, API
from quick_test import BOX, TRIAL, LIVE

def scenario(browser, fragment, route, accept=True, expected_prompts=0):
    fake=Fake()
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    requests=[]; errors=[]; prompts=[]
    secret='dummy_private_only'
    ctx.add_init_script("""window.testClipboard=[];
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.testClipboard.push(text)}});
        window.atFirstCall=[];
        const realFetch=window.fetch;
        window.fetch=(...args)=>{window.atFirstCall.push(location.href);return realFetch(...args)};""")
    def handle(r):
        req=r.request
        url=req.url
        assert secret not in url and secret not in (req.post_data or '') and secret not in req.headers.get('referer','')
        if url.startswith(URL):
            return fake.handle(r)
        assert req.headers.get('authorization')=='Bearer '+secret
        for repo,alias in [(TRIAL,'book'),(LIVE,'book'),(BOX,'box')]:
            prefix='https://api.github.com/repos/'+repo
            if url.startswith(prefix):
                requests.append(repo)
                mapped=SimpleNamespace(url=API+alias+url[len(prefix):],post_data=req.post_data,
                                       post_data_json=req.post_data_json if req.post_data else None)
                return fake.handle(SimpleNamespace(request=mapped,fulfill=r.fulfill,abort=r.abort))
        raise AssertionError('unexpected destination')
    ctx.route('**/*',handle)
    p=ctx.new_page()
    p.set_default_timeout(5000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    def dialog(d):
        prompts.append(d.message)
        (d.accept if accept else d.dismiss)()
    p.on('dialog',dialog)
    p.goto(URL+'#'+fragment.replace('TOKEN',secret))
    def settle():
        for _ in range(500):
            if not p.evaluate('busy'):break
            p.wait_for_timeout(25)
        assert not p.evaluate('busy') and not errors,errors
        assert secret not in p.url and 't=' not in p.url
        assert secret not in p.content() and secret not in p.evaluate('JSON.stringify(window.atFirstCall)')
        assert secret not in p.evaluate('JSON.stringify(g)') and secret not in str(prompts)
    settle()
    assert len(prompts)==expected_prompts
    if route is None:
        assert not requests and not fake.batches
        if expected_prompts:
            assert p.evaluate('localStorage.getItem(TOKEN_KEY)')==secret
            assert p.get_attribute('#practice','aria-pressed')=='true'
            print('PASS live cancel: no requests or roll call; token retained')
        else:
            assert not p.evaluate('localStorage.getItem(TOKEN_KEY)')
            print('PASS malformed link stopped before network or storage')
    else:
        assert set(requests)=={route,BOX} and len(fake.batches)==1
        assert p.evaluate('localStorage.getItem(TOKEN_KEY)')==secret
        assert p.evaluate('g.formal')==(route==LIVE)
        assert p.evaluate('g.p')==-1
        assert p.is_visible('#forget')
        table=p.evaluate('g.id')
        p.click('#bookmarks summary')
        p.click('#copyPractice');p.click('#copyLive')
        assert p.evaluate('testClipboard')==[URL+'#t='+secret+'&mode='+v for v in ['practice','live']]
        p.reload();settle()
        assert p.evaluate('g.id')==table and len(fake.batches)==1 and len(prompts)==expected_prompts
        accept=False
        p.goto(URL+'#t='+secret+'&mode='+('live' if route==TRIAL else 'practice'))
        for _ in range(100):
            p.wait_for_timeout(30)
            try:
                if 't=' not in p.url and p.evaluate("typeof g !== 'undefined' && !!g"):break
            except Exception:
                pass
        settle()
        assert len(fake.batches)==1 and p.evaluate('g.id')==table and len(prompts)==expected_prompts+(route==TRIAL)
        if route==TRIAL:
            assert p.evaluate('g.book')==TRIAL
            accept=True
            requests.clear()
            if 'mode=' in fragment:
                p.goto(URL+'?new=1#mode=live')
            else:
                p.get_by_text('退出试跑，转正式开局').click()
                p.locator('#status').filter(has_text='正式 · ').wait_for()
            settle()
            assert len(prompts)==2 and len(fake.batches)==2 and set(requests)=={LIVE,BOX}
            assert p.evaluate('g.formal && g.p===-1') and p.evaluate('g.book')==LIVE
            assert p.evaluate('g.id')!=table and p.evaluate('localStorage.getItem(TOKEN_KEY)')==secret
            p.reload();settle()
            assert len(fake.batches)==2 and len(prompts)==2
            print('PASS cancel keeps practice, confirm starts live once, remembered token, refresh safe')
        p.click('#forget')
        assert not p.evaluate('localStorage.getItem(TOKEN_KEY)')
        p.reload();settle()
        assert not p.evaluate('token') and p.is_visible('#token')
        print('PASS',('practice' if route==TRIAL else 'live'),'address scrubbed, correct routing, both links copied, reload and mode switch preserve table, forget survives reload')
    ctx.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        scenario(b,'t=TOKEN&mode=practice',TRIAL)
        scenario(b,'t=TOKEN',TRIAL)
        scenario(b,'mode=live&t=TOKEN',LIVE,expected_prompts=1)
        scenario(b,'t=TOKEN&mode=live',None,accept=False,expected_prompts=1)
        for bad in ['t=TOKEN&mode=wrong','t=&mode=live','t=TOKEN&t=TOKEN','t=TOKEN&mode=practice&mode=live']:
            scenario(b,bad,None)
        b.close()
