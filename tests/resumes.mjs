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
const calls = [],
  settings = [];
const { app, db } = create(
  mkdtempSync(tmpdir() + "/resume-"),
  true,
  async (input, options) => {
    settings.push(options);
    calls.push(input);
    if (input.instructions === "Fail") throw Error("Offline");
    if (!input.paragraphs) return draft;
    const target = input.paragraphs.find((p) =>
      p.text.includes("Built Playwright"),
    );
    return {
      edits: [
        {
          id: target.id,
          replacement: "Built Playwright tests for web applications.",
          after: [],
        },
      ],
      outreach: {
        linkedin: "Hi [Name], I build API tests.",
        subject: "QA Engineer",
        email: "Hi [Name], I am interested in Orbit.",
      },
      matched: draft.matched,
      missing: draft.missing,
    };
  },
  [
    { id: "gpt-6.3-astra", levels: ["medium", "high", "persistent"] },
    { id: "gpt-6.2-sol", levels: ["medium", "high"] },
  ],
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
  const finalPdf = await fixture.pdf();
  await upload("US QA", "US", "example.pdf", finalPdf);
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
  const model = page.getByLabel("Model version");
  const effort = page.getByLabel("Reasoning effort");
  assert.equal(await model.count(), 0);
  await instruction("Add my limited performance testing with JMeter and k6");
  await model.selectOption("gpt-6.3-astra");
  await effort.selectOption("persistent");
  await model.selectOption("gpt-6.2-sol");
  assert.equal(await effort.inputValue(), "");
  await effort.selectOption("medium");
  await page.getByLabel(/Find a fictional contact/).check();
  await page.getByLabel("Maximum contacts").selectOption("3");
  await save("Save & tailor");
  await card.getByText(/Word v1/).waitFor();
  assert.equal(calls.length, 1);
  assert.deepEqual(settings[0], { model: "gpt-6.2-sol", effort: "medium" });
  assert.match(calls[0].master, /Playwright/);
  await card.click();
  assert.equal(await page.getByLabel("Stage").inputValue(), "Review");
  await page
    .getByText("No work email for Casey Example. Try Hunter?")
    .waitFor();
  await btn("Cancel").click();
  await page.reload();
  await card.getByText(/Action required/).waitFor();
  await card.click();
  await btn("Approve Hunter · $0").click();
  await page
    .getByText(/casey@example.org/)
    .first()
    .waitFor();
  assert.equal(await card.getByText(/Action required/).count(), 0);
  assert.equal(await page.getByLabel("Stage").inputValue(), "Review");
  assert.equal(calls.length, 1);
  const suggestions = btn("Use for outreach");
  assert.equal(await suggestions.count(), 3);
  await page.getByText(/Last contact search.*3 found/).waitFor();
  assert.equal(
    await page.getByText("Verified email", { exact: true }).count(),
    1,
  );
  await suggestions.nth(1).click();
  assert.equal(
    await page.getByLabel("Work email").inputValue(),
    "sam@example.org",
  );
  assert.equal(
    await page.getByText("Verified email", { exact: true }).count(),
    1,
  );
  await suggestions.first().click();
  assert.equal(
    await page.getByText("Verified email", { exact: true }).count(),
    2,
  );
  assert.equal(
    await page.getByLabel("Work email").inputValue(),
    "robin@example.org",
  );
  await page.getByText(/Outreach drafts/).click();
  await page.getByText("Hi Robin, I build API tests.").waitFor();
  const file = await download(
    page.getByRole("link", { name: /Word draft v1/ }),
  );
  assert.match(
    await extract({ buffer: file, originalname: "test.docx" }),
    /Built Playwright/,
  );
  await instruction("Check employer change");
  const lookup = page.getByLabel(/Find a fictional contact/);
  await lookup.check();
  await page.getByLabel("Employer domain (optional)").fill("example.org");
  await page.getByLabel("Company *").fill("New Example");
  assert.equal(await lookup.isChecked(), false);
  assert.equal(await btn("Use for outreach").count(), 0);
  assert.equal(await page.getByText(/Outreach drafts/).count(), 0);
  await lookup.check();
  assert.equal(
    await page.getByLabel("Employer domain (optional)").inputValue(),
    "",
  );
  await btn("Cancel").click();
  await card.click();
  const panel = page.locator(".ats").first();
  await panel.getByText("ATS Engine · Word draft v1").waitFor();
  await panel.getByText("View ATS findings").click();
  await panel.getByText(/Layout is unchecked/).waitFor();
  await page.getByPlaceholder("Write a comment…").fill("Keep this local");
  assert.equal(await btn("Write instructions from findings").count(), 0);
  await page.getByPlaceholder("Write a comment…").fill("");
  await btn("Write instructions from findings").click();
  assert.equal(
    await page.getByPlaceholder("Describe what to change…").inputValue(),
    "",
  );
  assert.equal(await lookup.isChecked(), false);
  await page
    .getByPlaceholder("Describe what to change…")
    .fill("Shorten the summary");
  assert.equal(await model.inputValue(), "gpt-6.2-sol");
  await model.selectOption("gpt-6.3-astra");
  await effort.selectOption("high");
  await save();
  assert.equal(calls.length, 1);
  await card.dragTo(page.locator(".lanehead").nth(1));
  await card.getByText(/Word v2/).waitFor();
  assert.deepEqual(settings[1], { model: "gpt-6.3-astra", effort: "high" });
  assert(
    calls[1].paragraphs.some(
      (p) => p.text === "Built Playwright tests for web applications.",
    ),
  );
  assert.equal(calls[1].previous, undefined);
  assert.equal(calls[1].instructions, "Shorten the summary");
  await page.reload();
  await card.click();
  assert.equal(await suggestions.count(), 3);
  await panel.getByText("ATS Engine · Word draft v2").waitFor();
  assert.equal(await page.locator(".ats").count(), 3);
  await panel.getByText(/Compare versions/).click();
  await panel.getByText("Word v1", { exact: true }).waitFor();
  await page.screenshot({ path: "/tmp/jobtracker-ats-review.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  assert(
    await page
      .locator(".ticket .fields")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.getByText("gpt-6.2-sol · medium effort").waitFor();
  await page.getByText("gpt-6.3-astra · high effort").waitFor();
  assert.equal(await page.getByRole("link", { name: /Word draft/ }).count(), 2);
  await page.locator("input[type=file]").setInputFiles({
    name: "submitted.pdf",
    mimeType: "application/pdf",
    buffer: finalPdf,
  });
  await save();
  await card.click();
  await page.getByLabel("Job description").fill("Updated role");
  assert.equal(await page.getByText(/Job details changed/).count(), 3);
  assert(await btn("Check final PDF").isDisabled());
  await btn("Cancel").click();
  await card.click();
  await btn("Check final PDF").click();
  await panel.getByText("ATS Engine · submitted.pdf").waitFor();
  await panel.getByText(/Compare versions.*Word v2/).click();
  assert.equal(await page.getByLabel("Stage").inputValue(), "Review");
  assert.equal(calls.length, 2);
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
  const us = page.locator(".card").filter({ hasText: "Lattice Bay" });
  await us.click();
  await page.getByLabel("Stage").selectOption("Can Do");
  assert(
    await page
      .getByLabel("Master résumé")
      .locator('option[value="2"]')
      .isDisabled(),
  );
  await instruction("Tailor my API skills");
  assert.equal(await page.getByText(/simple Word layout/).count(), 0);
  // Even clients with an old, saved PDF conversion approval cannot bypass the rule.
  const response = await page.request.post(
    new URL("/api/job", page.url()).href,
    {
      headers: { "X-JobTracker": "1" },
      multipart: {
        payload: JSON.stringify({
          job: {
            company: "Example",
            title: "Test",
            market: "US",
            description: "API testing",
            stage: "Can Do",
            master: "2",
            pdfLayout: "2",
          },
          kind: "Instruction",
          note: "Tailor my API skills",
        }),
      },
    },
  );
  assert.match(await response.text(), /original DOCX/);
  // Exercise both boundaries without coupling the test to the scoring rubric.
  await page.route("**/api", async (route) => {
    const json = await (await route.fetch()).json();
    const job = json.jobs.find((j) => j.company === "Orbit North");
    const reports = job.events
      .filter((e) => e.report?.version)
      .map((e) => e.report);
    for (const report of reports) report.stale = false;
    Object.assign(reports[0].analysis, {
      readiness: 86,
      match: 85,
      baseline: { readiness: 69, match: null },
    });
    reports[0].coverage = 70;
    job.events = job.events.filter((e) => !e.report || e.report.version);
    job.stage = "Review";
    job.events = job.events.filter((e) => !e.body.startsWith("Draft failed."));
    await route.fulfill({ json });
  });
  await page.reload();
  await card.locator(".score-yellow").waitFor();
  await card.click();
  const bands = await panel
    .locator(".ats-scores .score")
    .evaluateAll((nodes) =>
      nodes.map((n) => getComputedStyle(n).backgroundColor),
    );
  await panel.getByText(/Compare versions/).click();
  const red = await panel
    .locator("tbody tr")
    .first()
    .locator(".score-red")
    .evaluate((n) => getComputedStyle(n).backgroundColor);
  assert.equal(bands[1], bands[2]);
  assert.equal(new Set([...bands, red]).size, 3);
  assert.equal(
    await panel.locator("tbody tr").first().locator(".score").count(),
    1,
  );
  assert.equal(
    await panel.locator(".ats-scores .score-green").innerText(),
    "86/100",
  );
  assert.equal(calls.length, 3);
  console.log(
    "Library, PDF and DOCX import, instruction gate, two drafts, recovery and no replay passed",
  );
} finally {
  await browser.close();
  server.close();
  db.close();
}
