import { Score } from "./Score";
type Scores = { readiness: number; match: number | null };
type Analysis = Scores & {
  engine: { version: string; policy: string };
  date: string;
  hard: string[];
  matched?: string[];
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
  history,
  write,
}: {
  report: Report;
  history?: Activity[];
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
              Readiness <Score value={a.readiness} unit="/100" />
            </span>
            <span>
              Job match{" "}
              <Score value={a.match} unit="/100" empty="Unavailable" />
            </span>
            {r.coverage != null && (
              <span>
                Codex coverage <Score value={r.coverage} unit="%" />
              </span>
            )}
          </div>
          {history && !r.stale && <Comparison report={r} history={history} />}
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

function Comparison({
  report,
  history,
}: {
  report: Report;
  history: Activity[];
}) {
  const a = report.analysis!;
  const versions = history.flatMap((e) => {
    const r = e.report;
    return r &&
      !r.stale &&
      r.analysis?.engine.version === a.engine.version &&
      r.analysis.engine.policy === a.engine.policy
      ? [r]
      : [];
  });
  const prior = versions.slice(1).find((r) => r.version);
  const change = (
    current: number | null | undefined,
    old: number | null | undefined,
  ) => {
    if (current == null || old == null) return "—";
    return (current > old ? "+" : "") + (current - old);
  };
  const baseline = a.baseline ?? prior?.analysis?.baseline;
  if (!baseline && !prior) return null;
  const before = prior?.analysis;
  const gained = before?.hard.filter((term) => a.matched?.includes(term)) ?? [];
  const lost = before?.matched?.filter((term) => a.hard.includes(term)) ?? [];
  return (
    <details>
      <summary>
        Compare versions
        {prior && before && (
          <>
            {" "}
            · vs Word v{prior.version} · Match change{" "}
            {change(a.match, before.match)}
          </>
        )}
      </summary>
      <table>
        <thead>
          <tr>
            <th>Document</th>
            <th>Ready</th>
            <th>Match</th>
            <th>Codex</th>
          </tr>
        </thead>
        <tbody>
          {baseline && (
            <tr>
              <td>Master{!a.baseline ? " of v" + prior?.version : ""}</td>
              <td>
                <Score value={baseline.readiness} />
              </td>
              <td>
                <Score value={baseline.match} />
              </td>
              <td>—</td>
            </tr>
          )}
          {versions.map((v, i) => (
            <tr key={i}>
              <td>{v.version ? "Word v" + v.version : v.name}</td>
              <td>
                <Score value={v.analysis!.readiness} />
              </td>
              <td>
                <Score value={v.analysis!.match} />
              </td>
              <td>
                <Score value={v.coverage} unit="%" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {before && (
        <p>
          Change from Word v{prior?.version} · Readiness{" "}
          {change(a.readiness, before.readiness)} · Match{" "}
          {change(a.match, before.match)} · Codex{" "}
          {change(report.coverage, prior?.coverage)}
        </p>
      )}
      {!!gained.length && <p>New matches · {gained.join(", ")}</p>}
      {!!lost.length && (
        <p className="ats-warning">
          Previously matched terms missing · {lost.join(", ")}
        </p>
      )}
      {before &&
        a.warnings
          .filter((w) => !before.warnings.includes(w))
          .map((w, i) => (
            <p key={i} className="ats-warning">
              New warning · {w}
            </p>
          ))}
      <small>
        Same posting, engine and policy. Scores out of 100. Term changes compare
        the displayed hard keyword lists.
      </small>
    </details>
  );
}
