// CommonJS: Playwright is loaded from a path given at run time, so require() is intended.
/* eslint-disable @typescript-eslint/no-require-imports */
// End-to-end: settle an expired series from the fixing ledger with a real web wallet (Albedo).
// If the vault refuses the fixing, void the series and refund a cover's premium; if it accepts,
// fix the series and pay the cover. Whoever sends the transaction, the money goes to the owner.
//
//   SECRET=<funded testnet secret key> node scripts/e2e-ledger-settle.cjs <path-to-playwright> <ledger-page-url, e.g. https://weir-omega.vercel.app/ledger> <series> <cover> <screenshot-dir>
//
// Testnet only. Never pass a key that holds anything of value.
const { chromium } = require(process.argv[2]);
const [URL, SERIES, COVER, OUT] = process.argv.slice(3);
const SECRET = process.env.SECRET;
const PASSWORD = "weir-testnet-only-" + Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function approve(context, trigger, label) {
  const popupP = context.waitForEvent("page", { timeout: 60000 });
  await trigger();
  const popup = await popupP;
  await popup.waitForLoadState("networkidle").catch(() => {});
  await popup.waitForTimeout(2000);
  const text = (await popup.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 260);
  log(`[${label} popup] ${text}`);
  await popup.screenshot({ path: `${OUT}/${label}-popup.png` });
  await popup.locator('button:has-text("Confirm using")').first().click({ timeout: 30000 });
  const pw = popup.locator('input[type="password"]').first();
  await pw.waitFor({ timeout: 15000 });
  await pw.click();
  await pw.type(PASSWORD, { delay: 10 });
  await popup.getByRole("button", { name: "Confirm", exact: true }).click({ timeout: 15000 });
  await popup.waitForEvent("close", { timeout: 30000 }).catch(() => {});
  log(`${label}: approved`);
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
  const ledger = page.locator('section[aria-labelledby="ledger-h"]');
  await page.waitForFunction(() => !document.body.innerText.includes("Reading the vault"), null, { timeout: 90000 });
  const card = ledger.locator("li", { hasText: `Series ${SERIES} ·` }).first();
  log("series card:", (await card.innerText()).replace(/\s+/g, " ").slice(0, 300));

  const refused = (await card.locator('button:has-text("Void and refund premiums")').count()) > 0;
  const action = refused ? "Void and refund premiums" : "Fix from the oracle record";
  log(refused ? "the vault refuses the fixing; voiding" : "the fixing passes its checks; fixing");

  // The first click asks for a wallet; connect, then send.
  await card.locator(`button:has-text("${action}")`).click();
  await ledger.locator('button:has-text("Albedo")').waitFor({ timeout: 30000 });
  await approve(context, () => ledger.locator('button:has-text("Albedo")').click(), "connect");
  await page.waitForTimeout(1500);
  await approve(context, () => card.locator(`button:has-text("${action}")`).click(), refused ? "void" : "fix");
  await page.waitForFunction((s) => document.body.innerText.includes(`Series ${s} is void`) || document.body.innerText.includes(`Series ${s} fixed`), SERIES, { timeout: 120000 });
  const first = await ledger.locator('p:has(a[href*="/tx/"])').first().innerText();
  log("result:", first.replace(/\s+/g, " "));

  const claimLabel = refused ? "Refund the premium" : "Pay";
  const coverRow = ledger.locator("li li", { hasText: `Cover ${COVER} ·` }).first();
  await coverRow.waitFor({ timeout: 60000 });
  await approve(context, () => coverRow.locator(`button:has-text("${claimLabel}")`).click(), refused ? "refund" : "pay");
  await page.waitForFunction((c) => document.body.innerText.includes(`Cover ${c}: `), COVER, { timeout: 120000 });
  const second = await ledger.locator('p:has(a[href*="/tx/"])').first().innerText();
  log("result:", second.replace(/\s+/g, " "));
  const hashes = await ledger.locator('a[href*="/tx/"]').evaluateAll((as) => as.map((a) => a.href));
  log("tx links:", hashes.join(" "));
  await ledger.screenshot({ path: `${OUT}/ledger-after.png` });
  log("page errors:", errors.filter((e) => !e.includes("URL data")).join(" | ") || "none");
  await browser.close();
})().catch((e) => {
  console.error("E2E FAILED:", e.message);
  process.exit(1);
});
