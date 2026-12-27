import { expect, test } from "@playwright/test";
import {
  API_URL,
  apiToken,
  resetSeed,
  storefrontLogin,
} from "./helpers";

test.beforeEach(() => {
  resetSeed();
});

test("登录令牌过期：明确提示、回跳原订单，重新登录后可继续确认收货", async ({
  page,
  request,
}) => {
  await storefrontLogin(page, "demo01", "/orders");
  await page.getByRole("link", { name: "查看订单 O011 详情" }).click();
  await page.waitForURL("**/orders/O011");
  await expect(page.getByText("已发货").first()).toBeVisible();

  // Simulate exactly what the backend returns once the 30-minute in-memory
  // bearer token has expired. The first confirm-delivery request is rejected
  // with 401; a real request is allowed after the user logs in again.
  let expiredOnce = false;
  await page.route("**/api/orders/O011/confirm-delivery", async (route) => {
    if (route.request().method() === "POST" && !expiredOnce) {
      expiredOnce = true;
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          code: "UNAUTHORIZED",
          message: "登录状态无效或已过期",
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.getByRole("button", { name: "确认收货" }).click();
  await page
    .getByRole("dialog", { name: "确认已经收到商品？" })
    .getByRole("button", { name: "确认收货", exact: true })
    .click();

  // Expiry does not look like an arbitrary logout: the login page explains
  // why, and the return target remains the order that was being operated on.
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator(".login-card .notice")).toContainText(
    "登录已过期，请重新登录后继续。",
  );
  const stored = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  expect(stored).toEqual({ local: [], session: [] });

  // No partial delivery write happened on the expired request.
  const beforeToken = await apiToken(request, "demo01");
  const beforeResponse = await request.get(`${API_URL}/orders/O011`, {
    headers: { Authorization: `Bearer ${beforeToken}` },
  });
  expect(beforeResponse.ok()).toBeTruthy();
  expect((await beforeResponse.json()).status).toBe("SHIPPED");

  await page.locator("#store-username").fill("demo01");
  await page.locator("#store-password").fill("DemoOnly123!");
  await page.getByRole("button", { name: /进入银辉商城/ }).click();
  await page.waitForURL("**/orders/O011");
  await expect(page.getByText("已发货").first()).toBeVisible();
  await expect(page.locator(".login-card .notice")).toHaveCount(0);

  await page.unroute("**/api/orders/O011/confirm-delivery");
  await page.getByRole("button", { name: "确认收货" }).click();
  await page
    .getByRole("dialog", { name: "确认已经收到商品？" })
    .getByRole("button", { name: "确认收货", exact: true })
    .click();
  await expect(page.getByText("已签收").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /申请整单售后/ })).toBeVisible();

  const afterToken = await apiToken(request, "demo01");
  const afterResponse = await request.get(`${API_URL}/orders/O011`, {
    headers: { Authorization: `Bearer ${afterToken}` },
  });
  expect(afterResponse.ok()).toBeTruthy();
  const afterOrder = await afterResponse.json();
  expect(afterOrder.status).toBe("DELIVERED");
  expect(afterOrder.shipment.delivered_at).not.toBeNull();
  expect(expiredOnce).toBe(true);
});
