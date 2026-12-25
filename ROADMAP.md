# JobTracker handoff

Milestones 1–4 are accepted, including ticket fixes (#5) and the setup guide (#6). Milestone 5 is on hold until the user requests it.

| Milestone | Accepted scope | Pull requests |
| --- | --- | --- |
| 1 | Local board, swimlanes, attachments, activity history, snapshots and drag fixes | #1, #2 |
| 2 | Market-specific masters, Codex model and effort selection, editable versioned Word drafts, formatting preservation and estimated requirement coverage | #3 |
| 3 | Optional Treg search, selective import, duplicate checks, balance and receipts, up to three contact suggestions, per-person Hunter approval and manual outreach drafts | #4 |
| 4 | Local ATS scoring, report comments, version comparisons, PDF checks and score colors | #7–#10 |

## Decisions to preserve

- Personal data is production data. Keep it outside Git and separate from the fictional demo. See README.md for launch and recovery instructions.
- Use applicant instructions as additional experience context. Keep Word master formatting by default. Preserve prior versions.
- Require fresh instructions in Can Do. Each alternative email lookup requires its own explicit approval with the cost shown. Never auto-send outreach or submit applications.

## Verification and next work

Storage, build and Playwright workflows passed through Milestone 4. Codex was tested with fictional content. The application's live Treg billing, balance and Hunter responses still need real-account verification. Do not spend credits to test without approval.

## Milestone 4 — Local résumé checks

1. Review [ATS Engine 0.22.0](https://github.com/VeriWorkly/ats-engine/tree/af7bdf9c624286293383f663672e290cc19061c2) as a candidate. 4A installed the core library with scripts disabled and Zod pinned to 4.6.6. Its upstream lockfile uses Zod 4.6.5. Require a patched resolution (at least 4.6.6 for [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)), verify the final dependency tree and retain license notices.
2. Compare the core text library with human-labeled fictional Canada and US QA fixtures before adopting it. Check required vs preferred skills, synonyms, negation, tools mentioned only in skill lists and irrelevant role text. Record false positives and missed requirements. The two fictional SDET cases distinguish Java from JavaScript and required from preferred skills. Both over-credit negated Docker, credit skills-only Selenium, miss k6 and partially match REST Assured to REST APIs. Use as a keyword aid only. No claim of Canadian localization.
3. 4B scores generated Word drafts in a bounded local worker and stores ATS activity with each version. Use only local text extracted from a selected saved document and the ticket description. Bound processing time and input size. No new AI, MCP, URL fetching, paid calls, automatic edits or stage changes. Label text-only limitations and skipped checks.
4. 4C displays local ATS activity and opens a blank instruction editor on request. In Review, show readiness, job match and existing Codex coverage separately. Include evidence, warnings, version comparisons and an optional final PDF check. Preserve existing scores. Mark stale results when the description or document changes.
5. 4D adds posting-scoped comparisons, local PDF checks and board indicators. Activity stores reports without a schema migration. Verify offline behavior, safe failure, unchanged DOCX formatting and existing instruction gates. Use temporary databases, backup before migrations, then follow the PR review workflow.

## Milestone 5 — Final module (on hold)

Candidates include application analytics, interview tracking, backup and recovery controls, onboarding and release documentation. The project license remains undecided.
