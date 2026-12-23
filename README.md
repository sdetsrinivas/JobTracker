# JobTracker

A local, single-user job application board. Milestone 1 supports manual tracking. No AI account, cloud database or paid services are required.

## Start

Use Node.js 26 and npm. On macOS double-click **Launch Demo.command** to explore fictional jobs or **Launch JobTracker.command** to start a separate personal workspace. Keep its terminal open while working. Press Control-C there to stop.

From a terminal, run `npm ci`, then choose one command.

| Command | Workspace | Address |
| --- | --- | --- |
| npm run demo | Fictional jobs on first run | http://127.0.0.1:4173 |
| npm start | Personal, initially empty | http://127.0.0.1:4174 |

Drag cards between stages using the mouse or trackpad. On a touchscreen, drag the company row by its dotted grip. Press Escape to cancel a drag. Alternatively, open a ticket and edit Stage. Scroll horizontally for later stages. Group by priority or market. Dragging across priority rows updates priority. A cross-market move opens the editor for confirmation. Use List to see all active stages together.

Enter company and job title to save. Save additional comments, tailoring instructions and files by reopening the card. Instructions are inert in this release. Moving to Applied sets the application date if empty. Attach the final document in the editor, one file per save, up to 15 MB. Trash and Archived retain files and history.

On the first launch after upgrading from 0.2.0, the app saves a snapshot before archiving jobs in Resume Not Selected, No Response and Offer Accepted. Their earlier stages are recorded in the activity history.

## Local storage and recovery

The loopback server stores each workspace in its own folder under `~/Library/Application Support/JobTracker/` using the home directory on all platforms. The personal folder holds jobs.sqlite, with file contents included. Databases and snapshots are unencrypted. Use a trusted computer and keep an independent backup. Avoid exposing the service to the network.

The backup icon creates a snapshot next to the database. The personal workspace also takes a snapshot before the first edit of each UTC day. Snapshots accumulate until you remove them. To recover, stop the server, move the current database to a safe place, copy a chosen snapshot as jobs.sqlite in the same folder, then restart. Never commit these files.

## Development

Run `npm test` for storage checks and `npm run build` followed by `npm run e2e` for the Chrome workflow. For the cross-browser drag suite, install WebKit with `npx playwright install webkit`, then run `npm run test:drag`. Tests use temporary folders. The server uses Express and Node SQLite. The React client is built with TypeScript and Vite.

Public preview. A redistribution license has not yet been chosen.
