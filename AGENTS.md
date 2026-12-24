# Project rules

- Use fictional examples and temporary databases for development and testing. Keep credentials, resumes, uploads, logs and databases outside Git.
- Preserve personal records. Back up before future migrations and never reset a personal database.
- Keep the server on loopback. Run storage tests, build and browser tests before publishing. Review staged files for private data.
- Keep manual tracking independent of integrations. Never run tailoring or contact research without fresh explicit instructions and the Can Do stage. Ordinary comments cannot authorize processing.
- Milestone review workflow. After local checks, open a PR. Before handing it over, use a fresh-context GPT-6.2 Sol reviewer to run Caveman review and Playwright tests against the PR with fictional fixtures and temporary databases. Return findings to the implementing agent for triage. Fix material problems only and retest affected behavior. Report failures or untested paths honestly. Leave the PR open for the user's review and explicit approval before merging.

## Start and finish each milestone

- At the start of a new session, read ROADMAP.md, CHANGELOG.md and README.md. Check the current branch, working tree, recent commits and any open PR before continuing. Preserve uncommitted work.
- The implementing agent handles development, tests, documentation and Git. Use GPT-6.3 Astra at medium effort when available for implementation and triage. The user tests the working milestone and decides whether to merge or request changes.
- Run npm test, npm run build, npm run test:discovery, npm run test:resumes, npm run e2e and npm run test:drag. Use simulated providers for paid operations. Keep .env local and publish only the blank .env.example.
- Update ROADMAP.md and CHANGELOG.md with each milestone's status, outstanding verification and next step. Keep personal details out of these public files. After approval, merge the PR, fast-forward local main and verify the working tree. Wait for the user to start the next milestone.
