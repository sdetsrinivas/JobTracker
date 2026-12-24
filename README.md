# JobTracker

Track applications on a private board that runs on your computer. Add jobs, move cards between stages and keep the résumé you submitted with each application. Manual tracking works without an account or API key.

## 1. Install JobTracker

Install [Git](https://git-scm.com/downloads) and [Node.js 26](https://nodejs.org/en/download) with npm. Open Terminal and run these commands one at a time.

```sh
git clone https://github.com/sdetsrinivas/JobTracker.git
cd JobTracker
npm ci
```

Run the remaining commands from the `JobTracker` folder.

## 2. Start a workspace

Choose one row. Run the command and open the address in your browser, or double-click the macOS launcher in Finder.

| Workspace | Terminal | macOS launcher | Open |
| --- | --- | --- | --- |
| Demo with fictional jobs | `npm run demo` | `Launch Demo.command` | [Demo](http://127.0.0.1:4173) |
| Personal, initially empty | `npm start` | `Launch JobTracker.command` | [Personal](http://127.0.0.1:4174) |

Keep Terminal open while using the app. Press **Control-C** there to stop it. To return later, start the same workspace again. Each workspace has its own database.

In **Personal**, click **Add job**, enter the company and job title, then click **Save job**. Drag the card to change stages. Open it to add comments, contacts or attachments. You can skip both optional integrations below.

## 3. Find jobs with Treg (optional)

1. [Create a Treg account or sign in](https://treg.to/app). Choose your team, check its prepaid balance and create a team API key in the dashboard. Copy the key privately. See the [Treg API guide](https://treg.to/docs).
2. Stop the personal server if it is running. On macOS or Linux, run the following command to create your local settings file without overwriting an existing one.

   ```sh
   cp -n .env.example .env
   ```

3. Open `.env` in a text editor. Replace the placeholder below with your key and save. Leave `.env.example` unchanged. Git ignores `.env`.

   ```dotenv
   TREG_TOKEN=replace_with_your_team_key
   JOBTRACKER_TREG_BUDGET_USD=1
   ```

4. Run `npm start` and open [Personal](http://127.0.0.1:4174). Check **Treg balance**. If the app asks for a token, check the filename and restart after editing.
5. Click **Fetch from Treg**, enter a role and location, and check the price before searching. Select the listings you want and import them into **New**. JobTracker skips duplicates.

The US$1 setting is a cumulative local spending limit across restarts. Your Treg balance is separate. Use **Recent charges** to check costs. Demo simulates Treg searches and ignores your key.

## 4. Tailor a résumé with Codex (optional)

1. Run `npx codex login` in the project folder. Choose **Sign in with ChatGPT** and finish in your browser. Check with `npx codex login status`. JobTracker uses your [ChatGPT access to Codex](https://developers.openai.com/codex/auth/), including in Demo.
2. Open **Résumés** and upload a DOCX master for Canada or the US. Tailoring edits a copy and preserves Word styles. Longer text may shift page breaks. PDFs are for reference or final attachments.
3. Open a job in **New**. Set the market and paste the job description. Select a matching master, change **Note type** to **Tailoring instructions** and describe what to highlight or remove. Choose a model and effort or keep the defaults.
4. Save the ticket and move it to **Can Do**. Saving fresh instructions directly in **Can Do** starts immediately. Ordinary comments never start tailoring. Keep the app running until the draft is ready.
5. Open **Review** and download the Word draft. Check the facts and formatting. For another version, save fresh instructions and move it back to **Can Do**.
6. Apply manually. Attach the final PDF, set the stage to **Applied** and save.

Tailoring sends the job details, résumé text, instructions and relevant previous draft to OpenAI. If you opt into contact research, Treg receives employer and role details. Extra email searches require separate approval. You send outreach yourself.

## Review local ATS feedback

Every new Word draft gets an expandable ATS comment in **Activity**. The latest report also appears below the note box. **Readiness** checks extracted text, **Job match** compares it to the posting and **Codex coverage** shows the separate assessment made during tailoring. Layout is unchecked. Negated experience can count as a keyword match and specialist terms may be missed.

1. Open **View ATS findings** to check evidence and suggestions. Use **Compare versions** to see the master and scored files for the same posting, engine and policy.
2. Choose **Write instructions from findings** and type your own changes. JobTracker never sends the report automatically. Save in **Review** and move to **Can Do** for another draft.
3. To check your final PDF, attach it, save and reopen the ticket. Click **Check final PDF** beside the saved attachment. This keeps the current stage and uses no Codex or Treg calls.

Scoring uses the local [ATS Engine core](https://github.com/VeriWorkly/ats-engine/tree/af7bdf9c624286293383f663672e290cc19061c2) with its [MIT license and notices](https://github.com/VeriWorkly/ats-engine/blob/af7bdf9c624286293383f663672e290cc19061c2/NOTICE). Only the first 20,000 characters of the posting are analyzed. Earlier drafts stay downloadable if scoring fails. Run `npm ci` after updating an existing installation and restart the server.

## Where your work is saved

**Save job** writes changes to the local database. Save before closing the editor. The backup button is optional and cannot capture unsaved text.

On macOS, press **Shift-Command-G** in Finder and paste `~/Library/Application Support/JobTracker/personal/`. For Demo, replace `personal` with `demo`.

| File | Contents |
| --- | --- |
| `jobs.sqlite` | Jobs, history, uploaded masters, generated Word drafts and attachments |
| `daily-YYYY-MM-DD.sqlite` | Personal workspace snapshot taken **before** the first edit of that UTC day |
| `backup-*.sqlite` | Snapshot of saved data when you click **Create local backup** in the top right |

For a copy that includes today's changes, save your work and click **Create local backup**. Snapshots stay alongside the database until removed. These files are unencrypted. Keep a copy on a separate, protected drive. Keep your private `.env` separate from the database and out of Git.

To restore, stop the server, move the current `jobs.sqlite` to a safe location, then **copy** the chosen snapshot into the workspace folder as `jobs.sqlite`. Restart and check your records.
