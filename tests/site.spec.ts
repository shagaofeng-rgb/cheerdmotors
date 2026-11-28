import { expect, test } from "@playwright/test";
import { adjacentReading, uniquePostSeoTitle } from "../lib/content";
import type { ContentPost } from "../lib/backendStore";

test("archive reading links cover older posts and colliding SEO titles stay distinct", () => {
  const posts = Array.from({ length: 8 }, (_, index) => ({ id: `article-${index}`, title: `Product guide ${index}`, seoTitle: "Truncated shared title", publishDate: `2026-09-${String(index + 1).padStart(2, "0")}` } as ContentPost));
  const linked = new Set(posts.flatMap((post) => adjacentReading(post, posts).map((item) => item.id)));
  expect(linked.size).toBe(posts.length);
  for (const post of posts) {
    expect(adjacentReading(post, posts).some((item) => item.id === post.id)).toBe(false);
    expect(adjacentReading(post, posts).length).toBeLessThanOrEqual(3);
  }
  expect(new Set(posts.map((post) => uniquePostSeoTitle(post, posts))).size).toBe(posts.length);
});

const keyRoutes = [
  "/",
  "/electric-dirt-bikes",
  "/electric-bikes",
  "/electric-wheelchairs",
  "/accessories",
  "/products/xceed",
  "/news",
  "/blog",
  "/search",
  "/contact",
  "/checkout?productSlug=xceed",
  "/admin/login",
];

for (const viewport of [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 1000 },
]) {
  test(`key routes render without overflow at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    for (const route of keyRoutes) {
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(response?.status(), route).toBe(200);
      await expect(page.locator("h1"), route).toHaveCount(1);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${route} horizontal overflow`).toBeLessThanOrEqual(1);
    }
    expect(pageErrors).toEqual([]);
  });
}

test("content lists are paginated and images load", async ({ page }) => {
  await page.goto("/news", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".content-card")).toHaveCount(9);
  await expect(page.locator(".content-pagination")).toContainText("Page 1 of");
  await expect.poll(() => page.locator(".content-card img").first().evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

  await page.goto("/blog", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".content-card")).toHaveCount(9);
  await expect(page.locator(".content-pagination")).toContainText("Page 1 of");
});

test("content pagination rejects nonexistent pages and preserves valid canonicals", async ({ request }) => {
  for (const section of ["news", "blog"]) {
    for (const page of ["999999", "-1", "0", "NaN", "1.5"]) {
      const response = await request.get(`/${section}?page=${page}`);
      expect(response.status(), `${section} page ${page}`).toBe(404);
    }
    const response = await request.get(`/${section}?page=2`);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain(`rel="canonical" href="https://cheerdmotors.com/${section}?page=2"`);
  }
});

test("product facts and managed catalog stay consistent", async ({ page }) => {
  await page.goto("/electric-dirt-bikes");
  await expect(page.locator("body")).toContainText("$3,099.00");
  await expect(page.locator("body")).not.toContainText("$2,099.00");
  await expect(page.locator("body")).toContainText("8,500W peak");

  await page.goto("/electric-wheelchairs");
  await expect(page.locator("body")).toContainText("350 lb");
  await expect(page.locator("body")).not.toContainText("250 lb");

  await page.goto("/accessories", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".category-product-card")).toHaveCount(3);
  await expect.poll(() => page.locator(".category-product-card img").first().evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test("COWIN branding is consistent across public surfaces", async ({ page, request }) => {
  for (const route of ["/", "/electric-bikes", "/products/xceed", "/news", "/blog", "/contact", "/admin/login"]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.locator("body"), route).toContainText("COWIN");
    const text = await page.locator("body").innerText();
    if (route === "/contact") await expect(page.getByRole("link", { name: "info@cheerdmotos.com" })).toHaveAttribute("href", "mailto:info@cheerdmotos.com");
    expect(text.replaceAll("info@cheerdmotos.com", ""), route).not.toMatch(/CHEERDMOTO(?!R)/i);
  }

  const rss = await request.get("/news/rss.xml");
  expect(rss.status()).toBe(200);
  expect(await rss.text()).not.toMatch(/CHEERDMOTO(?!R)/i);
});

test("contact email is visible above the form without scripts and preserves inquiry prefill", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      expect((await page.goto("/contact?product=xceed&topic=bulk"))?.status()).toBe(200);
      const email = page.getByRole("link", { name: "info@cheerdmotos.com", exact: true });
      await expect(email).toBeInViewport();
      await expect(email).toHaveAttribute("href", "mailto:info@cheerdmotos.com");
      const box = (await email.boundingBox())!;
      const formTitle = (await page.getByRole("heading", { name: "Product inquiry" }).boundingBox())!;
      expect(box.y + box.height).toBeLessThan(formTitle.y);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await expect(page.getByLabel("Product interest")).toHaveValue("XCEED");
      await expect(page.getByLabel("Inquiry type")).toHaveValue("Bulk quote / dealer inquiry");
      await expect(page.getByLabel("Estimated quantity")).toBeVisible();
    }
    await page.goto("/contact?product=Buyer-supplied-model");
    await expect(page.getByLabel("Product interest")).toHaveValue("Buyer-supplied-model");
    await page.getByLabel("Product interest").fill("Another model");
    await expect(page.getByLabel("Product interest")).toHaveValue("Another model");
  } finally {
    await page.close();
  }
});

test("SEO, accessibility and error handling are present", async ({ page, request }) => {
  for (const route of ["/", "/electric-dirt-bikes", "/electric-bikes", "/electric-wheelchairs", "/accessories", "/search", "/privacy", "/terms", "/checkout"]) {
    const response = await request.get(route);
    expect(response.status(), route).toBe(200);
    expect(await response.text(), route).toMatch(/<link rel="canonical" href="https:\/\/cheerdmotors\.com/);
  }
  await page.goto("/contact", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Inquiry type")).toBeVisible();
  await expect(page.getByLabel("How can we help?")).toBeVisible();
  await page.goto("/does-not-exist-audit", { waitUntil: "domcontentloaded" });
  await expect(page.locator("h1")).toHaveText("This page is not available.");
});

test("protected APIs reject unauthenticated requests and test analytics is not stored", async ({ request }) => {
  for (const route of ["/api/admin/posts", "/api/admin/analytics", "/api/admin/realtime", "/api/cron/google-search"]) {
    const response = await request.get(route);
    expect(response.status(), route).toBe(401);
  }
  expect((await request.get("/api/cron/news")).status()).toBe(404);
  expect((await request.get("/api/cron/blog")).status()).toBe(404);
  const analytics = await request.post("/api/analytics/track", {
    data: { type: "analytics_test", visitorId: "playwright-audit", sessionId: "playwright-audit", page: "/", environment: "localhost", payload: { testTraffic: true } },
  });
  expect(analytics.status()).toBe(200);
  expect(await analytics.json()).toMatchObject({ ok: true, recorded: false });
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toMatchObject({ ok: true, store: process.env.PLAYWRIGHT_LOCAL_STORE === "1" ? { configured: false, provider: "local_file" } : { configured: true } });
  expect(health.headers()["x-content-type-options"]).toBe("nosniff");
  expect(health.headers()["x-frame-options"]).toBe("DENY");
});

test("external Blog webhook is routed but remains protected", async ({ request }) => {
  const routes = [
    { route: "/", label: "canonical root" },
    { route: "/", label: "www root", headers: { host: "www.cheerdmotors.com" } },
    { route: "/api/webhook/send_article", label: "direct endpoint" },
  ];

  for (const { route, label, headers } of routes) {
    const response = await request.post(route, {
      headers,
      form: { sign: "invalid-playwright-diagnostic", class_id: "blog" },
    });
    expect(response.status(), label).toBe(200);
    expect(response.headers()["content-type"], label).toContain("application/json");
    expect(await response.json(), label).toMatchObject({ code: 0, msg: "API KEY错误" });
  }
  expect((await request.get("/api/cron/blog")).status()).toBe(404);
});
