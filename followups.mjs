// Use the persisted search result rather than accepting a person from the browser.
export function registerFollowups({ app, db, treg, backup, busy }) {
  app.post("/api/treg/followup", async (req, res) => {
    const { id, rev, version, index, decision, maxUsd } = req.body;
    if (
      !Number.isInteger(id) ||
      !Number.isInteger(index) ||
      !["hunter", "dismiss"].includes(decision)
    )
      throw Error("Invalid follow-up");
    const row = db.prepare("SELECT body,rev FROM jobs WHERE id=?").get(id);
    if (!row || row.rev !== rev || busy.has(id))
      return res.status(409).send("Ticket changed. Reload before continuing.");
    const job = JSON.parse(row.body);
    const draft = db
      .prepare(
        "SELECT version,analysis FROM drafts WHERE job=? AND json_type(analysis,'$.contacts')='array' ORDER BY version DESC LIMIT 1",
      )
      .get(id);
    if (job.stage !== "Review" || draft?.version !== version || !draft)
      throw Error("This follow-up is no longer available.");
    const details = JSON.parse(draft.analysis);
    const person = details.contacts[index];
    if (
      details.company !== job.company ||
      details.title !== job.title ||
      !person ||
      person.email ||
      person.followup
    )
      throw Error("This contact is no longer awaiting a decision.");
    const name = person.name;
    const log = (kind, message) =>
      db
        .prepare("INSERT INTO events(job,kind,body,time) VALUES(?,?,?,?)")
        .run(id, kind, message, Date.now());
    const approve = decision === "hunter";
    const domain = String(person.domain || job.domain || req.body.domain || "")
      .trim()
      .toLowerCase()
      .replace(/^www\./, "");
    if (approve) {
      if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(domain))
        throw Error("Enter the employer domain, for example example.org.");
      const quote = treg.status();
      if (!quote.connected) throw Error("Connect Treg first.");
      if (maxUsd !== quote.hunter)
        throw Error("Price changed. Refresh to confirm the new price.");
    }
    backup();
    busy.add(id);
    const saveStage = (stage) =>
      db
        .prepare("UPDATE jobs SET body=?,rev=rev+1 WHERE id=?")
        .run(JSON.stringify({ ...job, stage }), id);
    let message;
    try {
      if (approve) {
        const instruction =
          "Run one Hunter email lookup for " +
          name +
          " at " +
          domain +
          " (up to $" +
          maxUsd +
          " USD).";
        log("Instruction", instruction);
        saveStage("Can Do");
        try {
          const result = await treg.findEmail(name, domain);
          const cost =
            result.amount === null
              ? "Charge unavailable"
              : "$" + result.amount.toFixed(6) + " USD";
          Object.assign(person, {
            ...result,
            followup: result.email ? "found" : "miss",
            domain,
          });
          message =
            "Hunter · " +
            name +
            " · " +
            (result.email ? "Work email found" : "No matching work email") +
            " · " +
            cost;
        } catch (error) {
          message =
            "Hunter · " + name + " · " + error.message + " No automatic retry.";
        }
      } else {
        person.followup = "dismissed";
        message = "Kept existing details for " + name + ". No lookup.";
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "UPDATE drafts SET analysis=? WHERE job=? AND version=?",
        ).run(JSON.stringify(details), id, version);
        saveStage("Review");
        log("Activity", message);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      res.json({ message });
    } finally {
      busy.delete(id);
    }
  });
}
