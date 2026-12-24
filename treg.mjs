import { markets, validate } from "./model.mjs";
const jobs = "anyapi.linkedin.search.jobs.full",
  people = "crawl4ai.people.search";
const prices = { [jobs]: 31200, [people]: 950 };
// Reserve the full quoted price before each request, including ambiguous timeouts.
const limit = Math.round(
  Number(process.env.JOBTRACKER_TREG_BUDGET_USD ?? 1) * 1e6,
);
const clean = (s, n = 1500) =>
  typeof s === "string" ? s.trim().slice(0, n) : "";
const key = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function url(s) {
  try {
    const u = new URL(s);
    if (
      /^https?:$/.test(u.protocol) &&
      !u.username &&
      !u.password &&
      u.href.length <= 1500
    )
      return u.href;
  } catch {}
  return "";
}
function jobKeys(j) {
  const urls = [j.url, j.applyUrl]
    .filter((s) => s && URL.canParse(s))
    .map((s) => {
      const u = new URL(s);
      const id =
        u.hostname.endsWith("linkedin.com") &&
        u.pathname.match(/\/jobs\/view\/(?:.*-)?(\d+)/)?.[1];
      if (id) return "linkedin:" + id;
      for (const k of [...u.searchParams.keys()])
        if (/^(utm_|trk$|refId$|trackingId$)/i.test(k))
          u.searchParams.delete(k);
      return u.hostname + u.pathname.replace(/\/$/, "") + u.search;
    });
  return [
    ...urls,
    [j.company, j.title, j.market, j.location].map(key).join("|"),
  ];
}
export function parseJobs(response, market) {
  const items = response?.output?.data?.items ?? response?.data?.items;
  if (!Array.isArray(items)) {
    if (response?.output?.found === false) return [];
    throw Error(
      "Treg returned an unexpected job format. No tickets were created.",
    );
  }
  return items.slice(0, 25).flatMap((item) => {
    const company = clean(item?.company?.name),
      title = clean(item?.title);
    if (!company || !title) return [];
    const mode =
      { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" }[
        key(clean(item.workplaceType))
      ] || "Unspecified";
    return [
      validate({
        company,
        title,
        market,
        mode,
        location: clean(item.location),
        salary: clean(item.salary?.text),
        description: clean(item.descriptionText, 80000),
        url: url(item.url) || url(item.applyUrl),
        applyUrl: url(item.applyUrl),
      }),
    ];
  });
}
export async function callTreg(endpoint, params, token) {
  let r;
  try {
    r = await fetch("https://treg.to/call/" + endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(65000),
      headers: {
        "Content-Type": "application/json",
        "X-Treg-Token": token,
        "X-Treg-Route-Max-Cost": String(prices[endpoint] / 1e6),
      },
      body: JSON.stringify(params),
    });
  } catch {
    throw Error(
      "Treg did not respond. Check your connection and Treg usage before retrying.",
    );
  }
  if (!r.ok)
    throw Error(
      [401, 403].includes(r.status)
        ? "Check your Treg token."
        : r.status === 402
          ? "Treg balance or spending limit reached."
          : "Treg request failed (" + r.status + "). No automatic retry.",
    );
  try {
    return await r.json();
  } catch {
    throw Error("Unreadable Treg response.");
  }
}
function simulate(endpoint, params) {
  if (endpoint === jobs)
    return {
      output: {
        data: {
          items: ["Cedar Example", "Spruce Example", "Pine Example"].map(
            (name, i) => ({
              company: { name },
              title: params.query,
              location: params.location,
              workplaceType:
                params.workplaceType || ["remote", "hybrid", "onsite"][i],
              url:
                "https://example.org/jobs/" +
                encodeURIComponent(params.location + "-" + params.query) +
                "/" +
                i,
              descriptionText:
                "Fictional vacancy. Build browser and API tests using Playwright and TypeScript. Support continuous integration.",
              salary: { text: "$110k – $135k" },
            }),
          ),
        },
      },
    };
  return {
    data: [
      {
        name: "Robin Example",
        title: "Technical Recruiter",
        company: { name: params.q, domain: "example.org" },
        email: { value: "robin@example.org", status: "unverified" },
      },
    ],
  };
}
export function discovery({ db, app, backup, demo, transport = callTreg }) {
  let token = demo ? "" : process.env.TREG_TOKEN?.trim();
  const spent = () =>
    db.prepare("SELECT coalesce(sum(micros),0) total FROM treg_usage").get()
      .total;
  const status = () => ({
    connected: demo || !!token,
    demo,
    spent: spent() / 1e6,
    budget: limit / 1e6,
    search: demo ? 0 : prices[jobs] / 1e6,
    contact: demo ? 0 : prices[people] / 1e6,
  });
  app.post("/api/treg/token", (req, res) => {
    if (demo) throw Error("Demo uses fictional results only.");
    const value = req.body?.token;
    if (
      typeof value !== "string" ||
      value.length > 2048 ||
      /[^!-~]/.test(value)
    )
      throw Error("Invalid token.");
    token = value;
    res.json(status());
  });
  const active = new Set();
  async function request(endpoint, params) {
    if (demo) return simulate(endpoint, params);
    if (!token) throw Error("Connect Treg first.");
    if (active.has(endpoint))
      throw Error("A request is already running. Try again when it finishes.");
    const cost = prices[endpoint];
    if (!Number.isSafeInteger(limit) || limit < 0)
      throw Error("Invalid local budget.");
    backup();
    const reserved = db
      .prepare(
        "INSERT INTO treg_usage(endpoint,micros,time) SELECT ?,?,? WHERE (SELECT coalesce(sum(micros),0) FROM treg_usage)+?<=?",
      )
      .run(endpoint, cost, Date.now(), cost, limit);
    if (!reserved.changes)
      throw Error("This request exceeds the local budget.");
    active.add(endpoint);
    try {
      return await transport(endpoint, params, token);
    } finally {
      active.delete(endpoint);
    }
  }
  const known = () =>
    new Set(
      db
        .prepare("SELECT body FROM jobs")
        .all()
        .flatMap(({ body }) => jobKeys(JSON.parse(body))),
    );
  function classify(batch) {
    const seen = known();
    return batch.map((j) => {
      const keys = jobKeys(j);
      const duplicate = keys.some((k) => seen.has(k));
      if (!duplicate) keys.forEach((k) => seen.add(k));
      return { ...j, duplicate };
    });
  }
  let preview;
  app.post("/api/treg/search", async (req, res) => {
    const { market, postedLimit, workplaceType } = req.body;
    const query = clean(req.body.query, 200);
    if (
      !query ||
      !markets.includes(market) ||
      !["1h", "24h", "week", "month"].includes(postedLimit) ||
      !["", "remote", "hybrid", "onsite"].includes(workplaceType)
    )
      throw Error("Check your search filters.");
    const location = [
      clean(req.body.city, 100),
      market === "US" ? "United States" : "Canada",
    ]
      .filter(Boolean)
      .join(", ");
    const response = await request(jobs, {
      query,
      location,
      postedLimit,
      ...(workplaceType ? { workplaceType } : {}),
    });
    const batch = parseJobs(response, market);
    preview = { id: crypto.randomUUID(), batch };
    res.json({ id: preview.id, results: classify(batch) });
  });
  app.post("/api/treg/import", (req, res) => {
    if (
      !preview ||
      preview.id !== req.body.id ||
      !Array.isArray(req.body.selected)
    )
      throw Error("This preview expired. Open the latest results.");
    const rows = classify(preview.batch).filter(
      (j, i) => !j.duplicate && req.body.selected.includes(i),
    );
    if (rows.length) {
      backup();
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const row of rows) {
          const id = db
            .prepare("INSERT INTO jobs(body,created) VALUES(?,?)")
            .run(JSON.stringify(validate(row)), Date.now()).lastInsertRowid;
          db.prepare(
            "INSERT INTO events(job,kind,body,time) VALUES(?,?,?,?)",
          ).run(
            id,
            "Activity",
            demo ? "Imported from Treg demo" : "Imported from Treg · LinkedIn",
            Date.now(),
          );
        }
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
    res.json({ count: rows.length });
  });
  async function contact(job) {
    const domain = job.domain.toLowerCase().replace(/^www\./, "");
    const title = job.contactRole || "Technical Recruiter";
    const params = domain
      ? { where: { company: { domain }, person: { title } }, limit: 1 }
      : { q: title + " at " + job.company, limit: 1 };
    const row = (await request(people, params))?.data?.[0];
    if (!row?.name) return null;
    const site = clean(row.company?.domain)
      .toLowerCase()
      .replace(/^www\./, "");
    if (
      !demo &&
      (domain
        ? domain !== site
        : key(clean(row.company?.name)) !== key(job.company))
    )
      return null;
    const email = clean(row.email?.value);
    const linkedin = url(row.linkedin);
    return {
      name: clean(row.name),
      role: clean(row.title),
      linkedin: /^https:\/\/([a-z]+\.)?linkedin\.com\/in\//i.test(linkedin)
        ? linkedin
        : "",
      email:
        site &&
        email.toLowerCase().endsWith("@" + site) &&
        /^[^\s@]+@[^\s@]+$/.test(email)
          ? email
          : "",
      status: clean(row.email?.status),
      source: url(row.source_url),
    };
  }
  return { status, contact };
}
