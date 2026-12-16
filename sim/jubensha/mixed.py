"""One phone, one mailbox, four simulated API seats. All requests intercepted."""
import os, json
from run import Fake, b64, URL, sync_playwright

routes={
    'api.x.ai':('Grok','XAI_API_KEY'),
    'ark.cn-beijing.volces.com':('豆包','ARK_API_KEY'),
    'api.deepseek.com':('大肥鱼','DEEPSEEK_API_KEY'),
    'generativelanguage.googleapis.com':('Gemini','GEMINI_API_KEY')
}
def key(k):
    return 'fake-test-credential-'+k

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    ctx=b.new_context(viewport={'width':390,'height':844})
    p=ctx.new_page()
    fake=Fake()
    calls={name:[] for name,k in routes.values()}
    def handle(r):
        url=r.request.url
        host=url.split('/')[2]
        if url.startswith('https://api.github.com/repos/lawleit101/live/contents/'):
            data='\n'.join('| '+chr(96)+k+chr(96)+' | '+chr(96)+key(k)+chr(96)+' |' for n,k in routes.values())
            return r.fulfill(json={'content':b64(data.encode())})
        if host not in routes:return fake.handle(r)
        name,k=routes[host]
        assert r.request.headers['authorization']=='Bearer '+key(k)
        body=r.request.post_data_json
        assert body['model']=='fake-'+k
        msg=body['messages'][-1]['content']
        calls[name].append(msg.split('\n')[0])
        if '【点名】' in msg:out='到'
        elif msg.startswith('第5步'):out='【投票】2号【理由】色卡【猜秘密】无'
        else:out='【发言】模拟'+name
        r.fulfill(json={'choices':[{'message':{'content':out}}]})
    ctx.route('**/*',handle)
    p.goto(URL)
    p.evaluate("document.querySelector('#setup details:not(#custom)').open=true")
    p.evaluate("document.querySelector('#custom').open=true")
    for k,v in dict(book='test/book',mail='test/box',token='fake-secret',exclude='他 2 3 4 5 6\n七 1 3 4 5 6').items():
        p.fill('#'+k,v)
    for n,k in routes.values():p.fill('#model'+n,'fake-'+k)
    def sync():
        for _ in range(300):
            if not p.evaluate('busy'):
                p.wait_for_timeout(65)
                if not p.evaluate('busy'):break
            p.wait_for_timeout(30)
        assert not p.evaluate('busy') and not p.inner_text('#err'),p.inner_text('#err')
    def tick():
        sync();p.evaluate('run()');sync()
    def send(msg):
        sync()
        env=json.loads(fake.data[fake.tree('req')['mail/req-opus.json']])
        fake.send(('opus',env),msg)
        for _ in range(10):
            tick()
            if p.evaluate('g.closed[-1] && (g.p===-1||g.p===5||Object.keys(g.got).length===4)'):break
    p.click('#enter')
    send('到')
    p.click('#start');sync()
    for step in range(5):
        assert p.evaluate('g.p')==step
        if step<4:p.fill('#speech','手机发言')
        else:
            p.select_option('#vote','2')
            p.fill('#reason','色卡')
        p.click('#submit');sync()
        send('【发言】测试席' if step<4 else '【投票】1号【理由】线索【猜秘密】无')
        tick()
    assert p.evaluate('g.p')==5 and len(fake.batches)==6
    p.click('#finish');sync()
    assert len(fake.batches)==7 and all(len(v)==6 for v in calls.values()),calls
    assert 'fake-test-credential' not in p.evaluate('JSON.stringify(localStorage)')
    assert p.evaluate('tally().mvp.length')==5
    print('mixed PASS · phone + Opus + 4 mock providers · distinct fake keys · 24 calls · five-way MVP')
    b.close()
