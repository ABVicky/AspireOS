# Orbit: Aspire's agency operations system

What it does and who can do what: [`../agency-system-spec.md`](../agency-system-spec.md).

## Try it on this computer

```bash
npm run demo
```

Open http://127.0.0.1:5173 and pick a sample person. Everything runs locally with made-up data, and restarting resets it. Needs Node 20+ and Java 21+.

## Check it

- `npm run test:rules` checks who can see and do what. It starts its own database, so the demo can stay on.
- `npm run test:screens` clicks through the whole app in Chrome, in under a minute: workflow, tasks, changing several tasks at once, reviews, dashboards, Home, brands and plans, settings, phone view and motion. It starts its own database, so the demo can be on or off and is never slowed down or changed. To run only some, name them: `npm run test:screens -- tasks home`.
- `npx vitest run tests/review.test.ts tests/status.test.ts` checks the sums behind the dashboards, and when a brand is On track, At risk, Behind or has Nothing planned (`judge` in `src/lib.ts`).
- `npm run build` checks the code and builds the site into `dist`.

## Change what the agency offers

Services, platforms, types of work, what needs approval (`CHECKED`), what counts as a post (`POSTS`), the results in a report (`RESULTS`), checklists, ready plans and the usual monthly amounts for each service (`USUAL`) are in `src/work.ts`. Management can also type any other service on a brand, up to 10 for each brand. Everything except the services, checklists, plans and usual amounts is also listed in `firestore.rules`; a test fails if they stop matching.

## Put it online

1. In the [Firebase console](https://console.firebase.google.com), create a project in the agency's name. The free Spark plan is enough.
2. **Authentication:** turn on Email/Password.
3. **Firestore:** create a database in production mode. Choose the location carefully (`asia-south1` is Mumbai), because it cannot be changed later.
4. **Project settings > Your apps:** add a web app. Copy `.env.example` to `.env.production.local` and fill in its values. These identify the project and are not secret. `firestore.rules` is what protects the data.
5. Publish:

   ```bash
   npx firebase login
   npm run build
   npx firebase deploy --only firestore,hosting --project YOUR_PROJECT_ID
   ```

6. Add the first management account by hand, because only management can add people:
   - In Firestore, create the collection `invites` with a document whose ID is that person's email in lower case.
   - Fields: `name` (string), `email` (same as the ID), `role` = `management`, `departmentId` = null, `managerIds` = empty list (array), `jobTitle` (string), `active` = true (boolean).
   - They open the site, choose "Create your account", confirm their email and sign in.
7. Create the `departments` collection with these document IDs: `hr`, `design`, `social`, `web`, `performance`, `seo`. Each needs `name` (string) and `order` (number).
8. Everyone else is added from the People page.

## Install it like an app

Orbit is one web app that can also be installed on phones and computers (a PWA). There is nothing to upload to an app store.
- **Android, Windows, Mac or Linux with Chrome or Edge:** press "Install Orbit" on the login screen, or Settings > Orbit app > Install.
- **iPhone and iPad:** open it in Safari, press Share, then "Add to Home Screen".
- **Mac with Safari:** File > Add to Dock.

It needs the live `https` address (or this computer). To try it with sample data, keep `npm run demo` running and start `npm run demo:app`, then open http://127.0.0.1:4173.
- **Offline:** `scripts/sw.js` keeps the app's own files on the device, so it opens without internet and says it is offline. Work data is never saved there. `vite.config.ts` fills in the file list and version at each build.
- **Updates:** publishing is enough. Opening Orbit loads the newest version, and pages already open show "A new version of Orbit is ready".

## Things to know

- **Backups:** the free plan has none. Export regularly, or move to the pay-as-you-go plan before the whole agency relies on this.
- **Several managers:** a person can report to up to five managers, from any department, and several managers can share a team. Each of them sees the person's work, can give them tasks and can put them on brands. Management chooses this under People > Edit person. It is saved as `managerIds`, and copied to tasks, updates and reward records so the rules can check it.
- **After publishing this version:** publish the app, the rules and the indexes together, then sign in once as management. Older records, with one manager each, are moved to the new form in the background. Until that is done, managers may not see all of their people's work.
- **Brand logos** are shrunk in the browser (`src/picture.ts`) and saved with the brand, because the free plan has no file storage. Page links are checked in `PAGES` in `src/work.ts`. Management and the brand's manager can change both.
- **Profile pictures** are cut to a chosen square in the browser and saved twice: a small copy in `users` for every list, and a large one in `photos/{id}`, read only when someone opens it. The rest of the original photo is never saved. Pictures from before this stay small until the person chooses one again.
- **Private tasks:** a task someone makes for themselves is seen only by them, on a brand too: not by their manager, not by management, and not in the brand's month or review. Giving it to someone else makes it a normal task. They are kept in `users/{id}/own`, which only that person can read. `dates/{id}` holds just the dates, so points can be counted; management sees "Private task". Work from a brand's month plan or meeting notes stays with the team, even when you pick yourself.
- **Older self-made tasks** become private the first time each person opens this version. Those already commented on, sent for review, or finished for a brand stay where they were.
- **Monthly deliverables** are the eight in `OUTPUTS`, plus any typed in for one brand. Typed ones are saved with `own:` in front of the name, and tasks use the same id as their type of work.
- **Posting** is done by hand on each platform. The app lists what is due and keeps the live link.
- **Report results** (followers, reach and so on) are typed in by hand.
- **Files** are links, for example to Google Drive. The people who need a file must also have access to it there.
- **Emails:** the app sends only account emails. Requests and new brands appear as pop-ups while the app is open.
- **Name and logo:** the app is Orbit: `BRAND` in `src/lib.ts`, the title in `index.html`, `public/manifest.webmanifest`, `public/orbit.svg` (white letters, so keep it on a dark background) and the `public/orbit-*.png` icons. Client reports and meeting notes carry the company instead: `COMPANY` in `src/lib.ts` and `public/aspire.png`. For account emails, set the public-facing name to Orbit in Firebase console > Project settings.

## Rewards
Off until someone from management opens Rewards and presses "Set up the pilot". Until then nobody else sees any of it.
- **Points** are worked out from the tasks and daily updates. Nobody approves, adds, changes or removes them, not even management, and the database refuses points written by hand.
- **Every Monday** Orbit works out the points, places and champions again, up to the Sunday before. A month is settled on the first Monday after it ends. Work finished later than that counts in the month it was finished.
- **Who does the counting:** the free plan has no server, so the app of the first person from management who opens Orbit on or after Monday does it, by itself. Until then everyone sees last week's numbers.
- **Pilot:** deductions are shown but not counted. After one month, management can choose the day they start, under How it works > Change the rules.
- **Daily update:** one press on Home each working day. Orbit records what the person says; it cannot know whether a task's stage is really right.
- **More time:** a new due date is agreed by the manager on the task, because it changes the work. While a request is open, the deadline is not held against anyone.
- The points, the score and the fairness rules are in `src/score.ts`, what each person may load is in `src/rewards.ts`, and who may change what is at the end of `firestore.rules`.

## Where things are

| File | Holds |
|---|---|
| `firestore.rules` | Every access rule |
| `src/data.ts` | Every change the app can make |
| `src/pages/` | The screens |
| `src/style.css` | Colours and layout |
| `scripts/seed.mjs`, `src/demo-people.json` | Sample data |

## Copyright

© 2026 [Vicky Prasad Mahato](https://abvicky.in). All rights reserved. Not to be used for commercial purposes without written consent. See [LICENSE](LICENSE).
