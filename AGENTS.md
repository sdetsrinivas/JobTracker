# Project rules

- Use fictional examples and temporary databases for development and testing. Keep credentials, resumes, uploads, logs and databases outside Git.
- Preserve personal records. Back up before future migrations and never reset a personal database.
- Keep the server on loopback. Run storage tests, build and browser tests before publishing. Review staged files for private data.
- Keep manual tracking independent of integrations. Never run tailoring or contact research without fresh explicit instructions and the Can Do stage. Ordinary comments cannot authorize processing.
- At each milestone, give a fresh-context GPT-6.2 Sol agent the milestone branch or PR and its acceptance criteria for independent testing only. Require Playwright MCP or CLI browser verification with fictional fixtures and temporary databases. Resolve findings and rerun affected checks before publishing. Report unavailable tooling or untested paths explicitly.
