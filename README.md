# JobTracker

A local, single-user job application board. Manual tracking works without AI. Optional Word tailoring uses a ChatGPT sign-in through the bundled Codex CLI.

## Start

Use Node.js 26 and npm. On macOS double-click **Launch Demo.command** to explore fictional jobs or **Launch JobTracker.command** to start a separate personal workspace. Keep its terminal open while working. Press Control-C there to stop.

From a terminal, run `npm ci`, then choose one command.

| Command | Workspace | Address |
| --- | --- | --- |
| npm run demo | Fictional jobs on first run | http://127.0.0.1:4173 |
| npm start | Personal, initially empty | http://127.0.0.1:4174 |

Drag cards between stages using the mouse or trackpad. On a touchscreen, drag the company row by its dotted grip. Press Escape to cancel a drag. Alternatively, open a ticket and edit Stage. Scroll horizontally for later stages. Group by priority or market. Dragging across priority rows updates priority. A cross-market move opens the editor for confirmation. Use List to see all active stages together.

Enter company and job title to save. Save additional comments, tailoring instructions and files by reopening the card. Comments always stay local. Moving to Applied sets the application date if empty. Attach the final document in the editor, one file per save, up to 15 MB. Trash and Archived retain files and history.

On the first launch after upgrading from 0.2.0, the app saves a snapshot before archiving jobs in Resume Not Selected, No Response and Offer Accepted. Their earlier stages are recorded in the activity history.

## Résumé tailoring

1. Use **Résumés** to upload a DOCX or text-based PDF for Canada or the US. Upload a new master for each version. The original file remains downloadable.
2. Open a ticket, add the job description, and select a matching master. Choose **Tailoring instructions** as the note type and write what to highlight or omit. You can add experience missing from the master. Describe your level of involvement, for example “Add my brief hands-on experience with JMeter and k6.” Choose a model version and reasoning effort below the instructions, or keep Codex defaults. Choices are remembered per ticket and recorded with each new draft.
3. Save in **New** or **Review** to queue those instructions for the next move to **Can Do**. Changing the company, title, market, master or description clears queued instructions. Moving to any other stage besides Can Do also clears them. Saving new instructions in **Can Do** starts immediately. A drag alone with no pending instructions never runs Codex.
4. On success, open **Review** and download the Word draft. DOCX masters are edited in place on a copy, retaining the original Word layout, styles, headers and footers. Added paragraphs use the anchor paragraph’s style. Text changes may shift line and page breaks. A PDF requires approval for a simple Word layout with centered contact details. Use the original DOCX for best fidelity. The ATS estimate uses only identified requirements quoted from the job description. It measures the percentage marked as covered by the model. Check all facts and scores before applying.
5. For another version, add fresh instructions and move back to **Can Do**. The latest draft is included if it used the same master. Upload your own final PDF in Attachments.

Codex sends the job title, company, market, description, extracted master text, instructions and applicable prior draft to OpenAI. This uses your ChatGPT allowance. Sign in via `npx codex login` if needed. There is no paid API fallback. Leave the app running while a draft is being prepared. On failure, check sign-in and submit fresh instructions. No Treg access or automatic applications.

The first launch of this version takes a pre-upgrade snapshot before adding résumé storage. Run `npm run test:resumes` after building for a Chrome workflow with a fake generator.

## Local storage and recovery

The loopback server stores each workspace in its own folder under `~/Library/Application Support/JobTracker/` using the home directory on all platforms. The personal folder holds jobs.sqlite, with file contents included. Databases and snapshots are unencrypted. Use a trusted computer and keep an independent backup. Avoid exposing the service to the network.

The backup icon creates a snapshot next to the database. The personal workspace also takes a snapshot before the first edit of each UTC day. Snapshots accumulate until you remove them. To recover, stop the server, move the current database to a safe place, copy a chosen snapshot as jobs.sqlite in the same folder, then restart. Never commit these files.

## Development

Run `npm test` for storage checks and `npm run build` followed by `npm run e2e` for the Chrome workflow. For the cross-browser drag suite, install WebKit with `npx playwright install webkit`, then run `npm run test:drag`. Tests use temporary folders. The server uses Express and Node SQLite. The React client is built with TypeScript and Vite.

Public preview. A redistribution license has not yet been chosen.
