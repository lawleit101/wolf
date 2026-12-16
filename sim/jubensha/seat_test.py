"""Exercise both unchanged shell scripts against disposable local Git branches."""
import json, os, subprocess, tempfile, time
from pathlib import Path
seat=Path(__file__).resolve().parents[2]/'seat/jubensha.sh'
with tempfile.TemporaryDirectory() as d:
    repo=Path(d)/'box'
    env=dict(os.environ,WOLF_REPO=str(repo),JBS_HOME=d,GIT_AUTHOR_NAME='Sim',GIT_COMMITTER_NAME='Sim',
             GIT_AUTHOR_EMAIL='sim@example.org',GIT_COMMITTER_EMAIL='sim@example.org')
    def git(*args):
        return subprocess.check_output(['git','-C',str(repo),*args],env=env,text=True)
    repo.mkdir()
    git('init','-q','-b','mail-req')
    (repo/'mail').mkdir()
    git('commit','-qm','seed','--allow-empty')
    git('branch','mail-ans')
    def publish(uid,content):
        (repo/'mail/req-七.json').write_text(json.dumps(dict(id=uid,ts=1,messages=[dict(role='user',content=content)]),ensure_ascii=False))
        git('add','mail')
        git('commit','-qm',uid)
    def read():
        return json.loads(git('show','mail-ans:mail/ans-七.json'))
    publish('ready','你是 1号·甲。点名。\n【点名】只回：到')
    proc=subprocess.Popen([seat,'七'],env=env,stdout=subprocess.PIPE,text=True)
    try:
        for _ in range(100):
            if git('ls-tree','mail-ans','mail'):break
            time.sleep(.1)
        assert read()=={'id':'ready','content':'到'}
        assert proc.poll() is None
        publish('read','你是 1号·甲。读本。\n模拟私本')
        out=proc.communicate(timeout=12)[0]
        assert out.startswith('ID: read') and '点名' not in out and '模拟私本' in out
        f=Path(d)/'reply'
        f.write_text('已读')
        subprocess.run([seat,'七','read',f],env=env,check=True,timeout=20)
        assert read()=={'id':'read','content':'已读'}
        print('PASS · local Git · auto check-in, one blocking wait, read receipt')
    finally:
        if proc.poll() is None:proc.kill()
