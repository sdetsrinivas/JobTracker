# JobTracker handoff

Milestones 1–3 are accepted. Milestone 4 is on hold. The separate bug-fix branch is awaiting review for a centered ticket editor, simpler navigation and DOCX-only tailoring. Wait for approval before merging.

| Milestone | Accepted scope | Pull requests |
| --- | --- | --- |
| 1 | Local board, swimlanes, attachments, activity history, snapshots and drag fixes | #1, #2 |
| 2 | Market-specific masters, Codex model and effort selection, editable versioned Word drafts, formatting preservation and estimated requirement coverage | #3 |
| 3 | Optional Treg search, selective import, duplicate checks, balance and receipts, up to three contact suggestions, per-person Hunter approval and manual outreach drafts | #4 |

## Decisions to preserve

- Personal data is production data. Keep it outside Git and separate from the fictional demo. See README.md for launch and recovery instructions.
- Use applicant instructions as additional experience context. Keep Word master formatting by default. Preserve prior versions.
- Require fresh instructions in Can Do. Each alternative email lookup requires its own explicit approval with the cost shown. Never auto-send outreach or submit applications.

## Verification and next work

Storage, build and Playwright workflows passed for Milestone 3. Codex was tested with fictional content. The application's live Treg billing, balance and Hunter responses still need real-account verification. Do not spend credits to test without approval.

Milestone 4 candidates include application analytics, interview tracking, backup and recovery controls, onboarding and release documentation. The project license remains undecided.
