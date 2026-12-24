import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { create } from "../server.mjs";
import { word } from "../resume.mjs";
const row = {
  company: { name: "Maple Example" },
  title: "Tester",
  location: "Toronto",
  salary: { text: "110k CAD" },
  workplaceType: "remote",
  descriptionText: "Build automated tests",
  url: "https://www.linkedin.com/jobs/view/123/?trackingId=abc",
  applyUrl: "https://example.org/apply",
};
test("search preview, duplicate import, opt-in, privacy, spend and upgrade", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/treg-test-");
  const old = create(dir).db;
  old.exec("DROP TABLE treg_usage;PRAGMA user_version=3");
  old.close();
  const calls = [];
  const { app, db } = create(
    dir,
    false,
    async () => ({
      edits: [],
      matched: [],
      missing: [],
      outreach: { linkedin: "Hi [Name], hello", subject: "QA", email: "Hello" },
    }),
    [],
    async (id, params, token, record) => {
      record(id.startsWith("anyapi") ? 31200 : 950, "fixture");
      assert.equal(token, "test-token");
      calls.push({ id, params });
      if (id.startsWith("anyapi"))
        return {
          output: {
            data: {
              items: [
                row,
                { ...row, url: "https://www.linkedin.com/jobs/view/123/" },
                {},
              ],
            },
          },
        };
      return {
        data: [
          {
            company: { domain: "example.org", name: "Maple Example" },
            name: "Casey Example",
            title: "Recruiter",
            email: { value: "casey@personal.example" },
            linkedin: "https://www.linkedin.com/in/example",
          },
        ],
      };
    },
  );
  assert(readdirSync(dir).some((f) => f.startsWith("before-treg-")));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.close();
    db.close();
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  const state = async () => (await fetch(url)).json();
  const post = (path, body) =>
    fetch(url + "/" + path, {
      method: "POST",
      headers: {
        "X-JobTracker": "1",
        ...(body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: body instanceof FormData ? body : JSON.stringify(body),
    });
  const query = {
    query: "QA",
    market: "Canada",
    city: "Toronto",
    postedLimit: "week",
    workplaceType: "remote",
  };
  await post("treg/token", { token: "test-token" });
  assert(!JSON.stringify(await state()).includes("test-token"));
  const batch = await (await post("treg/search", query)).json();
  assert.equal(batch.amount, 0.0312);
  assert.equal(batch.results.length, 2);
  assert(batch.results[1].duplicate);
  assert.equal(calls[0].params.location, "Toronto, Canada");
  assert.equal((await state()).jobs.length, 0);
  for (const count of [1, 0])
    assert.equal(
      (
        await (
          await post("treg/import", { id: batch.id, selected: [0, 1] })
        ).json()
      ).count,
      count,
    );
  const job = async () => (await state()).jobs[0];
  const save = async (stage, note, kind, lookup = true) => {
    const j = await job();
    const f = new FormData();
    f.set(
      "payload",
      JSON.stringify({
        id: j.id,
        rev: j.rev,
        job: {
          ...j,
          stage,
          domain: "example.org",
          master: "1",
          contactLimit: "3",
        },
        kind,
        note,
        lookup,
      }),
    );
    const res = await post("job", f);
    assert.equal(res.status, 200, await res.text());
    for (let i = 0; i < 100 && (await job()).running; i++)
      await new Promise((r) => setTimeout(r, 15));
  };
  const m = new FormData();
  m.set("market", "Canada");
  m.set("label", "QA");
  m.set(
    "file",
    new Blob([
      await word({
        name: "Taylor Example",
        contact: "Canada",
        sections: [{ heading: "Skills", lines: ["Testing"] }],
      }),
    ]),
    "master.docx",
  );
  assert.equal((await post("master", m)).status, 200);
  await save("Can Do", "Find a recruiter", "Comment");
  assert.equal(calls.length, 1);
  await save("Review", "Focus on API tests", "Instruction");
  assert.equal(calls.length, 1);
  await save("Can Do", "", "", false);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].params, {
    where: {
      company: { domain: "example.org" },
      person: { title: "Technical Recruiter" },
    },
    limit: 3,
  });
  const draft = (await job()).drafts[0];
  assert(
    (await job()).events.some((e) =>
      e.body.includes("No work email for Casey Example. Try Hunter"),
    ),
  );
  assert.equal(draft.contacts[0].name, "Casey Example");
  assert.equal(draft.contacts[0].email, "");
  assert.equal(draft.contactCost, 0.00095);
  assert.equal(draft.outreach.subject, "QA");
  assert.equal((await state()).treg.spent, 0.03215);
  await save("Can Do", "", "", false);
  assert.equal(calls.length, 2);
  db.exec("INSERT INTO treg_usage(micros) VALUES(967850)");
  assert.equal((await post("treg/search", query)).status, 400);
  assert.equal(calls.length, 2);
  await save("Can Do", "Shorten draft", "Instruction");
  assert.equal((await job()).stage, "Review");
  assert.equal(calls.length, 2);
});
test("account balance, actual receipts and absent billing headers stay distinct", async (t) => {
  const { accountBalance, callTreg } = await import("../treg.mjs");
  let charge = "0";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers["X-Treg-Token"], "fictional");
    if (url.endsWith("/home")) return Response.json({ team: { id: 123 } });
    if (url.endsWith("/orgs/123/balance"))
      return Response.json({ balance_micro: 765432 });
    const headers = { "X-Treg-Call-Id": "example" };
    if (charge !== null) headers["X-Treg-Cost-Micro"] = charge;
    return Response.json({ costUsd: 50 }, { headers });
  });
  assert.equal(await accountBalance("fictional"), 765432);
  for (const value of [0, 1900, null]) {
    charge = value === null ? null : String(value);
    let receipt;
    await callTreg(
      "crawl4ai.people.search",
      { limit: 3 },
      "fictional",
      (n, id) => {
        receipt = [n, id];
      },
    );
    assert.deepEqual(receipt, [value, "example"]);
  }
});
test("existing v4 reservations remain unconfirmed after upgrade", () => {
  const dir = mkdtempSync(tmpdir() + "/usage-");
  const old = create(dir).db;
  old.exec(
    "DROP TABLE treg_usage;CREATE TABLE treg_usage(endpoint TEXT,micros INTEGER,time INTEGER); INSERT INTO treg_usage VALUES('anyapi.linkedin.search.jobs.full',31200,1);PRAGMA user_version=4",
  );
  old.close();
  const upgraded = create(dir).db;
  const row = upgraded.prepare("SELECT * FROM treg_usage").get();
  assert.equal(row.charged, null);
  assert.equal(row.micros, 31200);
  assert(readdirSync(dir).some((f) => f.startsWith("before-receipts-")));
  upgraded.close();
});
test("optional local Treg settings respect the launch environment and ignore unrelated keys", async () => {
  const { loadTregConfig } = await import("../server.mjs");
  const { writeFileSync } = await import("node:fs");
  const dir = mkdtempSync(tmpdir() + "/treg-env-");
  const env = {};
  loadTregConfig(dir, env);
  assert.deepEqual(env, {});
  writeFileSync(
    dir + "/.env",
    "TREG_TOKEN=fictional\nJOBTRACKER_TREG_BUDGET_USD=0.25\nOTHER=unused\n",
  );
  loadTregConfig(dir, env);
  assert.deepEqual(env, {
    TREG_TOKEN: "fictional",
    JOBTRACKER_TREG_BUDGET_USD: "0.25",
  });
  env.TREG_TOKEN = "launch";
  loadTregConfig(dir, env);
  assert.equal(env.TREG_TOKEN, "launch");
});

test("follow-ups require a fresh per-person approval, run once in Can Do and leave the resume alone", async (t) => {
  const requests = [];
  const { app, db } = create(
    mkdtempSync(tmpdir() + "/followup-"),
    false,
    () => {
      throw Error("Unexpected tailoring");
    },
    [],
    async (endpoint, params, token, record) => {
      requests.push({
        endpoint,
        params,
        stage: JSON.parse(db.prepare("SELECT body FROM jobs").get().body).stage,
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
      record(24500, "receipt");
      return {
        data: { email: "pat@example.org", verification: { status: "valid" } },
      };
    },
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.close();
    db.close();
  });
  const job = {
    company: "Example",
    title: "Tester",
    stage: "Review",
    domain: "example.org",
  };
  db.prepare("INSERT INTO jobs(id,body) VALUES(1,?)").run(JSON.stringify(job));
  db.exec(
    "INSERT INTO masters(id) VALUES(1);INSERT INTO files(id,job,name) VALUES(1,1,'resume.docx')",
  );
  const contacts = ["Pat", "Alex", "Kelly"].map((name) => ({
    name,
    domain: "example.org",
    email: "",
  }));
  db.prepare(
    "INSERT INTO drafts(job,version,file,master,analysis) VALUES(1,1,1,1,?)",
  ).run(JSON.stringify({ ...job, contacts }));
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  const post = (path, data) =>
    fetch(url + "/treg/" + path, {
      method: "POST",
      headers: { "X-JobTracker": "1", "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  await post("token", { token: "fixture" });
  const request = {
    id: 1,
    rev: 1,
    decision: "hunter",
    maxUsd: 0.0245,
    version: 1,
    index: 0,
  };
  for (const fields of [
    { maxUsd: 0 },
    { index: 4 },
    { rev: 0 },
    { version: 2 },
    { decision: "comment" },
  ])
    assert(!(await post("followup", { ...request, ...fields })).ok);
  assert.equal(requests.length, 0);
  const pair = await Promise.all([
    post("followup", request),
    post("followup", request),
  ]);
  assert.equal(pair.filter((r) => r.ok).length, 1);
  assert.deepEqual(requests, [
    {
      endpoint: "hunter.people.email.find",
      params: { full_name: "Pat", domain: "example.org" },
      stage: "Can Do",
    },
  ]);
  const state = async () => (await (await fetch(url)).json()).jobs[0];
  const updated = await state();
  assert.equal(updated.stage, "Review");
  assert.equal(updated.drafts.length, 1);
  assert.equal(updated.drafts[0].contacts[0].email, "pat@example.org");
  assert.equal(updated.drafts[0].contacts[0].amount, 0.0245);
  assert(!(await post("followup", { ...request, rev: updated.rev })).ok);
  assert(
    (
      await post("followup", {
        ...request,
        index: 1,
        decision: "dismiss",
        rev: updated.rev,
      })
    ).ok,
  );
  assert.equal((await state()).drafts[0].contacts[1].followup, "dismissed");
  db.exec("INSERT INTO treg_usage(micros) VALUES(975500)");
  await post("followup", { ...request, index: 2, rev: (await state()).rev });
  assert.equal((await state()).stage, "Review");
  assert.equal(requests.length, 1);
});
