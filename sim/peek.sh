#!/usr/bin/env bash
cd /home/claude/wolfmail
git fetch -q origin mail-req mail-ans 2>/dev/null
echo "REQ files:"; git ls-tree --name-only -r origin/mail-req | tr '\n' ' '; echo
echo "ANS files:"; git ls-tree --name-only -r origin/mail-ans | tr '\n' ' '; echo
echo "last req commits:"; git log -6 --format='%ad %s' --date=format:%H:%M:%S origin/mail-req
echo "last ans commits:"; git log -6 --format='%ad %an' --date=format:%H:%M:%S origin/mail-ans
git show origin/mail-req:mail/req-_state.json 2>/dev/null | python3 -c '
import sys,json
try: d=json.load(sys.stdin)
except Exception: print("no state yet"); sys.exit()
print("STATE", d["phase"],"day",d["day"],"winner",d.get("winner"))
for p in d["players"]: print(p["seat"],p["name"],p["role"],"alive" if p["alive"] else "DEAD",p["model"] or ("HUMAN" if p["human"] else ""))
print(len(d["messages"]),"msgs")
for m in d["messages"][-int(sys.argv[1]):]: print("-",m["who"],":",(m["text"] or "")[:int(sys.argv[2])])' "${1:-6}" "${2:-160}"
