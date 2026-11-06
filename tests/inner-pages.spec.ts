import { expect, test } from "@playwright/test";

const products = ["xtreme", "xceed", "xcite", "xplore", "xplus", "smart-b02", "battery-pack", "brake-kit", "smart-charger"];

for (const slug of products) {
  test(`${slug}: mobile tabs display one panel without navigating`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    const response = await page.goto(`/products/${slug}`, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    await expect(page.locator(".cw-stage img")).toBeVisible();
    await expect.poll(() => page.locator(".cw-stage img").evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const url = page.url();
    const tabs = page.getByRole("tab");
    await expect(tabs.first()).toBeEnabled({ timeout: 30_000 });
    const count = await tabs.count();
    expect(count).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < count; i++) {
      const tab = tabs.nth(i);
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel")).toHaveCount(1);
      await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", await tab.getAttribute("id") || "");
      expect(page.url()).toBe(url);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }
    await tabs.last().press("Home");
    await expect(tabs.first()).toBeFocused();
    await tabs.first().press("ArrowRight");
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  });
}

test("XCEED variant, gallery dialog, bag and checkout stay in sync", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/products/xceed", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("tab").first()).toBeEnabled({ timeout: 30_000 });
  const hero = page.locator(".cw-stage img");
  const initialSrc = await hero.getAttribute("src");
  const orange = page.getByRole("button", { name: "72V Blaze Orange" });
  await orange.click();
  await expect(orange).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".cw-sku")).toHaveText("CW-XC-72V-ORG");
  await expect(hero).not.toHaveAttribute("src", initialSrc || "");
  await expect.poll(() => hero.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const zoom = page.getByRole("button", { name: "Enlarge product photo" });
  await zoom.click();
  await expect(page.getByRole("dialog", { name: "XCEED enlarged photo" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(zoom).toBeFocused();
  await page.getByRole("button", { name: "Increase quantity" }).click();
  const buy = page.getByRole("link", { name: "Request order" });
  await expect(buy).toHaveAttribute("href", /quantity=2&variantId=xceed-72v-orange/);
  await page.getByRole("button", { name: "Add to bag" }).click();
  const cart = page.getByRole("dialog", { name: "Shopping cart" });
  await expect(cart).toContainText("72V Blaze Orange");
  await cart.getByRole("button", { name: "Close cart" }).click();
  await buy.click();
  await expect(page.getByRole("heading", { name: "Order summary" })).toBeVisible();
  await expect(page.locator(".cw-order-summary")).toContainText("72V Blaze Orange");
  await expect(page.locator(".cw-order-summary")).toContainText("Qty 2");
});

test("collapsed desktop nav, mobile bag keyboard and reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 1120, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/products/xceed");
  const menu = page.getByRole("button", { name: "Open menu" });
  await expect(menu).toBeVisible();
  expect((await menu.boundingBox())!.x).toBeGreaterThan(1020);
  expect(await page.locator("html").evaluate((root) => getComputedStyle(root).scrollBehavior)).toBe("auto");
  await page.setViewportSize({ width: 320, height: 800 });
  const opener = page.getByRole("button", { name: "Open cart, 0 items" });
  await opener.click();
  const cart = page.getByRole("dialog", { name: "Shopping cart" });
  const close = cart.getByRole("button", { name: "Close cart" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(cart.getByRole("link", { name: "Browse products" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(cart).not.toBeVisible();
  await expect(opener).toBeFocused();
});
