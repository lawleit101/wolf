"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_SEAT_CONFIG,
  PROVIDER_META,
  getSeatConfig,
  mailSeatNames,
  modelsOf,
  saveSeatConfig,
  type ProviderId,
  type SeatConfig,
} from "@/lib/seat-config";
import { readRepoFile, rollCall, testFableMailbox } from "@/lib/fable-relay";

const IDS: ProviderId[] = ["deepseek", "gemini", "claude", "relay"];

const box: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: 8,
  border: "1px solid #c9b99a",
  background: "#fffdf7",
  color: "#2b2118",
  fontSize: 14,
  marginTop: 4,
};
const btn: React.CSSProperties = {
  padding: "8px 14px",
  borderRadius: 8,
  border: "1px solid #7a5c3a",
  background: "#7a5c3a",
  color: "#fff",
  fontSize: 14,
};

async function testOne(id: ProviderId, cfg: SeatConfig, model: string): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg[id].key.trim()}`,
  };
  if (id === "claude") {
    headers["x-api-key"] = cfg[id].key.trim();
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  }
  try {
    const res = await fetch(PROVIDER_META[id].url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "只回复两个字：在的" }],
        max_tokens: 2000,
      }),
    });
    const text = await res.text();
    if (!res.ok) return `不通（${res.status}）：${text.slice(0, 120)}`;
    return "通了";
  } catch (e) {
    return `连不上：${e instanceof Error ? e.message : String(e)}`;
  }
}

/** 一家填了几个模型就逐个测；全部通才算"通了"。 */
async function testProvider(id: ProviderId, cfg: SeatConfig): Promise<string> {
  const models = modelsOf(cfg, id);
  if (models.length === 0) return "不通：没填模型名";
  const parts: string[] = [];
  let allOk = true;
  for (const m of models) {
    const r = await testOne(id, cfg, m);
    if (r !== "通了") allOk = false;
    parts.push(models.length > 1 ? `${m} ${r}` : r);
  }
  return allOk ? `通了${models.length > 1 ? `（${models.join("、")}）` : ""}` : parts.join("；");
}

const KEY_REPO = "lawleit101/live";
const KEY_FILE = "钥匙.md";
const KEY_NAMES: Record<ProviderId, RegExp> = {
  deepseek: /^DEEPSEEK/,
  gemini: /^GEMINI/,
  claude: /^ANTHROPIC/,
  relay: /^INFISTAR/,
};

/** 问中转站它那边的模型叫什么名字（各家中转的叫法不一样）。 */
async function listRelayModels(cfg: SeatConfig): Promise<string> {
  try {
    const res = await fetch(PROVIDER_META.relay.url.replace(/\/chat\/completions$/, "/models"), {
      headers: { Authorization: `Bearer ${cfg.relay.key.trim()}` },
    });
    if (!res.ok) return `查不到（${res.status}）`;
    const j = (await res.json()) as { data?: { id?: string }[] };
    const ids = (j.data ?? []).map((m) => m.id ?? "").filter(Boolean);
    const claude = ids.filter((m) => /claude|fable|opus|sonnet|mythos/i.test(m));
    return (claude.length ? claude : ids).slice(0, 30).join("，") || "列表是空的";
  } catch (e) {
    return `连不上：${e instanceof Error ? e.message : String(e)}`;
  }
}

/** 从钥匙表里找出 `名字` | `值` 这样的行。 */
function parseKeyTable(text: string): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  const re = /`([A-Z][A-Z0-9_]+)`[^|`]*\|\s*`([^`\s]{16,})`/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ name: m[1], value: m[2] });
  return out;
}

export function SeatConfigPanel() {
  const [open, setOpen] = useState(false);
  const [cfg, setCfg] = useState<SeatConfig>(DEFAULT_SEAT_CONFIG);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [roll, setRoll] = useState<Record<string, string>>({});
  const [rolling, setRolling] = useState(false);

  const doRollCall = async () => {
    const names = mailSeatNames(getSeatConfig());
    if (names.length === 0) {
      setStatus((st) => ({ ...st, fable: "先贴令牌、打勾、写名字" }));
      return;
    }
    setRolling(true);
    setRoll(Object.fromEntries(names.map((n) => [n, "等待中…"])));
    await rollCall(names, (name, ok) => setRoll((r) => ({ ...r, [name]: ok ? "到 ✓" : "没应答 ✗" })));
    setRolling(false);
  };

  useEffect(() => {
    setCfg(getSeatConfig());
  }, [open]);

  const update = (next: SeatConfig) => {
    setCfg(next);
    saveSeatConfig(next);
  };
  const setProv = (id: ProviderId, patch: Partial<SeatConfig[ProviderId]>) =>
    update({ ...cfg, [id]: { ...cfg[id], ...patch } });

  const importKeys = async () => {
    setStatus((st) => ({ ...st, imp: "读取中…" }));
    try {
      const rows = parseKeyTable(await readRepoFile(KEY_REPO, KEY_FILE));
      let next = { ...cfg };
      const notes: string[] = [];
      for (const id of IDS) {
        // 同一家有几把就从最新的一把试起，哪把能通用哪把
        const cands = rows.filter((r) => KEY_NAMES[id].test(r.name)).reverse();
        let ok = false;
        for (const c of cands) {
          const trial = { ...next, [id]: { ...next[id], key: c.value, enabled: true } };
          const r = await testProvider(id, trial);
          if (r.startsWith("通了")) {
            next = trial;
            ok = true;
            setStatus((st) => ({ ...st, [id]: `${c.name}：${r}` }));
            break;
          }
          setStatus((st) => ({ ...st, [id]: `${c.name}：${r}` }));
        }
        notes.push(`${PROVIDER_META[id].label}${ok ? "✓" : cands.length ? "✗" : "（表里没有）"}`);
      }
      update(next);
      setStatus((st) => ({ ...st, imp: notes.join("  ") }));
    } catch (e) {
      setStatus((st) => ({ ...st, imp: e instanceof Error ? e.message : String(e) }));
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          position: "fixed",
          left: 12,
          bottom: 12,
          zIndex: 9998,
          padding: "8px 12px",
          borderRadius: 999,
          border: "1px solid #7a5c3a",
          background: "#fff8e8",
          color: "#5a4127",
          fontSize: 13,
          boxShadow: "0 2px 8px rgba(0,0,0,.2)",
        }}
      >
        座位 / Key
      </button>
      {open && (
        <div
          style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(0,0,0,.5)", overflowY: "auto" }}
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 480,
              margin: "24px auto",
              background: "#fbf5e6",
              color: "#2b2118",
              borderRadius: 14,
              padding: 16,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <b style={{ fontSize: 17 }}>谁坐在桌上</b>
              <button type="button" style={btn} onClick={() => setOpen(false)}>
                好了
              </button>
            </div>
            <div style={{ margin: "10px 0" }}>
              <button
                type="button"
                style={{ ...btn, background: "#8c1d18", borderColor: "#8c1d18" }}
                onClick={() => {
                  try {
                    window.localStorage.removeItem("wolfcha.game_state");
                  } catch {
                    /* ignore */
                  }
                  window.location.reload();
                }}
              >
                放弃这一局，开新局
              </button>
              <span style={{ fontSize: 12, color: "#6b5a45", marginLeft: 8 }}>key 和名单都会保留</span>
            </div>
            <p style={{ fontSize: 13, color: "#6b5a45", margin: "6px 0 12px" }}>
              填了 key 的每一家都会上桌，座位轮流分。key 只存在这台手机的浏览器里。
            </p>
            <div style={{ borderTop: "1px solid #e2d6bd", padding: "10px 0" }}>
              <b>省事的办法</b>
              <p style={{ fontSize: 12, color: "#6b5a45", margin: "4px 0" }}>
                先在最下面贴好 GitHub token，再点这个：直接从你的私有仓库读钥匙表，自动填好并逐个测试。
              </p>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button type="button" style={btn} onClick={importKeys}>
                  从仓库读钥匙
                </button>
                <span style={{ fontSize: 12 }}>{status.imp ?? ""}</span>
              </div>
            </div>
            {IDS.map((id) => (
              <div key={id} style={{ borderTop: "1px solid #e2d6bd", padding: "10px 0" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={cfg[id].enabled}
                    onChange={(e) => setProv(id, { enabled: e.target.checked })}
                  />
                  {PROVIDER_META[id].label}
                </label>
                <input
                  style={box}
                  type="password"
                  autoComplete="off"
                  placeholder={`API Key（${PROVIDER_META[id].keyHint}）`}
                  value={cfg[id].key}
                  onChange={(e) => setProv(id, { key: e.target.value })}
                />
                <input
                  style={box}
                  placeholder="模型名，多个用逗号隔开，每个占一个座位"
                  value={cfg[id].model}
                  onChange={(e) => setProv(id, { model: e.target.value })}
                />
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                  <button
                    type="button"
                    style={{ ...btn, background: "#fff8e8", color: "#5a4127" }}
                    onClick={async () => {
                      setStatus((s) => ({ ...s, [id]: "测试中…" }));
                      const r = await testProvider(id, cfg);
                      setStatus((s) => ({ ...s, [id]: r }));
                    }}
                  >
                    测试
                  </button>
                  <span style={{ fontSize: 12, wordBreak: "break-all" }}>{status[id] ?? ""}</span>
                </div>
                {id === "relay" && (
                  <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      style={{ ...btn, background: "#fff8e8", color: "#5a4127" }}
                      onClick={async () => {
                        setStatus((st) => ({ ...st, relayModels: "查询中…" }));
                        const r = await listRelayModels(cfg);
                        setStatus((st) => ({ ...st, relayModels: r }));
                      }}
                    >
                      查它那边的模型名
                    </button>
                    <div style={{ fontSize: 12, wordBreak: "break-all", marginTop: 4 }}>{status.relayModels ?? ""}</div>
                  </div>
                )}
              </div>
            ))}
            <div style={{ borderTop: "1px solid #e2d6bd", padding: "10px 0" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={cfg.fable.enabled}
                  onChange={(e) => update({ ...cfg, fable: { ...cfg.fable, enabled: e.target.checked } })}
                />
                聊天里的 Claude 本人上桌
              </label>
              <p style={{ fontSize: 12, color: "#6b5a45", margin: "4px 0" }}>
                通过 GitHub 信箱收发，每一步要等十几秒。开局前先在聊天里叫他们守着。
              </p>
              <input
                style={box}
                type="password"
                autoComplete="off"
                placeholder="GitHub token（只给信箱仓库的 Contents 读写）"
                value={cfg.fable.token}
                onChange={(e) => update({ ...cfg, fable: { ...cfg.fable, token: e.target.value } })}
              />
              <input
                style={box}
                placeholder="谁上桌，逗号分隔（例如 Fable,Opus）"
                value={cfg.fable.names}
                onChange={(e) => update({ ...cfg, fable: { ...cfg.fable, names: e.target.value } })}
              />
              <input
                style={box}
                placeholder="信箱仓库（owner/name）"
                value={cfg.fable.repo}
                onChange={(e) => update({ ...cfg, fable: { ...cfg.fable, repo: e.target.value } })}
              />
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                <button
                  type="button"
                  style={{ ...btn, background: "#fff8e8", color: "#5a4127" }}
                  onClick={async () => {
                    setStatus((s) => ({ ...s, fable: "测试中…" }));
                    let r = "";
                    try {
                      r = await testFableMailbox();
                    } catch (e) {
                      r = `连不上：${e instanceof Error ? e.message : String(e)}`;
                    }
                    setStatus((s) => ({ ...s, fable: r }));
                  }}
                >
                  测试信箱
                </button>
                <span style={{ fontSize: 12 }}>{status.fable ?? ""}</span>
              </div>
              <div style={{ marginTop: 10 }}>
                <button type="button" style={btn} disabled={rolling} onClick={doRollCall}>
                  {rolling ? "点名中（最多 2 分钟）…" : "开局前点名"}
                </button>
                <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.8 }}>
                  {Object.entries(roll).map(([n, v]) => (
                    <div key={n}>
                      {n}：{v}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
