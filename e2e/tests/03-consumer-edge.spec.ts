import { expect, test } from "@playwright/test";
import {
  API_URL,
  STORE_URL,
  apiSetStock,
  apiToken,
  publicStock,
  resetSeed,
  storefrontLogin,
} from "./helpers";

test.beforeEach(() => {
  resetSeed();
});

test("空结果、缺货禁用、购物车跨刷新持久化与内存令牌", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "zh-CN",
  });
  const page = await context.newPage();
  await storefrontLogin(page, "demo01");
  await expect(page.locator(".product-card")).toHaveCount(6);

  await page.getByLabel("在商品目录中搜索").fill("不存在的商品");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(page.locator(".empty-state")).toBeVisible();
  await expect(page.getByText("没有找到匹配的日常好物")).toBeVisible();
  await page.getByRole("button", { name: /清空筛选/ }).first().click();
  await expect(page.locator(".product-card")).toHaveCount(6);

  // Out-of-stock SKU disabled; valid SKU required before add-to-cart.
  await page.getByRole("link", { name: "查看商品 通勤保温杯" }).click();
  await page.waitForURL("**/products/P001");
  await expect(page.getByRole("radio", { name: /黑色 750ml/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /请先选择规格/ })).toBeDisabled();
  await page.getByRole("radio", { name: /蓝色 500ml/ }).click();
  await page.getByRole("button", { name: /加入购物车/ }).click();
  await expect(page.locator(".product-info .notice")).toContainText(
    "已加入购物车：蓝色 500ml × 1",
  );
  await page.locator(".cart-link").click();
  await page.waitForURL("**/cart");
  await expect(page.locator(".cart-row")).toContainText("通勤保温杯");
  await expect(page.locator(".cart-row")).toContainText("¥79.00");

  // Token lives only in module memory: no persistent browser storage.
  const stored = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  expect(stored).toEqual({ local: [], session: [] });

  // Reloading a protected page loses the in-memory token and asks for login.
  await page.reload({ waitUntil: "networkidle" });
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("#store-username")).toBeVisible();
  await page.locator("#store-username").fill("demo01");
  await page.locator("#store-password").fill("DemoOnly123!");
  await page.getByRole("button", { name: /进入银辉商城/ }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  if (new URL(page.url()).pathname !== "/cart") {
    await page.locator(".cart-link").click();
    await page.waitForURL("**/cart");
  }
  // Shopping cart is stored in the server database, not in the token state.
  await expect(page.locator(".cart-row")).toContainText("通勤保温杯");
  await expect(page.locator(".cart-row .quantity-control output")).toHaveText("1");
  await expect(page.locator(".cart-row")).toContainText("¥79.00");
  await context.close();
});

test("取消待支付订单：确认弹窗、状态变为已取消、库存恢复一次", async ({
  page,
  request,
}) => {
  await storefrontLogin(page, "demo01");
  await page.getByRole("link", { name: "查看商品 便携运动水壶" }).click();
  await page.waitForURL("**/products/P002");
  await page.getByRole("radio", { name: /蓝色 600ml/ }).click();
  await page.getByRole("button", { name: /加入购物车/ }).click();
  await expect(page.locator(".product-info .notice")).toContainText("已加入购物车");
  await page.locator(".cart-link").click();
  await page.waitForURL("**/cart");
  await page.getByRole("button", { name: /去结算/ }).click();
  await page.waitForURL("**/checkout");
  await page.getByRole("button", { name: /提交订单/ }).click();
  await page.waitForURL(/\/orders\/[^/]+\?created=1/);
  await expect(page.getByText("待支付").first()).toBeVisible();
  await expect(await publicStock(request, "S002-1")).toBe(29);

  await page.getByRole("button", { name: "取消订单" }).click();
  const confirm = page.getByRole("dialog", { name: "确认取消该订单？" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "确认取消订单" }).click();
  await expect(page.getByText("已取消").first()).toBeVisible();
  await expect(page.getByText("订单已取消", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /模拟支付/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "取消订单" })).toHaveCount(0);
  expect(await publicStock(request, "S002-1")).toBe(30);
});

test("结算库存冲突 409：整单不生成、显示错误、刷新后阻止再次提交", async ({
  page,
  request,
}) => {
  await storefrontLogin(page, "demo01");
  await page.getByRole("link", { name: "查看商品 通勤保温杯" }).click();
  await page.waitForURL("**/products/P001");
  await page.getByRole("radio", { name: /白色 500ml/ }).click();
  await page.getByRole("button", { name: "增加数量" }).click();
  await page.getByRole("button", { name: "增加数量" }).click();
  await expect(page.locator(".quantity-control output").first()).toHaveText("3");
  await page.getByRole("button", { name: /加入购物车/ }).click();
  await expect(page.locator(".product-info .notice")).toContainText(
    "已加入购物车：白色 500ml × 3",
  );
  await page.locator(".cart-link").click();
  await page.waitForURL("**/cart");
  await page.getByRole("button", { name: /去结算/ }).click();
  await page.waitForURL("**/checkout");
  await expect(page.getByRole("button", { name: /提交订单/ })).toBeEnabled();
  await expect(page.locator(".checkout-summary__amount")).toHaveText("¥237.00");

  // Another actor lowers stock after checkout was rendered.
  await apiSetStock(request, "S001-2", 1, "E2E 并发库存冲突");
  await page.getByRole("button", { name: /提交订单/ }).click();
  await expect(page.locator(".checkout-summary").getByText(/可售库存不足/)).toBeVisible();
  await expect(page.getByRole("button", { name: /提交订单/ })).toBeDisabled();
  await expect(
    page.locator(".checkout-summary").getByText("部分商品库存不足或已下架"),
  ).toBeVisible();

  // No partial order: demo01 still owns only the two seeded orders.
  const token = await apiToken(request, "demo01");
  const orders = await request.get(`${API_URL}/orders?page_size=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(orders.ok()).toBeTruthy();
  expect((await orders.json()).total).toBe(2);
  expect(await publicStock(request, "S001-2")).toBe(1);
});

test("订单创建网络结果未知：只提交一次、不自动重试，并引导先查看订单", async ({
  page,
}) => {
  await storefrontLogin(page, "demo01");
  await page.getByRole("link", { name: "查看商品 桌面收纳盒" }).click();
  await page.waitForURL("**/products/P004");
  await page.getByRole("radio", { name: /白色 小号/ }).click();
  await page.getByRole("button", { name: /加入购物车/ }).click();
  await expect(page.locator(".product-info .notice")).toContainText("已加入购物车");
  await page.locator(".cart-link").click();
  await page.waitForURL("**/cart");
  await page.getByRole("button", { name: /去结算/ }).click();
  await page.waitForURL("**/checkout");
  await expect(page.getByRole("button", { name: /提交订单/ })).toBeEnabled();

  let createPosts = 0;
  await page.route("**/api/orders", async (route) => {
    if (route.request().method() === "POST") {
      createPosts += 1;
      await route.abort("failed");
    } else {
      await route.continue();
    }
  });
  await page.getByRole("button", { name: /提交订单/ }).click();
  await expect(page.locator(".checkout-summary .notice").first()).toContainText(
    "订单创建结果未知",
  );
  await expect(page.getByRole("button", { name: /提交订单/ })).toBeDisabled();
  await page.waitForTimeout(1200);
  expect(createPosts).toBe(1);
  const ordersLink = page.getByRole("link", { name: /查看我的订单/ });
  await expect(ordersLink).toBeVisible();
  await page.unroute("**/api/orders");
  await ordersLink.click();
  await page.waitForURL("**/orders");
  await expect(page.locator(".order-card")).toHaveCount(2);
  expect(createPosts).toBe(1);
  expect(page.url().startsWith(STORE_URL)).toBeTruthy();
});
