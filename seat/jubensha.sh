#!/usr/bin/env bash
# A private, per-seat workspace keeps the existing scripts away from Wolf's remotes.
set -euo pipefail
export PYTHONUTF8=1
: "${WOLF_REPO:?请先设定独立私有信箱仓库 WOLF_REPO}"
name=${1:?需要信箱名}
reply_name=$(printf %s "$name" | tr "[:upper:]" "[:lower:]")
[[ "$name" != */* && "$name" != .* && "$name" != -* && "$name" != *" "* ]] || exit 2
[[ "$WOLF_REPO" != *lawleit101/wolf* ]] || { echo '拒绝公开信箱' >&2; exit 2; }
base=$(cd "$(dirname "$0")" && pwd)
key=$(printf %s "$WOLF_REPO" | git hash-object --stdin)
export WOLF_MAIL_DIR="${JBS_HOME:-$HOME/.jbs-mail}/$key/$name/box"
umask 077
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
submit() {
  local id=$1 file=$2
  for attempt in 1 2 3 4; do
    if "$base/answer.sh" "$reply_name" "$id" "$file" >&2; then return 0; fi
    sleep $((RANDOM%5+1))
  done
  echo "未送达，请用同一 ID 重试 $id" >&2
  return 1
}
if [[ $# == 3 ]]; then
  cat "$3" > "$tmp"
  submit "$2" "$tmp"
elif [[ $# == 1 ]]; then
  while true; do
    msg=$("$base/wait.sh" "$name" 3600)
    [[ "$msg" == NO_REQUEST ]] && continue
    if [[ "$msg" == *"【点名】只回：到" && "$msg" == ID:* ]]; then
      id=${msg%%$'\n'*}
      printf 到 > "$tmp"
      submit "${id#ID: }" "$tmp"
    else
      printf '%s\n' "$msg"
      break
    fi
  done
else
  echo '用法：seat/jubensha.sh 名字 [ID 回答文件]' >&2; exit 2
fi
