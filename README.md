<h1 align="center">
  <img src="public/favicon.svg" width="38" height="38" alt="" align="absmiddle">
  JEETrack
</h1>

<p align="center">
  Track your JEE prep across Physics, Chemistry and Maths.<br>
  <strong>Classes 11 &amp; 12 &nbsp;·&nbsp; 95 chapters &nbsp;·&nbsp; 686 topics</strong>
</p>

<!-- Add the public tracker link here when the domain is ready. -->

<p align="center">
  <a href="#walkthrough">Walkthrough</a> &nbsp;·&nbsp;
  <a href="#syllabus">Syllabus</a> &nbsp;·&nbsp;
  <a href="#saving-progress">Saving progress</a> &nbsp;·&nbsp;
  <a href="#run-locally">Run locally</a> &nbsp;·&nbsp;
  <a href="#deploy">Deploy</a>
</p>

![JEETrack dashboard showing 34.5% overall progress, 33 completed chapters and progress for each subject](docs/screenshots/dashboard.jpg)

I built JEETrack for my own JEE prep and decided to share it. Check off individual topics as you study, bookmark chapters for revision and pick up where you left off.

## Walkthrough

*The screenshots use sample progress from a guest session.*

### Pick up where you left off

Choose a subject and filter by **In progress**. Open a chapter to see its topics. In the example below, three of the six topics in **Friction** are done. The next one is *Blocks on rough inclines*.

![Friction expanded with three of six topics checked, the In progress filter selected and the bookmark highlighted](docs/screenshots/topics.jpg)

**Every topic counts equally.** The dashboard shows 34.5% because 237 of 686 topics are checked. That includes the three you’ve finished in **Friction**.

### Find what you’ve finished

Finish the last three topics or tick the chapter itself. **Friction** appears in **Completed**, bringing the count from 33 to 34. Untick one topic and the chapter moves back to **Uncompleted** with the other five ticks intact.

![Completed chapters view showing 34 finished chapters and two search results for friction](docs/screenshots/completed.jpg)

### Plan your next session

| What you want to do | Where to go |
| --- | --- |
| Find the chapters closest to completion | Filter by **In progress** and sort by **Most progress**. |
| Start something new | Choose **Class 11** or **Class 12**, then filter by **Not started**. |
| Focus on unfinished work | Collapse **Completed** or choose **Uncompleted first** in the sort menu. |
| Build a revision list | Bookmark chapters and select the bookmark icon beside the filters. |
| Follow your own study plan | Use **Add chapter** to choose a subject and class. Enter one topic per line, or add topics later under **Manage chapter**. |

## Syllabus

These are the default counts before you add your own chapters. Select a subject to browse its chapter and topic list.

| Subject | Class 11 chapters | Class 12 chapters | Total chapters | Topics |
| :--- | ---: | ---: | ---: | ---: |
| [Physics](app/physics.ts) | 19 | 12 | 31 | 219 |
| [Chemistry](app/chemistry.ts) | 16 | 14 | 30 | 227 |
| [Maths](app/maths.ts) | 20 | 14 | 34 | 240 |
| **Total** | **55** | **40** | **95** | **686** |

Chemistry is also grouped into **Physical**, **Organic** and **Inorganic**. If your classes cover a chapter in a different year, open **Manage chapter** to move it. Custom chapters and topics update your personal totals.

## Saving progress

- **Guest** — Try the tracker without signing up. Your ticks survive a refresh in the same tab. Create an account before closing it to keep your checklist.
- **Account** — Select **Sign in → Create account** and choose a user ID and password. Your progress saves automatically and follows you across devices when you sign in to the same site.

> [!IMPORTANT]
> No email is required. Keep your password safe because there’s no password reset.

<details>
<summary><strong>How account data is stored</strong></summary>

The [browser](app/vault.ts) uses PBKDF2 and HKDF to derive separate keys for authentication and encryption. It encrypts the checklist with AES-256-GCM before sending it to the [Worker](app/api/vault/route.ts). The [D1 database](db/schema.ts) stores the user ID, a salt, an authentication verifier and the encrypted checklist. The password stays in the browser.

Each save includes a revision number. If two tabs edit the same account, the server rejects an outdated save so it cannot silently overwrite newer progress.

</details>

## Run locally

JEETrack uses **React**, **TypeScript** and **Vinext** with a **Cloudflare Worker** and **D1**. Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run build
```

The build generates the Worker configuration. Run this command **once per new local database** to create the tables for sign-in and saving.

```sh
npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_lumpy_hairball.sql
```

Start the development server and open the local URL printed in your terminal.

```sh
npm run dev
```

## Deploy

<details>
<summary><strong>Host your own copy with Cloudflare Workers and D1</strong></summary>

1. Create a D1 database in your Cloudflare account. Run the three statements in the [initial schema](drizzle/0000_lumpy_hairball.sql) once against that empty database.
2. Open [vite.config.ts](vite.config.ts). Set the Worker name, database name and database ID to your own values. Keep the database binding named `DB`.
3. Connect the GitHub repository to Cloudflare Workers and use the settings below.

| Setting | Value |
| --- | --- |
| Project name | The Worker name from `vite.config.ts` |
| Root directory | The folder containing `package.json` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Build variable | `NODE_VERSION=24` |

4. Deploy, create a test account, tick a topic and sign out. Sign back in to confirm the topic is still checked.

A fresh database starts empty. Account sign-in and syncing require the Worker API and D1, so GitHub Pages alone can’t run the complete app.

</details>

<p align="center"><a href="#jeetrack">Back to top</a></p>
