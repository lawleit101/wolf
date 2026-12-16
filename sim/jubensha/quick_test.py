"""No real GitHub requests. Test the two default routes with a fake credential."""
import os
from types import SimpleNamespace
from playwright.sync_api import sync_playwright
from run import Fake, URL, API

TRIAL='lawleit101/frostridge'
LIVE='lawleit101/blg-game'
BOX='lawleit101/zhixie-weiji'

def run(browser):
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    requests=[]
    errors=[]
    fake=Fake()
    def intercept(route):
        url=route.request.url
        if url.startswith(URL):
            return fake.handle(route)
        prefix='https://api.github.com/repos/'
        assert url.startswith(prefix),url
        if route.request.headers['authorization']=='Bearer invalid':
            return route.fulfill(status=401,json={'message':'invalid'})
        assert route.request.headers['authorization']=='Bearer dummy'
        for name,alias in [(TRIAL,'book'),(LIVE,'book'),(BOX,'box')]:
            if url.startswith(prefix+name):
                requests.append(name)
                req=route.request
                mapped=SimpleNamespace(url=API+alias+url[len(prefix+name):],
                    post_data=req.post_data,post_data_json=req.post_data_json if req.post_data else None)
                return fake.handle(SimpleNamespace(request=mapped,fulfill=route.fulfill,abort=route.abort))
        raise AssertionError('unexpected destination')
    ctx.route('**/*',intercept)
    def launch():
        p=ctx.new_page()
        p.set_default_timeout(4000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(URL)
        return p
    def sync():
        for _ in range(300):
            if not p.evaluate('busy'):break
            p.wait_for_timeout(25)
        assert not p.evaluate('busy') and not errors,errors
    p=launch()
    assert p.input_value('#mail')==BOX and p.input_value('#book')==TRIAL
    assert p.get_attribute('#practice','aria-pressed')=='true'
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    prompts=[]
    def handle(d):
        prompts.append(d.message)
        (d.dismiss if len(prompts)==1 else d.accept)()
    p.on('dialog',handle)
    p.click('#live')
    assert p.input_value('#book')==TRIAL and p.get_attribute('#practice','aria-pressed')=='true'
    p.click('#live');p.click('#live')
    assert len(prompts)==2 and p.input_value('#book')==LIVE
    assert not requests
    p.click('#practice')
    assert p.input_value('#book')==TRIAL and p.input_value('#mail')==BOX
    print('PASS default practice, cancellation, one confirmation per switch, no API while toggling')
    p.evaluate("document.querySelector('#custom').open=true")
    p.fill('#book',LIVE)
    p.fill('#token','dummy');p.click('#enter');sync()
    assert not requests and '确认' in p.inner_text('#err')
    assert not p.evaluate('localStorage.getItem(TOKEN_KEY)')
    p.reload()
    assert p.input_value('#book')==TRIAL
    p.fill('#token','invalid');p.click('#enter');sync()
    assert '401' in p.inner_text('#err') and not p.evaluate('localStorage.getItem(TOKEN_KEY)')
    assert not fake.batches and p.is_visible('#token')
    print('PASS invalid credential not saved; no mailbox changes')
    p.fill('#token','dummy');p.click('#enter');sync()
    assert set(requests)=={TRIAL,BOX} and len(fake.batches)==1
    assert p.evaluate('localStorage.getItem(TOKEN_KEY)')=='dummy'
    assert 'dummy' not in p.evaluate('localStorage.getItem(KEY)')
    assert not p.input_value('#token')
    table=p.evaluate('g.id')
    p.close()
    p=launch();sync()
    assert p.evaluate('g.id')==table and len(fake.batches)==1
    assert p.is_visible('#forget') and not p.is_visible('#token')
    print('PASS guarded direct edit, saved credential after validation, close/reopen with same table, no resend')
    other=launch();sync()
    assert other.is_visible('#forget')
    p.click('#forget')
    other.wait_for_selector('#token',state='visible')
    assert not other.evaluate('token')
    other.close()
    print('PASS forget clears in-memory credential in second tab')
    assert not p.evaluate('localStorage.getItem(TOKEN_KEY)') and p.is_visible('#token')
    p.close()
    p=launch();sync()
    assert p.is_visible('#token') and p.evaluate('g.id')==table
    p.fill('#token','dummy');p.click('#enter');sync()
    assert len(fake.batches)==1
    print('PASS forget persists across tab close, archive intact, resume with no duplicate roll call')
    # Simulate a cleared game archive, keeping the saved credential for a fresh table.
    p.evaluate('localStorage.removeItem(KEY)')
    p.close();requests.clear()
    p=launch();sync()
    assert set(requests)=={TRIAL,BOX} and len(fake.batches)==2
    assert not p.evaluate('g.formal') and not p.is_visible('#token')
    print('PASS ordinary URL with saved credential starts practice once')
    p.evaluate('localStorage.removeItem(KEY)')
    p.close();requests.clear()
    p=ctx.new_page()
    p.once('dialog',lambda d:d.accept())
    p.goto(URL+'#mode=live');sync()
    assert set(requests)=={LIVE,BOX} and p.evaluate('g.formal') and len(fake.batches)==3
    assert p.evaluate('g.book')==LIVE
    print('PASS confirmed live link with stored credential and mock repositories only')
    p.close()
    p=launch();sync()
    assert p.evaluate('g.formal') and '正式' in p.inner_text('#status')
    assert len(fake.batches)==3
    print('PASS existing formal game resumes without a new roll call')
    ctx.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        run(browser)
        browser.close()
