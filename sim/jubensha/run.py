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
            f=url[len(URL):] or 'index.html'
            assert f in ('index.html','table.js')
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
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('download',lambda d:downloads.append(d))
    p.goto(URL)
    for k,v in dict(book='test/book',mail='test/box',names='a,b,c,d,e,f',token='fake-secret').items():p.fill('#'+k,v)
    p.click('#enter')
    def sync():
        for _ in range(400):
            if not p.evaluate('busy'):break
            p.wait_for_timeout(25)
        assert not p.evaluate('busy')
        assert not errors and not p.inner_text('#err'),(errors,p.inner_text('#err'))
    def tick():
        sync();p.evaluate('run()');sync()
    def state():return p.evaluate('g')
    sync()
    assert not f.tree('ans') and f.files==['roles.json']
    print(case,'old mail removed; roll call only',flush=True)
    for stage in range(-1,5):
        req=[pair for pair in f.batches[-1] if pair[0] in state()['names']]
        assert len(req)==6 and len(f.batches)==stage+2+int(case=="replace" and stage>1)
        assert state()['p']==stage
        for i,(_,env) in enumerate(req):
            s=env['messages'][0]['content']
            assert s.startswith('你是 '+str(i+1)+'号·'),s
            assert ('PRIVATE' in s)==(stage==0)
            if stage==0:assert 'PRIVATE'+str(i) in s and s.count('PRIVATE')==1 and state()['hash'] in s
            if stage>0:assert s.count('线索')==(2 if stage<4 else 0)
            if stage>1:assert all(f'说{stage-1}-{j}' in s for j in range(6))
        def answer(i):
            a=[] if stage<=1 else [dict(to=(i-1)%6+1,a='答复')]
            if stage<1:return '到' if stage==-1 else '已读'
            if stage==4:return json.dumps(dict(vote=2,reason='证据',answers=a))
            return json.dumps(dict(speech=f'说{stage}-{i}',ask=dict(to=(i+1)%6+1,q='在哪？'),answers=a))
        for i in range(5):f.send(req[i],answer(i))
        tick()
        assert len(state()['got'])==5 and req[5][0] in p.inner_text('#game h2')
        assert 'truth.txt' not in f.files
        if stage>=1:assert f'说{stage}-0' not in p.inner_text('#game')
        if stage==-1:assert not p.locator('#game .go').count()
        if stage==1 and case=='replace':
            p.once('dialog',lambda dialog:dialog.accept('newseat'))
            p.click('#wrap button');sync()
            new=next(pair for pair in f.batches[-1] if pair[0]=='newseat')
            assert 'PRIVATE5' in new[1]['messages'][0]['content']
            assert len(state()['got'])==5
            f.send(req[5],answer(5));tick()
            assert state()['p']==1
            req[5]=new
            print('manual substitute receives own history; old seat ignored')
        if stage==1 and case=='invalid':
            for bad in [dict(speech='长'*151,answers=[]),dict(speech='问',ask=dict(to=6,q='谁？'),answers=[]),
                        dict(speech='问',ask=dict(to=2,q='谁？哪？'),answers=[])]:
                f.send(req[5],json.dumps(bad));tick()
                assert state()['p']==1 and state()['errors']['5']
            print('invalid speech, self question and double question rejected')
        if stage==3 and case=='invalid':
            x=json.loads(answer(5));x['answers']=[]
            f.send(req[5],json.dumps(x));tick()
            assert state()['p']==3 and state()['errors']['5']
            print('missing reply rejected')
        if stage==1 and case=='late':
            t=time.monotonic()
            print('holding sixth answer for 180 real seconds',flush=True)
            p.wait_for_timeout(180000)
            sync()
            assert state()['p']==1 and len(state()['got'])==5 and len(f.batches)==3
            print('still waiting after %.2fs; no substitution'%(time.monotonic()-t),flush=True)
        if stage==2 and case=='reload':
            p.reload();sync()
            assert len(state()['got'])==5 and len(f.batches)==4
            print('reload at 5/6; identical request IDs, no resend')
        if stage==2 and case=='revise':
            x=json.loads(answer(0));x['speech']+='修订'
            f.send(req[0],json.dumps(x));tick()
            assert '修订' not in p.inner_text('#game')
        f.send(req[5],answer(5));tick()
        if stage==-1:
            assert f.files==['roles.json']
            p.click('#game .go');sync()
        if stage==2 and case=='revise':
            f.send(req[0],answer(0));tick()
            assert '修订' in state()['rounds']['2'][0]['speech']
            print('latest revision accepted; post-close overwrite ignored')
        print('closed',stage,'6/6',flush=True)
    p.wait_for_timeout(250)
    assert len(f.batches)==7+int(case=='replace') and len(downloads)==1
    record=json.loads(downloads[0].path().read_text())
    assert len(record['rounds'])==4 and 'fake-secret' not in str(record) and 'PRIVATE' not in str(record)
    assert ('校验一致' in record['verification'])!=f.tamper
    assert '2号·乙' in record['truth']
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print(case,'PASS',record['verification'].splitlines()[0],'automatic export OK',flush=True)
    ctx.close()

if __name__=='__main__':
    import sys
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        for case in sys.argv[1:] or ['late','revise','reload','tamper','replace','invalid']:play(browser,case)
        browser.close()
