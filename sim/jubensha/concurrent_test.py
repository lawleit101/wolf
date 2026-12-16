"""Exercise five real Git clients against a local disposable origin. No network."""
from concurrent.futures import ThreadPoolExecutor
import json, os, subprocess, tempfile, threading
from pathlib import Path

wrapper=Path(__file__).resolve().parents[2]/'seat/jubensha.sh'
names=['Opus','Grok','豆包','大肥鱼','Gemini']
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    remote=root/'origin'
    env=dict(os.environ,PYTHONUTF8="0",PYTHONIOENCODING="gbk",WOLF_REPO=str(remote),JBS_HOME=str(root/'seats'),
             GIT_AUTHOR_NAME='Sim',GIT_COMMITTER_NAME='Sim',
             GIT_AUTHOR_EMAIL='sim@example.org',GIT_COMMITTER_EMAIL='sim@example.org')
    def git(*args):
        return subprocess.check_output(['git','-C',str(remote),*args],env=env,text=True)
    remote.mkdir()
    git('init','-q','-b','mail-req')
    git('commit','--allow-empty','-qm','seed')
    git('branch','mail-ans')
    (remote/'mail').mkdir()
    def race(n):
        first=threading.Barrier(5)
        def send(name):
            call=lambda *args:subprocess.run([wrapper,name,*args],env=env,capture_output=True,
                                              text=True,check=True,timeout=90).stdout
            assert call().startswith(f'ID: fake-{n}-{name}\n')
            reply=root/(name+'-reply')
            reply.write_text('模拟回复 '+name)
            first.wait(timeout=20)
            call(f'fake-{n}-{name}',reply)
        for name in names:
            request=dict(id=f'fake-{n}-{name}',messages=[dict(role='user',content='模拟提交')])
            (remote/'mail'/f'req-{name.lower()}.json').write_text(json.dumps(request))
        git('add','mail')
        git('commit','-qm','fake round')
        with ThreadPoolExecutor(5) as pool:
            list(pool.map(send,names))
        sha=git('rev-parse','mail-ans').strip()
        for name in names:
            assert json.loads(git('show',f'{sha}:mail/ans-{name.lower()}.json'))==dict(
                id=f'fake-{n}-{name}',content='模拟回复 '+name)
        print('PASS · local Git simultaneous round',n,'5/5 same final snapshot',flush=True)
    for n in range(1,6):
        race(n)
