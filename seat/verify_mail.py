"""Run in each operator's real Git environment before roll call. Does not open seat mail."""
import argparse
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import time

SEATS = ['Opus','Grok','豆包','大肥鱼','Gemini']

def verify(repo, names):
    with tempfile.TemporaryDirectory() as tmp:
        env = dict(os.environ, GIT_TERMINAL_PROMPT='0')
        def git(*args, check=True):
            return subprocess.run(['git','-C',tmp,*args],capture_output=True,env=env,
                                  timeout=90,check=check).stdout.decode('utf-8').strip()
        git('init','-q')
        git('remote','add','origin',repo)
        # Read only the request ref. No content from request files is printed.
        req=git('ls-remote','--exit-code','origin','refs/heads/mail-req').split()[0]
        nonce=secrets.token_hex(12)
        files={f'checks/{n.lower()}.json':json.dumps(dict(seat=n,request=req,nonce=nonce),
               ensure_ascii=False) for n in names}
        for attempt in range(5):
            git('fetch','-q','--depth=1','origin','mail-ans')
            git('checkout','-q','-f','-B','check','FETCH_HEAD')
            dest=Path(tmp)/'checks'
            if dest.is_symlink():
                raise ValueError('unsafe directory')
            dest.mkdir(exist_ok=True)
            for f,data in files.items():
                path=Path(tmp)/f
                if path.is_symlink():
                    raise ValueError('unsafe path')
                path.write_text(data,encoding='utf-8')
            git('add','--',*files)
            git('-c','user.name=Seat check','-c','user.email=check@example.invalid',
                'commit','-qm','Seat access check')
            try:
                git('push','-q','origin','HEAD:refs/heads/mail-ans')
                break
            except subprocess.CalledProcessError:
                if attempt==4:raise
                time.sleep(attempt+1)
        git('fetch','-q','--depth=1','origin','mail-ans')
        if git('ls-remote','--exit-code','origin','refs/heads/mail-req').split()[0]!=req:
            raise RuntimeError('request branch changed during test')
        for f,data in files.items():
            if git('show','FETCH_HEAD:'+f)!=data:
                raise RuntimeError('verification failed')
        print('PASS',','.join(names),'mail-req read / mail-ans write and readback',nonce)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('seat',nargs='+',choices=SEATS)
    args=parser.parse_args()
    if len(args.seat)!=1 and sorted(args.seat)!=sorted(['豆包','Gemini']):
        parser.error('双席仅允许豆包和 Gemini')
    repo=os.environ.get('WOLF_REPO','')
    if not repo.startswith('https://github.com/') or '@' in repo or repo.lower().rstrip('/').removesuffix('.git')=='https://github.com/lawleit101/wolf':
        parser.error('请先配置独立私库 WOLF_REPO，不要在地址里带凭证')
    try:
        verify(repo,args.seat)
    except (subprocess.SubprocessError,RuntimeError,ValueError,OSError):
        raise SystemExit('FAIL · 检查 Git 登录、分支与读写权限，勿发送令牌')
