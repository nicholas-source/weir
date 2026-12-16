// CommonJS: Playwright is loaded from a path given at run time, so require() is intended.
/* eslint-disable @typescript-eslint/no-require-imports */
// End-to-end: a liquidity provider deposits USDC into the vault from the page and withdraws it
// again, with a real web wallet (Albedo). The account needs test USDC (buy-page "Get test USDC").
//
//   SECRET=<funded testnet secret key> node scripts/e2e-vault-lp.cjs <path-to-playwright> <vault-page-url, e.g. https://weir-omega.vercel.app/vault> <usdc> <screenshot-dir>
//
// Testnet only. Never pass a key that holds anything of value.
const { chromium } = require(process.argv[2]);
const [URL, USDC, OUT] = process.argv.slice(3);
const SECRET = process.env.SECRET;
const PASSWORD = "weir-testnet-only-" + Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function approve(context, trigger, label) {
  const popupP = context.waitForEvent("page", { timeout: 60000 });
  await trigger();
  const popup = await popupP;
  await popup.waitForLoadState("networkidle").catch(() => {});
  await popup.waitForTimeout(2000);
  log(`[${label} popup] ${(await popup.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 230)}`);
  await popup.locator('button:has-text("Confirm using")').first().click({ timeout: 30000 });
  const pw = popup.locator('input[type="password"]').first();
  await pw.waitFor({ timeout: 15000 });
  await pw.click();
  await pw.type(PASSWORD, { delay: 10 });
  await popup.getByRole("button", { name: "Confirm", exact: true }).click({ timeout: 15000 });
  await popup.waitForEvent("close", { timeout: 30000 }).catch(() => {});
}

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const albedo = await context.newPage();
  await albedo.goto("https://albedo.link/import", { waitUntil: "networkidle", timeout: 60000 });
  await albedo.fill("textarea", SECRET);
  await albedo.click('button:has-text("Next")');
  await albedo.waitForTimeout(1500);
  for (const p of await albedo.$$('input[type="password"]')) {
    await p.click();
    await p.type(PASSWORD, { delay: 10 });
  }
  await albedo.click('button:has-text("Import account")');
  await albedo.waitForTimeout(3000);

  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(URL, { waitUntil: "networkidle", timeout: 90000 });
  const vault = page.locator('section[aria-labelledby="vault-h"]');
  await vault.scrollIntoViewIfNeeded();
  await vault.locator('button:has-text("Connect to provide liquidity")').click();
  await vault.locator('button:has-text("Albedo")').waitFor({ timeout: 30000 });
  await approve(context, () => vault.locator('button:has-text("Albedo")').click(), "connect");
  await vault.locator("text=Your position").waitFor({ timeout: 60000 });
  await page.waitForTimeout(3000);
  log("before:", (await vault.innerText()).replace(/\s+/g, " ").slice(0, 400));

  await vault.locator("#lp-amount").fill(USDC);
  await approve(context, () => vault.locator('button:has-text("Deposit")').last().click(), "deposit");
  await page.waitForFunction(() => document.body.innerText.includes("shares minted"), null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  log("after deposit:", (await vault.innerText()).replace(/\s+/g, " ").slice(0, 400));

  await approve(context, () => vault.locator('button:has-text("Withdraw")').click(), "withdraw");
  await page.waitForFunction(() => document.body.innerText.includes("Withdrew"), null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  log("after withdraw:", (await vault.innerText()).replace(/\s+/g, " ").slice(0, 400));
  await vault.screenshot({ path: `${OUT}/vault-after.png` });
  log("page errors:", errors.filter((e) => !e.includes("URL data")).join(" | ") || "none");
  await browser.close();
})().catch((e) => {
  console.error("E2E FAILED:", e.message);
  process.exit(1);
});
