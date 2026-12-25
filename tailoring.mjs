import { analyze, recordReport } from "./ats.mjs";
import { template } from "./word-template.mjs";
import { extract, generationFlags } from "./resume.mjs";
import { markets } from "./model.mjs";

export function tailoring({ db, app, upload, backup, generate, models, treg }) {
  const run = (sql, ...params) => db.prepare(sql).run(...params);
  const busy = new Set();
  const masters = () =>
    db
      .prepare("SELECT id,label,market,name FROM masters ORDER BY id DESC")
      .all();
  app.get("/api/master/:id", (req, res) => {
    const m = db
      .prepare("SELECT name,content FROM masters WHERE id=?")
      .get(req.params.id);
    if (!m) return res.sendStatus(404);
    res
      .attachment(m.name)
      .type("application/octet-stream")
      .send(Buffer.from(m.content));
  });
  app.post("/api/master", upload.single("file"), async (req, res) => {
    const { market, label } = req.body;
    if (
      !req.file ||
      !markets.includes(market) ||
      !label?.trim() ||
      label.length > 100
    )
      throw Error("Select a market, label and résumé.");
    const text = await extract(req.file);
    backup();
    run(
      "INSERT INTO masters(label,market,name,content,text) VALUES(?,?,?,?,?)",
      label.trim(),
      market,
      req.file.originalname,
      req.file.buffer,
      text,
    );
    res.json({ ok: true });
  });
  function decorate(index) {
    for (const j of index.values()) {
      j.running = busy.has(j.id);
      j.drafts = [];
    }
    for (const d of db
      .prepare(
        "SELECT job,version,file,analysis,master FROM drafts ORDER BY version DESC",
      )
      .all())
      index.get(d.job).drafts.push({ ...d, ...JSON.parse(d.analysis) });
  }
  function plan(data, before, kind, note, lookup) {
    const instruction = kind === "Instruction" ? note?.trim() : "";
    const entering = data.stage === "Can Do" && before?.stage !== "Can Do";
    const pending =
      before?.pending &&
      before.company === data.company &&
      before.title === data.title &&
      before.master === data.master &&
      before.market === data.market &&
      before.description === data.description
        ? before.pending
        : "";
    if (["New", "Review"].includes(data.stage)) {
      data.pending =
        instruction || (before?.stage === data.stage ? pending : "");
    }
    const research = instruction
      ? lookup === true
      : !!pending &&
        before.pendingLookup === true &&
        before.domain === data.domain &&
        before.contactRole === data.contactRole &&
        (before.contactLimit ?? "1") === data.contactLimit;
    if (data.pending) data.pendingLookup = research;
    const request = instruction || (entering ? pending : "");
    if (!request || !["New", "Review", "Can Do"].includes(data.stage)) return;
    if (
      research &&
      data.domain &&
      !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(data.domain)
    )
      throw Error("Use a company domain like example.org.");
    generationFlags(data, models);
    const master = db
      .prepare(
        "SELECT id,text,name,content FROM masters WHERE id=? AND market=?",
      )
      .get(data.master, data.market);
    if (!master || !data.description)
      throw Error(
        "Select a master résumé for this market and enter the job description first.",
      );
    if (!/\.docx$/i.test(master.name))
      throw Error(
        "Select the original DOCX master to preserve formatting. PDFs are for reference only.",
      );
    if (data.stage === "Can Do")
      return { master, instructions: request, research };
  }
  async function start(id, data, { master, instructions, research }) {
    busy.add(id);
    const log = (body) =>
      run(
        "INSERT INTO events(job,kind,body,time) VALUES(?,?,?,?)",
        id,
        "Activity",
        body,
        Date.now(),
      );
    try {
      const last = db
        .prepare(
          "SELECT * FROM drafts WHERE job=? ORDER BY version DESC LIMIT 1",
        )
        .get(id);
      const version = (last?.version ?? 0) + 1;
      const { company, title, market, description } = data;
      const options = { model: data.model, effort: data.effort };
      const previous =
        last?.master === master.id ? JSON.parse(last.body) : undefined;
      // Older drafts used the generated layout. Start from the original DOCX for those.
      const source = previous?.edits
        ? db.prepare("SELECT content FROM files WHERE id=?").get(last.file)
            .content
        : master.content;
      const original = await template(source);
      const result = await generate(
        {
          job: { company, title, market, description },
          instructions,
          master: master.text,
          paragraphs: original.lines,
          previous: previous?.sections && {
            name: previous.name,
            contact: previous.contact,
            sections: previous.sections,
          },
        },
        options,
      );
      const content = await original.render(result.edits);
      let contacts, contactCost;
      if (research && data.stage === "Can Do" && instructions.trim()) {
        try {
          const receipt = await treg.contact(data);
          contacts = receipt.contacts;
          contactCost = receipt.amount;
          for (const person of contacts)
            if (!person.email)
              log(
                "No work email for " +
                  person.name +
                  ". Try Hunter or keep the current details?",
              );
          log(
            "Contact search · " +
              contacts.length +
              " found · " +
              (contactCost === null
                ? "charge unavailable"
                : "$" + contactCost.toFixed(6) + " USD"),
          );
        } catch {
          log(
            "Contact lookup unavailable. Check Treg connection and budget. Draft saved without a new contact.",
          );
        }
      }
      const { matched, missing } = result;
      const total = matched.length + missing.length;
      const score = total ? Math.round((matched.length * 100) / total) : null;
      const filename =
        company.replace(/[^\p{L}\d_-]+/gu, "_").slice(0, 65) +
        "-Resume-v" +
        version +
        ".docx";
      const analysis = await analyze(data, filename, content, master.text);
      db.exec("BEGIN IMMEDIATE");
      try {
        const file = run(
          "INSERT INTO files(job,name,content) VALUES(?,?,?)",
          id,
          filename,
          content,
        ).lastInsertRowid;
        run(
          "INSERT INTO drafts(job,version,file,master,body,analysis) VALUES(?,?,?,?,?,?)",
          id,
          version,
          file,
          master.id,
          JSON.stringify(result),
          JSON.stringify({
            matched,
            missing,
            score,
            ...options,
            company,
            title,
            contacts,
            contactCost,
            outreach: result.outreach,
          }),
        );
        run(
          "UPDATE jobs SET body=?,rev=rev+1 WHERE id=?",
          JSON.stringify({ ...data, stage: "Review" }),
          id,
        );
        recordReport(db,id,data,{file,version,coverage:score},analysis);
        log("Word draft v" + version + " ready · Can Do → Review");
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } catch {
      log(
        "Draft failed. Check Codex ChatGPT sign-in, connection and limits. Submit fresh instructions to retry.",
      );
    } finally {
      busy.delete(id);
    }
  }
  return { masters, decorate, plan, start, busy };
}
