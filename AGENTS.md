# Project rules

- Use fictional examples and temporary databases for development and testing. Keep credentials, resumes, uploads, logs and databases outside Git.
- Preserve personal records. Back up before future migrations and never reset a personal database.
- Keep the server on loopback. Run storage tests, build and browser tests before publishing. Review staged files for private data.
- Keep manual tracking independent of integrations. Never run tailoring or contact research without fresh explicit instructions and the Can Do stage. Ordinary comments cannot authorize processing.
- Milestone 2 trial workflow. After local checks, open a PR. Before handing it over, use a fresh-context GPT-6.2 Sol reviewer to run Caveman review and Playwright tests against the PR with fictional fixtures and temporary databases. Return findings to the implementing agent for triage. Fix material problems only and retest affected behavior. Report failures or untested paths honestly. Leave the PR open for the user's review and explicit approval before merging.
