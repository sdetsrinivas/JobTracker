import { chromium, webkit } from "playwright";
import { create } from "../server.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const { app, db } = create(mkdtempSync(tmpdir() + "/drag-"), true);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const url = "http://127.0.0.1:" + server.address().port;
for (const engine of [webkit, chromium]) {
  let browser;
  try {
    browser = await engine.launch(
      engine === chromium ? { channel: "chrome" } : {},
    );
    const page = await browser.newPage({
      hasTouch: true,
      viewport: { width: 1380, height: 850 },
    });
    page.setDefaultTimeout(2200);
    await page.goto(url);
    const lane = (i) => page.locator(".lane").nth(i);
    const card = (i) => lane(i).locator(".card").first();
    await lane(0).waitFor();
    assert.equal(await page.locator(".lane").count(), 7);
    assert(
      (await lane(4).boundingBox()).x + (await lane(4).boundingBox()).width <=
        1380,
    );
    const source = card(0);
    const name = await source.locator("strong").innerText();
    await source.locator(".title").dragTo(card(1).locator(".title"));
    await lane(1).getByText(name, { exact: true }).waitFor();
    await page.reload();
    await lane(1).getByText(name, { exact: true }).waitFor();
    assert.equal(await page.locator("dialog").count(), 0);
    console.log(engine.name(), "title to another card passed");
    if (engine === chromium) {
      const cdp = await page.context().newCDPSession(page);
      const item = card(0);
      const next = await item.locator("strong").innerText();
      const from = await item.locator(".row").boundingBox(),
        to = await card(1).boundingBox();
      for (let i = 0; i <= 12; i++) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: i ? "touchMove" : "touchStart",
          touchPoints: [
            {
              x: from.x + 8 + ((to.x + 60 - from.x - 8) * i) / 12,
              y: from.y + 10,
            },
          ],
        });
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await lane(1).getByText(next, { exact: true }).waitFor();
      console.log("Touch drag passed");
    }
  } catch (e) {
    console.error(e.message.slice(0, 400));
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
}
server.close();
db.close();
