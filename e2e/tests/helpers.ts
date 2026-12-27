import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const STORE_URL = process.env.STORE_URL ?? "http://localhost:3000";
export const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:3001";
export const API_URL = process.env.API_URL ?? "http://localhost:8000";
export const DEMO_PASSWORD = "DemoOnly123!";

/**
 * Reset ONLY this repository's isolated Compose demo database to the packaged
 * base seed before a browser test. The backend guard also requires APP_ENV=demo/test.
 */
export function resetSeed(): string {
  const output = execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "python",
      "-m",
      "app.seed",
      "--dataset",
      "/app/datasets/base-commerce",
      "--reset",
      "--confirm-demo-reset",
    ],
    { cwd: projectRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  if (!output.includes("IMPORTED: base-commerce-v1")) {
    throw new Error(`Seed reset did not report a fresh import: ${output}`);
  }
  return output.trim();
}

export async function storefrontLogin(
  page: Page,
  username = "demo01",
  fromPath?: string,
): Promise<void> {
  if (fromPath && fromPath !== "/") {
    await page.goto(`${STORE_URL}${fromPath}`, { waitUntil: "networkidle" });
    if (new URL(page.url()).pathname !== "/login") {
      throw new Error(`Expected protected path ${fromPath} to redirect to /login`);
    }
  } else {
    await page.goto(`${STORE_URL}/login`, { waitUntil: "networkidle" });
  }
  await page.locator("#store-username").fill(username);
  await page.locator("#store-password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /进入银辉商城/ }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  await expect(page.locator(".login-link")).toHaveCount(0);
  await expect(page.locator(".cart-link")).toBeVisible();
  await expect(page.locator(".cart-link")).toHaveAttribute("aria-label", /共 \d+ 件/);
}

export async function adminLogin(
  page: Page,
  username = "admin",
): Promise<void> {
  await page.goto(`${ADMIN_URL}/login`, { waitUntil: "networkidle" });
  await page.locator("#admin-username").fill(username);
  await page.locator("#admin-password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /进入经营终端/ }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  await expect(page.locator(".admin-shell")).toBeVisible();
}

export async function apiToken(
  request: APIRequestContext,
  username: string,
  staff = false,
): Promise<string> {
  const response = await request.post(
    `${API_URL}${staff ? "/admin/auth/login" : "/auth/login"}`,
    { data: { username, password: DEMO_PASSWORD } },
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).access_token as string;
}

export async function apiSetStock(
  request: APIRequestContext,
  skuId: string,
  stock: number,
  reason: string,
): Promise<void> {
  const token = await apiToken(request, "admin", true);
  const response = await request.put(`${API_URL}/admin/skus/${skuId}/stock`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { stock, reason },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  expect((await response.json()).stock).toBe(stock);
}

export async function publicStock(
  request: APIRequestContext,
  skuId: string,
): Promise<number> {
  const response = await request.get(`${API_URL}/skus/${skuId}/stock`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).stock as number;
}
