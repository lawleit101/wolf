import sys, json
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(1)
out = ["# 狼人杀旁观记录（公开信息，不含身份）", ""]
head = "阶段：%s　第 %s 天" % (d.get("phase"), d.get("day"))
if d.get("winner"):
    head += "　胜方：%s" % d["winner"]
out += [head, "", "## 座位"]
for p in d.get("players", []):
    out.append("- %s号 %s：%s" % (p["seat"], p["name"], "存活" if p["alive"] else "已出局"))
out += ["", "## 全部公开发言与法官播报"]
for m in d.get("messages", []):
    out.append("- [%s天] %s：%s" % (m.get("day"), m["who"], m["text"]))
if d.get("winner"):
    out += ["", "## 游戏已结束，身份公开"]
    out += ["- %s号 %s：%s" % (p["seat"], p["name"], p["role"]) for p in d.get("players", [])]
print("\n".join(out))
