import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Columns3,
  List,
  Archive,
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
type Job = typeof blank;
type Ticket = Job & {
  id: number;
  created: number;
  rev: number;
  events: { kind: string; body: string; time: number }[];
  files: { id: number; name: string }[];
};
const colors = [
  "#4877e9",
  "#9460da",
  "#dc931d",
  "#07988e",
  "#df6387",
  "#8591a3",
  "#8591a3",
  "#8591a3",
  "#329956",
  "#329956",
];
const tabs = ["Board", "List", "Archived", "Trash"];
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
function Card({ j, open }: { j: Ticket; open: () => void }) {
  const p = priorities.indexOf(j.priority),
    Icon = [ArrowUp, Minus, ArrowDown][p];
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
    <button
      className="card"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-job", String(j.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={open}
    >
      <span className="row">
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
    [demo, setDemo] = useState(false),
    [tab, T] = useState("Board"),
    [query, Q] = useState(""),
    [market, M] = useState("All markets"),
    [priority, P] = useState("All priorities"),
    [group, G] = useState("None"),
    [edit, E] = useState<Ticket | null>(null),
    [error, err] = useState(""),
    [busy, B] = useState(false),
    [notice, N] = useState(""),
    [hover, H] = useState("");
  const board = useRef<HTMLDivElement>(null);
  async function load() {
    const r = await fetch("/api");
    const result = await r.json();
    setJobs(result.jobs);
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
  function open(j: Ticket | null) {
    err("");
    E(j);
  }
  async function save(job: Ticket, note = "", kind = "", file?: File) {
    if (busy) return;
    B(true);
    err("");
    const form = new FormData();
    form.set(
      "payload",
      JSON.stringify({ job, id: job.id, rev: job.rev, note, kind }),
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
      (tab === "Trash" || tab === "Archived"
        ? j.stage === tab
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
            const Icon = [Columns3, List, Archive, Trash2][i];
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
          <h1>
            {tab === "Archived"
              ? "Archived jobs"
              : tab === "Trash"
                ? "Trash"
                : "Job applications"}
          </h1>
          <span className="count">{filtered.length}</span>
          <i />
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
          <div className="board" ref={board} onDragEnd={() => H("")}>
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
                        className={"lane " + (hover === g + s ? "over" : "")}
                        onDragOver={(e) => {
                          e.preventDefault();
                          H(g + s);
                          const b = board.current!;
                          if (e.clientX > innerWidth - 60) b.scrollLeft += 24;
                          if (e.clientX < 60) b.scrollLeft -= 24;
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          H("");
                          const j = jobs.find(
                            (j) =>
                              j.id ===
                              Number(
                                e.dataTransfer.getData("application/x-job"),
                              ),
                          );
                          if (j) {
                            const updated = { ...j, ...patch };
                            if (updated.market !== j.market) open(updated);
                            else save(updated);
                          }
                        }}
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
                          <Card key={j.id} j={j} open={() => open(j)} />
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
      {edit && (
        <Editor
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
  j,
  close,
  save,
  busy,
  error,
}: {
  j: Ticket;
  close: () => void;
  save: (job: Ticket, note?: string, kind?: string, file?: File) => void;
  busy: boolean;
  error: string;
}) {
  const [data, D] = useState(j),
    [note, S] = useState(""),
    [kind, K] = useState("Comment"),
    [file, F] = useState<File>();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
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
      ) => D({ ...data, [key]: e.target.value }),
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
    <dialog ref={ref} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(data, note, kind, file);
        }}
      >
        <div className="bar">
          <h2>{j.id ? "Job #" + j.id : "Add job"}</h2>
          <i />
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="fields">
          {field("company", "Company *")}
          {field("title", "Job title *")}
          {field("stage", "Stage", stages)}
          {field("priority", "Priority", priorities)}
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
          {field("description", "Job description")}
          <h3>Hiring contact</h3>
          {field("manager", "Name")}
          {field("email", "Work email", undefined, "email")}
          {field("linkedin", "LinkedIn URL", undefined, "url")}
          <h3>Attachments</h3>
          {j.files.map((f) => (
            <a key={f.id} className="wide" href={"/api/file/" + f.id}>
              <Download />
              {f.name}
            </a>
          ))}
          <label className="wide">
            Final résumé or attachment · up to 15 MB
            <input
              type="file"
              accept=".doc,.docx,.pdf,.png,.jpg,.jpeg,.txt"
              onChange={(e) => F(e.target.files?.[0])}
            />
          </label>
          <h3>Notes & activity</h3>
          <label>
            Note type
            <select value={kind} onChange={(e) => K(e.target.value)}>
              <option>Comment</option>
              <option value="Instruction">Tailoring instructions</option>
            </select>
          </label>
          <small className="hint">
            Notes are saved locally. AI and contact research are off.
          </small>
          <textarea
            className="wide"
            rows={3}
            placeholder={
              kind === "Comment"
                ? "Write a comment…"
                : "Describe what to change…"
            }
            value={note}
            onChange={(e) => S(e.target.value)}
          />
          {j.events.map((e, i) => (
            <article key={i}>
              <small>
                {e.kind} · {new Date(e.time).toLocaleString()}
              </small>
              {e.body}
            </article>
          ))}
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
            Save job
          </button>
        </div>
      </form>
    </dialog>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
