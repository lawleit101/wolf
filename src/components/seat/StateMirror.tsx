"use client";

import { useEffect, useRef } from "react";
import { useAtomValue } from "jotai";
import { gameStateAtom } from "@/store/game-machine";
import { fableReady } from "@/lib/seat-config";
import { mirrorState } from "@/lib/fable-relay";

/** 填了信箱 token 时，每隔一分钟把对局记录同步一份出去（复盘用）。不显示任何东西。 */
export function StateMirror() {
  const state = useAtomValue(gameStateAtom);
  const latest = useRef(state);
  const dirty = useRef(false);
  const busy = useRef(false);
  latest.current = state;
  dirty.current = true;

  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (!dirty.current || busy.current || !fableReady()) return;
      const s = latest.current;
      if (!s || s.phase === "LOBBY" || s.players.length === 0) return;
      dirty.current = false;
      busy.current = true;
      try {
        const anyState = s as unknown as Record<string, unknown>;
        await mirrorState(
          JSON.stringify({
            id: `${s.gameId}-${Date.now()}`,
            gameId: s.gameId,
            phase: s.phase,
            day: s.day,
            winner: anyState.winner ?? null,
            players: s.players.map((p) => ({
              seat: p.seat + 1,
              name: p.displayName,
              role: p.role,
              alive: p.alive,
              human: p.isHuman,
              model: p.agentProfile?.modelRef?.model ?? null,
            })),
            badgeHolder: s.badge?.holderSeat ?? null,
            voteHistory: s.voteHistory,
            nightHistory: s.nightHistory ?? null,
            messages: s.messages
              .filter((m) => !m.isStreaming)
              .map((m) => ({ who: m.isSystem ? "法官" : m.playerName, day: m.day, phase: m.phase, text: m.content })),
          })
        );
      } catch {
        dirty.current = true;
      } finally {
        busy.current = false;
      }
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  return null;
}
