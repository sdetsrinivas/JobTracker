type Scores = { readiness: number; match: number | null };
type Analysis = Scores & {
  engine: { version: string; policy: string };
  date: string;
  hard: string[];
  soft: string[];
  fixes: string[];
  warnings: string[];
  requirements: {
    text: string;
    importance: string;
    status: string;
    evidence: string[];
  }[];
  baseline?: Scores;
};
export type Report = {
  file: number;
  version?: number;
  name?: string;
  coverage?: number | null;
  analysis: Analysis | null;
  stale: boolean;
};
export type Activity = {
  kind: string;
  body: string;
  time: number;
  report?: Report;
};

export function AtsReport({
  report: r,
  write,
}: {
  report: Report;
  write?: () => void;
}) {
  const a = r.analysis;
  return (
    <article className="draft ats">
      <div className="ats-heading">
        <strong>
          ATS Engine · {r.version ? "Word draft v" + r.version : r.name}
        </strong>
        {a && <small>Local · Text only · Layout unchecked · {a.date}</small>}
      </div>
      {r.stale && (
        <p className="ats-warning">
          Job details changed. This report describes the original posting.
        </p>
      )}
      {!a ? (
        <p>Local analysis unavailable. Your saved file is unchanged.</p>
      ) : (
        <>
          <div className="ats-scores">
            <span>
              Readiness <b>{a.readiness}/100</b>
            </span>
            <span>
              Job match{" "}
              <b>{a.match == null ? "Unavailable" : a.match + "/100"}</b>
            </span>
            {r.coverage != null && (
              <span>
                Codex coverage <b>{r.coverage}%</b>
              </span>
            )}
          </div>
          {a.hard.length > 0 && (
            <p>
              <b>Missing keywords</b> · {a.hard.slice(0, 6).join(", ")}
              {a.hard.length > 6 ? " …" : ""}
            </p>
          )}
          {a.warnings.length > 0 && (
            <p className="ats-warning">{a.warnings[0]}</p>
          )}
          <details>
            <summary>View ATS findings</summary>
            <p>
              Text only. Layout is unchecked. Keyword hits can include negated
              experience, and specialist tools may be missed. Verify against the
              source before editing.
            </p>
            <p>
              <b>Technical and other missing terms</b> ·{" "}
              {a.hard.join(", ") || "None identified"}
            </p>
            <p>
              <b>Missing soft skills</b> ·{" "}
              {a.soft.join(", ") || "None identified"}
            </p>
            {a.requirements.length > 0 && <h4>Requirements and evidence</h4>}
            {a.requirements.map((item, i) => (
              <div key={i} className="ats-item">
                <b>
                  {item.status} · {item.importance}
                </b>{" "}
                — {item.text}
                {item.evidence.map((text, n) => (
                  <small key={n}>{text}</small>
                ))}
              </div>
            ))}
            {a.fixes.length > 0 && (
              <>
                <h4>Suggested improvements</h4>
                <ul>
                  {a.fixes.map((text, i) => (
                    <li key={i}>{text}</li>
                  ))}
                </ul>
              </>
            )}
            {a.warnings.slice(1).map((w, i) => (
              <p className="ats-warning" key={i}>
                {w}
              </p>
            ))}
            <small>
              Engine {a.engine.version} · {a.engine.policy} · Up to 20 missing
              terms per group and five suggestions. Scores do not predict
              employer decisions.
            </small>
          </details>
          {write && !r.stale && (
            <button type="button" onClick={write}>
              Write instructions from findings
            </button>
          )}
        </>
      )}
    </article>
  );
}
