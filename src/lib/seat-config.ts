/**
 * 每个座位用哪家模型 + Fable 座位的配置。
 * 全部存在本机浏览器 localStorage，不进仓库、不经过任何服务器。
 */
export type ProviderId = "deepseek" | "gemini" | "claude";

export interface ProviderCfg {
  enabled: boolean;
  key: string;
  model: string;
}

export interface FableCfg {
  enabled: boolean;
  token: string; // GitHub fine-grained token，只给信箱仓库的 Contents 读写
  repo: string; // owner/name
  names: string; // 走信箱上桌的名字，逗号分隔，例如 "Fable,Opus"
}

export interface SeatConfig {
  deepseek: ProviderCfg;
  gemini: ProviderCfg;
  claude: ProviderCfg;
  fable: FableCfg;
}

export const PROVIDER_META: Record<ProviderId, { label: string; url: string; keyHint: string }> = {
  deepseek: { label: "DeepSeek", url: "https://api.deepseek.com/chat/completions", keyHint: "sk-..." },
  gemini: {
    label: "Gemini",
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    keyHint: "AIza...",
  },
  claude: { label: "Claude", url: "https://api.anthropic.com/v1/chat/completions", keyHint: "sk-ant-..." },
};

const STORAGE_KEY = "wolf_seat_config_v1";

export const DEFAULT_SEAT_CONFIG: SeatConfig = {
  deepseek: { enabled: true, key: "", model: "deepseek-flash" },
  gemini: { enabled: true, key: "", model: "gemini-3.7-flash" },
  claude: { enabled: true, key: "", model: "claude-sonnet-5-5" },
  fable: { enabled: false, token: "", repo: "lawleit101/wolf", names: "Fable" },
};

export function getSeatConfig(): SeatConfig {
  if (typeof window === "undefined") return DEFAULT_SEAT_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SEAT_CONFIG;
    const p = JSON.parse(raw) as Partial<SeatConfig>;
    return {
      deepseek: { ...DEFAULT_SEAT_CONFIG.deepseek, ...(p.deepseek ?? {}) },
      gemini: { ...DEFAULT_SEAT_CONFIG.gemini, ...(p.gemini ?? {}) },
      claude: { ...DEFAULT_SEAT_CONFIG.claude, ...(p.claude ?? {}) },
      fable: { ...DEFAULT_SEAT_CONFIG.fable, ...(p.fable ?? {}) },
    };
  } catch {
    return DEFAULT_SEAT_CONFIG;
  }
}

export function saveSeatConfig(cfg: SeatConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    /* ignore */
  }
}

export function activeProviders(cfg: SeatConfig = getSeatConfig()): ProviderId[] {
  return (["deepseek", "gemini", "claude"] as ProviderId[]).filter(
    (id) => cfg[id].enabled && cfg[id].key.trim() && cfg[id].model.trim()
  );
}

export function fableReady(cfg: SeatConfig = getSeatConfig()): boolean {
  return cfg.fable.enabled && !!cfg.fable.token.trim() && !!cfg.fable.repo.trim();
}

export function hasAnySeatProvider(): boolean {
  return activeProviders().length > 0;
}

export const MAIL_PREFIX = "mail:";

/** 走信箱上桌的名字列表（只留字母数字和汉字，最多 4 个）。 */
export function mailSeatNames(cfg: SeatConfig = getSeatConfig()): string[] {
  if (!fableReady(cfg)) return [];
  const seen = new Set<string>();
  return cfg.fable.names
    .split(/[,，\s]+/)
    .map((n) => n.replace(/[^0-9A-Za-z\u4e00-\u9fa5]/g, "").slice(0, 12))
    .filter((n) => n && !seen.has(n) && seen.add(n))
    .slice(0, 10);
}

export function mailSeatName(model: string | undefined): string | null {
  return model && model.startsWith(MAIL_PREFIX) ? model.slice(MAIL_PREFIX.length) : null;
}

/** 给一局游戏的 AI 座位分配模型：每家至少一个，Fable 占一个，其余轮流分。 */
export function buildSeatModels(count: number): string[] {
  const cfg = getSeatConfig();
  const provs = activeProviders(cfg);
  if (provs.length === 0 || count <= 0) return [];
  const out: string[] = [];
  for (const name of mailSeatNames(cfg)) {
    if (out.length < count) out.push(`${MAIL_PREFIX}${name}`);
  }
  let i = Math.floor(Math.random() * provs.length);
  while (out.length < count) {
    const id = provs[i % provs.length];
    out.push(`${id}/${cfg[id].model.trim()}`);
    i += 1;
  }
  for (let k = out.length - 1; k > 0; k -= 1) {
    const j = Math.floor(Math.random() * (k + 1));
    [out[k], out[j]] = [out[j], out[k]];
  }
  return out.slice(0, count);
}

export interface HttpRoute {
  kind: "http";
  provider: ProviderId;
  url: string;
  model: string;
  headers: Record<string, string>;
}
export type Route = HttpRoute | { kind: "fable"; name: string } | null;

function httpRoute(id: ProviderId, cfg: SeatConfig, model?: string): HttpRoute {
  const key = cfg[id].key.trim();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`,
  };
  if (id === "claude") {
    headers["x-api-key"] = key;
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  }
  return { kind: "http", provider: id, url: PROVIDER_META[id].url, model: model || cfg[id].model.trim(), headers };
}

/** 没指定座位模型的调用（生成人设、总结、复盘）走第一家可用的。 */
export function defaultRoute(): HttpRoute | null {
  const cfg = getSeatConfig();
  const provs = activeProviders(cfg);
  return provs.length ? httpRoute(provs[0], cfg) : null;
}

export function resolveRoute(model: string | undefined): Route {
  const cfg = getSeatConfig();
  const mailName = mailSeatName(model);
  if (mailName) return fableReady(cfg) ? { kind: "fable", name: mailName } : defaultRoute();
  if (model) {
    const slash = model.indexOf("/");
    if (slash > 0) {
      const id = model.slice(0, slash) as ProviderId;
      if (id in PROVIDER_META && cfg[id]?.key.trim()) return httpRoute(id, cfg, model.slice(slash + 1));
    }
  }
  return defaultRoute();
}
