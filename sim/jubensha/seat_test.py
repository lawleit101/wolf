"""Exercise the seat scripts against disposable local Git branches."""
import json, os, subprocess, tempfile, time
from pathlib import Path
seat=Path(__file__).resolve().parents[2]/'seat/jubensha.sh'
with tempfile.TemporaryDirectory() as d:
    repo=Path(d)/'box'
    env=dict(os.environ,PYTHONUTF8="0",PYTHONIOENCODING="gbk",WOLF_REPO=str(repo),JBS_HOME=d,GIT_AUTHOR_NAME='Sim',GIT_COMMITTER_NAME='Sim',
             GIT_AUTHOR_EMAIL='sim@example.org',GIT_COMMITTER_EMAIL='sim@example.org')
    def git(*args):
        return subprocess.check_output(['git','-C',str(repo),*args],env=env,text=True)
    repo.mkdir()
    git('init','-q','-b','mail-req')
    (repo/'mail').mkdir()
    git('commit','-qm','seed','--allow-empty')
    git('branch','mail-ans')
    def publish(uid,content):
        (repo/'mail/req-opus.json').write_text(json.dumps(dict(id=uid,ts=1,messages=[dict(role='user',content=content)]),ensure_ascii=False))
        git('add','mail')
        git('commit','-qm',uid)
    def read():
        return json.loads(git('show','mail-ans:mail/ans-opus.json'))
    publish('ready','你是 1号·甲。点名。\n【点名】只回：到')
    proc=subprocess.Popen([seat,'Opus'],env=env,stdout=subprocess.PIPE,text=True)
    try:
        for _ in range(100):
            if git('ls-tree','mail-ans','mail'):break
            time.sleep(.1)
        assert read()=={'id':'ready','content':'到'}
        assert git("ls-tree","-r","--name-only","mail-ans").splitlines()==["mail/ans-opus.json"]
        assert proc.poll() is None
        long_text="模拟私本 🧩，𠮷。"*5000
        publish("read","第1步 · 你是 1号·甲 · 自我介绍。\n"+long_text)
        out=proc.communicate(timeout=12)[0]
        assert out.startswith('ID: read') and '点名' not in out and long_text in out
        f=Path(d)/'reply'
        f.write_text('【发言】我是甲')
        subprocess.run([seat,'Opus','read',f],env=env,check=True,timeout=20)
        assert read()=={'id':'read','content':'【发言】我是甲'}
        for step in range(2,7):
            uid='step'+str(step)
            publish(uid,f'第{step}步 · 你是 1号·甲')
            msg=subprocess.check_output([seat,'Opus'],env=env,text=True,timeout=10)
            assert msg.startswith('ID: '+uid+'\n')
            if step<6:
                reply='【发言】继续' if step<5 else '【投票】2号【理由】线索【猜秘密】无'
                f.write_text(reply)
                subprocess.run([seat,'Opus',uid,f],env=env,check=True,timeout=20)
                assert read()=={'id':uid,'content':reply}
        assert read()['id']=='step5'
        print('PASS · disposable local Git · Opus automatic check-in, six deliveries, five replies, no read receipt')
    finally:
        if proc.poll() is None:proc.kill()
    path=repo/'mail/req-gemini.json'
    for bad,reason in [(b'\xff','UnicodeDecodeError'),(b'{','JSONDecodeError')]:
        path.write_bytes(bad)
        git('add','mail')
        git('commit','-qm','invalid fixture')
        res=subprocess.run([seat,'Gemini'],env=env,capture_output=True,timeout=8)
        assert res.returncode and not res.stdout and reason.encode() in res.stderr,res
        assert not list(Path(d).rglob('last-gemini'))
    path.write_bytes(json.dumps(dict(id='retry',ts=2,messages=[dict(role='user',content=long_text)]),
                                ensure_ascii=False,indent=2).encode('utf-8'))
    git('add','mail')
    git('commit','-qm','repaired')
    msg=subprocess.check_output([seat,'Gemini'],env=env,timeout=10).decode('utf-8')
    assert msg.startswith('ID: retry\n') and long_text in msg
    print('PASS · GBK standard streams · malformed UTF-8 and JSON report stderr, Gemini rereads repaired long letter')
