// CommonJS: Playwright is loaded from a path given at run time, so require() is intended.
/* eslint-disable @typescript-eslint/no-require-imports */
// End-to-end: a real wallet (Albedo, a web wallet) buys cover from the Weir page on testnet.
// It imports a testnet secret key into Albedo inside a throwaway browser context, connects,
// gets test USDC through the page, buys cover, and checks the funded cover note appears.
//
//   SECRET=<testnet secret key> node scripts/e2e-wallet-buy.cjs <path-to-playwright> <page-url> <screenshot-dir>
//
// Testnet only. Never pass a key that holds anything of value.
const { chromium } = require(process.argv[2]);
const URL = process.argv[3];
const OUT = process.argv[4];
const SECRET = process.env.SECRET;
const PASSWORD = "weir-testnet-only-" + Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function dump(page, label) {
  const text = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300);
  const buttons = await page.$$eval("button", (b) => b.map((x) => x.textContent.trim()).filter(Boolean));
  log(`[${label}] ${page.url()} :: ${text} :: buttons ${JSON.stringify(buttons)}`);
}

/** Albedo asks in two stages: "Confirm using <account>", then a password with its own "Confirm". */
async function approve(context, trigger, label) {
  const popupP = context.waitForEvent("page", { timeout: 60000 });
  await trigger();
  const popup = await popupP;
  await popup.waitForLoadState("networkidle").catch(() => {});
  await popup.waitForTimeout(2500);
  await dump(popup, `${label} popup`);
  await popup.screenshot({ path: `${OUT}/${label}-popup.png` });
  await popup.locator('button:has-text("Confirm using")').first().click({ timeout: 30000 });
  log(`${label}: confirmed account`);
  const pw = popup.locator('input[type="password"]').first();
  await pw.waitFor({ timeout: 15000 });
  await pw.click();
  await pw.type(PASSWORD, { delay: 10 });
  await popup.getByRole("button", { name: "Confirm", exact: true }).click({ timeout: 15000 });
  log(`${label}: entered password and confirmed`);
  await popup.waitForEvent("close", { timeout: 30000 }).catch(async () => {
    if (!popup.isClosed()) await dump(popup, `${label} popup still open`);
  });
}

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const albedo = await context.newPage();
  // 1. Import the testnet key into Albedo (stored encrypted in this browser context only).
  await albedo.goto("https://albedo.link/import", { waitUntil: "networkidle", timeout: 60000 });
  await albedo.fill("textarea", SECRET);
  await albedo.click('button:has-text("Next")');
  await albedo.waitForTimeout(2000);
  await dump(albedo, "import next");
  const pws = await albedo.$$('input[type="password"]');
  for (const p of pws) {
    await p.click();
    await p.type(PASSWORD, { delay: 10 });
  }
  await albedo.click('button:has-text("Import account")');
  await albedo.waitForTimeout(4000);
  await dump(albedo, "import done");

  // 2. The Weir page.
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(URL, { waitUntil: "networkidle", timeout: 90000 });
  await page.click('button:has-text("Cover this invoice"):visible');
  await page.waitForSelector('section[aria-label="Buy cover"] li', { timeout: 30000 });
  await approve(context, () => page.click('section[aria-label="Buy cover"] button:has-text("Albedo")'), "connect");
  await page.waitForSelector('h2:has-text("Cover this invoice")', { timeout: 60000 });
  await page.waitForTimeout(4000);
  log("panel:", (await page.textContent('section[aria-label="Buy cover"]')).replace(/\s+/g, " ").slice(0, 300));

  // 3. Test USDC if needed.
  if (await page.locator('button:has-text("Get test USDC")').count()) {
    await approve(context, () => page.click('button:has-text("Get test USDC")'), "fund");
    await page.waitForSelector("text=Test USDC received", { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(3000);
    log("after fund:", (await page.textContent('section[aria-label="Buy cover"]')).replace(/\s+/g, " ").slice(0, 300));
  }
  await page.screenshot({ path: `${OUT}/before-buy.png`, fullPage: false });

  // 4. Buy.
  await approve(context, () => page.click('button:has-text("Buy cover for")'), "buy");
  await page.waitForSelector("text=Funded. Your cover is on testnet", { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(2000);
  const done = await page.locator("text=Funded. Your cover is on testnet").count();
  log(done ? "BOUGHT" : "NOT BOUGHT");
  log("buy panel:", ((await page.textContent("main")) ?? "").replace(/\s+/g, " ").slice(0, 200));
  const tx = await page.$eval('a[href*="/tx/"]', (a) => a.href).catch(() => null);
  log("tx:", tx);
  await page.screenshot({ path: `${OUT}/after-buy.png`, fullPage: true });
  log("page errors:", errors.length ? errors.join(" | ").slice(0, 400) : "none");
  await browser.close();
})().catch((e) => {
  console.error("E2E FAILED:", e.message);
  process.exit(1);
});
