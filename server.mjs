import { readReport, registerPdfCheck } from "./ats.mjs";
import { registerFollowups } from "./followups.mjs";
import { discovery } from "./treg.mjs";
import express from "express";
import multer from "multer";
import { DatabaseSync } from "node:sqlite";
import { parseEnv } from "node:util";
import { mkdirSync, existsSync, renameSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { validate } from "./model.mjs";
import { examples } from "./demo.mjs";
import { generate as codex, modelOptions, commonEfforts } from "./resume.mjs";
import { tailoring } from "./tailoring.mjs";
export function loadTregConfig(dir, env = process.env) {
  const file = join(dir, ".env");
  if (!existsSync(file)) return;
  const config = parseEnv(readFileSync(file, "utf8"));
  for (const name of ["TREG_TOKEN", "JOBTRACKER_TREG_BUDGET_USD"]) {
    if (config[name] !== undefined) env[name] ??= config[name];
  }
}
export function create(
  dir,
  demo = false,
  generate = codex,
  models = modelOptions(),
  transport,
) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, "jobs.sqlite");
  const db = new DatabaseSync(path);
  const run = (sql, ...params) => db.prepare(sql).run(...params);
  const snapshot = (name) => {
    const file = join(dir, name + ".sqlite");
    if (!existsSync(file)) {
      const tmp = file + "." + crypto.randomUUID();
      run("VACUUM INTO ?", tmp);
      renameSync(tmp, file);
    }
  };
  const version = db.prepare("PRAGMA user_version").get().user_version;
  if (version > 5) throw Error("Database requires a newer version");
  if (!version) {
    db.exec(`BEGIN;
 CREATE TABLE jobs(id INTEGER PRIMARY KEY, body TEXT, rev INTEGER DEFAULT 1,created INTEGER);
 CREATE TABLE events(id INTEGER PRIMARY KEY,job INTEGER REFERENCES jobs,kind TEXT,body TEXT,time INTEGER);
 CREATE TABLE files(id INTEGER PRIMARY KEY,job INTEGER REFERENCES jobs,name TEXT,content BLOB);
 PRAGMA user_version=2;`);
    if (demo)
      examples.forEach((j, i) =>
        run(
          "INSERT INTO jobs(body,created) VALUES(?,?)",
          JSON.stringify(j),
          Date.now() - i * 36000000,
        ),
      );
    db.exec("COMMIT");
  }
  if (version === 1) {
    snapshot("before-stage-update-" + Date.now());
    db.exec("BEGIN IMMEDIATE");
    try {
      const retired = ["Resume Not Selected", "No Response", "Offer Accepted"];
      for (const { id, body } of db.prepare("SELECT id,body FROM jobs").all()) {
        const job = JSON.parse(body);
        if (!retired.includes(job.stage)) continue;
        run(
          "INSERT INTO events(job,kind,body,time) VALUES(?,?,?,?)",
          id,
          "Activity",
          job.stage + " → Archived (stage retired)",
          Date.now(),
        );
        job.stage = "Archived";
        run(
          "UPDATE jobs SET body=?,rev=rev+1 WHERE id=?",
          JSON.stringify(job),
          id,
        );
      }
      db.exec("PRAGMA user_version=2; COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();
      throw error;
    }
  }
  if (version < 3) {
    if (version) snapshot("before-resumes-" + Date.now());
    db.exec(`BEGIN;
 CREATE TABLE IF NOT EXISTS masters(id INTEGER PRIMARY KEY,label TEXT,market TEXT,name TEXT,content BLOB,text TEXT);
 CREATE TABLE IF NOT EXISTS drafts(job INTEGER REFERENCES jobs,version INTEGER,file INTEGER REFERENCES files,master INTEGER REFERENCES masters,body TEXT,analysis TEXT,PRIMARY KEY(job,version));
 PRAGMA user_version=3; COMMIT;`);
  }
  if (version < 4) {
    if (version) snapshot("before-treg-" + Date.now());
    db.exec(`BEGIN;
 CREATE TABLE IF NOT EXISTS treg_usage(endpoint TEXT,micros INTEGER,time INTEGER);
 PRAGMA user_version=4; COMMIT;`);
  }
  if (version < 5) {
    if (version) snapshot("before-receipts-" + Date.now());
    db.exec("BEGIN");
    if (
      !db
        .prepare("PRAGMA table_info(treg_usage)")
        .all()
        .some((c) => c.name === "charged")
    )
      db.exec(
        "ALTER TABLE treg_usage ADD COLUMN charged INTEGER; ALTER TABLE treg_usage ADD COLUMN call_id TEXT;",
      );
    db.exec("PRAGMA user_version=5; COMMIT");
  }
  const app = express();
  app.use((req, res, next) => {
    const host = "127.0.0.1:" + req.socket.localPort;
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host) ||
      (req.method !== "GET" && req.headers["x-jobtracker"] !== "1")
    )
      return res.sendStatus(403);
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'",
    });
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.get("/api", (_, res) => {
    const jobs = db
      .prepare("SELECT * FROM jobs ORDER BY id " + (demo ? "ASC" : "DESC"))
      .all()
      .map(({ body, ...row }) => ({
        ...row,
        ...JSON.parse(body),
        events: [],
        files: [],
      }));
    const index = new Map(jobs.map((j) => [j.id, j]));
    for (const e of db.prepare("SELECT * FROM events ORDER BY id DESC").all())
      index.get(e.job).events.push(e.kind === "ATS" ? readReport(e, index.get(e.job)) : e);
    for (const f of db
      .prepare("SELECT id,job,name FROM files ORDER BY id DESC")
      .all())
      index.get(f.job).files.push(f);
    resume.decorate(index);
    res.json({
      demo,
      jobs,
      models,
      commonEfforts,
      treg: treg.status(),
      masters: resume.masters(),
    });
  });
  app.get("/api/file/:id", (req, res) => {
    const f = db.prepare("SELECT * FROM files WHERE id=?").get(req.params.id);
    if (!f) return res.sendStatus(404);
    res
      .attachment(f.name)
      .type("application/octet-stream")
      .send(Buffer.from(f.content));
  });
  app.post("/api/backup", (_, res) => {
    snapshot("backup-" + Date.now());
    res.json({ ok: true });
  });
  const upload = multer({
    limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 2 },
    defParamCharset: "utf8",
  });
  const backup = () => {
    if (!demo) snapshot("daily-" + new Date().toISOString().slice(0, 10));
  };
  const treg = discovery({ db, app, backup, demo, transport });
  const resume = tailoring({ app, db, upload, backup, generate, models, treg });
  registerPdfCheck({app,db,backup,busy:resume.busy});
  registerFollowups({ app, db, treg, backup, busy: resume.busy });
  app.post("/api/job", upload.single("file"), (req, res) => {
    const { id, rev, job, note, kind, lookup } = JSON.parse(req.body.payload);
    const old = id ? db.prepare("SELECT * FROM jobs WHERE id=?").get(id) : null;
    if (id && old?.rev !== rev)
      return res
        .status(409)
        .send("Ticket changed in another window. Reload before editing.");
    const data = validate(job);
    const before = old && JSON.parse(old.body);
    const now = Date.now();
    if (
      !data.applied &&
      data.stage === "Applied" &&
      before?.stage !== "Applied"
    )
      data.applied = new Date(now - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10);
    if (
      req.file &&
      !/\.(pdf|docx?|png|jpe?g|txt)$/i.test(req.file.originalname)
    )
      throw Error("Unsupported file type");
    if (resume.busy.has(id)) throw Error("Wait for this draft to finish.");
    const request = resume.plan(data, before, kind, note, lookup);
    backup();
    db.exec("BEGIN IMMEDIATE");
    try {
      const body = JSON.stringify(data);
      const key =
        id ||
        run("INSERT INTO jobs(body,created) VALUES(?,?)", body, now)
          .lastInsertRowid;
      const log = (kind, text) =>
        run(
          "INSERT INTO events(job,kind,body,time) VALUES(?,?,?,?)",
          key,
          kind,
          text,
          now,
        );
      if (!id) log("Activity", "Created in " + data.stage);
      else {
        run("UPDATE jobs SET body=?,rev=rev+1 WHERE id=?", body, id);
        if (before.stage !== data.stage)
          log("Activity", before.stage + " → " + data.stage);
        else if (body !== old.body) log("Activity", "Updated job details");
      }
      if (note?.trim())
        log(kind === "Instruction" ? "Instruction" : "Comment", note.trim());
      if (req.file) {
        run(
          "INSERT INTO files(job,name,content) VALUES(?,?,?)",
          key,
          req.file.originalname,
          req.file.buffer,
        );
        log("Activity", "Attached " + req.file.originalname);
      }
      if (request) log("Activity", "Started tailoring with Codex");
      db.exec("COMMIT");
      if (request) void resume.start(key, data, request);
      res.json({ id: key });
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  });
  app.use(express.static(join(import.meta.dirname, "dist")));
  app.use((err, req, res, next) =>
    res
      .status(400)
      .send(
        err.code === "LIMIT_FILE_SIZE" ? "File exceeds 15 MB" : err.message,
      ),
  );
  return { app, db };
}
if (import.meta.main) {
  process.umask(0o077);
  const demo = process.argv.includes("--demo");
  if (!demo) loadTregConfig(import.meta.dirname);
  const dir = join(
    homedir(),
    "Library",
    "Application Support",
    "JobTracker",
    demo ? "demo" : "personal",
  );
  const { app } = create(dir, demo);
  const port = demo ? 4173 : 4174;
  app.listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
}
