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

test("核心业务闭环：搜索下单→模拟支付→员工发货→确认收货→售后批准→退款与库存恢复", async ({
  browser,
}) => {
  const storeContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-CN",
  });
  const adminContext = await browser.newContext({
    viewport: { width: 1300, height: 950 },
    locale: "zh-CN",
  });
  const store = await storeContext.newPage();
  const admin = await adminContext.newPage();
  const browserErrors: string[] = [];
  for (const page of [store, admin]) {
    page.on("pageerror", (error) => browserErrors.push(String(error)));
  }

  await storefrontLogin(store, "demo01");
  await expect(store.locator(".product-card")).toHaveCount(6);
  await store.getByLabel("在商品目录中搜索").fill("保温杯");
  await store.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(store.locator(".product-card")).toHaveCount(1);
  await expect(store.getByRole("heading", { name: "通勤保温杯" })).toBeVisible();
  await store.getByRole("link", { name: "查看商品 通勤保温杯" }).click();
  await store.waitForURL("**/products/P001");

  // SKU selection is explicitly required; out-of-stock variants are disabled.
  await expect(store.getByRole("radio", { name: /黑色 750ml/ })).toBeDisabled();
  await expect(store.getByRole("button", { name: /请先选择规格/ })).toBeDisabled();
  await store.getByRole("radio", { name: /蓝色 500ml/ }).click();
  await expect(store.getByRole("button", { name: /加入购物车/ })).toBeEnabled();
  await expect(store.locator(".selected-sku")).toContainText("¥79.00");
  await expect(store.locator(".selected-sku")).toContainText("可售库存 36 件");
  await store.getByRole("button", { name: "增加数量" }).click();
  await expect(store.locator(".quantity-control output").first()).toHaveText("2");
  await store.getByRole("button", { name: /加入购物车/ }).click();
  await expect(store.locator(".product-info .notice")).toContainText(
    "已加入购物车：蓝色 500ml × 2",
  );

  await store.locator(".cart-link").click();
  await store.waitForURL("**/cart");
  await expect(store.getByRole("heading", { name: "我的购物车" })).toBeVisible();
  await expect(store.locator(".cart-row")).toHaveCount(1);
  await expect(store.locator(".cart-row")).toContainText("通勤保温杯");
  await expect(store.locator(".cart-row")).toContainText("¥158.00");
  await store.getByRole("button", { name: /去结算/ }).click();
  await store.waitForURL("**/checkout");
  await expect(store.getByRole("heading", { name: "确认订单" })).toBeVisible();
  await expect(store.locator(".checkout-summary__amount")).toHaveText("¥158.00");
  await store.getByRole("button", { name: /提交订单/ }).click();
  await store.waitForURL(/\/orders\/[^/]+\?created=1/);
  const orderId = new URL(store.url()).pathname.split("/").pop()!;
  await expect(store.getByText("订单已创建，库存已预扣")).toBeVisible();
  await expect(store.getByText("待支付").first()).toBeVisible();
  await expect(store.locator(".order-snapshot")).toContainText("通勤保温杯");
  await expect(store.locator(".order-snapshot")).toContainText("¥158.00");

  // Simulated payment with explicit confirmation.
  await store.getByRole("button", { name: /模拟支付 ¥158\.00/ }).click();
  const payDialog = store.getByRole("dialog", { name: "确认模拟支付？" });
  await expect(payDialog).toBeVisible();
  await payDialog.getByRole("button", { name: "确认模拟支付", exact: true }).click();
  await expect(store.getByRole("dialog")).toHaveCount(0);
  await expect(store.getByText("已支付 · 待发货").first()).toBeVisible();
  await expect(store.getByRole("button", { name: /模拟支付/ })).toHaveCount(0);

  // Staff login, filtered order lookup and simulated shipment.
  await adminLogin(admin, "admin");
  await admin.getByRole("link", { name: /订单履约/ }).click();
  await admin.waitForURL("**/orders");
  await admin.locator("#admin-order-search").fill(orderId);
  await admin.getByRole("button", { name: "查询", exact: true }).click();
  await expect(admin.locator("tbody tr")).toHaveCount(1);
  await admin.getByRole("button", { name: `查看订单 ${orderId}` }).click();
  const orderDialog = admin.getByRole("dialog", { name: "订单详情" });
  await expect(orderDialog).toBeVisible();
  await expect(orderDialog).toContainText("蓝色 500ml");
  await orderDialog.locator("#ship-tracking").fill("E2E-TRACK-001");
  await orderDialog.getByRole("button", { name: /确认模拟发货/ }).click();
  await expect(orderDialog.getByText("已发货").first()).toBeVisible();
  await expect(orderDialog).toContainText("E2E-TRACK-001");
  await orderDialog.getByRole("button", { name: "关闭弹窗" }).click();

  // Consumer reloads the persisted order via in-app navigation and confirms delivery.
  await store.getByRole("link", { name: /返回我的订单/ }).click();
  await store.waitForURL("**/orders");
  await expect(store.getByText(orderId).first()).toBeVisible();
  await store.getByRole("link", { name: `查看订单 ${orderId} 详情` }).click();
  await store.waitForURL(new RegExp(`/orders/${orderId}$`));
  await expect(store.getByText("已发货").first()).toBeVisible();
  await expect(store.getByText("E2E-TRACK-001").first()).toBeVisible();
  await store.getByRole("button", { name: "确认收货" }).click();
  const deliveryDialog = store.getByRole("dialog", { name: "确认已经收到商品？" });
  await deliveryDialog.getByRole("button", { name: "确认收货", exact: true }).click();
  await expect(store.getByRole("dialog")).toHaveCount(0);
  await expect(store.getByText("已签收").first()).toBeVisible();

  // Consumer applies for whole-order after-sales with preselected delivered order.
  await store.getByRole("link", { name: /申请整单售后/ }).click();
  await store.waitForURL(/\/after-sales\?order_id=/);
  await expect(store.locator("#after-order-select")).toHaveValue(orderId);
  await store.locator("#after-reason").fill("E2E 商品不符合预期");
  await store.getByRole("button", { name: /提交售后申请/ }).click();
  const caseDialog = store.getByRole("dialog", { name: "售后详情" });
  await expect(caseDialog).toBeVisible();
  await expect(caseDialog.getByText("等待平台审核")).toBeVisible();
  const caseId = (await caseDialog.locator("h3").innerText()).trim();
  await caseDialog.getByRole("button", { name: "关闭弹窗" }).click();

  // Staff reviews with a two-step confirmation.
  await admin.getByRole("link", { name: /售后工单/ }).click();
  await admin.waitForURL("**/after-sales");
  await admin.getByRole("button", { name: `审核售后工单 ${caseId}` }).click();
  const reviewDialog = admin.getByRole("dialog", { name: "售后审核" });
  await expect(reviewDialog).toBeVisible();
  await expect(reviewDialog).toContainText("E2E 商品不符合预期");
  await reviewDialog.locator("label.decision-card--approve").click();
  await reviewDialog.locator("#review-reason").fill("E2E 已模拟收货并退款");
  await reviewDialog.getByRole("button", { name: "下一步：确认审核" }).click();
  await expect(reviewDialog.getByText("确认批准该售后申请？")).toBeVisible();
  await reviewDialog.getByRole("button", { name: /确认批准并退款/ }).click();
  await expect(reviewDialog.getByText("审核结果").first()).toBeVisible();
  await expect(reviewDialog.getByText("已批准").first()).toBeVisible();
  await reviewDialog.getByRole("button", { name: "关闭弹窗" }).click();

  // Consumer sees refreshed after-sales result and REFUNDED order.
  await store.locator(".primary-nav").getByRole("link", { name: "我的订单" }).click();
  await store.waitForURL("**/orders");
  await store.locator(".primary-nav").getByRole("link", { name: "售后中心" }).click();
  await store.waitForURL("**/after-sales");
  await store.getByRole("button", { name: /查看进度/ }).first().click();
  const detailDialog = store.getByRole("dialog", { name: "售后详情" });
  await expect(detailDialog.getByText("审核已批准")).toBeVisible();
  await expect(detailDialog.getByText("已退款").first()).toBeVisible();
  await expect(detailDialog).toContainText("E2E 已模拟收货并退款");
  await detailDialog.getByRole("button", { name: "关闭弹窗" }).click();
  await store.locator(".primary-nav").getByRole("link", { name: "我的订单" }).click();
  await store.waitForURL("**/orders");
  await expect(store.getByText("已退款").first()).toBeVisible();

  // Admin inventory shows the exact restored stock (36) after the refund.
  await admin.getByRole("link", { name: /库存管理/ }).click();
  await admin.waitForURL("**/inventory");
  await admin.locator("#inventory-search").fill("S001-1");
  await admin.getByRole("button", { name: "查询", exact: true }).click();
  await expect(admin.locator("tbody tr")).toHaveCount(1);
  await expect(admin.locator("tbody tr").getByText(/库存充足 · 36/)).toBeVisible();

  expect(browserErrors).toEqual([]);
  // Confirm we used the dedicated frontend origins, not container hostnames.
  expect(store.url().startsWith(STORE_URL)).toBeTruthy();
  expect(admin.url().startsWith(ADMIN_URL)).toBeTruthy();
  await storeContext.close();
  await adminContext.close();
});
