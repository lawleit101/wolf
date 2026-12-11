#!/usr/bin/env bash
# 用法: seat/wait.sh 名字 [最多等几秒，默认 540]
# 盯着信箱，轮到这个座位时把这一步的提示词打印出来（第一行是 ID）。
set -u
ORIG="$1"; NAME="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"; MAX="${2:-540}"
DIR="${WOLF_MAIL_DIR:-$HOME/.wolf-mail}"
REPO="${WOLF_REPO:-https://github.com/lawleit101/wolf}"
mkdir -p "$DIR"
if [ ! -d "$DIR/.git" ]; then git init -q "$DIR" && git -C "$DIR" remote add origin "$REPO"; fi
LAST_FILE="$DIR/last-$NAME"; LAST="$(cat "$LAST_FILE" 2>/dev/null || true)"
END=$(( $(date +%s) + MAX ))
while [ "$(date +%s)" -lt "$END" ]; do
  if git -C "$DIR" fetch -q --depth 1 origin mail-req 2>/dev/null; then
    # 新版网页写小写文件名，旧版写原样；两个都看，取时间新的那封
    JSON="$(for f in "$NAME" "$ORIG"; do git -C "$DIR" show "FETCH_HEAD:mail/req-$f.json" 2>/dev/null; echo; done | python3 -c '
import sys,json
best=None
for line in sys.stdin.read().split("\n"):
    line=line.strip()
    if not line: continue
    try: d=json.loads(line)
    except Exception: continue
    if best is None or (d.get("ts") or 0) > (best.get("ts") or 0): best=d
print(json.dumps(best, ensure_ascii=False) if best else "")' 2>/dev/null || true)"
    if [ -n "$JSON" ]; then
      ID="$(printf '%s' "$JSON" | python3 -c 'import sys,json; print(json.load(sys.stdin).get("id",""))' 2>/dev/null || true)"
      if [ -n "$ID" ] && [ "$ID" != "$LAST" ] && [ "$ID" != "init" ]; then
        printf '%s' "$ID" > "$LAST_FILE"
        echo "ID: $ID"
        printf '%s' "$JSON" | python3 -c '
import sys,json
d=json.load(sys.stdin)
for m in d.get("messages",[]):
    c=m.get("content")
    if isinstance(c,list): c="\n".join(p.get("text","") for p in c if isinstance(p,dict))
    print("\n===== "+m.get("role","")+" =====\n"+str(c))'
        exit 0
      fi
    fi
  fi
  sleep 3
done
echo "NO_REQUEST"
