import { spawn } from "child_process";
import type { ChildProcessWithoutNullStreams } from "child_process";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import vm from "vm";

const __dirname = dirname(fileURLToPath(import.meta.url));

const PYTHON_BIN = "/home/runner/workspace/.pythonlibs/bin/python";
const CAPTCHA_ID = "fef5c67c39074e9d845f4bf579cc07af";
const REFERER = "https://mtacc.mobilelegends.com/";
const FP_H = "mtacc.mobilelegends.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const YIDUN_DOMAINS = ["https://c.dun.163.com", "https://c.dun.163yun.com"];

// ─── dun163.js JS context ───────────────────────────────────────────────────

let _jsCtx: vm.Context | null = null;

function getJsCtx(): vm.Context {
  if (_jsCtx) return _jsCtx;
  const code = readFileSync(join(__dirname, "dun163.js"), "utf8");
  const ctx: Record<string, unknown> = {
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    console: { log: () => {}, error: () => {}, warn: () => {}, debug: () => {} },
  };
  ctx["window"] = ctx;
  ctx["global"] = ctx;
  ctx["self"] = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { timeout: 10000 });
  _jsCtx = ctx;
  return ctx;
}

function callJs(fn: string, ...args: unknown[]): unknown {
  const ctx = getJsCtx();
  // Serialize args to JSON and reconstruct inside the VM context so that
  // Array.isArray() and instanceof checks inside dun163.js work correctly.
  const argsJson = args.map((a) => JSON.stringify(a)).join(", ");
  const script = `(${fn})(${argsJson})`;
  return vm.runInContext(script, ctx, { timeout: 8000 });
}

// ─── Python ML Worker ────────────────────────────────────────────────────────

let _pyProc: ChildProcessWithoutNullStreams | null = null;
let _pyReady = false;
let _pyBuf = "";
const _pyQueue: Array<{
  resolve: (v: { clicks?: { x: number; y: number }[] }) => void;
  reject: (e: Error) => void;
}> = [];

function startPyWorker(): Promise<void> {
  return new Promise((resolve, reject) => {
    const scriptPath = join(__dirname, "captcha_ml.py");
    const proc = spawn(PYTHON_BIN, [scriptPath], { stdio: ["pipe", "pipe", "pipe"] });

    proc.stderr.on("data", (d: Buffer) => {
      const msg = d.toString().trim();
      if (msg) console.error("[ML]", msg);
    });

    proc.stdout.on("data", (d: Buffer) => {
      _pyBuf += d.toString();
      let idx: number;
      while ((idx = _pyBuf.indexOf("\n")) !== -1) {
        const line = _pyBuf.slice(0, idx).trim();
        _pyBuf = _pyBuf.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line) as Record<string, unknown>;
          if (msg.status === "ready") {
            _pyReady = true;
            _pyProc = proc;
            resolve();
          } else {
            const pending = _pyQueue.shift();
            if (pending) {
              if (msg.error) pending.reject(new Error(String(msg.error)));
              else pending.resolve(msg as { clicks?: { x: number; y: number }[] });
            }
          }
        } catch {}
      }
    });

    proc.on("exit", () => {
      _pyProc = null;
      _pyReady = false;
      _pyQueue.forEach((q) => q.reject(new Error("Python process exited")));
      _pyQueue.length = 0;
    });

    setTimeout(() => {
      if (!_pyReady) reject(new Error("Python worker timed out"));
    }, 60000);
  });
}

async function ensurePyWorker(): Promise<void> {
  if (_pyReady && _pyProc) return;
  await startPyWorker();
}

async function getClickPoints(
  imageUrl: string
): Promise<{ x: number; y: number }[] | null> {
  try {
    await ensurePyWorker();
    return await new Promise((resolve) => {
      _pyQueue.push({
        resolve: (v) => resolve(v.clicks ?? null),
        reject: () => resolve(null),
      });
      _pyProc!.stdin.write(JSON.stringify({ image_url: imageUrl, ua: UA }) + "\n");
    });
  } catch {
    return null;
  }
}

// ─── Yidun HTTP helpers ───────────────────────────────────────────────────────

function randomJsonp(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  return (
    "__JSONP_" +
    Array.from({ length: 7 }, () => chars[Math.floor(Math.random() * chars.length)]).join("") +
    "_"
  );
}

function parseJsonp(text: string): Record<string, unknown> {
  try {
    const m = text.match(/\(([\s\S]*)\)/);
    if (m) return JSON.parse(m[1]) as Record<string, unknown>;
  } catch {}
  return {};
}

const COMMON_HEADERS = {
  "User-Agent": UA,
  Referer: REFERER,
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
};

async function apiGetconf(domain: string): Promise<Record<string, unknown>> {
  const p = new URLSearchParams({
    referer: REFERER,
    zoneId: "",
    dt: "",
    id: CAPTCHA_ID,
    ipv6: "false",
    runEnv: "10",
    iv: "5",
    loadVersion: "2.5.3",
    lang: "en-US",
    callback: randomJsonp() + "0",
  });
  const res = await fetch(`${domain}/api/v2/getconf?${p}`, {
    headers: COMMON_HEADERS,
    signal: AbortSignal.timeout(12000),
  });
  const parsed = parseJsonp(await res.text());
  return (parsed.data as Record<string, unknown>) ?? {};
}

async function apiGet(
  domain: string,
  dt: string,
  bid: string,
  irToken?: string
): Promise<{ data: Record<string, unknown>; fp: string }> {
  const fp = callJs("get_fp", FP_H, UA) as string;
  const cb = callJs("get_cb") as string;
  const p = new URLSearchParams({
    referer: REFERER,
    zoneId: "CN31",
    dt,
    id: bid,
    fp,
    https: "true",
    type: "",
    version: "2.28.5",
    dpr: "1",
    dev: "1",
    cb,
    ipv6: "false",
    runEnv: "10",
    group: "",
    scene: "",
    lang: "en-US",
    sdkVersion: "",
    loadVersion: "2.5.3",
    iv: "4",
    user: "",
    width: "320",
    audio: "false",
    sizeType: "10",
    smsVersion: "v3",
    token: "",
    callback: randomJsonp() + "0",
  });
  if (irToken) p.set("irToken", irToken);
  const res = await fetch(`${domain}/api/v3/get?${p}`, {
    headers: COMMON_HEADERS,
    signal: AbortSignal.timeout(12000),
  });
  const parsed = parseJsonp(await res.text());
  return { data: (parsed.data as Record<string, unknown>) ?? {}, fp };
}

async function apiCheck(
  domain: string,
  dt: string,
  bid: string,
  token: string,
  clickPoints: { x: number; y: number }[]
): Promise<Record<string, unknown>> {
  const checkData = callJs("get_click_check_data", clickPoints, token) as string;
  const cb = callJs("get_cb") as string;
  const p = new URLSearchParams({
    referer: REFERER,
    zoneId: "CN31",
    dt,
    id: bid,
    token,
    data: checkData,
    width: "320",
    type: "7",
    version: "2.28.5",
    cb,
    user: "",
    extraData: "",
    bf: "0",
    runEnv: "10",
    sdkVersion: "",
    loadVersion: "2.5.3",
    iv: "4",
    callback: randomJsonp() + "1",
  });
  const res = await fetch(`${domain}/api/v3/check?${p}`, {
    headers: COMMON_HEADERS,
    signal: AbortSignal.timeout(12000),
  });
  const parsed = parseJsonp(await res.text());
  return (parsed.data as Record<string, unknown>) ?? {};
}

// ─── Public API ───────────────────────────────────────────────────────────────

async function attemptOnce(): Promise<string | null> {
  const domain = YIDUN_DOMAINS[Math.floor(Math.random() * YIDUN_DOMAINS.length)];
  const confData = await apiGetconf(domain);
  if (!confData.dt) return null;

  const dt = confData.dt as string;
  const acData = (confData.ac ?? {}) as Record<string, string>;
  const bid = acData.bid;
  const irData = (confData.ir ?? {}) as Record<string, unknown>;
  const irToken = irData.enable ? (irData.token as string | undefined) : undefined;
  if (!bid) return null;

  const { data: getData, fp } = await apiGet(domain, dt, bid, irToken);
  const captchaType = (getData.type as number) ?? 7;
  const captchaToken = getData.token as string;
  if (!captchaToken) return null;
  if (captchaType !== 7) return null;

  const bgUrls = (getData.bg as string[]) ?? [];
  if (!bgUrls.length) return null;

  let clickPoints = await getClickPoints(bgUrls[0]);
  if (!clickPoints) {
    clickPoints = [
      { x: 80 + Math.floor(Math.random() * 10) - 5, y: 70 + Math.floor(Math.random() * 10) - 5 },
      { x: 160 + Math.floor(Math.random() * 10) - 5, y: 120 + Math.floor(Math.random() * 10) - 5 },
      { x: 240 + Math.floor(Math.random() * 10) - 5, y: 90 + Math.floor(Math.random() * 10) - 5 },
    ];
  }

  const checkData = await apiCheck(domain, dt, bid, captchaToken, clickPoints);
  if (checkData.result !== true) return null;

  const validateRaw = checkData.validate as string;
  if (!validateRaw) return null;

  const decoded = callJs("do_onVerify", validateRaw, fp) as string;
  if (!decoded || decoded.length < 10) return null;
  return decoded;
}

export async function generateRealToken(maxAttempts = 8): Promise<string | null> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const token = await attemptOnce();
      if (token) return token;
    } catch (err) {
      console.error(`[Yidun] attempt ${i + 1} failed:`, (err as Error).message);
    }
    // Small delay between retries to avoid rate limiting
    if (i < maxAttempts - 1) await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

export async function warmup(): Promise<void> {
  try {
    getJsCtx();
    await ensurePyWorker();
    console.log("[Yidun] warmup complete");
  } catch (e) {
    console.error("[Yidun] warmup error:", e);
  }
}
