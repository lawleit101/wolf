/**
 * Fable 座位的信箱：把这一步的提示词写进 GitHub 仓库的 mail-req 分支，
 * 然后等 Fable 把回答写进 mail-ans 分支。
 */
import { getSeatConfig } from "./seat-config";
import type { LLMMessage } from "./llm";

const API = "https://api.github.com";
const REQ_BRANCH = "mail-req";
const ANS_BRANCH = "mail-ans";
const WAIT_MS = 4 * 60 * 1000;

/** 信箱文件名一律小写，座位名大小写写错也能对上。 */
const fileKey = (name: string) => name.toLowerCase();

/** 这一局里超时过的座位：后面的步子不再等，直接代打。 */
const absent = new Set<string>();
export function resetAbsentSeats(): void {
  absent.clear();
}
const POLL_MS = 3000;

function b64encode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
function b64decode(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** 最近一次被 GitHub 限流的时间（给屏幕提示用）。 */
let limitedAt = 0;
export function githubLimited(): boolean {
  return Date.now() - limitedAt < 60000;
}

async function gh(path: string, init?: RequestInit): Promise<Response> {
  const res = await ghRaw(path, init);
  if (res.status === 429 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") || (res.status === 403 && res.headers.get("retry-after"))) {
    limitedAt = Date.now();
  }
  return res;
}

function ghRaw(path: string, init?: RequestInit): Promise<Response> {
  const { token } = getSeatConfig().fable;
  return fetch(`${API}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token.trim()}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.headers ?? {}),
    },
  });
}

const reqSha: Record<string, string | undefined> = {};

/** 现在正在等谁回信（给屏幕上的提示用）。 */
const waiting = new Map<string, number>();
export function waitingSeats(): { name: string; since: number }[] {
  return [...waiting.entries()].map(([name, since]) => ({ name, since }));
}
const chains: Record<string, Promise<unknown>> = {};

/** GitHub 不允许同一时刻往同一个分支写几个文件，所以所有写信都排一条队，一封一封写。 */
let writeQueue: Promise<unknown> = Promise.resolve();

async function putRequestNow(repo: string, name: string, body: string): Promise<void> {
  const key = fileKey(name);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (!reqSha[key]) {
      const cur = await gh(`/repos/${repo}/contents/mail/req-${key}.json?ref=${REQ_BRANCH}&t=${Date.now()}`);
      if (cur.ok) reqSha[key] = ((await cur.json()) as { sha?: string }).sha;
    }
    const res = await gh(`/repos/${repo}/contents/mail/req-${key}.json`, {
      method: "PUT",
      body: JSON.stringify({
        message: "req",
        branch: REQ_BRANCH,
        content: b64encode(body),
        ...(reqSha[key] ? { sha: reqSha[key] } : {}),
      }),
    });
    if (res.ok) {
      reqSha[key] = ((await res.json()) as { content?: { sha?: string } }).content?.sha;
      return;
    }
    reqSha[key] = undefined;
    if (res.status !== 409 && res.status !== 422) throw new Error(`信箱写入失败 ${res.status}`);
    await new Promise((r) => setTimeout(r, 600 + attempt * 500));
  }
  throw new Error("信箱写入失败");
}

function putRequest(repo: string, name: string, body: string): Promise<void> {
  const run = writeQueue.then(() => putRequestNow(repo, name, body));
  writeQueue = run.catch(() => undefined);
  return run;
}

/**
 * 所有座位共用一个查信循环：每 4 秒只发一个请求，看 mail-ans 分支里哪些文件变了，
 * 变了的才去读内容。比每个座位各查各的省十倍以上的 GitHub 额度。
 */
const pendingAnswers = new Map<string, { id: string; resolve: (content: string) => void }>();
const seenAnsSha: Record<string, string> = {};
let pollTimer: number | null = null;

async function pollOnce(): Promise<void> {
  if (pendingAnswers.size === 0) return;
  const { repo } = getSeatConfig().fable;
  const res = await gh(`/repos/${repo.trim()}/contents/mail?ref=${ANS_BRANCH}&t=${Date.now()}`);
  if (!res.ok) return;
  const list = (await res.json()) as { name?: string; sha?: string }[];
  if (!Array.isArray(list)) return;
  for (const [key, waiter] of [...pendingAnswers.entries()]) {
    // 同一个座位可能有大小写不同的两个回答文件（新旧脚本各写各的），每个都要看
    const files = list.filter((f) => (f.name ?? "").toLowerCase() === `ans-${key}.json` && f.name && f.sha);
    for (const file of files) {
      const seenKey = `${file.name}:${waiter.id}`;
      if (seenAnsSha[seenKey] === file.sha) continue;
      seenAnsSha[seenKey] = file.sha as string;
      const fres = await gh(
        `/repos/${repo.trim()}/contents/mail/${encodeURIComponent(file.name as string)}?ref=${ANS_BRANCH}&t=${Date.now()}`
      );
      if (!fres.ok) {
        delete seenAnsSha[seenKey];
        continue;
      }
      try {
        const body = (await fres.json()) as { content?: string };
        const ans = JSON.parse(b64decode(body.content ?? "")) as { id?: string; content?: string };
        if (ans.id === waiter.id && typeof ans.content === "string") {
          pendingAnswers.delete(key);
          waiter.resolve(ans.content);
          break;
        }
      } catch {
        /* 文件还没写完整，下一轮再看 */
      }
    }
  }
}

function ensurePolling(): void {
  if (pollTimer !== null || typeof window === "undefined") return;
  let running = false;
  pollTimer = window.setInterval(async () => {
    if (running) return;
    if (pendingAnswers.size === 0) {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      pollTimer = null;
      return;
    }
    running = true;
    try {
      await pollOnce();
    } catch {
      /* keep polling */
    } finally {
      running = false;
    }
  }, 4000);
}

async function askOnce(messages: LLMMessage[], name: string, waitMs: number = WAIT_MS): Promise<string> {
  const { repo } = getSeatConfig().fable;
  const key = fileKey(name);
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  await putRequest(repo.trim(), name, JSON.stringify({ id, seat: name, ts: Date.now(), messages }));
  return new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      if (pendingAnswers.get(key)?.id === id) pendingAnswers.delete(key);
      reject(new Error(`${name} 超时`));
    }, waitMs);
    pendingAnswers.set(key, {
      id,
      resolve: (content) => {
        window.clearTimeout(timer);
        resolve(content);
      },
    });
    ensurePolling();
  });
}

/** 每个信箱座位一次只问一件事，按顺序排队。 */
export function askFable(messages: LLMMessage[], name: string): Promise<string> {
  if (absent.has(name)) return Promise.reject(new Error(`${name} 这局不在，直接代打`));
  const run = (chains[name] ?? Promise.resolve()).then(async () => {
    waiting.set(name, Date.now());
    try {
      return await askOnce(messages, name);
    } catch (err) {
      absent.add(name);
      throw err;
    } finally {
      waiting.delete(name);
    }
  });
  chains[name] = run.catch(() => undefined);
  return run;
}

/** 设置面板里的"测试信箱"：只检查 token 能不能读到仓库。 */
export async function testFableMailbox(): Promise<string> {
  const { repo } = getSeatConfig().fable;
  const res = await gh(`/repos/${repo.trim()}/branches/${REQ_BRANCH}`);
  if (res.ok) return "信箱通了";
  return `不通（${res.status}）`;
}

/** 把整局的公开记录镜像到信箱，给场外观察、赛后复盘用。 */
export async function mirrorState(body: string): Promise<void> {
  const { repo } = getSeatConfig().fable;
  await putRequest(repo.trim(), "_state", body);
}

/** 用同一个 token 读私有仓库里的一个文本文件（只在本机浏览器里读，不上传到别处）。 */
export async function readRepoFile(repo: string, path: string): Promise<string> {
  const res = await gh(`/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`);
  if (!res.ok) throw new Error(`读不到（${res.status}）`);
  const file = (await res.json()) as { content?: string };
  if (!file.content) throw new Error("文件是空的");
  return b64decode(file.content);
}

/** 开局前点名：给每个信箱座位发一封"点名"信，看谁在 2 分钟内应答。 */
export async function rollCall(
  names: string[],
  onUpdate: (name: string, ok: boolean) => void
): Promise<void> {
  await Promise.all(
    names.map(async (name) => {
      try {
        await askOnce(
          [
            {
              role: "user",
              content:
                "【点名】这不是游戏内的一步。你是座位「" + name + "」。收到请只回复一个字：到",
            },
          ],
          name,
          120000
        );
        onUpdate(name, true);
      } catch {
        onUpdate(name, false);
      }
    })
  );
}
