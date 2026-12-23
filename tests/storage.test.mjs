import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { create } from "../server.mjs";
import { validate } from "../model.mjs";
test("rejects missing details and non-web URLs", () => {
  assert.throws(() => validate({}));
  assert.throws(() =>
    validate({ company: "Test", title: "QA", url: "javascript:alert(1)" }),
  );
});
test("persistence, revision conflicts, attachment backup and request guard", async (t) => {
  const dir = mkdtempSync(tmpdir() + "/tracker-");
  const { app, db } = create(dir);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => {
    server.close();
    db.close();
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  const send = (route, body) =>
    fetch(url + route, {
      method: "POST",
      headers: { "x-jobtracker": "1" },
      body,
    });
  assert.equal((await fetch(url + "/backup", { method: "POST" })).status, 403);
  assert.equal(
    (await fetch(url, { headers: { origin: "https://example.org" } })).status,
    403,
  );
  assert.deepEqual((await (await fetch(url)).json()).jobs, []);
  const form = new FormData();
  form.set(
    "payload",
    JSON.stringify({ job: { company: "Example", title: "QA" } }),
  );
  form.set("file", new Blob(["fixture"]), "example.pdf");
  assert.equal((await send("/job", form)).status, 200);
  form.delete("file");
  form.set(
    "payload",
    JSON.stringify({
      id: 1,
      rev: 1,
      job: { company: "Example", title: "QA", stage: "Can Do" },
    }),
  );
  assert.equal((await send("/job", form)).status, 200);
  assert.equal((await send("/job", form)).status, 409);
  assert.equal((await send("/backup")).status, 200);
  const files = readdirSync(dir);
  assert(files.some((f) => f.startsWith("daily-")));
  for (const file of [
    "jobs.sqlite",
    files.find((f) => f.startsWith("backup-")),
  ]) {
    const copy = new DatabaseSync(dir + "/" + file, { readOnly: true });
    assert.equal(
      JSON.parse(copy.prepare("SELECT body FROM jobs").get().body).stage,
      "Can Do",
    );
    assert.equal(
      Buffer.from(
        copy.prepare("SELECT content FROM files").get().content,
      ).toString(),
      "fixture",
    );
    assert.deepEqual(
      copy
        .prepare("SELECT body FROM events ORDER BY id")
        .all()
        .map((e) => e.body),
      ["Created in New", "Attached example.pdf", "New → Can Do"],
    );
    copy.close();
  }
});
test("retired stages are backed up and archived once with history and files", () => {
  const dir = mkdtempSync(tmpdir() + "/stages-");
  const old = create(dir).db;
  old.exec("PRAGMA user_version=1");
  const stages = [
    "Resume Not Selected",
    "No Response",
    "Offer Accepted",
    "Applied",
  ];
  for (const stage of stages)
    old
      .prepare("INSERT INTO jobs(body) VALUES(?)")
      .run(JSON.stringify({ stage, title: "QA" }));
  old.exec("INSERT INTO files(job,name,content) VALUES(1,'example.txt',X'61')");
  old.close();
  const read = (db) =>
    db
      .prepare("SELECT body FROM jobs ORDER BY id")
      .all()
      .map((r) => JSON.parse(r.body).stage);
  create(dir).db.close();
  const db = create(dir).db;
  assert.deepEqual(read(db), ["Archived", "Archived", "Archived", "Applied"]);
  assert.deepEqual(
    db
      .prepare("SELECT body FROM events ORDER BY id")
      .all()
      .map((e) => e.body),
    stages.slice(0, 3).map((s) => s + " → Archived (stage retired)"),
  );
  assert.equal(
    db.prepare("SELECT hex(content) AS data FROM files").get().data,
    "61",
  );
  db.close();
  const backups = readdirSync(dir).filter((n) =>
    n.startsWith("before-stage-update-"),
  );
  assert.equal(backups.length, 1);
  const snapshot = new DatabaseSync(dir + "/" + backups[0], { readOnly: true });
  assert.deepEqual(read(snapshot), stages);
  snapshot.close();
});
test("v2 data survives the résumé upgrade with a snapshot", () => {
  const dir = mkdtempSync(tmpdir() + "/resume-upgrade-");
  const db = create(dir).db;
  db.exec("DROP TABLE drafts;DROP TABLE masters;PRAGMA user_version=2");
  db.prepare("INSERT INTO jobs(body) VALUES(?)").run(
    JSON.stringify({ company: "Example" }),
  );
  db.close();
  const upgraded = create(dir).db;
  assert.equal(upgraded.prepare("PRAGMA user_version").get().user_version, 3);
  assert.equal(
    JSON.parse(upgraded.prepare("SELECT body FROM jobs").get().body).company,
    "Example",
  );
  assert(readdirSync(dir).some((n) => n.startsWith("before-resumes-")));
  upgraded.close();
});
