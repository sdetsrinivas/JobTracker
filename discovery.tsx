import { useState, useRef, useEffect } from "react";
import {
  X,
  Search,
  Copy,
  ExternalLink,
  BadgeCheck,
  RefreshCw,
} from "lucide-react";
import { blank } from "./model.mjs";
export type TregStatus = {
  demo: boolean;
  connected: boolean;
  spent: number;
  revision: number;
  history: {
    label: string;
    amount: number | null;
    reserved: number;
    time: number;
  }[];
  budget: number;
  search: number;
  contact: number;
  hunter: number;
};
export type Contact = {
  name: string;
  role: string;
  domain?: string;
  followup?: string;
  amount?: number | null;
  email: string;
  status: string;
  linkedin: string;
  source: string;
};
export type Messages = { subject: string; email: string; linkedin: string };
type Result = typeof blank & { duplicate: boolean };
async function api(path: string, body: object) {
  const r = await fetch("/api/treg/" + path, {
    method: "POST",
    headers: { "X-JobTracker": "1", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error(await r.text());
  return r.json();
}
export function charge(amount: number | null) {
  return amount === null
    ? "Charge unavailable"
    : "$" + amount.toFixed(6) + " USD";
}
export function Balance({ status }: { status: TregStatus }) {
  const [amount, A] = useState<number | null>(),
    [refresh, R] = useState(0);
  useEffect(() => {
    if (status.demo || !status.connected) return;
    const controller = new AbortController();
    A(undefined);
    fetch("/api/treg/balance", { signal: controller.signal })
      .then((r) => r.json())
      .then((v) => {
        if (!controller.signal.aborted) A(v.balance);
      })
      .catch(() => {
        if (!controller.signal.aborted) A(null);
      });
    return () => controller.abort();
  }, [status.demo, status.connected, status.revision, refresh]);
  if (status.demo || !status.connected)
    return (
      <span className="balance">
        Treg · {status.demo ? "Free demo" : "Disconnected"}
      </span>
    );
  return (
    <button
      className="balance"
      title="Refresh prepaid Treg team balance in USD"
      onClick={() => R(refresh + 1)}
    >
      Treg balance ·{" "}
      {amount === undefined
        ? "…"
        : amount === null
          ? "Unavailable"
          : "$" + amount.toFixed(6)}
      <RefreshCw />
    </button>
  );
}
export function Discovery({
  status,
  refresh,
  close,
  done,
}: {
  status: TregStatus;
  refresh: () => Promise<void>;
  close: () => void;
  done: (n: number) => void;
}) {
  const overBudget =
    Math.round((status.spent + status.search) * 1e6) >
    Math.round(status.budget * 1e6);
  const ref = useRef<HTMLDialogElement>(null);
  const [error, err] = useState(""),
    [busy, B] = useState(false),
    [preview, P] = useState<{
      id: string;
      amount: number | null;
      results: Result[];
    } | null>(null),
    [selected, S] = useState<number[]>([]);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  async function run(fn: () => Promise<void>) {
    B(true);
    err("");
    try {
      await fn();
    } catch (e) {
      err(String(e));
    } finally {
      await refresh();
      B(false);
    }
  }
  return (
    <dialog ref={ref} onCancel={(e) => (busy ? e.preventDefault() : close())}>
      <div className="bar">
        <h2>Fetch from Treg</h2>
        <i />
        <button disabled={busy} aria-label="Close search" onClick={close}>
          <X />
        </button>
      </div>
      <div className="fields discovery">
        <div className="wide intro">
          {status.demo ? (
            "Demo · Fictional jobs and contacts. No Treg requests or charges."
          ) : (
            <>
              Local budget · ${status.spent.toFixed(6)} of ${status.budget} USD
              <br />
              Confirmed charges plus reservations for requests without a
              receipt.
              {!!status.history.length && (
                <details className="receipts">
                  <summary>Recent charges</summary>
                  {status.history.map((r, i) => (
                    <p key={i}>
                      {r.label} · {new Date(r.time).toLocaleString()} ·{" "}
                      {charge(r.amount)}{" "}
                      {r.amount === null && "($" + r.reserved + " reserved)"}
                    </p>
                  ))}
                </details>
              )}
            </>
          )}
        </div>
        {!status.demo &&
          (!status.connected ? (
            <form
              className="wide connect"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const token = String(new FormData(form).get("token")).trim();
                run(async () => {
                  await api("token", { token });
                  form.reset();
                });
              }}
            >
              <label>
                Treg token
                <input
                  type="password"
                  name="token"
                  autoComplete="off"
                  required
                />
              </label>
              <small className="hint">
                Kept in server memory until disconnect or restart. The token is
                checked on the first search.
              </small>
              <button className="primary" disabled={busy}>
                Use token
              </button>
            </form>
          ) : (
            <button
              disabled={busy}
              onClick={() => run(() => api("token", { token: "" }))}
            >
              Disconnect Treg
            </button>
          ))}
        {error && <article role="alert">{error}</article>}
        {status.connected &&
          (!preview ? (
            <form
              className="wide query"
              onSubmit={(e) => {
                e.preventDefault();
                const filters = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                run(async () => {
                  const batch = await api("search", filters);
                  P(batch);
                  S(
                    batch.results.flatMap((r: Result, i: number) =>
                      r.duplicate ? [] : [i],
                    ),
                  );
                });
              }}
            >
              <label className="wide">
                Job title or keywords
                <input
                  name="query"
                  placeholder="QA automation engineer"
                  required
                  maxLength={200}
                />
              </label>
              <label>
                Market
                <select name="market">
                  <option>Canada</option>
                  <option>US</option>
                </select>
              </label>
              <label>
                City or region
                <input name="city" placeholder="Anywhere" />
              </label>
              <label>
                Posted within
                <select name="postedLimit" defaultValue="24h">
                  <option value="1h">Past hour</option>
                  <option value="24h">24 hours</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                </select>
              </label>
              <label>
                Work mode
                <select name="workplaceType">
                  <option value="">Any</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                </select>
              </label>
              <small className="wide hint">
                One LinkedIn search · up to 25 jobs. Review results before
                importing. No contact lookup.
              </small>
              <button className="primary wide" disabled={busy || overBudget}>
                <Search />
                {busy ? "Searching…" : "Search · $" + status.search + " USD"}
              </button>
              {overBudget && <article>Local search budget reached.</article>}
            </form>
          ) : (
            <>
              <strong className="wide intro">
                Search cost · {charge(preview.amount)}
              </strong>
              <div className="bar wide">
                <strong>
                  {preview.results.length} results · {selected.length} selected
                </strong>
                <i />
                <button disabled={busy} onClick={() => P(null)}>
                  New search
                </button>
              </div>
              {preview.results.map((r, i) => (
                <label className="wide result" key={i}>
                  <input
                    type="checkbox"
                    disabled={busy || r.duplicate}
                    checked={selected.includes(i)}
                    onChange={(e) =>
                      S(
                        e.target.checked
                          ? [...selected, i]
                          : selected.filter((n) => n !== i),
                      )
                    }
                  />
                  <span>
                    <strong>{r.title}</strong> · {r.company}
                    <small>
                      {[r.location, r.mode, r.salary]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    {r.duplicate && <b>Already tracked</b>}
                  </span>
                </label>
              ))}
              <button
                className="primary wide"
                disabled={!selected.length || busy}
                onClick={() =>
                  run(async () => {
                    const { count } = await api("import", {
                      id: preview.id,
                      selected,
                    });
                    done(count);
                  })
                }
              >
                Import {selected.length} to New
              </button>
            </>
          ))}
      </div>
    </dialog>
  );
}
export function Outreach({
  messages,
  name,
}: {
  messages: Messages;
  name: string;
}) {
  const [copied, C] = useState("");
  const personalize = (s: string) =>
    s.replace("[Name]", () => name.trim().split(/\s+/)[0] || "there");
  return (
    <details className="wide draft">
      <summary>Outreach drafts · review before sending</summary>
      {Object.entries({
        LinkedIn: messages.linkedin,
        Email: messages.subject + "\n\n" + messages.email,
      }).map(([label, text]) => (
        <section key={label}>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(personalize(text));
                C(label);
              } catch {
                C("manual");
              }
            }}
          >
            <Copy />
            {copied === label ? "Copied" : "Copy " + label}
          </button>
          <article>{personalize(text)}</article>
        </section>
      ))}
      {copied === "manual" && (
        <small>Select the text to copy it manually.</small>
      )}
    </details>
  );
}
export function Verified() {
  return (
    <span
      className="verified"
      title="Provider reports this work email as verified. Hiring responsibility is unconfirmed."
    >
      <BadgeCheck /> Verified email
    </span>
  );
}
export function Suggestion({
  person,
  accept,
}: {
  person: Contact;
  accept: () => void;
}) {
  return (
    <article className="draft">
      <strong>Possible contact · {person.name}</strong>
      <p>{person.role}</p>
      <small>Hiring responsibility unconfirmed. Verify before using.</small>
      {person.email && (
        <p>
          {person.email} ·{" "}
          {person.status.toLowerCase() === "verified" ? (
            <Verified />
          ) : (
            person.status || "Unverified"
          )}
        </p>
      )}
      {person.followup && (
        <small>
          {person.followup === "dismissed"
            ? "Existing details kept"
            : "Hunter · " +
              (person.email ? "Email found" : "No matching email") +
              " · " +
              charge(person.amount ?? null)}
        </small>
      )}
      {person.linkedin && (
        <a href={person.linkedin} target="_blank" rel="noreferrer">
          LinkedIn <ExternalLink />
        </a>
      )}
      {person.source && (
        <a href={person.source} target="_blank" rel="noreferrer">
          Source <ExternalLink />
        </a>
      )}
      <button type="button" onClick={accept}>
        Use for outreach
      </button>
    </article>
  );
}

export function EmailDecision({
  person,
  domain,
  status,
  disabled,
  answer,
}: {
  person: Contact;
  domain: string;
  status: TregStatus;
  disabled: boolean;
  answer: (decision: string, domain: string) => void;
}) {
  const [input, setInput] = useState("");
  const site = person.domain || domain || input.trim();
  const limit =
    Math.round((status.spent + status.hunter) * 1e6) >
    Math.round(status.budget * 1e6);
  return (
    <article className="question">
      <strong>No work email for {person.name}. Try Hunter?</strong>
      <p>
        {status.demo
          ? "Free demo · fictional lookup."
          : "One lookup via Treg · up to $" +
            status.hunter +
            " USD. A miss is free."}
      </p>
      {person.domain || domain ? (
        <p>Employer domain · {site}</p>
      ) : (
        <label>
          Employer domain
          <input
            value={input}
            placeholder="example.org"
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
      )}
      <small>
        Approval moves this ticket to Can Do for one name and domain lookup,
        then back to Review. Your Word draft stays unchanged.
      </small>
      {!status.connected ? (
        <p>Connect via Fetch from Treg first.</p>
      ) : (
        limit && <p>Local budget reached.</p>
      )}
      <div>
        <button
          type="button"
          className="primary"
          disabled={disabled || !site || limit || !status.connected}
          onClick={() => answer("hunter", site)}
        >
          Approve Hunter · ${status.hunter}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => answer("dismiss", site)}
        >
          Keep existing details
        </button>
      </div>
    </article>
  );
}
