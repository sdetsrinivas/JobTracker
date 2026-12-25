import { Score } from "./Score";
import { AtsReport, type Activity } from "./AtsReport";
import {
  EmailDecision,
  Balance,
  Verified,
  charge,
  Discovery,
  Outreach,
  Suggestion,
  type TregStatus,
} from "./discovery";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  FileText,
  GripVertical,
  Columns3,
  Trash2,
  Plus,
  Search,
  DatabaseBackup,
  MapPin,
  Paperclip,
  MessageSquare,
  Clock3,
  X,
  ExternalLink,
  Layers,
  BriefcaseBusiness,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Minus,
  Download,
  Check,
  HardDrive,
} from "lucide-react";
import { blank, stages, priorities, markets, modes } from "./model.mjs";
import "./style.css";
import { useCardDrag } from "./useCardDrag";
import { Library, Drafts, type Master, type Draft } from "./library";
type Choices = {
  models: { id: string; levels: string[] }[];
  commonEfforts: string[];
};
type Job = typeof blank;
type Ticket = Job & {
  id: number;
  created: number;
  rev: number;
  drafts?: Draft[];
  running?: boolean;
  pending?: string;
  pendingLookup?: boolean;
  events: Activity[];
  files: { id: number; name: string }[];
};
function missingEmails(j: Ticket) {
  const draft = j.drafts?.find((d) => d.contacts);
  if (
    j.stage !== "Review" ||
    !draft ||
    draft.company !== j.company ||
    draft.title !== j.title
  )
    return [];
  return (draft.contacts ?? []).flatMap((person, index) =>
    person.email || person.followup
      ? []
      : [{ person, index, version: draft.version }],
  );
}
const colors = [
  "#4877e9",
  "#9460da",
  "#dc931d",
  "#07988e",
  "#df6387",
  "#8591a3",
  "#329956",
];
const tabs = ["Board", "Trash"];
const active = stages.slice(0, -2);
const empty = { ...blank, id: 0, rev: 0, created: 0, events: [], files: [] };
function age(time: number) {
  const hours = Math.floor((Date.now() - time) / 3600000);
  return hours < 1
    ? "Just now"
    : hours < 24
      ? hours + "h ago"
      : Math.floor(hours / 24) + "d ago";
}
function Picker({
  value,
  set,
  options,
  label,
}: {
  value: string;
  set: (v: string) => void;
  options: string[];
  label: string;
}) {
  return (
    <label className="picker">
      {label === "Group by" && <Layers size={15} />}
      {label === "Group by" ? "Group by " : ""}
      {value}
      <ChevronDown size={14} />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function Card({
  j,
  open,
  drop,
}: {
  j: Ticket;
  open: () => void;
  drop: (stage: string, group: string) => void;
}) {
  const drag = useCardDrag(drop, open);
  const p = priorities.indexOf(j.priority),
    Icon = [ArrowUp, Minus, ArrowDown][p];
  const currentReport = j.events.find(
    (e) => e.report?.version === j.drafts?.[0]?.version && e.report?.version,
  )?.report;
  const n = j.events.filter((e) => e.kind !== "Activity").length;
  const color = [
    "#6653c6",
    "#207dac",
    "#bf5b34",
    "#237e67",
    "#ad467e",
    "#3863b5",
  ][Array.from(j.company).reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
  return (
    <button className="card" {...drag}>
      <span className="row" title="Drag to another column">
        <GripVertical className="grip" />
        <b className="avatar" style={{ color, background: color + "16" }}>
          {j.company.slice(0, 1).toUpperCase()}
        </b>
        <strong>{j.company}</strong>
        <span className={"country " + j.market}>
          {j.market === "Canada" ? "CA" : "US"}
        </span>
      </span>
      <span className="title">{j.title}</span>
      <span className="meta">
        <MapPin />
        {[j.location || j.market, j.mode !== "Unspecified" && j.mode]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {(j.salary || j.ask) && (
        <span className="money">
          {j.salary || "Ask " + j.ask}{" "}
          <small>{j.market === "US" ? "USD" : "CAD"}</small>
        </span>
      )}
      {j.running ? (
        <span className="badge">Tailoring with Codex…</span>
      ) : j.events[0]?.body.startsWith("Draft failed.") ? (
        <span className="badge">Draft failed · open for details</span>
      ) : j.pending ? (
        <span className="badge">Ready for Can Do</span>
      ) : j.stage === "Can Do" ? (
        <span className="badge">Awaiting instructions</span>
      ) : (
        j.drafts?.[0] && (
          <span className="badge">
            Word v{j.drafts[0].version}{" "}
            {currentReport?.stale ? (
              " · Posting changed"
            ) : currentReport?.analysis?.match != null ? (
              <>
                {" "}
                · Match{" "}
                <Score value={currentReport.analysis.match} unit="/100" />
              </>
            ) : (
              j.drafts[0].score != null && (
                <>
                  {" "}
                  · Codex coverage <Score value={j.drafts[0].score} unit="%" />
                </>
              )
            )}
          </span>
        )
      )}
      {!!missingEmails(j).length && (
        <span className="badge action">Action required · Missing email</span>
      )}
      <span className="foot">
        <span className={"prio p" + p}>
          <Icon />
          {j.priority}
        </span>
        <i />
        {n > 0 && (
          <>
            <MessageSquare />
            {n}
          </>
        )}
        {!!j.files.length && (
          <>
            <Paperclip />
            {j.files.length}
          </>
        )}
        <Clock3 />
        {age(j.created)}
      </span>
    </button>
  );
}
async function post(path: string, body?: FormData) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "X-JobTracker": "1" },
    body,
  });
  if (!r.ok) throw Error(await r.text());
}
function App() {
  const [jobs, setJobs] = useState<Ticket[]>([]),
    [choices, setChoices] = useState<Choices>({
      models: [],
      commonEfforts: [],
    }),
    [masters, setMasters] = useState<Master[]>([]),
    [treg, setTreg] = useState<TregStatus | null>(null),
    [searching, showSearch] = useState(false),
    [library, L] = useState(false),
    [demo, setDemo] = useState(false),
    [tab, T] = useState("Board"),
    [query, Q] = useState(""),
    [market, M] = useState("All markets"),
    [priority, P] = useState("All priorities"),
    [group, G] = useState("None"),
    [edit, E] = useState<Ticket | null>(null),
    [error, err] = useState(""),
    [busy, B] = useState(false),
    [notice, N] = useState("");
  const board = useRef<HTMLDivElement>(null);
  async function load(reopen?: number) {
    const r = await fetch("/api");
    const result = await r.json();
    setChoices({ models: result.models, commonEfforts: result.commonEfforts });
    setTreg(result.treg);
    setMasters(result.masters);
    const rows = result.jobs.map((j: Ticket) => ({ ...blank, ...j }));
    setJobs(rows);
    if (reopen) E(rows.find((j: Ticket) => j.id === reopen) ?? null);
    setDemo(result.demo);
  }
  useEffect(() => {
    load().catch(() =>
      err("Cannot load local data. Check the server and reload."),
    );
  }, []);
  useEffect(() => {
    const t = setTimeout(() => N(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!jobs.some((j) => j.running)) return;
    const timer = setInterval(
      () => load().catch(() => err("Could not refresh drafts.")),
      1500,
    );
    return () => clearInterval(timer);
  }, [jobs]);
  function open(j: Ticket | null) {
    if (j?.running) {
      N("Tailoring in progress. You can edit once it finishes.");
      return;
    }
    err("");
    E(j);
  }
  async function save(
    job: Ticket,
    note = "",
    kind = "",
    file?: File,
    lookup = false,
  ) {
    if (busy) return;
    B(true);
    err("");
    const form = new FormData();
    form.set(
      "payload",
      JSON.stringify({
        job: Object.fromEntries(
          Object.keys(blank).map((k) => [k, job[k as keyof Job]]),
        ),
        id: job.id,
        rev: job.rev,
        note,
        kind,
        lookup,
      }),
    );
    if (file) form.set("file", file);
    try {
      await post("job", form);
      E(null);
      await load();
      N("Saved · " + job.stage);
    } catch (e) {
      err(String(e));
    } finally {
      B(false);
    }
  }
  const filtered = jobs.filter(
    (j) =>
      (tab === "Trash"
        ? ["Trash", "Archived"].includes(j.stage)
        : active.includes(j.stage)) &&
      (market === "All markets" || market === j.market) &&
      (priority === "All priorities" || priority === j.priority) &&
      [j.company, j.title, j.location, j.manager, j.description]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const groups =
    group === "Market" ? markets : group === "Priority" ? priorities : [""];
  function reset() {
    Q("");
    P("All priorities");
    M("All markets");
  }
  function changeTab(t: string) {
    T(t);
    reset();
    board.current?.scrollTo(0, 0);
  }
  return (
    <>
      <header>
        <div className="brand">
          <span>
            <BriefcaseBusiness size={21} />
          </span>
          JobTracker
        </div>
        <nav>
          {tabs.map((t, i) => {
            const Icon = [Columns3, Trash2][i];
            return (
              <button
                key={t}
                onClick={() => changeTab(t)}
                className={tab === t ? "selected" : ""}
              >
                <Icon />
                {t}
              </button>
            );
          })}
        </nav>
        <i />
        <button
          className="library"
          aria-label="Résumé library"
          title="Résumé library"
          onClick={() => L(true)}
        >
          <FileText />
          <span>Résumés</span>
        </button>
        <span className="local">
          <HardDrive />
          {demo ? "Demo workspace" : "Personal workspace"}
        </span>
        <button
          className="backup"
          title="Create local backup"
          aria-label="Create local backup"
          onClick={() =>
            post("backup")
              .then(() => N("Local backup saved"))
              .catch((e) => err(String(e)))
          }
        >
          <DatabaseBackup />
        </button>
      </header>
      <main>
        <div className="heading">
          <h1>{tab === "Trash" ? "Trash" : "Job applications"}</h1>
          <span className="count">{filtered.length}</span>
          {treg && <Balance status={treg} />}
          <i />
          {treg && (
            <button className="fetch" onClick={() => showSearch(true)}>
              <Search />
              Fetch from Treg
            </button>
          )}
          <button className="primary" onClick={() => open(empty)}>
            <Plus />
            Add job
          </button>
        </div>
        <div className="tools">
          <label className="search">
            <Search />
            <input
              value={query}
              onChange={(e) => Q(e.target.value)}
              placeholder="Search jobs or companies…"
            />
          </label>
          <Picker
            label="Market"
            options={["All markets", ...markets]}
            value={market}
            set={M}
          />
          <Picker
            label="Priority"
            options={["All priorities", ...priorities]}
            value={priority}
            set={P}
          />
          {(query ||
            priority !== "All priorities" ||
            market !== "All markets") && <button onClick={reset}>Clear</button>}
          <i />
          {tab === "Board" && (
            <Picker
              label="Group by"
              options={["None", "Priority", "Market"]}
              value={group}
              set={G}
            />
          )}
        </div>
        {error && !edit && <p role="alert">{error}</p>}
        {tab === "Board" ? (
          <div className="board" ref={board}>
            {groups.map((g) => (
              <section key={g}>
                {g && <h3>{g}</h3>}
                <div className="lanes">
                  {active.map((s, i) => {
                    const cards = filtered.filter(
                      (j) =>
                        j.stage === s &&
                        (!g ||
                          g === (group === "Market" ? j.market : j.priority)),
                    );
                    const patch = {
                      stage: s,
                      ...(g
                        ? { [group === "Market" ? "market" : "priority"]: g }
                        : {}),
                    };
                    return (
                      <div
                        key={s}
                        className="lane"
                        data-stage={s}
                        data-group={g}
                      >
                        <div className="lanehead">
                          <span
                            className="dot"
                            style={{ background: colors[i] }}
                          />
                          {s}
                          <small>{cards.length}</small>
                          <i />
                          <button
                            aria-label={"Add to " + s}
                            onClick={() => open({ ...empty, ...patch })}
                          >
                            <Plus />
                          </button>
                        </div>
                        {cards.map((j) => (
                          <Card
                            key={j.id}
                            j={j}
                            open={() => open(j)}
                            drop={(stage, row) => {
                              if (stage === s && row === g) return;
                              const updated = { ...j, stage };
                              if (group === "Priority") updated.priority = row;
                              if (group === "Market") updated.market = row;
                              if (updated.market !== j.market)
                                open({ ...updated, master: "" });
                              else save(updated);
                            }}
                          />
                        ))}
                        {!cards.length && (
                          <button
                            className="empty"
                            onClick={() => open({ ...empty, ...patch })}
                          >
                            <Plus />
                            Add job
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="list">
            {filtered.some((j) => j.stage === "Archived") && (
              <p>
                Previously archived jobs are also available here for recovery.
              </p>
            )}
            {filtered.map((j) => (
              <button key={j.id} onClick={() => open(j)}>
                <strong>{j.company}</strong>
                <span>{j.title}</span>
                <span>{j.market}</span>
                <span>{j.priority}</span>
                <span>{j.stage}</span>
              </button>
            ))}
            {!filtered.length && <p>No jobs here yet.</p>}
          </div>
        )}
      </main>
      {searching && treg && (
        <Discovery
          status={treg}
          refresh={load}
          close={() => showSearch(false)}
          done={(n) => {
            showSearch(false);
            changeTab("Board");
            N("Imported " + n + " to New");
          }}
        />
      )}
      {library && (
        <Library masters={masters} close={() => L(false)} refresh={load} />
      )}
      {edit && (
        <Editor
          key={edit.id + "-" + edit.rev}
          checkPdf={async (file) => {
            if (busy) return;
            B(true);
            err("");
            try {
              const r = await fetch("/api/ats/pdf", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-JobTracker": "1",
                },
                body: JSON.stringify({ id: edit.id, rev: edit.rev, file }),
              });
              if (!r.ok) throw Error(await r.text());
              await load(edit.id);
            } catch (e) {
              err(String(e));
            } finally {
              B(false);
            }
          }}
          answer={async (version, index, decision, domain) => {
            if (busy || !treg) return;
            B(true);
            err("");
            try {
              const r = await fetch("/api/treg/followup", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "X-JobTracker": "1",
                },
                body: JSON.stringify({
                  id: edit.id,
                  rev: edit.rev,
                  version,
                  index,
                  decision,
                  domain,
                  maxUsd: treg.hunter,
                }),
              });
              if (!r.ok) throw Error(await r.text());
              const { message } = await r.json();
              await load(edit.id);
              N(message);
            } catch (e) {
              err(String(e));
            } finally {
              B(false);
            }
          }}
          treg={treg}
          choices={choices}
          masters={masters}
          j={edit}
          close={() => open(null)}
          save={save}
          busy={busy}
          error={error}
        />
      )}
      {notice && (
        <div role="status">
          <Check />
          {notice}
        </div>
      )}
    </>
  );
}
function Editor({
  checkPdf,
  answer,
  treg,
  choices,
  masters,
  j,
  close,
  save,
  busy,
  error,
}: {
  treg: TregStatus | null;
  checkPdf: (file: number) => void;
  answer: (
    version: number,
    index: number,
    decision: string,
    domain: string,
  ) => void;
  choices: Choices;
  masters: Master[];
  j: Ticket;
  close: () => void;
  save: (
    job: Ticket,
    note?: string,
    kind?: string,
    file?: File,
    lookup?: boolean,
  ) => void;
  busy: boolean;
  error: string;
}) {
  const [data, D] = useState(j),
    [lookup, setLookup] = useState(false),
    [note, S] = useState(""),
    [kind, K] = useState("Comment"),
    [file, F] = useState<File>();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const questions = missingEmails(j);
  const dirty = data !== j || !!file || !!note.trim();
  const scoped = j.drafts?.filter((d) => d.company === data.company) ?? [];
  const candidates = scoped
    .flatMap((d) => d.contacts ?? (d.candidate ? [d.candidate] : []))
    .filter(
      (p, i, all) =>
        all.findIndex(
          (q) =>
            q.name === p.name ||
            (q.email && q.email === p.email) ||
            (q.linkedin && q.linkedin === p.linkedin),
        ) === i,
    )
    .slice(0, 3);
  const receipt = scoped.find((d) => d.contactCost !== undefined);
  const verified = candidates.some(
    (c) =>
      c.email &&
      c.email.toLowerCase() === data.email.trim().toLowerCase() &&
      c.status.toLowerCase() === "verified",
  );
  const latest = j.drafts?.[0];
  const latestReport = j.events.find((e) => e.report)?.report;
  const noteBox = useRef<HTMLTextAreaElement>(null);
  const changedPosting =
    data.description !== j.description ||
    data.title !== j.title ||
    data.company !== j.company ||
    data.market !== j.market;
  const messages =
    latest?.company === data.company && latest?.title === data.title
      ? latest.outreach
      : undefined;
  const levels =
    choices.models.find((m) => m.id === data.model)?.levels ??
    choices.commonEfforts;
  function field(
    key: keyof Job,
    label: string,
    opts?: string[],
    type = "text",
  ) {
    const props = {
      value: data[key],
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) => {
        if (key === "company") setLookup(false);
        D({
          ...data,
          [key]: e.target.value,
          ...(key === "company" ? { domain: "", contactRole: "" } : {}),
          ...(key === "market" ? { master: "" } : {}),
        });
      },
    };
    return (
      <label className={key === "description" || key === "url" ? "wide" : ""}>
        {label}
        {opts ? (
          <select {...props}>
            {opts.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : key === "description" ? (
          <textarea rows={4} {...props} />
        ) : (
          <input
            type={type}
            required={["company", "title"].includes(key)}
            {...props}
          />
        )}
      </label>
    );
  }
  return (
    <dialog
      className="ticket"
      aria-labelledby="ticket-title"
      ref={ref}
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <form
        inert={busy}
        onSubmit={(e) => {
          e.preventDefault();
          save(data, note, kind, file, lookup);
        }}
      >
        <div className="bar">
          <h2 id="ticket-title">
            {j.id ? "Job #" + j.id + " · " + j.company : "Add job"}
          </h2>
          <i />
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="fields">
          <div className="wide ticket-summary">
            {field("company", "Company *")}
            {field("title", "Job title *")}
            {field(
              "stage",
              "Stage",
              stages.filter(
                (stage) => stage !== "Archived" || j.stage === "Archived",
              ),
            )}
            {field("priority", "Priority", priorities)}
          </div>
          <h3>Résumé & notes</h3>
          <label>
            Master résumé
            <select
              value={data.master}
              onChange={(e) => D({ ...data, master: e.target.value })}
            >
              <option value="">Select a master</option>
              {masters
                .filter((m) => m.market === data.market)
                .map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    disabled={!/\.docx$/i.test(m.name)}
                  >
                    {m.label} · {m.name}
                    {!/\.docx$/i.test(m.name) && " (reference only)"}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Note type
            <select value={kind} onChange={(e) => K(e.target.value)}>
              <option>Comment</option>
              <option value="Instruction">Tailoring instructions</option>
            </select>
          </label>
          <label className="wide note-editor">
            {kind === "Instruction"
              ? "What should change in your résumé?"
              : "Local comment"}
            <textarea
              ref={noteBox}
              rows={5}
              placeholder={
                kind === "Comment"
                  ? "Write a comment…"
                  : "Describe what to change…"
              }
              value={note}
              onChange={(e) => S(e.target.value)}
            />
          </label>
          {latestReport && (
            <AtsReport
              history={j.events}
              report={{
                ...latestReport,
                stale: latestReport.stale || changedPosting,
              }}
              write={
                ["New", "Review", "Can Do"].includes(data.stage) &&
                (kind === "Instruction" || !note.trim())
                  ? () => {
                      K("Instruction");
                      noteBox.current?.focus();
                    }
                  : undefined
              }
            />
          )}
          {(kind === "Instruction" || j.pending) && (
            <>
              <small className="wide hint">
                Tailoring edits a copy of your DOCX and keeps its styles. Text
                length can affect page breaks.
              </small>
              <label>
                Model version
                <select
                  value={data.model}
                  onChange={(e) => {
                    const model = e.target.value;
                    const available =
                      choices.models.find((m) => m.id === model)?.levels ??
                      choices.commonEfforts;
                    D({
                      ...data,
                      model,
                      effort: available.includes(data.effort)
                        ? data.effort
                        : "",
                    });
                  }}
                >
                  <option value="">Codex default</option>
                  {choices.models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id
                        .replace(/^gpt-/, "GPT-")
                        .replace(/-([a-z])/g, (_, c) => " " + c.toUpperCase())}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reasoning effort
                <select
                  value={data.effort}
                  onChange={(e) => D({ ...data, effort: e.target.value })}
                >
                  <option value="">Model default</option>
                  {levels.map((level) => (
                    <option key={level} value={level}>
                      {level === "xhigh"
                        ? "Extra high"
                        : level[0].toUpperCase() + level.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
              <small className="wide hint">
                Include experience missing from your master here. Describe your
                level of involvement so the draft reflects it accurately.
              </small>
            </>
          )}
          <small className="wide intro">
            {kind === "Instruction"
              ? ["New", "Review", "Can Do"].includes(data.stage)
                ? "When this ticket enters Can Do, Codex receives the job details, master text, latest draft for this master and your instructions. Saving in Can Do starts immediately. Uses your ChatGPT allowance."
                : "Only New, Review and Can Do support tailoring. This note will be saved without running."
              : "Comments stay local. Choose Tailoring instructions and a master from Résumés to generate a Word draft in Can Do."}
            {j.pending && <strong> Pending instructions · {j.pending}</strong>}
          </small>
          <Drafts drafts={j.drafts ?? []} masters={masters} />
          <h3>Job details</h3>
          {field("market", "Market", markets)}
          {field("location", "Location")}
          {field("mode", "Work mode", modes)}
          {field("applied", "Application date", undefined, "date")}
          {field("salary", "Posted salary")}
          {field("ask", "Target salary")}
          {field("url", "Job URL", undefined, "url")}
          {/^https?:\/\//i.test(data.url) && (
            <a href={data.url} target="_blank" rel="noreferrer">
              Open job <ExternalLink />
            </a>
          )}
          {data.applyUrl && /^https?:\/\//i.test(data.applyUrl) && (
            <a href={data.applyUrl} target="_blank" rel="noreferrer">
              Apply on employer site <ExternalLink />
            </a>
          )}
          {field("description", "Job description")}
          {treg &&
            questions.map(({ person, version, index }) => (
              <EmailDecision
                key={index}
                person={person}
                domain={j.domain}
                status={treg}
                disabled={dirty || busy}
                answer={(decision, domain) =>
                  answer(version, index, decision, domain)
                }
              />
            ))}
          {questions.length > 0 && dirty && (
            <small className="wide hint">
              Save or discard edits before answering.
            </small>
          )}
          {j.events[0]?.body.startsWith("Hunter ·") && (
            <small className="wide intro">{j.events[0].body}</small>
          )}
          <h3>Hiring contact</h3>
          {kind === "Instruction" &&
            treg &&
            ["New", "Review", "Can Do"].includes(data.stage) && (
              <>
                <label className="wide intro">
                  <span>
                    <input
                      style={{ width: "auto" }}
                      type="checkbox"
                      disabled={!treg.connected}
                      checked={lookup}
                      onChange={(e) => setLookup(e.target.checked)}
                    />{" "}
                    {treg.demo
                      ? "Find a fictional contact · free demo"
                      : "Find a possible contact · up to $" +
                        (treg.contact * Number(data.contactLimit)).toFixed(5) +
                        " USD"}
                  </span>
                  <small>
                    {treg.connected
                      ? "One lookup after successful tailoring in Can Do. Only the employer name or domain and target role go to Treg."
                      : "Connect via Fetch from Treg first."}
                  </small>
                </label>
                {lookup && (
                  <>
                    {field("contactLimit", "Maximum contacts", ["1", "2", "3"])}
                    <small className="hint">
                      One search, up to {data.contactLimit} results. Only
                      verified work emails receive a checkmark.
                    </small>
                    {field("domain", "Employer domain (optional)")}
                    {field(
                      "contactRole",
                      "Target role (default Technical Recruiter)",
                    )}
                  </>
                )}
              </>
            )}
          {j.pendingLookup &&
            j.company === data.company &&
            j.title === data.title && (
              <small className="wide hint">
                Contact lookup queued with these instructions.
              </small>
            )}
          {receipt && (
            <small className="wide intro">
              Last contact search · {charge(receipt.contactCost ?? null)} ·{" "}
              {receipt.contacts?.length ?? 0} found
            </small>
          )}
          {candidates.length > 0 && (
            <small className="wide hint">
              Choose a primary recipient. All suggestions remain on this ticket.
            </small>
          )}
          {candidates.map((candidate) => (
            <Suggestion
              key={candidate.name}
              person={candidate}
              accept={() =>
                D({
                  ...data,
                  manager: candidate.name,
                  email: candidate.email,
                  linkedin: candidate.linkedin,
                })
              }
            />
          ))}
          {field("manager", "Name")}
          {field("email", "Work email", undefined, "email")}
          {verified && <Verified />}
          {field("linkedin", "LinkedIn URL", undefined, "url")}
          {messages && <Outreach messages={messages} name={data.manager} />}
          <h3>Attachments</h3>
          {j.files
            .filter((f) => !j.drafts?.some((d) => d.file === f.id))
            .map((f) => (
              <div className="wide attachment" key={f.id}>
                <a href={"/api/file/" + f.id}>
                  <Download />
                  {f.name}
                </a>
                {/\.pdf$/i.test(f.name) && (
                  <button
                    type="button"
                    disabled={busy || dirty}
                    title={
                      dirty
                        ? "Save your changes before checking"
                        : "Score the saved PDF locally"
                    }
                    onClick={() => checkPdf(f.id)}
                  >
                    Check final PDF
                  </button>
                )}
              </div>
            ))}
          <label className="wide">
            Final résumé or attachment · up to 15 MB
            <input
              type="file"
              accept=".doc,.docx,.pdf,.png,.jpg,.jpeg,.txt"
              onChange={(e) => F(e.target.files?.[0])}
            />
          </label>
          <h3>Activity</h3>
          {j.events.map((e, i) =>
            e.report ? (
              <AtsReport
                key={i}
                report={{
                  ...e.report,
                  stale: e.report.stale || changedPosting,
                }}
              />
            ) : (
              <article key={i}>
                <small>
                  {e.kind} · {new Date(e.time).toLocaleString()}
                </small>
                {e.body}
              </article>
            ),
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="bar">
          {!!j.id && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                save(
                  {
                    ...data,
                    stage: ["Trash", "Archived"].includes(j.stage)
                      ? "New"
                      : "Trash",
                  },
                  note,
                  kind,
                  file,
                )
              }
            >
              {["Trash", "Archived"].includes(j.stage)
                ? "Restore to New"
                : "Move to trash"}
            </button>
          )}
          <i />
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy
              ? "Working…"
              : kind === "Instruction" && note.trim() && data.stage === "Can Do"
                ? "Save & tailor"
                : "Save job"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
