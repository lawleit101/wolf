"""Validate committed script bytes privately. Never display the solution or scripts."""
import hashlib
import json
import re
import subprocess
import sys


def git(repo, *args):
    return subprocess.run(['git', '-C', repo, *args], capture_output=True, check=True).stdout


def main(repo, ref='HEAD'):
    sha = git(repo, 'rev-parse', '--verify', '--end-of-options', ref+'^{commit}').decode().strip()
    def blob(name):
        data = git(repo, 'show', sha+':'+name)
        if not 0 < len(data) <= 1_000_000:
            raise ValueError('size')
        return data
    roles = json.loads(blob('roles.json').decode('utf-8-sig'))
    book = json.loads(blob('book.json').decode('utf-8-sig'))
    truth = blob('truth.txt')
    bad, warn = [], []
    def nonempty(x):
        return isinstance(x, str) and bool(x.strip())
    if not (isinstance(roles,list) and len(roles)==6 and all(map(nonempty,roles)) and len(set(roles))==6):
        bad.append('角色须是六个不同的名字')
    if not isinstance(book,dict):
        raise ValueError('book')
    chars = book.get('roles')
    if not (isinstance(chars,list) and len(chars)==6 and all(isinstance(r,dict) for r in chars)):
        raise ValueError('roles')
    if [r.get('name') for r in chars] != roles:
        bad.append('两份文件的角色或顺序不一致')
    public=book.get('background')
    if not nonempty(public):
        bad.append('缺公共背景')
    elif len(public)>800:
        warn.append(f'公共背景 {len(public)} 字，超过 800')
    clues=book.get('clues')
    if not (isinstance(clues,list) and len(clues)==2 and all(map(nonempty,clues))):
        bad.append('线索须正好两轮')
    else:
        for i, clue in enumerate(clues,1):
            if len(clue)>500:
                warn.append(f'第 {i} 轮线索 {len(clue)} 字，超过 500')
    digest=hashlib.sha256(truth).hexdigest()
    if book.get('sha256')!=digest:
        bad.append('book.json 的指纹与已提交的 truth.txt 不符')
    m=re.match(r'^\s*凶手\s*[:：]?\s*(?:([1-6])号|\{\{([1-6])\}\})',truth.decode('utf-8-sig'))
    if not m:
        bad.append('真相开头缺少有效凶手座位号')
    if b'\r' in truth:
        warn.append('真相含回车符，请核对 Git 换行设置及已提交字节')
    said=[]
    print('提交',sha)
    print('真相指纹',digest)
    for i,r in enumerate(chars,1):
        body=r.get('book')
        if not nonempty(body):
            bad.append(f'{i} 号私本缺失')
            continue
        if not bad:
            print(f'{i}号·{roles[i-1]} {len(body)} 字')
        if len(body)>2000:
            warn.append(f'{i} 号私本超过 2000 字')
        if '你是凶手' in body:
            said.append(i)
        elif '你不是凶手' not in body:
            warn.append(f'{i} 号未按固定句式写明身份')
    if m and said!=[int(m[1] or m[2])]:
        warn.append('私本的身份声明与真相不一致，请写本者核对')
    for w in warn:
        print('提醒 ·',w)
    for b in bad:
        print('不通过 ·',b)
    print('FAIL' if bad else 'PASS')
    return int(bool(bad))


if __name__=='__main__':
    try:
        if len(sys.argv) not in (2,3):
            raise ValueError('args')
        sys.exit(main(*sys.argv[1:]))
    except (ValueError, OSError, subprocess.CalledProcessError):
        sys.exit('FAIL · 请核对剧本库路径、提交、三个文件的存在性、大小、UTF-8 和 JSON 格式')
