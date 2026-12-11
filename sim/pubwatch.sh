#!/usr/bin/env bash
# 把对局的公开记录（不含身份）整理成一份旁观文件，推到 mail-watch 分支，给出局的人看
MAX="${1:-540}"; SRC=/home/claude/wolfmail; DIR=/home/claude/wolfwatch
if [ ! -d "$DIR/.git" ]; then mkdir -p "$DIR" && git init -q "$DIR" && git -C "$DIR" remote add origin https://github.com/lawleit101/wolf && git -C "$DIR" checkout -q --orphan mail-watch; fi
END=$(( $(date +%s) + MAX )); LASTSUM=""
while [ "$(date +%s)" -lt "$END" ]; do
  git -C "$SRC" fetch -q origin mail-req 2>/dev/null
  mkdir -p "$DIR/mail"
  git -C "$SRC" show origin/mail-req:mail/req-_state.json 2>/dev/null | python3 /home/claude/pubfmt.py > "$DIR/mail/旁观.md.tmp" && mv "$DIR/mail/旁观.md.tmp" "$DIR/mail/旁观.md"
  SUM=$(md5sum "$DIR/mail/旁观.md" 2>/dev/null | cut -d' ' -f1)
  if [ -n "$SUM" ] && [ "$SUM" != "$LASTSUM" ]; then
    git -C "$DIR" add -A && git -C "$DIR" -c user.name=referee -c user.email=noreply@anthropic.com commit -qm "watch log" && git -C "$DIR" push -q -f origin mail-watch 2>/dev/null && LASTSUM="$SUM"
  fi
  grep -q "胜方" "$DIR/mail/旁观.md" 2>/dev/null && { echo "GAME-END"; exit 0; }
  sleep 30
done
echo "loop-end"
