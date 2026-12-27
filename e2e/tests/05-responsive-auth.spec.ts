import { expect, test } from "@playwright/test";
import {
  ADMIN_URL,
  STORE_URL,
  adminLogin,
  resetSeed,
  storefrontLogin,
} from "./helpers";

test.beforeEach(() => {
  resetSeed();
});

test("双端登录入口角色隔离、受保护路由回跳与退出清理", async ({ page }) => {
  // Customer credentials are rejected at the staff portal.
  await page.goto(`${ADMIN_URL}/login`, { waitUntil: "networkidle" });
  await page.locator("#admin-username").fill("demo01");
  await page.locator("#admin-password").fill("DemoOnly123!");
  await page.getByRole("button", { name: /进入经营终端/ }).click();
  await expect(page.getByRole("alert").first()).toContainText("该账号无权登录此入口");
  await expect(page).toHaveURL(/\/login$/);

  // Staff credentials are rejected at the consumer portal.
  await page.goto(`${STORE_URL}/login`, { waitUntil: "networkidle" });
  await page.locator("#store-username").fill("admin");
  await page.locator("#store-password").fill("DemoOnly123!");
  await page.getByRole("button", { name: /进入银辉商城/ }).click();
  await expect(page.getByRole("alert").first()).toContainText("该账号无权登录此入口");
  await expect(page).toHaveURL(/\/login$/);

  // Protected route redirects to login and returns to the original destination.
  await storefrontLogin(page, "demo01", "/orders");
  await expect(page).toHaveURL(/\/orders$/);
  const stored = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  expect(stored).toEqual({ local: [], session: [] });

  await page.locator(".user-chip__logout").click();
  await expect(page).toHaveURL(`${STORE_URL}/`);
  await expect(page.locator(".login-link")).toBeVisible();
  await page
    .locator(".primary-nav")
    .getByRole("link", { name: "我的订单" })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("#store-username")).toBeVisible();

  // Staff logout also clears in-memory identity and returns to login.
  await adminLogin(page, "admin");
  await page.locator(".sidebar-logout").click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("#admin-username")).toBeVisible();
});

test("消费者端 360px 无水平溢出、2 列商品网格、移动菜单与键盘焦点", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 360, height: 800 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
  });
  const page = await context.newPage();
  await page.goto(`${STORE_URL}/login`, { waitUntil: "networkidle" });
  const noOverflow = async () => {
    const ok = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(ok, `horizontal overflow at ${page.url()}`).toBeTruthy();
  };
  await noOverflow();
  await storefrontLogin(page, "demo01");
  await expect(page.locator(".product-card")).toHaveCount(6);
  await noOverflow();
  const columnCount = await page.locator(".product-grid").evaluate((element) =>
    getComputedStyle(element).gridTemplateColumns.split(" ").filter(Boolean).length,
  );
  expect(columnCount).toBe(2);

  // Keyboard focus is visibly indicated.
  await page.keyboard.press("Tab");
  const focus = await page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element) return null;
    const style = getComputedStyle(element);
    return { outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
  });
  expect(focus).not.toBeNull();
  expect(focus?.outlineStyle).not.toBe("none");
  expect(focus?.outlineWidth).not.toBe("0px");

  await page.getByRole("button", { name: "打开导航菜单" }).click();
  const menu = page.locator("#store-mobile-menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link", { name: "售后中心" })).toBeVisible();
  await page.getByRole("button", { name: "关闭导航菜单" }).click();
  await expect(menu).toHaveCount(0);

  // Product detail and cart fit 360px, with mobile two-step quantity controls.
  await page.getByRole("link", { name: "查看商品 通勤保温杯" }).click();
  await page.waitForURL("**/products/P001");
  await noOverflow();
  await expect(page.getByRole("button", { name: /请先选择规格/ })).toBeDisabled();
  await page.getByRole("radio", { name: /蓝色 500ml/ }).click();
  await page.getByRole("button", { name: /加入购物车/ }).click();
  await expect(page.locator(".product-info .notice")).toContainText("已加入购物车");
  await page.locator(".cart-link").click();
  await page.waitForURL("**/cart");
  await noOverflow();
  await expect(page.locator(".cart-row")).toContainText("通勤保温杯");
  await expect(page.locator(".cart-summary")).toContainText("¥79.00");
  await context.close();
});

test("管理端 1280px：左导航约 220px、无页面水平溢出、五个页面均可操作", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "zh-CN",
  });
  const page = await context.newPage();
  const noOverflow = async () => {
    const ok = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(ok, `horizontal overflow at ${page.url()}`).toBeTruthy();
  };
  await page.goto(`${ADMIN_URL}/login`, { waitUntil: "networkidle" });
  await noOverflow();
  await adminLogin(page, "admin");
  const sidebarWidth = await page
    .locator(".admin-sidebar")
    .evaluate((element) => Math.round(element.getBoundingClientRect().width));
  expect(sidebarWidth).toBeGreaterThanOrEqual(215);
  expect(sidebarWidth).toBeLessThanOrEqual(245);
  await expect(page.getByRole("heading", { name: "商品管理" })).toBeVisible();
  await noOverflow();

  for (const [nav, path, heading] of [
    ["库存管理", "/inventory", "库存管理"],
    ["订单履约", "/orders", "订单管理"],
    ["售后工单", "/after-sales", "售后审核"],
  ]) {
    await page.getByRole("link", { name: new RegExp(nav) }).click();
    await page.waitForURL(`**${path}`);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await noOverflow();
  }
  await context.close();
});
