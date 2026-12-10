"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_SEAT_CONFIG,
  PROVIDER_META,
  getSeatConfig,
  saveSeatConfig,
  type ProviderId,
  type SeatConfig,
} from "@/lib/seat-config";
import { testFableMailbox } from "@/lib/fable-relay";

const IDS: ProviderId[] = ["deepseek", "gemini", "claude"];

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

async function testProvider(id: ProviderId, cfg: SeatConfig): Promise<string> {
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
        model: cfg[id].model.trim(),
        messages: [{ role: "user", content: "只回复两个字：在的" }],
        max_tokens: 200,
      }),
    });
    const text = await res.text();
    if (!res.ok) return `不通（${res.status}）：${text.slice(0, 160)}`;
    try {
      const j = JSON.parse(text) as { choices?: { message?: { content?: string } }[] };
      return `通了：${(j.choices?.[0]?.message?.content ?? "").slice(0, 30) || "（空回复）"}`;
    } catch {
      return "通了";
    }
  } catch (e) {
    return `连不上：${e instanceof Error ? e.message : String(e)}`;
  }
}

export function SeatConfigPanel() {
  const [open, setOpen] = useState(false);
  const [cfg, setCfg] = useState<SeatConfig>(DEFAULT_SEAT_CONFIG);
  const [status, setStatus] = useState<Record<string, string>>({});

  useEffect(() => {
    setCfg(getSeatConfig());
  }, [open]);

  const update = (next: SeatConfig) => {
    setCfg(next);
    saveSeatConfig(next);
  };
  const setProv = (id: ProviderId, patch: Partial<SeatConfig[ProviderId]>) =>
    update({ ...cfg, [id]: { ...cfg[id], ...patch } });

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
            <p style={{ fontSize: 13, color: "#6b5a45", margin: "6px 0 12px" }}>
              填了 key 的每一家都会上桌，座位轮流分。key 只存在这台手机的浏览器里。
            </p>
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
                  placeholder="模型名"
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
            </div>
          </div>
        </div>
      )}
    </>
  );
}
