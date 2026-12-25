import { Score } from "./Score";
import type { Contact, Messages } from "./discovery";
import { useRef, useState, useEffect } from "react";
import { Download, FileText, X, Upload } from "lucide-react";
export type Master = {
  id: number;
  name: string;
  label: string;
  market: string;
};
export type Draft = {
  version: number;
  company?: string;
  title?: string;
  candidate?: Contact;
  contacts?: Contact[];
  contactCost?: number | null;
  outreach?: Messages;
  model?: string;
  effort?: string;
  score: number | null;
  matched: string[];
  missing: string[];
  master: number;
  file: number;
};
export function Library({
  masters,
  close,
  refresh,
}: {
  masters: Master[];
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} onCancel={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          setBusy(true);
          setError("");
          try {
            const r = await fetch("/api/master", {
              method: "POST",
              headers: { "X-JobTracker": "1" },
              body: new FormData(form),
            });
            if (!r.ok) throw Error(await r.text());
            await refresh();
            form.reset();
          } catch (e) {
            setError(String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="bar">
          <h2>Résumé library</h2>
          <i />
          <button type="button" aria-label="Close library" onClick={close}>
            <X />
          </button>
        </div>
        <div className="fields">
          <section className="wide intro">
            Tailoring requires the original DOCX to preserve formatting. PDFs
            are saved for reference only. Originals stay on this Mac. Only a
            tailoring request sends extracted text to Codex.
          </section>
          <label>
            Résumé label
            <input
              name="label"
              required
              maxLength={100}
              placeholder="QA automation"
            />
          </label>
          <label>
            Market
            <select name="market">
              <option>Canada</option>
              <option>US</option>
            </select>
          </label>
          <label className="wide">
            Master résumé · Word or text-based PDF, up to 15 MB
            <input type="file" name="file" accept=".docx,.pdf" required />
          </label>
          {error && <article role="alert">{error}</article>}
          <button disabled={busy} className="primary">
            <Upload />
            {busy ? "Reading file…" : "Upload master"}
          </button>
          <h3>Saved originals · {masters.length}</h3>
          {masters.map((m) => (
            <a key={m.id} className="wide master" href={"/api/master/" + m.id}>
              <FileText />
              <span>
                <strong>{m.label}</strong>
                <small>
                  {m.market} · {m.name}
                </small>
              </span>
              <i />
              <Download />
            </a>
          ))}
          {!masters.length && (
            <small className="wide hint">
              Your masters will appear here and in tickets for the same market.
            </small>
          )}
        </div>
      </form>
    </dialog>
  );
}
export function Drafts({
  drafts,
  masters,
}: {
  drafts: Draft[];
  masters: Master[];
}) {
  return (
    <>
      {drafts.map((d) => (
        <article className="draft" key={d.version}>
          <a href={"/api/file/" + d.file}>
            <Download />
            Word draft v{d.version}
            <i />
            {d.score != null ? (
              <>
                Codex coverage <Score value={d.score} unit="%" />
              </>
            ) : (
              "Unscored"
            )}
          </a>
          <small>
            Master · {masters.find((m) => m.id === d.master)?.label}
          </small>
          {d.model !== undefined && (
            <small>
              {d.model || "Codex default"} · {d.effort || "Default"} effort
            </small>
          )}
          <details open={d === drafts[0]}>
            <summary>Requirement coverage</summary>
            <p>
              <b>Matched</b> · {d.matched.join(", ") || "None"}
            </p>
            <p>
              <b>Missing</b> · {d.missing.join(", ") || "None"}
            </p>
            <small>
              Estimated share of identified requirements covered by this
              version. Actual employer screening may differ.
            </small>
          </details>
        </article>
      ))}
    </>
  );
}
