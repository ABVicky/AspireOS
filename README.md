# Aspire: agency operations system

What it does and who can do what: [`../agency-system-spec.md`](../agency-system-spec.md).

## Try it on this computer

```bash
npm run demo
```

Open http://127.0.0.1:5173 and pick a sample person. Everything runs locally with made-up data, and restarting resets it. Needs Node 20+ and Java 21+.

## Check it

- `npm run test:rules` checks who can see and do what. It starts its own database, so the demo can stay on.
- `npm run test:motion` checks live changes, dragging, Undo and the reduced-motion setting with two people at once. Start the demo first; it uses up the Bloom Cafe sample project, so restart the demo afterwards.
- `npm run test:tasks` checks task management with four people at once: giving tasks, My tasks, checklists, comments, board and calendar. Start the demo first, and restart it afterwards.
- `npm run test:phone` checks the phone view: the bottom menu, the task board, filters and pop-ups. Start the demo first.
- `npm run test:settings` checks the navbar, search, profile picture and logging out. Start the demo first.
- `npm run test:work` checks types of work, platforms, brand logos and page links, ready plans and the monthly plan. Start the demo first, and restart it afterwards.
- `npm run test:dashboard` checks the personal, team and agency dashboards by day, week and month. Start the demo first, and restart it afterwards. `npx vitest run tests/review.test.ts` checks the sums behind it.
- `npm run test:home` checks Home for management, managers and employees. Start the demo first.
- `npm run test:reviews` checks sending work for review, meeting notes, today's posts and the monthly report. Start the demo first, and restart it afterwards.
- `npm run test:screens` runs all the screen tests above side by side, in about a minute. It starts its own database, so the demo can be on or off and is never slowed down or changed.
- `npm run test:workflow` clicks through the whole workflow in Chrome. Start the demo first.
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
   - Fields: `name` (string), `email` (same as the ID), `role` = `management`, `departmentId` = null, `managerId` = null, `jobTitle` (string), `active` = true (boolean).
   - They open the site, choose "Create your account", confirm their email and sign in.
7. Create the `departments` collection with these document IDs: `hr`, `design`, `social`, `web`, `performance`, `seo`. Each needs `name` (string) and `order` (number).
8. Everyone else is added from the People page.

## Things to know

- **Backups:** the free plan has none. Export regularly, or move to the pay-as-you-go plan before the whole agency relies on this.
- **Brand logos** are shrunk in the browser (`src/picture.ts`) and saved with the brand, because the free plan has no file storage. Page links are checked in `PAGES` in `src/work.ts`. Management and the brand's manager can change both.
- **Monthly deliverables** are the eight in `OUTPUTS`, plus any typed in for one brand. Typed ones are saved with `own:` in front of the name, and tasks use the same id as their type of work.
- **Posting** is done by hand on each platform. The app lists what is due and keeps the live link.
- **Report results** (followers, reach and so on) are typed in by hand.
- **Files** are links, for example to Google Drive. The people who need a file must also have access to it there.
- **Emails:** the app sends only account emails. Requests and new brands appear as pop-ups while the app is open.
- **Name and logo:** change `BRAND` in `src/lib.ts`, the title in `index.html`, and the images `public/logo.png` and `public/icon.png`. The logo's lettering is white, so keep it on a dark background.

## Where things are

| File | Holds |
|---|---|
| `firestore.rules` | Every access rule |
| `src/data.ts` | Every change the app can make |
| `src/pages/` | The screens |
| `src/style.css` | Colours and layout |
| `scripts/seed.mjs`, `src/demo-people.json` | Sample data |
