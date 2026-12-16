"""Offline browser integration. No credentials, GitHub calls or live scripts."""
import base64, hashlib, json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
WEB=ROOT.parents[1]/'public/jubensha'
URL='http://localhost/wolf/jubensha/'
API='https://api.github.com/repos/test/'
def b64(data):
    return base64.b64encode(data).decode()

class Fake:
    def __init__(self):
        self.data={}
        self.refs={b:self.put({'tree':{'sha':self.put({'mail/'+b[5:]+'-Old.json':self.put('old')})}}) for b in ['mail-req','mail-ans']}
        self.batches=[]
        self.files=[]
    def put(self,d):
        k=hashlib.sha1(json.dumps(d,sort_keys=True).encode()).hexdigest()
        self.data[k]=d
        return k
    def tree(self,b):
        return self.data[self.data[self.refs['mail-'+b]]['tree']['sha']].copy()
    def send(self,req,msg):
        t=self.tree('ans')
        name,e=req
        t['mail/ans-'+name+'.json']=self.put(json.dumps(dict(id=e['id'],content=msg)))
        self.refs['mail-ans']=self.put({'tree':{'sha':self.put(t)}})
    def handle(self,r):
        url=r.request.url
        if url.startswith(URL):
            f=url[len(URL):].split('?')[0] or 'index.html'
            assert f in ('index.html','table.js','rules.js','engine.js','launch.js')
            return r.fulfill(path=WEB/f)
        if not url.startswith(API):return r.abort()
        path=url[len(API):].split('?')[0]
        p=path.split('/')
        key=p[-1]
        body=r.request.post_data_json if r.request.post_data else None
        if len(p)==1:d=dict(private=True,id=path,default_branch='main')
        elif path=='book/commits/main':d={'sha':'fixed'}
        elif path.startswith('book/contents/'):
            assert key in ('book.json','roles.json','truth.txt')
            self.files.append(key)
            data=(ROOT/key).read_bytes()
            if getattr(self,'tamper',False) and key=='truth.txt':data+=b'!'
            d=dict(encoding='base64',content=b64(data))
        elif '/ref/heads/' in path:d={'object':{'sha':self.refs[key]}}
        elif '/refs/heads/' in path:
            assert not body['force'] and self.data[body['sha']]['parents']==[self.refs[key]]
            self.refs[key]=body['sha']
            if key=='mail-req':
                rows=[(name[9:-5],json.loads(self.data[v])) for name,v in self.tree('req').items()]
                self.batches.append(sorted(rows,key=lambda pair:pair[1]['messages'][0]['content'][3]))
            d={}
        elif key=='trees':
            t=self.data[body['base_tree']].copy()
            for e in body['tree']:
                if 'content' in e:t[e['path']]=self.put(e['content'])
                else:del t[e['path']]
            d={'sha':self.put(t)}
        elif key=='commits':d={'sha':self.put(dict(tree={'sha':body['tree']},parents=body['parents']))}
        elif '/commits/' in path:d=self.data[key]
        elif '/trees/' in path:d={'tree':[dict(path=k,sha=v,type='blob',mode='100644') for k,v in self.data[key].items()]}
        elif '/blobs/' in path:d={'content':b64(self.data[key].encode())}
        else:raise AssertionError(path)
        r.fulfill(json=d,headers={'Access-Control-Allow-Origin':'*'})

def play(browser,case):
    ctx=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
    p=ctx.new_page()
    f=Fake()
    f.tamper=case=='tamper'
    ctx.route('**/*',f.handle)
    errors=[];downloads=[]
    p.on('pageerror',lambda e:errors.append(str(e)) or print('PAGE ERROR',e))
    p.on('download',lambda d:downloads.append(d))
    p.goto(URL)
    p.evaluate("document.querySelector('#custom').open=true")
    for k,v in dict(book='test/book',mail='test/box',token='fake-secret').items():p.fill('#'+k,v)
    p.evaluate("document.querySelector('#setup details:not(#custom)').open=true")
    p.fill('#exclude','他 2 3 4 5 6\n七 1 2 3 4 5')
    def sync():
        for _ in range(600):
            if not p.evaluate('busy'):break
            p.wait_for_timeout(25)
        assert not p.evaluate('busy')
        assert not errors and not p.inner_text('#err'),(errors,p.inner_text('#err'))
    def click(selector):
        p.click(selector,timeout=3000);sync()
    def tick():
        sync();p.evaluate('run()');sync()
    def reauth():
        p.evaluate('sessionStorage.clear()')
        p.reload();sync()
        assert p.is_visible('#forget') and not p.is_visible('#token')
        click('#forget')
        assert p.is_visible('#token') and not p.locator('#submit').count()
        assert p.evaluate('!localStorage.getItem(TOKEN_KEY)&&!sessionStorage.getItem(KEY)')
        p.fill('#token','fake-secret')
        click('#enter')
    def state():return p.evaluate('g')
    def letter(i):
        g=state()
        n=g['names'][i].lower()
        e=json.loads(f.data[f.tree('req')['mail/req-'+n+'.json']])
        assert e['id']==g['env'][i]['id']
        return n,e
    click('#enter')
    assert not f.tree('ans') and f.files==['roles.json']
    assert state()['names'][0]=='他' and state()['names'][5]=='Opus'
    for i in range(1,6):f.send(letter(i),'到')
    tick()
    assert f.files==['roles.json']
    click('#start')
    print(case,'clean startup; all present; manual start; exclusions OK',flush=True)
    for step in range(5):
        assert state()['p']==step and len(f.batches[-1])>=5
        req={i:letter(i) for i in range(1,6)}
        for i,(_,env) in req.items():
            s=env['messages'][0]['content']
            assert s.startswith(f'第{step+1}步') and f'{i+1}号·' in s.split('\n')[0]
            assert ('PRIVATE' in s)==(step==0)
            if step==0:assert 'PRIVATE'+str(i) in s and s.count('PRIVATE')==1 and state()['hash'] in s and '九、头一回' in s
            if step in (1,2):assert ('线索甲','线索乙')[step-1] in s
            if step>0:assert f'说{step-1}-0' in s
            if step==3:assert '线索甲' not in s and '线索乙' not in s
        def answer(i):
            if step==4:
                vote=([2,1,2,1,2,1] if case=='tie' else [2,1,2,2,2,2])[i]
                return f'【投票】{vote}号【理由】证据{i}【猜秘密】无'
            if step==1 and case=='revise' and i==2:return '[发 言]说1-2'+'长'*200+'【提问】@4号：'+'问'*45
            if step==1 and case=='revise' and i==3:return '没有标记的原话'
            q=f'@{(i+1)%6+1}号：在哪？'
            return f'【回答】{i}号问的：答复【发言】说{step}-{i}【提问】{q}'
        if step<4:
            if step:p.fill('#a5','回答'+('长'*80 if step==2 else ''))
            p.fill('#speech',f'说{step}-0')
            if step<3:
                p.select_option('#to','2');p.fill('#q','请说说时间？')
        else:
            assert not p.locator('#vote option[value="1"]').count()
            p.select_option('#vote','2');p.fill('#reason','线索');p.select_option('#to1','2');p.fill('#guess1','色卡2')
        if case=='reload' and step==2:
            reauth()
            assert p.input_value('#speech')=='说2-0'
        click('#submit')
        for i in range(1,5):f.send(req[i],answer(i))
        tick()
        assert len(state()['got'])==5 and state()['names'][5] in p.inner_text('#status')
        assert 'truth.txt' not in f.files and f'说{step}-1' not in p.inner_text('#game')
        if step==1 and case=='late':
            t=time.monotonic()
            print('5/6 waiting on Opus for 180 real seconds',flush=True)
            p.wait_for_timeout(180000);sync()
            assert state()['p']==1 and len(state()['got'])==5 and len(f.batches)==3
            print('still waiting after %.2fs; no substitution'%(time.monotonic()-t),flush=True)
        if step==2 and case=='reload':
            reauth()
            assert len(state()['got'])==5 and len(f.batches)==4
            print('draft + submitted 5/6 survived refresh and token re-entry; no resend')
        if step==1 and case=='revise':
            f.send(req[1],answer(1).replace('说1-1','修订'));tick()
            assert '修订' not in p.inner_text('#game')
        if step==2 and case=='replace':
            p.once('dialog',lambda d:d.accept())
            click('#replace5')
            f.send(req[5],answer(5));tick()
            assert len(state()['got'])==5
            req[5]=letter(5)
            assert 'PRIVATE5' in req[5][1]['messages'][0]['content']
            print('manual substitute: earlier letters + own role; former seat ignored')
        if step==4 and case=='tie':
            for invalid in ['【投票】6号','【投票】弃票']:
                f.send(req[5],invalid);tick()
                assert len(state()['got'])==5 and 'truth.txt' not in f.files
                old=req[5];req[5]=letter(5)
                assert old[1]['id']!=req[5][1]['id']
            print('self vote and missing seat returned individually; five votes unchanged')
        f.send(req[5],answer(5));tick()
        if step==1 and case=='revise':
            f.send(req[1],answer(1));tick()
            r=state()['rounds']['1']
            assert r[1]['speech']=='修订' and len(r[2]['speech'])==150 and len(r[2]['ask']['q'])==40 and len(r[2]['cut'])==2
            assert r[3]['speech']=='没有标记的原话'
            print('revision locked; malformed markers, unmarked text and 150/40 cuts OK')
        if step==2:assert '答 6号·己' in state()['rounds']['2'][0]['cut']
        if step==3:assert all(not r['ask'] for r in state()['rounds']['3'])
        print('step',step+1,'closed 6/6',flush=True)
    assert state()['p']==5 and f.files==['roles.json','book.json','truth.txt']
    if case=='tamper':
        assert '校验失败' in p.inner_text('#game') and not p.locator('#finish').count()
        print('tamper PASS mismatch blocks scoring');ctx.close();return
    if case=='revise':
        p.click('#finish')
        assert '猜中或未中' in p.inner_text('#err') and not state().get('finished')
        print('empty decision blocked, testing blank ruling')
    else:p.fill('#ruling0','符合色卡要点')
    p.select_option('#hit0','yes')
    p.fill('#penalty2','1')
    click('#finish')
    p.wait_for_timeout(150)
    assert len(downloads)==1
    record=json.loads(downloads[0].path().read_text())
    assert len(record['rounds'])==5 and 'fake-secret' not in str(record) and 'PRIVATE' not in str(record)
    scores=record['scores']
    assert ('平票' in scores['result'])==(case=='tie')
    assert [row['total'] for row in scores['rows']]==[4,3 if case=='tie' else 0,2,1 if case=='tie' else 3,3,1 if case=='tie' else 3]
    assert scores['mvp']==['1号·甲'] and 'MVP' in letter(5)[1]['messages'][0]['content']
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(case,'PASS',scores['result'],'SHA-256, secrets, penalty, MVP and export OK',flush=True)
    ctx.close()

if __name__=='__main__':
    import sys
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        for case in sys.argv[1:] or ['late','revise','reload','tie','replace','tamper']:play(browser,case)
        browser.close()
