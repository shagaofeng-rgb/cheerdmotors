import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { appendFileSync } from "node:fs";
import path from "node:path";

const dir = process.env.COWIN_LOCAL_DATA_DIR || process.env.COWIN_TEST_EVIDENCE_DIR;
const loopbackRedis = process.env.KV_REST_API_URL === "http://127.0.0.1:16380" && process.env.COMMERCE_STORE_PREFIX === "cowin-local-e2e";
assert.ok(dir && (process.env.COWIN_LOCAL_DATA_DIR || loopbackRedis) && !process.env.VERCEL && process.env.COWIN_WRITE_TESTS === "1", "Isolated local storage is required for provider fixtures");
const nextFetch = globalThis.fetch;
const mailAttempts = new Map();
if (process.env.COWIN_GSC_FIXTURE === "1") {
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "fixture@example.test";
  process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
}

globalThis.fetch = async (input, options) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.origin === "https://api.resend.com") {
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer re_local_fixture");
    const key = new Headers(options.headers).get("idempotency-key");
    assert.ok(key);
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload.to, ["info@cheerdmotos.com"]);
    const count = (mailAttempts.get(key) || 0) + 1;
    mailAttempts.set(key, count);
    const status = payload.reply_to?.startsWith("fail-") ? 403 : payload.reply_to?.startsWith("retry-") && count === 1 ? 503 : 200;
    appendFileSync(path.join(dir, "provider-test-mail.jsonl"), `${JSON.stringify({ key, status, subject: payload.subject, html: payload.html })}\n`);
    return Response.json(status === 200 ? { id: `fixture-${key}` } : { message: "Fixture provider response" }, { status });
  }
  if (url.origin === "https://oauth2.googleapis.com") return Response.json({ access_token: "fixture-token" });
  if (url.origin === "https://www.googleapis.com") {
    if (options.method === "PUT" && url.pathname.includes("/sitemaps/")) {
      appendFileSync(path.join(dir, "provider-test-google.jsonl"), `${JSON.stringify({ path: decodeURIComponent(url.pathname.split("/sitemaps/")[1]) })}\n`);
      return new Response(null, { status: 204 });
    }
    return Response.json({ rows: [] });
  }
  return nextFetch(input, options);
};
