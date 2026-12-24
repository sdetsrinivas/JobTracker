import { chromium } from "playwright";
import { create } from "../server.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const { app, db } = create(mkdtempSync(tmpdir() + "/tracker-"), true);
const server = app.listen(0, "127.0.0.1");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1380, height: 880 },
  });
  page.setDefaultTimeout(4000);
  page.on("pageerror", console.error);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const save = async () => {
    await button("Save job").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
  };
  await page.goto("http://127.0.0.1:" + server.address().port);
  const orbit = page.locator(".card").filter({ hasText: "Orbit" });
  await orbit.waitFor();
  await page.screenshot({ path: "/tmp/job-demo.png" });
  await orbit.dragTo(page.locator(".lanehead").nth(1));
  await page.locator(".lane").nth(1).getByText("Orbit").waitFor();
  await orbit.click();
  await page.getByLabel("Note type").selectOption("Instruction");
  assert.equal(
    (await button("List").count()) + (await button("Archived").count()),
    0,
  );
  assert.equal(
    await page.getByLabel("Stage").locator('option[value="Archived"]').count(),
    0,
  );
  const instructions = page.getByPlaceholder("Describe what to change…");
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    const box = await page.locator("dialog").boundingBox();
    assert(
      Math.abs(box.x + box.width / 2 - width / 2) < 1 &&
        Math.abs(box.y + box.height / 2 - height / 2) < 1,
    );
    const note = await instructions.boundingBox();
    const footer = await page.locator("form .bar").last().boundingBox();
    assert(
      note.height >= 110 && note.y + note.height <= footer.y && note.y >= box.y,
    );
    assert(
      await page
        .locator(".ticket .fields")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
  }
  await page.setViewportSize({ width: 1380, height: 880 });
  await page.screenshot({ path: "/tmp/jt-ticket-check.png" });
  await instructions.fill("Remove K6");
  await page.locator("[type=file]").setInputFiles({
    name: "final.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("example"),
  });
  await page.getByLabel("Stage").selectOption("Applied");
  await save();
  await page.reload();
  await orbit.click();
  await page.getByText("Remove K6").waitFor();
  assert.equal(
    await (
      await page.request.get(
        new URL(
          await page
            .getByText("final.pdf", { exact: true })
            .getAttribute("href"),
          page.url(),
        ).href,
      )
    ).text(),
    "example",
  );
  await button("Move to trash").click();
  await button("Trash").click();
  await page.getByText("Orbit").click();
  await button("Restore to New").click();
  await button("Board").click();
  await page.locator(".lane").first().getByText("Orbit").waitFor();
  await page.getByLabel("Group by").selectOption("Market");
  assert.equal(await page.locator("section").count(), 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/job-mobile.png" });
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await button("Add job").first().click();
  await page.getByLabel("Company *").fill("Example");
  await page.getByLabel("Job title *").fill("Tester");
  await save();
  await page.getByText("Example", { exact: true }).waitFor();
  console.log("Browser workflow passed");
} finally {
  await browser.close();
  server.close();
  db.close();
}
