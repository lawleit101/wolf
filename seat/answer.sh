#!/usr/bin/env bash
# 用法: seat/answer.sh 名字 ID 回答文件
# 把这个座位的回答写回信箱。
set -eu
NAME="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')"; ID="$2"; FILE="$3"
DIR="${WOLF_MAIL_DIR:-$HOME/.wolf-mail}-ans"
REPO="${WOLF_REPO:-https://github.com/lawleit101/wolf}"
if [ ! -d "$DIR/.git" ]; then git init -q "$DIR" && git -C "$DIR" remote add origin "$REPO"; fi
cd "$DIR"
for i in 1 2 3; do
  git fetch -q --depth 1 origin mail-ans
  git checkout -q -B mail-ans FETCH_HEAD
  mkdir -p mail
  python3 - "$ID" "$FILE" "mail/ans-$NAME.json" <<'PY'
import sys,json
i,src,dst=sys.argv[1:4]
json.dump({"id":i,"content":open(src,encoding="utf-8").read().strip()},open(dst,"w",encoding="utf-8"),ensure_ascii=False)
PY
  git add -A
  git -c user.name="seat-$NAME" -c user.email=noreply@anthropic.com commit -qm "ans $NAME" || true
  if git push -q origin mail-ans 2>/dev/null; then echo "SENT"; exit 0; fi
  sleep 2
done
echo "PUSH_FAILED"; exit 1
