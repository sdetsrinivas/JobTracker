import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";

// The document is an immutable file row. Scope comparisons to the saved posting.
function postingKey({ company, title, market, description }) {
  return createHash("sha256")
    .update(JSON.stringify([company, title, market, description]))
    .digest("hex");
}

export function readReport(event, job) {
  const { posting, ...report } = JSON.parse(event.body);
  return {
    ...event,
    body: report.summary,
    report: { ...report, stale: posting !== postingKey(job) },
  };
}

export function recordReport(db, id, job, document, analysis) {
  const label = document.version
    ? "Word draft v" + document.version
    : document.name;
  const summary =
    label +
    " · " +
    (analysis
      ? "Readiness " +
        analysis.readiness +
        "/100 · Job match " +
        (analysis.match == null ? "unavailable" : analysis.match + "/100")
      : "Local analysis unavailable. The saved file is unchanged.");
  db.prepare("INSERT INTO events(job,kind,body,time) VALUES(?,?,?,?)").run(
    id,
    "ATS",
    JSON.stringify({
      posting: postingKey(job),
      ...document,
      summary,
      analysis,
    }),
    Date.now(),
  );
}

// Keep extraction and synchronous scoring off the server thread. Never pass secrets.
export async function analyze(job, name, content, masterText) {
  if (!job.description || !content?.length || content.length > 15 * 1024 * 1024)
    return null;
  let worker, timer;
  try {
    return await new Promise((resolve) => {
      const done = (value) => resolve(value);
      worker = new Worker(new URL("./ats-worker.mjs", import.meta.url), {
        env: {},
        execArgv: [],
        resourceLimits: { maxOldGenerationSizeMb: 192 },
        workerData: { description: job.description, name, content, masterText },
      });
      timer = setTimeout(() => done(null), 10000);
      worker.once("message", done);
      worker.once("error", () => done(null));
      worker.once("exit", () => done(null));
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (worker) void worker.terminate();
  }
}
