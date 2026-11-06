import { expect, test, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

const base = new URL(process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000");
const isolated = process.env.COWIN_WRITE_TESTS === "1" && ["127.0.0.1", "localhost"].includes(base.hostname) && Boolean(process.env.COWIN_LOCAL_DATA_DIR);
test.skip(!isolated, "Writes require an explicit isolated loopback environment");

async function signIn(request: APIRequestContext) {
  const response = await request.post("/api/admin/login", { form: { email: "audit@example.test", password: "local-operations-fixture" }, maxRedirects: 0 });
  expect(response.status()).toBe(303);
  expect(response.headers().location).toMatch(/\/admin$/);
  expect((await request.get("/api/admin/orders")).status()).toBe(200);
}

function rows(file: string) {
  return readFileSync(path.join(process.env.COWIN_LOCAL_DATA_DIR!, file), "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

test("mobile bag carries all lines through real local order storage and private receipt", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/products/xceed");
  await expect(page.getByRole("tab").first()).toBeEnabled();
  await page.getByRole("button", { name: "Add to bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping cart" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/products/brake-kit");
  await expect(page.getByRole("tab").first()).toBeEnabled();
  await page.getByRole("button", { name: "Add to bag" }).click();
  const bag = page.getByRole("dialog", { name: "Shopping cart" });
  await expect(bag).toContainText("$3,148.00");
  await bag.getByRole("link", { name: "Continue to checkout" }).click();
  const summary = page.getByRole("complementary", { name: "Order summary" });
  const submit = page.getByRole("button", { name: "Submit order request" });
  await expect(summary).toContainText("$3,148.00");
  expect((await summary.boundingBox())!.y).toBeLessThan((await submit.boundingBox())!.y);
  const email = `mobile-${randomUUID()}@example.test`;
  await page.getByLabel("Name", { exact: true }).fill("Checkout QA");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Country / Region").fill("US");
  await page.getByLabel("Shipping address").fill("Local test address, no shipment");
  await submit.click();
  await expect(page.getByRole("heading", { name: "Order request received" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("No payment was taken");
  await expect(page.getByRole("button", { name: "Open cart, 0 items" })).toBeVisible();
  const receipt = new URL(page.url());
  await page.reload();
  await expect(page.getByRole("heading", { name: "Order request received" })).toBeVisible();
  const publicResponse = await request.get(receipt.pathname + receipt.search);
  expect(await publicResponse.text()).toContain("could not verify");
  expect(await publicResponse.text()).not.toContain(email);
  await signIn(request);
  const { orders } = await (await request.get("/api/admin/orders")).json();
  expect(orders.find((item: { customer: { email: string } }) => item.customer.email === email)).toMatchObject({ total: 3148, paymentMethod: "manual_quote", items: [{ productSlug: "xceed", quantity: 1 }, { productSlug: "brake-kit", quantity: 1 }] });
  await page.screenshot({ path: "output/site-optimization-20261106/mobile-order-receipt.png" });
});

test("order validation, price changes, replay and concurrent writes", async ({ request }) => {
  const path = "/api/checkout/create-order";
  const payload = { items: [{ productSlug: "xceed", variantId: "xceed-72v-orange", quantity: 2 }], expectedSubtotalCents: 619800, idempotencyKey: randomUUID(), name: "Concurrency QA", email: `qa-${randomUUID()}@example.test`, country: "US", address: "Local QA address" };
  for (const invalid of [{ quantity: 0 }, { quantity: 1.5 }, { quantity: 9 }, { variantId: "not-an-option" }]) {
    expect((await request.post(path, { data: { ...payload, items: [{ ...payload.items[0], ...invalid }] } })).status()).toBe(400);
  }
  expect((await request.post(path, { data: { ...payload, expectedSubtotalCents: 100 } })).status()).toBe(409);
  const submitted = await Promise.all(Array.from({ length: 4 }, () => request.post(path, { data: payload })));
  const result = await Promise.all(submitted.map(async (response) => { expect(response.status()).toBe(200); return response.json(); }));
  const id = result[0].order.id;
  expect(result.every((response) => response.order.id === id && !response.order.customer)).toBe(true);
  expect((await request.post(path, { data: { ...payload, name: "Changed payload" } })).status()).toBe(409);
  await signIn(request);
  const { orders } = await (await request.get("/api/admin/orders")).json();
  expect(orders.filter((order: { id: string }) => order.id === id)).toHaveLength(1);
  expect(rows("provider-test-mail.jsonl").filter((row) => row.key === `cowin/order/${id}`)).toHaveLength(1);
  expect((await request.post(`/api/admin/orders/${id}/refund`, { form: { amount: "10" } })).status()).toBe(409);
  expect((await request.post(`/api/admin/orders/${id}/authorization`)).status()).toBe(409);
});

test("inquiries persist during provider rejection and retry transient mail without duplication", async ({ request, page }) => {
  const route = "/api/contact/inquiry";
  const fail = { idempotencyKey: randomUUID(), name: "Failover QA", email: `fail-${randomUUID()}@example.test`, message: "Check <span>escaping</span>.", product: "XCEED" };
  const result = await (await request.post(route, { data: fail })).json();
  expect(result).toMatchObject({ ok: true, notification: "saved" });
  const replay = await (await request.post(route, { data: fail })).json();
  expect(replay).toMatchObject({ ok: true, reference: result.reference, notification: "already_processed" });
  expect(rows("provider-test-mail.jsonl").filter((row) => row.key === `cowin/inquiry/${result.reference}`)).toHaveLength(1);
  const retry = await (await request.post(route, { data: { ...fail, idempotencyKey: randomUUID(), email: `retry-${randomUUID()}@example.test` } })).json();
  expect(retry.notification).toBe("accepted");
  const attempts = rows("provider-test-mail.jsonl").filter((row) => row.key === `cowin/inquiry/${retry.reference}`);
  expect(attempts.map((row) => row.status)).toEqual([503, 200]);
  expect(attempts[0].html).toContain("&lt;span&gt;");
  await signIn(request);
  const { leads } = await (await request.get("/api/admin/leads")).json();
  expect(leads.filter((lead: { email: string }) => lead.email === fail.email)).toHaveLength(1);
  await page.goto("/contact?product=xceed&topic=bulk");
  await expect(page.getByLabel("Product interest")).toHaveValue("XCEED");
  await page.getByLabel("Name", { exact: true }).fill("Procurement QA");
  await page.getByLabel("Email", { exact: true }).fill(`buyer-${randomUUID()}@example.test`);
  await page.getByLabel("Estimated quantity").fill("20");
  const message = page.getByLabel("How can we help?");
  await message.fill("I need a bulk quote for the XCEED.");
  await page.route(route, (intercept) => intercept.fulfill({ status: 503, json: { ok: false, message: "Temporary storage error" } }), { times: 1 });
  await page.getByRole("button", { name: "Submit inquiry" }).click();
  await expect(page.locator(".contact-form").getByRole("alert")).toContainText("Temporary storage error");
  await expect(message).toHaveValue("I need a bulk quote for the XCEED.");
  await page.getByRole("button", { name: "Submit inquiry" }).click();
  await expect(page.getByRole("status")).toContainText("Your inquiry was saved");
});

test("admin CMS publishes a new item to category, search and sitemap, then hides it", async ({ request }) => {
  await signIn(request);
  const version = await (await request.get("/api/admin/realtime")).json();
  expect(await (await request.get(`/api/admin/realtime?version=${version.version}`)).json()).toMatchObject({ changed: false });
  const slug = `qa-catalog-${Date.now()}`;
  const form = { slug, name: `Fixture ${slug}`, categorySlug: "parts-accessories", coverImage: "/media/accessories/xceed-brake-kit.jpg", price: "42.49", stock: "10", allowCart: "on", allowDirectOrder: "on", status: "draft", specifications: "Fitment: Fixture only" };
  const saved = await request.post("/api/admin/products", { form, maxRedirects: 0 });
  expect(saved.headers().location).toContain("saved=");
  expect((await request.get(`/products/${slug}`)).status()).toBe(404);
  async function setStatus(status: string) {
    const { products } = await (await request.get("/api/admin/products")).json();
    const product = products.find((item: { slug: string }) => item.slug === slug);
    const result = await request.post("/api/admin/products", { form: { ...form, id: product.id, previousUpdatedAt: product.updatedAt, status }, maxRedirects: 0 });
    expect(result.headers().location).toContain("saved=");
  }
  try {
    await setStatus("published");
    expect((await request.get(`/products/${slug}`)).status()).toBe(200);
    expect(await (await request.get("/accessories")).text()).toContain(`/products/${slug}`);
    expect(await (await request.get(`/search?q=${slug}`)).text()).toContain(`/products/${slug}`);
    expect(await (await request.get("/sitemap.xml")).text()).toContain(`/products/${slug}`);
    const changed = await (await request.get(`/api/admin/realtime?version=${version.version}`)).json();
    expect(changed.changed).toBe(true);
  } finally {
    await setStatus("unpublished");
  }
  expect((await request.get(`/products/${slug}`)).status()).toBe(404);
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain(`/products/${slug}`);
});

test("signed local cron submits maps once and leaves News automation disabled", async ({ request }) => {
  test.skip(process.env.COWIN_GSC_FIXTURE !== "1", "Google provider fixture not enabled");
  const headers = { Authorization: "Bearer local-cron-fixture" };
  const response = await request.get("/api/cron/google-search", { headers });
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ action: "synced", ok: true });
  expect(rows("provider-test-google.jsonl").map((entry) => entry.path).sort()).toEqual(["https://cheerdmotors.com/sitemap-blog.xml", "https://cheerdmotors.com/sitemap-news.xml", "https://cheerdmotors.com/sitemap.xml"]);
  expect(await (await request.get("/api/cron/google-search", { headers })).json()).toMatchObject({ action: "skipped" });
  expect(rows("provider-test-google.jsonl")).toHaveLength(3);
  expect((await request.get("/api/cron/news", { headers })).status()).toBe(404);
});

test("manual Blog webhook verifies, publishes once and refreshes the public archive", async ({ request }) => {
  const sign = "local-blog-fixture";
  const title = `Local XCEED guide ${randomUUID()}`;
  const before = (await (await request.get("/api/news?type=blog")).json()).posts.length;
  const verification = await request.post("/", { form: { sign, class_id: "blog" } });
  expect(await verification.json()).toMatchObject({ code: 1, msg: "验证成功" });
  expect((await (await request.get("/api/news?type=blog")).json()).posts).toHaveLength(before);
  const form = { sign, class_id: "blog", title, content: "An isolated fixture for publishing a guide about the COWIN XCEED model.", author_id: "qa", image_url: "/volt-lab/products/xceed_transparent.png" };
  const calls = await Promise.all([request.post("/", { form }), request.post("/api/webhook/send_article", { form })]);
  for (const response of calls) expect(await response.json()).toMatchObject({ code: 1, msg: "发布成功" });
  const { posts } = await (await request.get("/api/news?type=blog")).json();
  const matches = posts.filter((item: { title: string }) => item.title === title);
  expect(matches).toHaveLength(1);
  expect(await (await request.get(`/blog/${matches[0].slug}`)).text()).toContain(title);
  expect(await (await request.get("/blog")).text()).toContain(title);
  expect(await (await request.get("/sitemap-blog.xml")).text()).toContain(`/blog/${matches[0].slug}`);
});

test("authenticated admin navigation fits a 390px screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/login");
  await page.getByLabel("邮箱").fill("audit@example.test");
  await page.getByLabel("密码").fill("local-operations-fixture");
  await page.getByRole("button", { name: "登录后台" }).click();
  await expect(page.getByRole("heading", { name: "数据总览" })).toBeVisible();
  for (const route of ["/admin/products", "/admin/leads", "/admin/google-rankings", "/admin/settings"]) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    await expect(page.locator("h1"), route).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), route).toBeLessThanOrEqual(1);
  }
  await expect(page.getByRole("heading", { name: "通知记录" })).toBeVisible();
  await page.screenshot({ path: "output/site-optimization-20261106/mobile-admin-settings.png" });
});
