import { expect, test } from "@playwright/test";
import {
  adminLogin,
  publicStock,
  resetSeed,
  storefrontLogin,
} from "./helpers";

test.beforeEach(() => {
  resetSeed();
});

test("仅已签收且无售后记录的订单进入申请列表", async ({ page }) => {
  await storefrontLogin(page, "demo01", "/after-sales");
  await expect(page).toHaveURL(/\/after-sales$/);
  // demo01 has pending and shipped seed orders, but no delivered order.
  await expect(page.getByText("暂无可申请售后的已签收订单")).toBeVisible();
  await expect(page.locator("#after-order-select")).toHaveCount(0);
});

test("售后拒绝：理由与审核信息可见，订单保持已签收、库存不变且不可重复申请", async ({
  browser,
  request,
}) => {
  const storeContext = await browser.newContext({
    viewport: { width: 1360, height: 950 },
    locale: "zh-CN",
  });
  const adminContext = await browser.newContext({
    viewport: { width: 1300, height: 950 },
    locale: "zh-CN",
  });
  const store = await storeContext.newPage();
  const admin = await adminContext.newPage();

  await storefrontLogin(store, "demo04", "/orders");
  await expect(store).toHaveURL(/\/orders$/);
  await store.getByRole("link", { name: "查看订单 O004 详情" }).click();
  await store.waitForURL("**/orders/O004");
  await expect(store.getByText("已签收").first()).toBeVisible();
  await store.getByRole("link", { name: /申请整单售后/ }).click();
  await store.waitForURL(/\/after-sales\?order_id=O004/);
  await expect(store.locator("#after-order-select")).toHaveValue("O004");
  await expect(store.locator(".after-order-summary")).toContainText("桌面收纳盒");
  await store.locator("#after-reason").fill("E2E 拒绝场景：商品与描述不符");
  await store.getByRole("button", { name: /提交售后申请/ }).click();

  const caseDialog = store.getByRole("dialog", { name: "售后详情" });
  await expect(caseDialog).toBeVisible();
  await expect(caseDialog.getByText("等待平台审核")).toBeVisible();
  const caseId = (await caseDialog.locator("h3").innerText()).trim();
  await caseDialog.getByRole("button", { name: "关闭弹窗" }).click();

  await adminLogin(admin, "support");
  await expect(admin).toHaveURL(/\/orders$/);
  await admin.getByRole("link", { name: /售后工单/ }).click();
  await admin.waitForURL("**/after-sales");
  await admin.getByRole("button", { name: `审核售后工单 ${caseId}` }).click();
  const review = admin.getByRole("dialog", { name: "售后审核" });
  await expect(review).toBeVisible();
  await expect(review).toContainText("E2E 拒绝场景：商品与描述不符");
  await review.locator("label.decision-card--reject").click();
  await review.locator("#review-reason").fill("E2E 包装完好，不符合退货条件");
  await review.getByRole("button", { name: "下一步：确认审核" }).click();
  await expect(review.getByText("确认拒绝该售后申请？")).toBeVisible();
  await review.getByRole("button", { name: "确认拒绝申请" }).click();
  await expect(review.getByText("审核结果").first()).toBeVisible();
  await expect(review.getByText("已拒绝").first()).toBeVisible();
  await expect(review).toContainText("E2E 包装完好，不符合退货条件");
  await review.getByRole("button", { name: "关闭弹窗" }).click();

  await store.locator(".primary-nav").getByRole("link", { name: "我的订单" }).click();
  await store.waitForURL("**/orders");
  await store.locator(".primary-nav").getByRole("link", { name: "售后中心" }).click();
  await store.waitForURL("**/after-sales");
  await expect(store.locator(".after-card").first()).toContainText("已拒绝");
  await store.getByRole("button", { name: /查看进度/ }).first().click();
  const detail = store.getByRole("dialog", { name: "售后详情" });
  await expect(detail.getByText("审核已拒绝")).toBeVisible();
  await expect(detail).toContainText("E2E 包装完好，不符合退货条件");
  await expect(detail.getByText("已签收").first()).toBeVisible();
  await detail.locator(".after-detail__facts a").click();
  await store.waitForURL("**/orders/O004");
  await expect(store.getByText("已签收").first()).toBeVisible();
  await expect(store.getByRole("link", { name: /申请整单售后/ })).toHaveCount(0);
  await expect(store.locator(".related-case")).toContainText("已拒绝");
  await expect(store.locator(".order-action-card")).toContainText("不可再次申请");

  expect(await publicStock(request, "S004-1")).toBe(50);
  await adminContext.close();
  await storeContext.close();
});
