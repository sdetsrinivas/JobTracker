import { chromium } from "playwright";
import { create } from "../server.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const { app, db } = create(mkdtempSync(tmpdir() + "/discovery-"), true, () => {
  throw Error("No generation allowed");
});
const server = app.listen(0, "127.0.0.1");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const search = async () => {
    await btn("Fetch from Treg").click();
    await page.getByLabel("Job title or keywords").fill("Senior QA Lead");
    await btn("Search · $0 USD").click();
    await page.getByText("Cedar Example", { exact: false }).last().waitFor();
  };
  await search();
  await page.getByText("Search cost · $0.000000 USD").waitFor();
  await page.screenshot({ path: "/tmp/jt3-preview.png" });
  await page.getByRole("checkbox").last().uncheck();
  await btn("Import 2 to New").click();
  const imported = page
    .locator('.lane[data-stage="New"] .card')
    .filter({ hasText: "Senior QA Lead" });
  await imported.first().waitFor();
  assert.equal(await imported.count(), 2);
  await page.reload();
  await search();
  await page.getByText("Already tracked").first().waitFor();
  assert.equal(await page.getByText("Already tracked").count(), 2);
  await btn("Import 1 to New").click();
  await imported.nth(2).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/jt3-phone.png" });
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await imported.first().click();
  assert.equal(
    await page
      .getByLabel("Job description")
      .inputValue()
      .then((s) => s.startsWith("Fictional")),
    true,
  );
  console.log(
    "Search, selective import, deduplication and mobile checks passed",
  );
} finally {
  await browser.close();
  server.close();
  db.close();
}
