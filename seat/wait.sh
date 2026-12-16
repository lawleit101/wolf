#!/usr/bin/env bash
# 用法: seat/wait.sh 名字 [最多等几秒，默认 540]
# 盯着信箱，轮到这个座位时把这一步的提示词打印出来（第一行是 ID）。
set -eu -o pipefail
export PYTHONUTF8=1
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
    # Use NUL framing so pretty-printed JSON works too. Missing legacy aliases are normal.
    if ! MSG="$(for f in "$NAME" "$ORIG"; do
      if git -C "$DIR" cat-file -e "FETCH_HEAD:mail/req-$f.json" 2>/dev/null; then
        git -C "$DIR" show "FETCH_HEAD:mail/req-$f.json" || exit 1
        printf '\0'
      fi
      if [ "$NAME" = "$ORIG" ]; then break; fi
    done | python3 -c '
import sys,json
try:
    raw=sys.stdin.buffer.read().split(b"\0")
    letters=[json.loads(b.decode("utf-8-sig")) for b in raw if b]
    best=max(letters,key=lambda d:d.get("ts") or 0,default={})
    uid=best.get("id","")
    if uid and uid not in (sys.argv[1],"init"):
        if not isinstance(uid,str) or "\n" in uid or "\r" in uid:
            raise ValueError("invalid message ID")
        lines=["ID: "+uid]
        for m in best["messages"]:
            c=m.get("content")
            if isinstance(c,list):
                c="\n".join(p.get("text","") for p in c if isinstance(p,dict))
            lines.append("\n===== "+m.get("role","")+" =====\n"+str(c))
        sys.stdout.buffer.write(("\n".join(lines)+"\n").encode("utf-8"))
except (ValueError,TypeError,KeyError,AttributeError) as e:
    sys.stderr.buffer.write(("mail UTF-8/JSON error: "+type(e).__name__+" at offset "+str(getattr(e,"start",getattr(e,"pos","?")))+"\n").encode("ascii"))
    sys.exit(1)
' "$LAST")"; then
      echo "读取 $NAME 信件失败，未标已读" >&2
      exit 1
    fi
    if [ -n "$MSG" ]; then
      ID=${MSG%%$'\n'*}
      printf '%s\n' "$MSG"
      printf '%s' "${ID#ID: }" > "$LAST_FILE"
      exit 0
    fi
  else
    echo "拉取 mail-req 失败，将重试" >&2
  fi
  sleep 3
done
echo "NO_REQUEST"
