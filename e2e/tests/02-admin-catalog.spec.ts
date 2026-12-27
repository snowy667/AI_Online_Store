import { expect, test } from "@playwright/test";
import { STORE_URL, adminLogin, resetSeed } from "./helpers";

test.beforeEach(() => {
  resetSeed();
});

test("管理端商品/SKU、上下架、库存绝对值调整与 SUPPORT 权限边界", async ({ browser }) => {
  const adminContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "zh-CN",
  });
  const admin = await adminContext.newPage();
  await adminLogin(admin, "admin");
  await expect(admin.getByRole("heading", { name: "商品管理" })).toBeVisible();

  // Create SPU.
  await admin.getByRole("button", { name: /新建商品/ }).click();
  let dialog = admin.getByRole("dialog", { name: "新建商品" });
  await expect(dialog).toBeVisible();
  await dialog.locator("#product-name").fill("星辉测试杯");
  await dialog.locator("#product-category").fill("测试品类");
  await dialog.locator("#product-description").fill("自动化验收商品，仅用于页面验收");
  await dialog.locator("#product-image").fill("/assets/fallback.svg");
  await dialog.getByRole("button", { name: /创建商品并继续配置/ }).click();

  dialog = admin.getByRole("dialog", { name: "编辑商品" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#product-name")).toHaveValue("星辉测试杯");
  await expect(dialog.locator("#product-category")).toHaveValue("测试品类");
  await dialog.getByRole("button", { name: /添加 SKU/ }).click();
  let skuForm = dialog.locator(".sku-form");
  await skuForm.locator("#sku-name-new").fill("星辉蓝 500ml");
  await skuForm.locator("#sku-price-new").fill("129.90");
  await skuForm.locator("#sku-stock-new").fill("8");
  await skuForm.getByLabel("第 1 个属性名").fill("颜色");
  await skuForm.getByLabel("第 1 个属性值").fill("星辉蓝");
  await skuForm.getByLabel("第 2 个属性名").fill("规格");
  await skuForm.getByLabel("第 2 个属性值").fill("500ml");
  await skuForm.getByRole("button", { name: /创建 SKU/ }).click();
  await expect(dialog.locator(".sku-row")).toHaveCount(1);
  await expect(dialog.locator(".sku-row")).toContainText("星辉蓝 500ml");
  await expect(dialog.locator(".sku-row")).toContainText("¥129.90");
  await expect(dialog.locator(".sku-row__numbers > span").nth(1)).toContainText("8");

  // Edit SKU: price/name change, stock unchanged (no stock input in edit mode).
  await dialog.getByRole("button", { name: "编辑 SKU 星辉蓝 500ml" }).click();
  skuForm = dialog.locator(".sku-form");
  await skuForm.locator('[id^="sku-name-"]').fill("星辉蓝 500ml 新装");
  await skuForm.locator('[id^="sku-price-"]').fill("139.90");
  await expect(skuForm.locator('[id^="sku-stock-"]')).toHaveCount(0);
  await skuForm.getByRole("button", { name: /保存 SKU/ }).click();
  await expect(dialog.locator(".sku-row")).toContainText("星辉蓝 500ml 新装");
  await expect(dialog.locator(".sku-row")).toContainText("¥139.90");
  await expect(dialog.locator(".sku-row__numbers > span").nth(1)).toContainText("8");
  await dialog.getByRole("button", { name: "关闭弹窗" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  const productRow = admin.locator("tbody tr").filter({ hasText: "星辉测试杯" });
  await expect(productRow).toHaveCount(1);
  await expect(productRow).toContainText("已上架");
  await expect(productRow.locator(".count-cell strong")).toHaveText("1");

  // Consumer public catalog sees the newly-created active SPU and SKU price.
  const storeContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "zh-CN",
  });
  const store = await storeContext.newPage();
  await store.goto(`${STORE_URL}/?q=${encodeURIComponent("星辉测试杯")}`, {
    waitUntil: "networkidle",
  });
  await expect(store.locator(".product-card")).toHaveCount(1);
  await expect(store.locator(".product-card")).toContainText("星辉测试杯");
  await expect(store.locator(".product-card")).toContainText("¥139.90");

  // Take off shelf: confirm dialog, admin badge updates, public list hides it.
  await productRow.getByRole("button", { name: "下架商品 星辉测试杯" }).click();
  const offShelfDialog = admin.getByRole("dialog", { name: "下架该商品？" });
  await expect(offShelfDialog).toContainText("历史订单与库存数据不受影响");
  await offShelfDialog.getByRole("button", { name: "确认下架" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(productRow).toContainText("已下架");
  await store.goto(`${STORE_URL}/?q=${encodeURIComponent("星辉测试杯")}`, {
    waitUntil: "networkidle",
  });
  await expect(store.locator(".empty-state")).toBeVisible();
  await expect(store.getByText("没有找到匹配的日常好物")).toBeVisible();

  // Re-list and verify consumer sees it again.
  await productRow.getByRole("button", { name: "上架商品 星辉测试杯" }).click();
  await admin
    .getByRole("dialog", { name: "重新上架该商品？" })
    .getByRole("button", { name: "确认上架" })
    .click();
  await expect(productRow).toContainText("已上架");
  await store.goto(`${STORE_URL}/?q=${encodeURIComponent("星辉测试杯")}`, {
    waitUntil: "networkidle",
  });
  await expect(store.locator(".product-card")).toHaveCount(1);

  // Inventory: absolute adjustment 8 -> 3 shows -5, requires reason, persists badge.
  await admin.getByRole("link", { name: /库存管理/ }).click();
  await admin.waitForURL("**/inventory");
  await admin.locator("#inventory-search").fill("星辉蓝 500ml 新装");
  await admin.getByRole("button", { name: "查询", exact: true }).click();
  const inventoryRow = admin.locator("tbody tr").filter({ hasText: "星辉蓝 500ml 新装" });
  await expect(inventoryRow).toHaveCount(1);
  await expect(inventoryRow).toContainText(/库存充足 · 8/);
  await inventoryRow.getByRole("button", { name: "调整 星辉蓝 500ml 新装 库存" }).click();
  const stockDialog = admin.getByRole("dialog", { name: "调整可售库存" });
  await stockDialog.locator("#stock-new-value").fill("3");
  await stockDialog.locator("#stock-reason").fill("自动化验收盘点");
  await expect(stockDialog.locator(".stock-delta")).toContainText("-5");
  await expect(stockDialog.getByText(/流水只追加、不可在界面修改/)).toBeVisible();
  await stockDialog.getByRole("button", { name: /确认调整库存/ }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
  await expect(inventoryRow).toContainText(/低库存 · 3/);

  // SUPPORT account lands on fulfillment and never sees ADMIN-only navigation.
  const supportContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "zh-CN",
  });
  const support = await supportContext.newPage();
  await adminLogin(support, "support");
  await expect(support).toHaveURL(/\/orders$/);
  await expect(
    support.locator(".admin-nav").getByRole("link", { name: /订单履约/ }),
  ).toBeVisible();
  await expect(
    support.locator(".admin-nav").getByRole("link", { name: /售后工单/ }),
  ).toBeVisible();
  await expect(
    support.locator(".admin-nav").getByRole("link", { name: /商品管理/ }),
  ).toHaveCount(0);
  await expect(
    support.locator(".admin-nav").getByRole("link", { name: /库存管理/ }),
  ).toHaveCount(0);

  await supportContext.close();
  await storeContext.close();
  await adminContext.close();
});
