"""Convert the ten UTF-8 files locally. No network or archive extraction."""
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZipFile

def convert(source, dest):
    source, dest = Path(source), Path(dest)
    files = {}
    def add(name, data):
        if name in files or len(data)>1_000_000 or not data.decode('utf-8-sig').strip():
            raise ValueError('重复、超大或空文件')
        files[name] = data
    if source.is_dir():
        for f in source.glob('*.txt'):
            add(f.name, f.read_bytes())
    else:
        with ZipFile(source) as z:
            for f in z.infolist():
                if f.filename.endswith('.txt') and '__MACOSX/' not in f.filename:
                    if f.file_size>1_000_000:
                        raise ValueError('文件过大')
                    add(Path(f.filename).name, z.read(f))
    required = ['公共背景.txt','第一轮线索.txt','第二轮线索.txt','真相.txt']
    if len(files)!=10 or set(required)-files.keys():
        raise ValueError('需六个角色、公共背景、两轮线索和真相共十个 TXT')
    roles=[]
    for number in range(1,7):
        names = [n for n in files if re.fullmatch(fr'{number}号_.+\.txt',n)]
        if len(names)!=1:
            raise ValueError(f'{number} 号缺失或重复')
        name=names[0]
        roles.append(dict(name=name.split('_',1)[1][:-4],book=files[name].decode('utf-8-sig')))
    roster=[r['name'] for r in roles]
    if len(set(roster))!=6:
        raise ValueError('角色重名')
    truth=files[required[-1]]
    m=re.match(r'^\s*凶手\s*[:：]?\s*(?:([1-6])号|\{\{([1-6])\}\})',truth.decode('utf-8-sig'))
    if not m:
        raise ValueError('真相开头须标注凶手座位号')
    digest=hashlib.sha256(truth).hexdigest()
    book=dict(background=files[required[0]].decode('utf-8-sig'),roles=roles,
              clues=[files[n].decode('utf-8-sig') for n in required[1:3]],sha256=digest)
    def encode(obj):
        return json.dumps(obj,ensure_ascii=False,indent=2).encode('utf-8')
    out={'roles.json':encode(roster),'book.json':encode(book),'truth.txt':truth}
    if max(map(len,out.values()))>1_000_000:
        raise ValueError('输出超过网页读取限制')
    dest.mkdir(mode=0o700,parents=True,exist_ok=False)
    for name,data in out.items():
        (dest/name).write_bytes(data)
    return digest

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('source',help='输入 ZIP 或 TXT 所在目录')
    parser.add_argument('dest',help='新建输出目录')
    args=parser.parse_args()
    print('SHA-256',convert(args.source,args.dest))
