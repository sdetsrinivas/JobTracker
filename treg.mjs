import { markets, validate } from "./model.mjs";
const jobs = "anyapi.linkedin.search.jobs.full",
  people = "crawl4ai.people.search";
const hunter = "hunter.people.email.find";
const prices = { [jobs]: 31200, [people]: 950, [hunter]: 24500 };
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
function micros(value) {
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value))
    ? Number(value)
    : null;
}
export async function accountBalance(token) {
  const get = async (path) => {
    const response = await fetch("https://treg.to/" + path, {
      headers: { "X-Treg-Token": token },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error("Balance unavailable");
    return response.json();
  };
  const home = await get("home");
  const balance = micros(
    home.balance_micro ??
      home.balance?.balance_micro ??
      home.team?.balance_micro ??
      home.team?.balance?.balance_micro,
  );
  if (balance !== null) return balance;
  const id = home.team?.id ?? home.team?.org_id ?? home.org_id;
  if (!id) return null;
  return micros(
    (await get("orgs/" + encodeURIComponent(id) + "/balance")).balance_micro,
  );
}
export async function callTreg(endpoint, params, token, record) {
  let r;
  try {
    const get = endpoint === hunter;
    const target = new URL("https://treg.to/call/" + endpoint);
    if (get) target.search = new URLSearchParams(params).toString();
    r = await fetch(target.href, {
      method: get ? "GET" : "POST",
      redirect: "error",
      signal: AbortSignal.timeout(65000),
      headers: {
        "Content-Type": "application/json",
        "X-Treg-Token": token,
        "X-Treg-Route-Max-Cost": String(prices[endpoint] / 1e6),
      },
      body: get ? undefined : JSON.stringify(params),
    });
  } catch {
    throw Error(
      "Treg did not respond. Check your connection and Treg usage before retrying.",
    );
  }
  record(
    micros(r.headers.get("X-Treg-Cost-Micro")),
    r.headers.get("X-Treg-Call-Id"),
  );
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
  if (endpoint === hunter)
    return {
      data: { email: "casey@example.org", verification: { status: "unknown" } },
    };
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
        email: { value: "robin@example.org", status: "verified" },
      },
      {
        name: "Sam Example",
        title: "Talent Partner",
        company: { domain: "example.org" },
        email: { value: "sam@example.org", status: "unknown" },
      },
      {
        name: "Casey Example",
        title: "Recruiting Lead",
        company: { domain: "example.org" },
      },
    ].slice(0, params.limit),
  };
}
export function discovery({ db, app, backup, demo, transport = callTreg }) {
  // Reserve the full quoted price before each request, including ambiguous timeouts.
  const limit = Math.round(
    Number(process.env.JOBTRACKER_TREG_BUDGET_USD ?? 1) * 1e6,
  );
  let token = demo ? "" : process.env.TREG_TOKEN?.trim();
  let revision = 0;
  app.get("/api/treg/balance", async (_, res) => {
    const current = token;
    if (demo || !current) return res.json({ balance: null });
    try {
      const amount = await accountBalance(current);
      res.json({
        balance: current === token && amount !== null ? amount / 1e6 : null,
      });
    } catch {
      res.json({ balance: null });
    }
  });
  const spent = () =>
    db
      .prepare(
        "SELECT coalesce(sum(coalesce(charged,micros)),0) total FROM treg_usage",
      )
      .get().total;
  const status = () => ({
    connected: demo || !!token,
    demo,
    revision,
    history: db
      .prepare(
        "SELECT endpoint,micros,charged,time FROM treg_usage ORDER BY rowid DESC LIMIT 10",
      )
      .all()
      .map((r) => ({
        label:
          r.endpoint === jobs
            ? "Job search"
            : r.endpoint === hunter
              ? "Hunter email lookup"
              : "Contact search",
        time: r.time,
        amount: r.charged === null ? null : r.charged / 1e6,
        reserved: r.micros / 1e6,
      })),
    spent: spent() / 1e6,
    budget: limit / 1e6,
    search: demo ? 0 : prices[jobs] / 1e6,
    contact: demo ? 0 : prices[people] / 1e6,
    hunter: demo ? 0 : prices[hunter] / 1e6,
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
    revision++;
    res.json(status());
  });
  const active = new Set();
  async function request(endpoint, params) {
    if (demo) return { response: simulate(endpoint, params), amount: 0 };
    if (!token) throw Error("Connect Treg first.");
    if (active.has(endpoint))
      throw Error("A request is already running. Try again when it finishes.");
    const cost = prices[endpoint] * (endpoint === people ? params.limit : 1);
    if (!Number.isSafeInteger(limit) || limit < 0)
      throw Error("Invalid local budget.");
    backup();
    const reserved = db
      .prepare(
        "INSERT INTO treg_usage(endpoint,micros,time) SELECT ?,?,? WHERE (SELECT coalesce(sum(coalesce(charged,micros)),0) FROM treg_usage)+?<=?",
      )
      .run(endpoint, cost, Date.now(), cost, limit);
    if (!reserved.changes)
      throw Error("This request exceeds the local budget.");
    active.add(endpoint);
    try {
      let amount = null;
      const response = await transport(
        endpoint,
        params,
        token,
        (charged, callId) => {
          db.prepare(
            "UPDATE treg_usage SET charged=?,call_id=? WHERE rowid=?",
          ).run(charged, callId, reserved.lastInsertRowid);
          if (charged !== null) amount = charged / 1e6;
        },
      );
      return { response, amount };
    } finally {
      revision++;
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
    const { response, amount } = await request(jobs, {
      query,
      location,
      postedLimit,
      ...(workplaceType ? { workplaceType } : {}),
    });
    const batch = parseJobs(response, market);
    preview = { id: crypto.randomUUID(), batch };
    res.json({ id: preview.id, results: classify(batch), amount });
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
    const limit = Number(job.contactLimit);
    const params = domain
      ? { where: { company: { domain }, person: { title } }, limit }
      : { q: title + " at " + job.company, limit };
    const { response, amount } = await request(people, params);
    const contacts = [];
    for (const row of (response.data ?? []).slice(0, limit)) {
      if (!clean(row?.name)) continue;
      const site = clean(row.company?.domain)
        .toLowerCase()
        .replace(/^www\./, "");
      if (
        !demo &&
        (domain
          ? domain !== site
          : key(clean(row.company?.name)) !== key(job.company))
      )
        continue;
      const email = clean(row.email?.value);
      const linkedin = url(row.linkedin);
      const person = {
        name: clean(row.name),
        domain: site,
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
      if (
        !contacts.some(
          (c) =>
            (person.email &&
              person.email.toLowerCase() === c.email.toLowerCase()) ||
            (person.linkedin && person.linkedin === c.linkedin) ||
            key(person.name) === key(c.name),
        )
      )
        contacts.push(person);
    }
    return { contacts, amount };
  }
  async function findEmail(name, domain) {
    const { response, amount } = await request(hunter, {
      full_name: name,
      domain,
    });
    const email = clean(response?.data?.email);
    if (
      !/^[^\s@]+@[^\s@]+$/.test(email) ||
      !email.toLowerCase().endsWith("@" + domain)
    )
      return { amount, email: "", status: "" };
    const status = clean(response.data.verification?.status).toLowerCase();
    return {
      amount,
      email,
      status:
        status === "valid" || status === "verified" ? "verified" : "unverified",
    };
  }
  return { status, contact, findEmail };
}
