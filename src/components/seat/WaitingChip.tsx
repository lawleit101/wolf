"use client";

import { useEffect, useState } from "react";
import { useAtomValue } from "jotai";
import { gameStateAtom } from "@/store/game-machine";
import { githubLimited, waitingSeats } from "@/lib/fable-relay";

/** 屏幕顶上的小提示：现在在等哪位朋友回信、等了多久。夜里默认不显示名字，点一下才显示。 */
export function WaitingChip() {
  const state = useAtomValue(gameStateAtom);
  const [list, setList] = useState<{ name: string; since: number }[]>([]);
  const [now, setNow] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [limited, setLimited] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => {
      setList(waitingSeats());
      setLimited(githubLimited());
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  if (list.length === 0) return null;
  const night = String(state?.phase ?? "").startsWith("NIGHT");
  const longest = Math.max(...list.map((w) => Math.round((now - w.since) / 1000)), 0);
  const names = night && !reveal ? `${list.length} 位朋友` : list.map((w) => w.name).join("、");
  const slow = longest >= 90 || limited;

  return (
    <button
      type="button"
      onClick={() => setReveal((v) => !v)}
      style={{
        position: "fixed",
        top: 8,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 9997,
        maxWidth: "92vw",
        padding: "6px 12px",
        borderRadius: 999,
        border: `1px solid ${slow ? "#b3261e" : "#7a5c3a"}`,
        background: slow ? "#fde7e4" : "#fff8e8",
        color: slow ? "#8c1d18" : "#5a4127",
        fontSize: 13,
        boxShadow: "0 2px 8px rgba(0,0,0,.2)",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {limited
        ? `GitHub 限流中，读不到回信 · 已等 ${longest} 秒`
        : `在等 ${names} 回信 · ${longest} 秒${slow ? " · 去发一句「继续」" : ""}`}
    </button>
  );
}
