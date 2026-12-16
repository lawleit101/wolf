"""In a disposable empty Claude Code session run as a single background task.
Only the external session owner can verify turn count and automatic wake-up.
"""
import argparse, json, os, subprocess, tempfile, time
from pathlib import Path
from threading import Thread

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--smoke',action='store_true',help='short plumbing test, not a long-wait pass')
    args=parser.parse_args()
    delay=4 if args.smoke else 1210
    wrapper=Path(__file__).resolve().parents[2]/'seat/jubensha.sh'
    with tempfile.TemporaryDirectory() as tmp:
        repo=Path(tmp)/'box'
        repo.mkdir()
        env=dict(os.environ,WOLF_REPO=str(repo),JBS_HOME=tmp,GIT_AUTHOR_NAME='Sim',
                 GIT_COMMITTER_NAME='Sim',GIT_AUTHOR_EMAIL='sim@example.org',GIT_COMMITTER_EMAIL='sim@example.org')
        def git(*args):
            subprocess.run(['git','-C',repo,*args],env=env,check=True)
        git('init','-q','-b','mail-req')
        git('commit','--allow-empty','-qm','initial')
        git('branch','mail-ans')
        def deliver():
            time.sleep(delay)
            (repo/'mail').mkdir()
            data=dict(id='probe-only',messages=[dict(role='user',content='空会话等待测试结束，无需回信。')])
            (repo/'mail/req-probe.json').write_text(json.dumps(data))
            git('add','mail')
            git('commit','-qm','probe')
        start=time.monotonic()
        Thread(target=deliver,daemon=True).start()
        result=subprocess.check_output([wrapper,'Probe'],env=env,text=True,timeout=delay+90)
        elapsed=time.monotonic()-start
        assert result.startswith('ID: probe-only') and elapsed>=delay
        print('SMOKE ONLY' if args.smoke else 'DELIVERED · verify session turns separately',
              '· local fake mail · elapsed %.1fs'%elapsed)

if __name__=='__main__':
    main()
