#!/usr/bin/env bash
# 盯信箱：有人超过 STALL 秒没回、或游戏结束、或到时间，就打印并退出
STALL="${1:-75}"; MAX="${2:-420}"; cd /home/claude/wolfmail
END=$(( $(date +%s) + MAX ))
while [ "$(date +%s)" -lt "$END" ]; do
  git fetch -q origin mail-req mail-ans 2>/dev/null
  OUT=$(python3 - "$STALL" <<'PY'
import subprocess,json,sys,time
stall=int(sys.argv[1])
def show(ref,path):
    r=subprocess.run(["git","show",f"{ref}:{path}"],capture_output=True)
    try: return json.loads(r.stdout.decode())
    except Exception: return None
names=["opus","astra","sol","豆包","fable","grok"]
orig={"opus":"Opus","astra":"Astra","sol":"Sol","豆包":"豆包","fable":"Fable","grok":"Grok"}
st=show("origin/mail-req","mail/req-_state.json") or {}
stuck=[]
for n in names:
    q=show("origin/mail-req",f"mail/req-{n}.json")
    if not q or not q.get("ts"): continue
    age=int(time.time()-q["ts"]/1000)
    if age>1200: continue
    ok=False
    for v in {n,orig[n]}:
        a=show("origin/mail-ans",f"mail/ans-{v}.json")
        if a and a.get("id")==q["id"]: ok=True
    if not ok and age>=stall and age<400: stuck.append(f"{orig[n]}({age}s)")
head=f'{st.get("phase")} day{st.get("day")} msgs={len(st.get("messages",[]))} winner={st.get("winner")} game={str(st.get("gameId"))[:6]}'
if st.get("winner"): print("END "+head)
elif stuck: print("STUCK "+" ".join(stuck)+" | "+head)
PY
)
  if [ -n "$OUT" ]; then echo "$(date +%H:%M:%S) $OUT"; exit 0; fi
  sleep 8
done
echo "$(date +%H:%M:%S) OK-no-stall $(/home/claude/peek.sh 1 40 | grep STATE)"
