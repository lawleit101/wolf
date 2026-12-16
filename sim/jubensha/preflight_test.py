"""Only the committed picnic fixture is inspected."""
from pathlib import Path
import subprocess, sys, tempfile
from pack_txt import convert

root=Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as d:
    repo=Path(d)/'mock'
    convert(root/'picnic',repo)
    def git(*args):
        subprocess.run(['git','-C',repo,'-c','user.name=Sim','-c','user.email=test@example.org',*args],check=True)
    def check(expected):
        p=subprocess.run([sys.executable,root/'preflight.py',repo],capture_output=True,text=True)
        assert p.returncode==expected and not p.stderr
        assert all(s not in p.stdout for s in ['藏气球','纸花','你是凶手','春游','九点','凶手3号'])
    git('init','-q')
    git('add','.')
    git('commit','-qm','good')
    truth=repo/'truth.txt'
    truth.write_bytes(truth.read_bytes().replace(b'\n',b'\r\n'))
    check(0)
    git('config','core.autocrlf','false')
    (repo/'.gitattributes').write_text('truth.txt -text\n')
    git('add','.')
    git('commit','-qm','changed line endings')
    check(1)
    print('PASS · committed bytes only · working copy ignored · committed CRLF mismatch blocked · no story text in output')
