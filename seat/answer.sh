#!/usr/bin/env bash
# 用法: seat/answer.sh 名字 ID 回答文件
# 把这个座位的回答写回信箱。
set -eu
export PYTHONUTF8=1
ORIG="$1"; NAME="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"; ID="$2"; FILE="$3"
DIR="${WOLF_MAIL_DIR:-$HOME/.wolf-mail}-ans"
REPO="${WOLF_REPO:-https://github.com/lawleit101/wolf}"
if [ ! -d "$DIR/.git" ]; then git init -q "$DIR" && git -C "$DIR" remote add origin "$REPO"; fi
cd "$DIR"
for i in 1 2 3; do
  git fetch -q --depth 1 origin mail-ans
  git checkout -q -B mail-ans FETCH_HEAD
  mkdir -p mail
  # 小写和原样两个文件名都写，新旧版网页都能读到
  python3 - "$ID" "$FILE" "mail/ans-$NAME.json" "mail/ans-$ORIG.json" <<'PY'
import sys,json
i,src=sys.argv[1:3]
body={"id":i,"content":open(src,encoding="utf-8").read().strip()}
for dst in set(sys.argv[3:]):
    json.dump(body,open(dst,"w",encoding="utf-8"),ensure_ascii=False)
PY
  git add -A
  git -c user.name="seat-$NAME" -c user.email=noreply@anthropic.com commit -qm "ans $NAME" || true
  if git push -q origin mail-ans 2>/dev/null; then echo "SENT"; exit 0; fi
  sleep 2
done
echo "PUSH_FAILED"; exit 1
