import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = path.join(root, "docs", "screenshots");
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
const capture = async (page, name) => {
  await page.screenshot({
    path: path.join(out, name),
    type: "jpeg",
    quality: 84,
  });
};
const watch = (page, label) => {
  page.on("pageerror", (error) => errors.push(`${label}: ${error}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${label}: ${message.text()}`);
  });
};

// Consumer desktop
const storeContext = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  locale: "zh-CN",
});
const store = await storeContext.newPage();
watch(store, "storefront");
await store.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
await store.waitForTimeout(350);
await capture(store, "storefront-login.jpg");
await store.locator("#store-username").fill("demo01");
await store.locator("#store-password").fill("DemoOnly123!");
await store.getByRole("button", { name: /进入银辉商城/ }).click();
await store.waitForURL((url) => url.pathname !== "/login");
await store.locator(".product-card").first().waitFor();
await store.waitForTimeout(450);
await capture(store, "storefront-home.jpg");
await store.getByRole("link", { name: "查看商品 通勤保温杯" }).click();
await store.waitForURL("**/products/P001");
await store.getByRole("radio", { name: /蓝色 500ml/ }).click();
await store.waitForTimeout(350);
await capture(store, "storefront-product.jpg");
await storeContext.close();

// Admin desktop
const adminContext = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  locale: "zh-CN",
});
const admin = await adminContext.newPage();
watch(admin, "admin");
await admin.goto("http://localhost:3001/login", { waitUntil: "networkidle" });
await admin.waitForTimeout(350);
await capture(admin, "admin-login.jpg");
await admin.locator("#admin-username").fill("admin");
await admin.locator("#admin-password").fill("DemoOnly123!");
await admin.getByRole("button", { name: /进入经营终端/ }).click();
await admin.waitForURL("**/products");
await admin.getByRole("heading", { name: "商品管理" }).waitFor();
await admin.waitForTimeout(450);
await capture(admin, "admin-products.jpg");
await admin.getByRole("link", { name: /库存管理/ }).click();
await admin.waitForURL("**/inventory");
await admin.getByRole("heading", { name: "库存管理" }).waitFor();
await admin.waitForTimeout(350);
await capture(admin, "admin-inventory.jpg");
await admin.getByRole("link", { name: /订单履约/ }).click();
await admin.waitForURL("**/orders");
await admin.getByRole("heading", { name: "订单管理" }).waitFor();
await admin.waitForTimeout(350);
await capture(admin, "admin-orders.jpg");
await adminContext.close();

// Consumer mobile 390px
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "zh-CN",
});
const mobile = await mobileContext.newPage();
watch(mobile, "mobile");
await mobile.goto("http://localhost:3000/", { waitUntil: "networkidle" });
await mobile.locator(".product-card").first().waitFor();
await mobile.waitForTimeout(450);
await capture(mobile, "storefront-home-mobile.jpg");
await mobile.getByRole("link", { name: "查看商品 通勤保温杯" }).click();
await mobile.waitForURL("**/products/P001");
await mobile.waitForTimeout(350);
await capture(mobile, "storefront-product-mobile.jpg");
await mobileContext.close();

await browser.close();
if (errors.length > 0) {
  console.error(JSON.stringify({ errors }, null, 2));
  process.exitCode = 1;
} else {
  console.log(`Captured screenshots into ${out}`);
}
