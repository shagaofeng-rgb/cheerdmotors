import fs from "node:fs/promises";
import path from "node:path";

type RedisResult<T> = { result?: T; error?: string };

class DurableStoreRequestError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

const PREVIEW_DATA_DIR = !process.env.VERCEL ? process.env.COWIN_LOCAL_DATA_DIR : undefined;
const LOCAL_DATA_DIR = PREVIEW_DATA_DIR ? path.resolve(PREVIEW_DATA_DIR) : process.env.VERCEL ? path.join("/tmp", "cheerdmotors-commerce") : path.join(process.cwd(), ".data");
const KV_URL = PREVIEW_DATA_DIR ? "" : (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/$/, "");
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
const STORE_PREFIX = process.env.COMMERCE_STORE_PREFIX || "cheerdmotors-commerce";
const READ_CACHE_TTL_MS = 2_000;
const readCache = new Map<string, { value: string | null; expiresAt: number }>();
const pendingReads = new Map<string, Promise<string | null>>();

export function durableStoreConfigured() {
  return Boolean(KV_URL && KV_TOKEN);
}

export function durableStoreStatus() {
  return {
    configured: durableStoreConfigured(),
    provider: durableStoreConfigured() ? "kv_rest" : process.env.VERCEL ? "serverless_tmp_fallback" : "local_file",
    storePrefix: STORE_PREFIX,
  };
}

function storeKey(fileName: string) {
  return `${STORE_PREFIX}:${fileName.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
}

function localFile(fileName: string) {
  return path.join(LOCAL_DATA_DIR, fileName);
}

function safeJson<T>(value: string | null | undefined): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

async function kvPipeline<T>(commands: string[][], attempts = 3) {
  const body = JSON.stringify(commands);
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${KV_URL}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        throw new DurableStoreRequestError(`Durable store request failed: ${response.status}`, retryable);
      } else {
        const payload = (await response.json()) as RedisResult<T>[];
        const error = payload.find((item) => item.error)?.error;
        if (error) throw new DurableStoreRequestError(`Durable store command failed: ${error}`, false);
        return payload.map((item) => item.result);
      }
    } catch (error) {
      lastError = error;
      if ((error instanceof DurableStoreRequestError && !error.retryable) || attempt === attempts) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, Math.min(2_000, 160 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 80)));
  }

  throw lastError instanceof Error ? lastError : new Error("Durable store request failed");
}

async function readKvValue(key: string) {
  const cached = readCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = pendingReads.get(key);
  if (pending) return pending;
  const request = kvPipeline<string | null>([["GET", key]])
    .then(([value]) => {
      const normalized = typeof value === "string" ? value : null;
      readCache.set(key, { value: normalized, expiresAt: Date.now() + READ_CACHE_TTL_MS });
      return normalized;
    })
    .finally(() => pendingReads.delete(key));
  pendingReads.set(key, request);
  return request;
}

function clearReadCache(fileName: string) {
  readCache.delete(storeKey(fileName));
}

export async function appendStoreLine(fileName: string, value: unknown) {
  if (durableStoreConfigured()) {
    await kvPipeline([["RPUSH", storeKey(fileName), JSON.stringify(value)]], 1);
    clearReadCache(fileName);
    return;
  }
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.appendFile(localFile(fileName), `${JSON.stringify(value)}\n`, "utf8");
}

export async function appendStoreLineLimited(fileName: string, value: unknown, limit = 100) {
  const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit)));
  if (durableStoreConfigured()) {
    const key = storeKey(fileName);
    await kvPipeline([
      ["RPUSH", key, JSON.stringify(value)],
      ["LTRIM", key, String(-safeLimit), "-1"],
    ]);
    clearReadCache(fileName);
    return;
  }
  const existing = await readStoreLines<unknown>(fileName);
  await writeStoreLines(fileName, [...existing, value].slice(-safeLimit));
}

export async function readStoreLines<T>(fileName: string, limit?: number) {
  if (durableStoreConfigured()) {
    const [items] = await kvPipeline<string[]>([["LRANGE", storeKey(fileName), limit ? String(-limit) : "0", "-1"]]);
    return (Array.isArray(items) ? items : []).map((item) => safeJson<T>(item)).filter(Boolean) as T[];
  }
  try {
    const text = await fs.readFile(localFile(fileName), "utf8");
    const items = text.split(/\r?\n/).map((line) => safeJson<T>(line)).filter(Boolean) as T[];
    return limit ? items.slice(-limit) : items;
  } catch {
    return [];
  }
}

export async function writeStoreLines(fileName: string, values: unknown[]) {
  if (durableStoreConfigured()) {
    const key = storeKey(fileName);
    await kvPipeline(values.length ? [["DEL", key], ["RPUSH", key, ...values.map((value) => JSON.stringify(value))]] : [["DEL", key]]);
    clearReadCache(fileName);
    return;
  }
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.writeFile(localFile(fileName), `${values.map((value) => JSON.stringify(value)).join("\n")}${values.length ? "\n" : ""}`, "utf8");
}

export async function readStoreObject<T>(fileName: string, fresh = false) {
  if (durableStoreConfigured()) {
    const key = storeKey(fileName);
    const raw = fresh ? (await kvPipeline<string | null>([["GET", key]]))[0] : await readKvValue(key);
    return safeJson<T>(raw);
  }
  try {
    return JSON.parse(await fs.readFile(localFile(fileName), "utf8")) as T;
  } catch {
    return null;
  }
}

export async function writeStoreObject(fileName: string, value: unknown) {
  if (durableStoreConfigured()) {
    await kvPipeline([["SET", storeKey(fileName), JSON.stringify(value)]]);
    clearReadCache(fileName);
    return;
  }
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.writeFile(localFile(fileName), JSON.stringify(value, null, 2), "utf8");
}

export function requireCustomerStorage() {
  if (process.env.VERCEL && !durableStoreConfigured()) throw new Error("Durable customer storage is unavailable");
}

async function withLocalWriteLock<T>(fileName: string, work: () => Promise<T>) {
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  const lockPath = `${localFile(fileName)}.lock`;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try {
      const lock = await fs.open(lockPath, "wx");
      try { return await work(); }
      finally { await lock.close(); await fs.unlink(lockPath); }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
  }
  throw new Error("Local store write lock is busy");
}

// Keep the existing lists readable by older deployments while atomically indexing new requests.
export async function appendStoreLineOnce<T extends { idempotencyKey: string }>(fileName: string, row: T): Promise<{ created: boolean; row: T }> {
  if (!durableStoreConfigured()) {
    return withLocalWriteLock(fileName, async () => {
      const previous = (await readStoreLines<T>(fileName)).find((item) => item.idempotencyKey === row.idempotencyKey);
      if (previous) return { created: false, row: previous };
      await appendStoreLine(fileName, row);
      return { created: true, row };
    });
  }
  const script = `
    local index = redis.call('HGET', KEYS[2], ARGV[1])
    if index then return {0, redis.call('LINDEX', KEYS[1], index)} end
    local length = redis.call('RPUSH', KEYS[1], ARGV[2])
    redis.call('HSET', KEYS[2], ARGV[1], length - 1)
    return {1, ARGV[2]}`;
  const [result] = await kvPipeline<[number, string]>([["EVAL", script, "2", storeKey(fileName), storeKey(`${fileName}.requests`), row.idempotencyKey, JSON.stringify(row)]], 1);
  const persisted = safeJson<T>(result?.[1]);
  if (!persisted || persisted.idempotencyKey !== row.idempotencyKey) throw new Error("Durable request index is inconsistent");
  return { created: result?.[0] === 1, row: persisted };
}

export async function findStoreRequest<T extends { idempotencyKey?: string }>(fileName: string, idempotencyKey: string) {
  if (!durableStoreConfigured()) return (await readStoreLines<T>(fileName)).find((row) => row.idempotencyKey === idempotencyKey) || null;
  const script = `
    local index = redis.call('HGET', KEYS[2], ARGV[1])
    if not index then return false end
    return redis.call('LINDEX', KEYS[1], index)`;
  const [raw] = await kvPipeline<string>([["EVAL", script, "2", storeKey(fileName), storeKey(`${fileName}.requests`), idempotencyKey]]);
  const row = safeJson<T>(raw);
  return row?.idempotencyKey === idempotencyKey ? row : null;
}

export async function updateStoreLine<T extends { id: string }>(fileName: string, id: string, updater: (row: T) => T) {
  if (!durableStoreConfigured()) {
    return withLocalWriteLock(fileName, async () => {
      const rows = await readStoreLines<T>(fileName);
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) return null;
      rows[index] = updater(rows[index]);
      await writeStoreLines(fileName, rows);
      return rows[index];
    });
  }
  const key = storeKey(fileName);
  const script = `
    if redis.call('LINDEX', KEYS[1], ARGV[1]) ~= ARGV[2] then return 0 end
    redis.call('LSET', KEYS[1], ARGV[1], ARGV[3])
    redis.call('HINCRBY', KEYS[2], KEYS[1], 1)
    return 1`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const [rows] = await kvPipeline<string[]>([["LRANGE", key, "0", "-1"]]);
    const index = (rows || []).findIndex((row) => safeJson<T>(row)?.id === id);
    if (index < 0 || !rows) return null;
    const updated = updater(JSON.parse(rows[index]) as T);
    const [written] = await kvPipeline<number>([["EVAL", script, "2", key, storeKey("content-revisions"), String(index), rows[index], JSON.stringify(updated)]], 1);
    if (written === 1) return updated;
  }
  throw new Error("Record changed concurrently; please retry");
}

export async function updateStoreObject<T>(fileName: string, initial: () => T, updater: (current: T) => T) {
  if (!durableStoreConfigured()) {
    return withLocalWriteLock(fileName, async () => {
      const next = updater((await readStoreObject<T>(fileName)) ?? initial());
      await writeStoreObject(fileName, next);
      return next;
    });
  }
  const key = storeKey(fileName);
  const script = `
    local current = redis.call('GET', KEYS[1])
    if current and (ARGV[1] == 'missing' or current ~= ARGV[2]) then return 0 end
    if not current and ARGV[1] ~= 'missing' then return 0 end
    redis.call('SET', KEYS[1], ARGV[3])
    redis.call('HINCRBY', KEYS[2], KEYS[1], 1)
    return 1`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const [current] = await kvPipeline<string | null>([["GET", key]]);
    const next = updater(safeJson<T>(current) ?? initial());
    const [written] = await kvPipeline<number>([["EVAL", script, "2", key, storeKey("content-revisions"), typeof current === "string" ? "present" : "missing", current ?? "", JSON.stringify(next)]], 1);
    if (written === 1) {
      clearReadCache(fileName);
      return next;
    }
  }
  throw new Error("Data changed concurrently; please retry");
}

const localRateLimits = new Map<string, { count: number; expiresAt: number }>();

export async function allowStoreRequest(key: string, limit: number, seconds: number) {
  if (!durableStoreConfigured()) {
    const now = Date.now();
    for (const [entry, value] of localRateLimits) if (value.expiresAt <= now) localRateLimits.delete(entry);
    const entry = localRateLimits.get(key) || { count: 0, expiresAt: now + seconds * 1000 };
    entry.count += 1;
    localRateLimits.set(key, entry);
    return entry.count <= limit;
  }
  const script = `
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
    return count`;
  const [count] = await kvPipeline<number>([["EVAL", script, "1", storeKey(`rate-${key}`), String(seconds)]], 1);
  return typeof count === "number" && count <= limit;
}

export function readStoreRevision(lists: string[], revised: string[]) {
  if (durableStoreConfigured()) {
    return kvPipeline<number | string | null>([
      ...lists.map((file) => ["LLEN", storeKey(file)]),
      ...revised.map((file) => ["HGET", storeKey("content-revisions"), storeKey(file)]),
    ]);
  }
  return Promise.all([...new Set([...lists, ...revised])].map(async (file) => {
    try { const info = await fs.stat(localFile(file)); return `${info.mtimeMs}:${info.size}`; }
    catch { return null; }
  }));
}
