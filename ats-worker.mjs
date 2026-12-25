import { workerData, parentPort } from "node:worker_threads";
import { extract } from "./resume.mjs";
import { check, DEFAULT_POLICY } from "@veriworkly/ats-engine";

const { name, content, description, masterText } = workerData;
const options = { jobDescription: description, now: new Date() };
const scores = (r) => ({ readiness: r.readinessScore, match: r.jobMatchScore });
const short = (s) => s.slice(0, 350);
try {
  const text = await extract({
    originalname: name,
    buffer: Buffer.from(content),
  });
  const report = check(text, DEFAULT_POLICY, options);
  const {
    engine,
    missingKeywordGroups,
    requirements,
    prioritizedFixes,
    parsingWarnings,
  } = report;
  const warnings = parsingWarnings.slice(0, 6).map(short);
  if (description.length > 20000)
    warnings.unshift(
      "Only the first 20,000 characters of this posting were checked.",
    );
  if (requirements.length > 50)
    warnings.push("Showing the first 50 requirements.");
  const analysis = {
    ...scores(report),
    engine,
    date: options.now.toISOString().slice(0, 10),
    matched: report.matchedKeywords.slice(0, 200).map(short),
    hard: missingKeywordGroups.hard.slice(0, 20).map(short),
    soft: missingKeywordGroups.soft.slice(0, 20).map(short),
    fixes: prioritizedFixes.slice(0, 5).map(short),
    warnings,
    requirements: requirements
      .slice(0, 50)
      .map(({ text, status, importance, evidence }) => ({
        text: short(text),
        status,
        importance,
        evidence: evidence.slice(0, 2).map(short),
      })),
  };
  if (masterText)
    analysis.baseline = scores(check(masterText, DEFAULT_POLICY, options));
  parentPort.postMessage(analysis);
} catch {
  parentPort.postMessage(null);
}
