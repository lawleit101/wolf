"""Use only the spring picnic fixture. An optional ZIP must match all ten files."""
import hashlib, json, os, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
import run
from pack_txt import convert

def play(browser,case,book,truth):
    ctx=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
    fake=run.Fake()
    ctx.route('**/*',fake.handle)
    p=ctx.new_page()
    p.set_default_timeout(5000)
    downloads=[];errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('download',lambda x:downloads.append(x))
    p.goto(run.URL)
    def sync():
        for _ in range(400):
            if not p.evaluate('busy'):break
            p.wait_for_timeout(25)
        assert not p.evaluate('busy') and not errors and not p.inner_text('#err'),(errors,p.inner_text('#err'))
    def click(s):
        p.click(s);sync()
    def tick():
        p.evaluate('run()');sync()
    def state():
        return p.evaluate('g')
    def batch():
        return {i:(n.lower(),json.loads(fake.data[fake.tree('req')['mail/req-'+n.lower()+'.json']]))
                for i,n in enumerate(state()['names']) if n!='他'}
    p.evaluate("document.querySelector('#custom').open=true")
    for k,v in dict(book='test/book',mail='test/box',token='test-only').items():p.fill('#'+k,v)
    p.evaluate("document.querySelector('#setup details:not(#custom)').open=true")
    human={'caught':0,'tie':2,'escaped':5}[case]
    p.fill('#exclude','他 '+' '.join(str(n+1) for n in range(6) if n!=human))
    click('#enter')
    for pair in batch().values():fake.send(pair,'到')
    tick()
    assert fake.files==['roles.json']
    click('#start')
    assert state()['hash']==hashlib.sha256(truth).hexdigest()
    print(case,'phone seat',human+1,'start hash OK')
    votes={'caught':[3,3,1,3,3,3],'tie':[3,3,1,1,3,1],'escaped':[2,1,2,2,2,2]}[case]
    roles=book['roles']
    for step in range(5):
        req=batch()
        assert state()['p']==step and len(req)==5
        if not step:
            for i in range(6):
                s=req[i][1]['messages'][0]['content'] if i!=human else p.text_content('#player')
                assert [j for j,r in enumerate(roles) if r['book'] in s]==[i]
                assert book['background'] in s
        for i,(_,env) in req.items():
            s=env['messages'][0]['content']
            if step:assert not any(r['book'] in s for r in roles)
            assert [j for j,c in enumerate(book['clues']) if c in s]==([step-1] if step in (1,2) else [])
        if step<4:
            p.fill('#speech','手机发言'+str(step))
        else:
            p.select_option('#vote',str(votes[human]))
            p.fill('#reason','合照里的人')
            p.select_option('#to1','2')
            p.fill('#guess1','藏气球')
        click('#submit')
        if step==2 and case=='tie':
            p.reload();sync()
            assert str(human) in state()['got']
        for i,pair in req.items():
            reply='【发言】模拟发言'+str(step) if step<4 else f'【投票】{votes[i]}号【理由】合照【猜秘密】无'
            fake.send(pair,reply)
        assert 'truth.txt' not in fake.files
        tick()
        print('step',step+1,'closed 6/6')
    assert state()['killer']==3 and state()['actual']==book['sha256']
    p.select_option('#hit0','yes')
    p.fill('#ruling0','藏气球符合第二人的秘密')
    click('#finish')
    p.wait_for_timeout(200)
    assert len(downloads)==1
    report=json.loads(downloads[0].path().read_text())
    assert report['truth'].encode()==truth
    score=report['scores']
    assert score['result']==dict(caught='好人获胜',tie='最高票平票，凶手逃脱',escaped='凶手逃脱')[case]
    assert [row['total'] for row in score['rows']]==dict(caught=[4,2,1,3,3,3],tie=[3,2,5,1,3,1],escaped=[1,0,4,1,1,2])[case]
    assert score['mvp']==(['1号·阿禾'] if case=='caught' else ['3号·老丘'])
    print(case,'PASS',score['result'],'MVP',score['mvp'][0],'individual scripts, clues, scores and export OK')
    ctx.close()

if __name__=='__main__':
    fixture=run.ROOT/'picnic'
    with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
        run.ROOT=Path(d)/'test'
        print('original truth SHA-256',convert(sys.argv[1] if len(sys.argv)>1 else fixture,run.ROOT))
        baseline=Path(d)/'baseline'
        convert(fixture,baseline)
        for name in ['truth.txt','book.json','roles.json']:
            assert (run.ROOT/name).read_bytes()==(baseline/name).read_bytes()
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        for case in ['caught','tie','escaped']:
            play(b,case,json.loads((run.ROOT/'book.json').read_text()),(run.ROOT/'truth.txt').read_bytes())
        b.close()
