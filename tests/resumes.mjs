import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { create } from "../server.mjs";
import { word, extract } from "../resume.mjs";

const draft = {
  name: "Morgan Example",
  contact: "Toronto, ON",
  sections: [
    {
      heading: "Experience",
      lines: ["## Example Labs", "- Built Playwright tests."],
    },
  ],
  matched: ["Playwright"],
  missing: ["Cypress"],
};
const calls = [];
const { app, db } = create(
  mkdtempSync(tmpdir() + "/resume-"),
  true,
  async (input) => {
    calls.push(input);
    if (input.instructions === "Fail") throw Error("Offline");
    return draft;
  },
);
const server = app.listen(0, "127.0.0.1");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(5500);
  page.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const original = await word(draft);
  await btn("Résumé library").click();
  const upload = async (label, market, name, buffer) => {
    await page.getByLabel("Résumé label").fill(label);
    await page.locator("select[name=market]").selectOption(market);
    await page
      .locator("input[type=file]")
      .setInputFiles({ name, mimeType: "application/octet-stream", buffer });
    await btn("Upload master").click();
    await page.getByText(label, { exact: true }).waitFor();
  };
  await upload("Canada QA", "Canada", "example.docx", original);
  const fixture = await browser.newPage();
  await fixture.setContent("<p>Example CV with TypeScript</p>");
  await upload("US QA", "US", "example.pdf", await fixture.pdf());
  await fixture.close();
  const download = async (link) =>
    (
      await page.request.get(
        new URL(await link.getAttribute("href"), page.url()).href,
      )
    ).body();
  assert.deepEqual(
    await download(page.getByRole("link", { name: /Canada QA/ })),
    original,
  );
  await btn("Close library").click();
  const card = page.locator(".card").filter({ hasText: "Orbit" });
  const drag = async (stage) => {
    const target = page.locator('.lane[data-stage="' + stage + '"]');
    await card.dragTo(target.locator(".lanehead"));
    await target.getByText("Orbit", { exact: true }).waitFor();
  };
  const save = async (name = "Save job") => {
    await btn(name).click();
    await page.locator("dialog").waitFor({ state: "hidden" });
  };
  const instruction = async (text) => {
    await page.getByLabel("Note type").selectOption("Instruction");
    await page.getByPlaceholder("Describe what to change…").fill(text);
  };
  await drag("Can Do");
  await card.click();
  const master = page
    .locator("dialog select")
    .filter({ has: page.locator('option[value="1"]') })
    .last();
  await master.selectOption("1");
  assert.equal(await master.locator("option").count(), 2);
  await page.getByPlaceholder("Write a comment…").fill("Only a comment");
  await save();
  assert.equal(calls.length, 0);
  await card.click();
  await instruction("Emphasize Playwright");
  await save("Save & tailor");
  await card.getByText(/Word v1/).waitFor();
  assert.equal(calls.length, 1);
  assert.match(calls[0].master, /Playwright/);
  await card.click();
  assert.equal(await page.getByLabel("Stage").inputValue(), "Review");
  const file = await download(
    page.getByRole("link", { name: /Word draft v1/ }),
  );
  assert.match(
    await extract({ buffer: file, originalname: "test.docx" }),
    /Built Playwright/,
  );
  await instruction("Shorten the summary");
  await save();
  assert.equal(calls.length, 1);
  await card.dragTo(page.locator(".lanehead").nth(1));
  await card.getByText(/Word v2/).waitFor();
  assert.deepEqual(calls[1].previous, draft);
  await page.reload();
  await card.click();
  assert.equal(await page.getByRole("link", { name: /Word draft/ }).count(), 2);
  await btn("Cancel").click();
  await drag("Can Do");
  assert.equal(calls.length, 2);
  for (const [field, value] of [
    ["Company *", "Orbit North"],
    ["Job title *", "QA Lead"],
  ]) {
    await card.click();
    await page.getByLabel("Stage").selectOption("Review");
    await instruction("Revise for the current role");
    await save();
    await card.getByText("Ready for Can Do").waitFor();
    await card.click();
    await page.getByLabel(field).fill(value);
    await page.getByLabel("Stage").selectOption("Can Do");
    await save();
    await card.getByText("Awaiting instructions").waitFor();
    assert.equal(calls.length, 2);
  }
  await card.click();
  await instruction("Fail");
  await save("Save & tailor");
  await card.getByText(/Draft failed/).waitFor();
  assert.equal(calls.length, 3);
  console.log(
    "Library, PDF and DOCX import, instruction gate, two drafts, recovery and no replay passed",
  );
} finally {
  await browser.close();
  server.close();
  db.close();
}
