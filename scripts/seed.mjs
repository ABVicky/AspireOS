// Fills the LOCAL emulator with made-up people and brands.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
// The screen tests each use a private copy, named in SEED_PROJECT. Sign-ins are shared, so only the main one resets them.
const DB = Number(process.env.DB_PORT ?? 8080), AUTH = Number(process.env.AUTH_PORT ?? 9099); const MAIN = 'demo-aspire'; export const PROJECT = process.env.SEED_PROJECT ?? MAIN;
const root = new URL('..', import.meta.url);
const { people, password } = JSON.parse(readFileSync(new URL('src/demo-people.json', root)));
export const DEPARTMENTS = [['hr', 'HR'], ['design', 'Design'], ['social', 'Social Media'], ['web', 'Website Development'], ['performance', 'Performance Marketing'], ['seo', 'SEO']];
/** Made-up logos and page links. The other brands have none, so both cases can be seen. */
const LOGOS = JSON.parse(readFileSync(new URL('scripts/sample-logos.json', root)));
const HOMES = { Instagram: 'https://www.instagram.com/', Facebook: 'https://www.facebook.com/', YouTube: 'https://www.youtube.com/', LinkedIn: 'https://www.linkedin.com/', Google: 'https://www.google.com/maps' };
export const pagesOf = (id, platforms) => LOGOS[id] ? { logo: LOGOS[id], links: { ...Object.fromEntries(platforms.filter((x) => HOMES[x]).map((x) => [x, HOMES[x]])), Website: `https://example.com/${id}` } } : { logo: '', links: {} };
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const at = (daysAgo, h = 0) => Timestamp.fromMillis(Date.now() - daysAgo * 864e5 - h * 36e5);
/** A time in working hours, that many days ago. Never later than now. */
const finished = (daysAgo, i = 0) => { const d = new Date(); d.setDate(d.getDate() - Math.max(0, daysAgo)); d.setHours(10 + (i * 3) % 9, (i * 17) % 60, 0, 0); return Timestamp.fromMillis(Math.min(+d, Date.now())); };
const P = Object.fromEntries(people.map(([id, name, role, departmentId, managerId, jobTitle]) => [id, { name, role, departmentId, managerId, jobTitle, email: `${id}@example.com` }]));

/** The day a finished post went out. `out: false` means nobody has marked it yet. */
const POSTS = ['reel', 'post', 'carousel', 'story', 'video', 'blog'], postedOn = (status, d, m) => status === 'done' && POSTS.includes(m.k) && m.out !== false ? day(d) : '';
export async function seedPeople(db) {
  for (const [i, [id, name]] of DEPARTMENTS.entries()) await setDoc(doc(db, 'departments', id), { name, order: i });
  for (const [id, p] of Object.entries(P)) await setDoc(doc(db, 'users', id), { ...p, active: true, createdAt: at(200) });
}

const projects = [
  { id: 'bloom', name: 'Bloom Cafe', by: 'meera', stage: 'active', due: 12, ago: 16, services: ['Social media handling'], platforms: ['Instagram', 'Facebook', 'YouTube'], monthly: { stories: 12, reels: 8, posts: 12, designs: 4 }, makers: { stories: 'harsh', reels: 'zoya', posts: 'isha', designs: 'ananya' },
    brief: 'Launch campaign for a new cafe in Indiranagar. They want a warm, friendly look, a teaser week, and daily posts and reels for the opening fortnight.',
    people: { sameer: 'owner', harsh: 'employee', zoya: 'employee', isha: 'employee', ananya: 'helper' },
    tasks: [['Plan the teaser week', 'harsh', 'done', -6, { k: 'calendar' }], ['Write captions for launch posts', 'zoya', 'doing', 1, { k: 'captions', on: 'Instagram', p: 'high', details: 'Eight captions for the opening week. Friendly and short, with one question in each so people reply.', steps: [['Read the brand notes', 1], ['Write eight captions', 1], ['Add hashtags'], ['Send to Sameer for a check']], talk: [['sameer', 'Please keep every caption under 120 characters.', 1.2], ['zoya', 'Done for the first five. The rest will be ready tomorrow.', 0.2]] }], ['Design the opening-day carousel', 'ananya', 'doing', -1, { k: 'carousel', on: 'Instagram', p: 'urgent', steps: [['Pick the photos', 1], ['Design six slides'], ['Export for Instagram']] }], ['Schedule the first fortnight', 'harsh', 'todo', 6, { k: 'post', on: 'Facebook' }], ['Shoot the behind-the-counter reel', 'zoya', 'todo', 4, { k: 'reel', on: 'Instagram', steps: [['Agree a time with the cafe'], ['Shoot'], ['Share the clips']] }],
      // Work at every stage of the board, and posts going out today.
      ['Opening offer story', 'harsh', 'review', 1, { k: 'story', on: 'Instagram', sent: 0.1, talk: [['harsh', 'Three frames, with the offer on the last one.\nhttps://drive.google.com/sample-story', 0.1, 'review']] }],
      ['Menu highlights post', 'isha', 'changes', 2, { k: 'post', on: 'Instagram', talk: [['isha', 'Ready for review.', 0.9, 'review'], ['sameer', 'Lovely photos. Please use the new logo, and make the text easier to read.', 0.4, 'changes']] }],
      ['Good morning story', 'harsh', 'done', 0, { k: 'story', on: 'Instagram', out: false }], ['Barista spotlight reel', 'isha', 'done', 0, { k: 'reel', on: 'Instagram', live: 'https://www.instagram.com/reel/sample' }], ['Teaser countdown post', 'isha', 'done', -2, { k: 'post', on: 'Facebook', out: false }]],
    updates: [['harsh', 'Teaser plan is approved by the client. Five posts, one a day.', 5], ['ananya', 'First three carousel slides are ready for feedback.', 0.3]] },
  { id: 'northwind', name: 'Northwind Logistics', by: 'meera', stage: 'active', due: -3, ago: 48, services: ['Website development and management', 'Performance marketing', 'SEO'], platforms: ['Google', 'LinkedIn', 'Website'], monthly: { designs: 4, campaigns: 2, seo: 6, website: 4 }, makers: { designs: 'leena', campaigns: 'sara', seo: 'kabir', website: 'dev' },
    brief: 'Bring in shipment enquiries from small manufacturers. Needs a fast landing page with a short form, and ads on Google and LinkedIn that lead to it.',
    people: { nikhil: 'owner', dev: 'employee', sara: 'employee', leena: 'helper', kabir: 'helper' },
    tasks: [['Design the landing page', 'leena', 'done', -14, { k: 'landing', on: 'Website' }], ['Build the landing page', 'dev', 'done', -8, { k: 'landing', on: 'Website' }], ['Connect the enquiry form', 'sara', 'doing', -4, { k: 'leads', on: 'Website', p: 'urgent' }], ['Improve the service pages for search', 'kabir', 'todo', -2, { k: 'onpage', on: 'Google' }], ['Test the form on phones', 'dev', 'todo', 1, { k: 'landing', on: 'Website', p: 'high' }]],
    updates: [['dev', 'The landing page is built and on the test site.', 7], ['sara', 'The form works, but enquiry emails are going to spam. Looking into it.', 1]] },
  { id: 'verve', name: 'Verve Fitness', by: 'meera', stage: 'active', due: 25, ago: 9, services: ['Performance marketing', 'Influencer marketing'], platforms: ['Instagram', 'Facebook'], monthly: { stories: 6, designs: 6, campaigns: 3, 'own:Influencer videos': 2 }, makers: { stories: 'neha', designs: 'rohan', campaigns: 'karan' },
    brief: 'Bring in trial sign-ups for three gym locations before the new year rush. The offer is a free trial week. Show which location each lead came from.',
    people: { priya: 'owner', karan: 'employee', neha: 'employee', rohan: 'employee' },
    tasks: [['Set up tracking for each location', 'neha', 'done', -2, { k: 'technical' }], ['Build the first three ad sets', 'karan', 'doing', 2, { k: 'campaign', on: 'Facebook' }], ['Prepare the weekly lead report', 'neha', 'todo', 5, { k: 'report' }], ['Trial week story', 'neha', 'doing', 0, { k: 'story', on: 'Instagram' }], ['New year offer ad', 'rohan', 'review', 3, { k: 'creative', on: 'Facebook', sent: 0.2, talk: [['rohan', 'Two versions, square and vertical.\nhttps://drive.google.com/sample-ad', 0.2, 'review']] }]],
    updates: [['neha', 'Tracking is live for all three locations.', 2]] },
  { id: 'greenleaf', name: 'Greenleaf Foods', by: 'meera', stage: 'active', due: 60, ago: 20, services: ['SEO'], platforms: ['Google', 'Website'], monthly: { posts: 4, seo: 8 }, makers: { posts: 'tara', seo: 'tara' },
    brief: 'Bring more people from Google to the recipe pages, and fix the problems found in last month\'s website check.',
    people: { kabir: 'owner', tara: 'employee' },
    tasks: [['Fix duplicate page titles', 'kabir', 'doing', 5, { k: 'onpage', on: 'Google' }], ['Write the healthy breakfast article', 'tara', 'todo', 9, { k: 'blog', on: 'Website', p: 'low' }]], updates: [] },
  { id: 'aster', name: 'Aster Dental', by: 'meera', stage: 'completed', due: -10, ago: 70, services: ['Content creation'], platforms: ['Instagram'], monthly: { posts: 8, stories: 4 }, makers: null,
    brief: 'A new look for the Instagram page: post templates, story covers and a first set of posts for two clinics.',
    people: { divya: 'owner', ananya: 'employee', vivek: 'employee' },
    tasks: [['Design the post templates', 'ananya', 'done', -40, { k: 'design', on: 'Instagram' }], ['Make the clinic tour reel', 'vivek', 'done', -20, { k: 'reel', on: 'Instagram' }], ['Design the story covers', 'ananya', 'done', -13, { k: 'story', on: 'Instagram' }]], updates: [['ananya', 'Story covers are live on the page.', 13]] },
  { id: 'lumen', name: 'Lumen Lighting', by: 'meera', stage: 'active', due: 30, ago: 2, services: ['Content creation', 'Brand shoots'], platforms: ['YouTube', 'Instagram'], monthly: { reels: 8, designs: 4, shoots: 1 }, makers: null,
    brief: 'Eight short product videos for the new smart lamp range, for YouTube and as Instagram reels.', people: { divya: 'owner' }, tasks: [], updates: [] },
  { id: 'saffron', name: 'Saffron Stays', by: 'meera', stage: 'active', due: 55, ago: 0.2, services: ['Social media handling', 'Performance marketing'], platforms: ['Instagram', 'Facebook', 'Google'], monthly: { stories: 8, reels: 4, posts: 8, campaigns: 2 }, makers: null,
    brief: 'More direct bookings for four homestays in Coorg before the summer season, with guest reels, search traffic and a small ad campaign.', people: { sameer: 'owner', harsh: 'employee' }, tasks: [], updates: [] },
  { id: 'pixel', name: 'Pixel Prep Academy', by: 'meera', stage: 'active', due: 40, ago: 3, services: ['Performance marketing'], platforms: ['Facebook', 'YouTube'], monthly: { campaigns: 3, designs: 6 }, makers: { campaigns: 'karan', designs: 'rohan' },
    brief: 'Admissions campaign for the next batch, focused on parents of students in classes 9 to 12.', people: { priya: 'owner', karan: 'employee', rohan: 'employee' }, tasks: [], updates: [] },
];
// Work already finished this month, spread over the days so far. A few are missed, as in real life.
const THEMES = ['Behind the scenes', 'Meet the team', 'Customer favourite', 'Weekend offer', 'How it is made', 'Question of the week', 'Before and after', 'New arrival', 'Customer review', 'Quick tip', 'Festive greeting', 'What is on this week'];
const MAKE = { stories: ['story', 'Instagram', 'story'], reels: ['reel', 'Instagram', 'reel'], posts: ['post', 'Instagram', 'post'], designs: ['creative', 'Facebook', 'design'], campaigns: ['campaign', 'Facebook', 'campaign'], seo: ['blog', 'Website', 'article'], website: ['webcare', 'Website', 'page update'] };
const WORDS = { calendar: 'content plan', creative: 'ad design', leads: 'lead form', onpage: 'page fixes', blog: 'article', landing: 'landing page' };
const today = new Date(), days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
for (const x of projects) for (const [o, who] of Object.entries(x.makers ?? {})) for (let i = 0; i < x.monthly[o]; i++) {
  const on = Math.floor((i + 0.5) * days / x.monthly[o]) + 1; if (on >= today.getDate() || i % 5 === 3) continue;
  const [k, p, word] = MAKE[o]; x.tasks.push([`${THEMES[(i + o.length) % THEMES.length]} ${word}`, who, 'done', on - today.getDate(), { k, on: x.platforms.includes(p) ? p : x.platforms[0], late: i % 4 === 2 && on + 2 < today.getDate() ? 1 : 0 }]);
}
// Two older brands that finished at the end of last month, so every dashboard has some history.
const start = (n) => new Date(today.getFullYear(), today.getMonth() - n, 1, 12), since = (d) => Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12) - d) / 864e5), ended = today.getDate();
const CREW = { sameer: 'calendar', harsh: 'story', zoya: 'reel', isha: 'post', divya: 'design', ananya: 'creative', vivek: 'video', leena: 'design', priya: 'report', karan: 'campaign', neha: 'leads', rohan: 'creative', kabir: 'onpage', tara: 'blog', nikhil: 'report', dev: 'landing', sara: 'landing' };
const OLD = [['harbour', 'Harbour Books', 'sameer', 'Social posts, reels, ads and search work for a chain of six bookshops, up to the autumn book fair.'], ['orchid', 'Orchid Homes', 'priya', 'Enquiries for two new housing projects, with ads, landing pages and videos of the show flats.']].map(([id, name, owner, brief]) => ({ id, name, by: 'meera', stage: 'completed', due: -ended, ago: since(start(5)) + 3, services: ['Social media handling', 'Performance marketing', 'SEO'], platforms: ['Instagram', 'Facebook', 'Google', 'Website'], monthly: {}, makers: null, brief, owner, people: Object.fromEntries([[owner, 'owner'], ...Object.keys(CREW).filter((i) => P[i] && i !== owner).map((i) => [i, P[i].managerId === owner ? 'employee' : 'helper'])]), tasks: [], updates: [] }));
Object.entries(CREW).filter(([i]) => P[i]).forEach(([who, k], w) => { for (let m = 5; m >= 1; m--) { const n = 5 + (w * 3 + m * 5) % 6; for (let i = 0; i < n; i++) {
  const d = start(m); d.setDate(2 + Math.floor(i * 24 / n) + (w % 3)); const x = OLD[(i + m + w) % 5 < 3 ? w % 2 : 1 - w % 2]; x.tasks.push([`${THEMES[(i * 5 + m + w) % THEMES.length]}, ${WORDS[k] ?? k}`, who, 'done', -since(d), { k, on: ['story', 'reel', 'post'].includes(k) ? 'Instagram' : '', late: (i * 7 + w + m) % 6 === 0 ? 1 + i % 3 : 0 }]); } } });
projects.push(...OLD);
const requests = [
  ['bloom', 'zoya', 'vivek', 'helper', 'Could you help cut the behind-the-counter reel? About half a day of work.', 'pending', 0.1],
  ['verve', 'karan', 'leena', 'helper', 'I need two landing page designs for the trial week offer.', 'pending', 0.2],
  ['verve', 'karan', 'zoya', 'helper', 'Can you record a short voiceover for the gym ad?', 'declined', 1, 'Busy with the Bloom launch until next week.'],
];
export async function seed() {
  const env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { host: '127.0.0.1', port: DB, ...(PROJECT === MAIN ? {} : { rules: readFileSync(new URL('firestore.rules', root), 'utf8') }) } });
  await env.clearFirestore();
  const logins = PROJECT === MAIN || PROJECT === 'demo-tests'; // The test copies share the logins of demo-tests.
  if (logins) await fetch(`http://127.0.0.1:${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  if (logins) for (const [id, p] of Object.entries(P)) {
    const r = await fetch(`http://127.0.0.1:${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, { method: 'POST',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: id, email: p.email, password, displayName: p.name, emailVerified: true }) });
    if (!r.ok) throw new Error(`Could not create sample login ${id}: ${await r.text()}`);
  }
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await seedPeople(db);
    const log = (pid, pname, who, text, when) => setDoc(doc(db, 'projects', pid, 'activity', `${when}-${who}-${text.length}`), { projectId: pid, projectName: pname, actorId: who, actorName: P[who].name, actorManagerId: P[who].managerId, text, createdAt: at(when) });
    for (const x of projects) {
      const ids = Object.keys(x.people);
      await setDoc(doc(db, 'projects', x.id), {
        name: x.name, brief: x.brief, briefLink: '', services: x.services, platforms: x.platforms, ...pagesOf(x.id, x.platforms), monthly: x.monthly, stage: x.stage,
        addedBy: x.by, addedByName: P[x.by].name,
        ownerIds: ids.filter((i) => x.people[i] === 'owner'), memberIds: ids,
        members: Object.fromEntries(ids.map((i) => [i, { name: P[i].name, departmentId: P[i].departmentId, kind: x.people[i], joinedAt: at(x.ago - 1) }])),
        tasks: Object.fromEntries(x.tasks.map(([, a, s, d, m = {}], i) => [`t${i}`, { s, d: day(d), a, k: m.k ?? '', p: postedOn(s, d, m) }])), lastTaskId: null,
        createdAt: at(x.ago), updatedAt: at(0.1), completedAt: x.stage === 'completed' ? at(-x.due) : null });
      await setDoc(doc(db, 'projects', x.id, 'private', 'client'), { contactName: 'Sample contact', phone: '00000 00000', email: `hello@${x.id}.example` });
      const owner = ids.find((i) => x.people[i] === 'owner');
      await log(x.id, x.name, x.by, `added the brand and made ${P[owner].name} its manager`, x.ago);
      for (const i of ids) {
        // Management gives the manager, the manager adds their own people, and others are asked.
        const from = i === owner ? 'meera' : owner, given = i === owner || P[i].managerId === owner;
        await setDoc(doc(db, 'projects', x.id, 'requests', i), { projectId: x.id, projectName: x.name, fromId: from, fromName: P[from].name, fromManagerId: P[from].managerId, toId: i, toName: P[i].name, toManagerId: P[i].managerId, toDepartmentId: P[i].departmentId, kind: x.people[i] === 'owner' ? 'own' : x.people[i], message: '', status: given ? 'assigned' : 'accepted', declineReason: '', seen: x.id !== 'lumen', createdAt: at(x.ago - 0.6), respondedAt: at(x.ago - 1) });
        if (i !== owner) await log(x.id, x.name, given ? owner : i, given ? `put ${P[i].name} on the team` : 'joined the brand', Math.max(0, x.ago - 1));
      }
      await Promise.all(x.tasks.map(async ([title, a, status, d, more = {}], i) => {
        const talk = more.talk ?? [];
        await setDoc(doc(db, 'projects', x.id, 'tasks', `t${i}`), { sentAt: more.sent ? at(more.sent) : null, postedOn: postedOn(status, d, more), liveLink: more.live ?? '', kind: more.k ?? '', platform: more.on ?? '', priority: more.p ?? 'normal', comments: talk.length, steps: (more.steps ?? []).map(([t, d], n) => ({ id: `s${n}`, t, d: !!d })), projectId: x.id, projectName: x.name, title, details: more.details ?? '', assigneeId: a, assigneeName: P[a].name, assigneeManagerId: P[a].managerId, createdBy: owner, createdByName: P[owner].name, status, dueDate: day(d), createdAt: at(x.ago - 1.5, i), completedAt: status === 'done' ? finished(-d - (more.late ?? 0), i) : null });
        for (const [n, [who, text, when, about]] of talk.entries()) await setDoc(doc(db, 'projects', x.id, 'tasks', `t${i}`, 'comments', `c${n}`), { authorId: who, authorName: P[who].name, text, createdAt: at(when), ...(about ? { about } : {}) });
      }));
      for (const [i, [who, text, when]] of x.updates.entries()) {
        await setDoc(doc(db, 'projects', x.id, 'updates', `u${i}`), { projectId: x.id, projectName: x.name, authorId: who, authorName: P[who].name, authorManagerId: P[who].managerId, text, link: '', createdAt: at(when) });
        await log(x.id, x.name, who, 'posted an update', when);
      }
      if (x.stage === 'completed') await log(x.id, x.name, owner, 'marked the brand complete', -x.due);
    }
    const own = [['zoya', 'zoya', 'Plan next month\'s reel ideas', 'todo', 8, 'normal', 'calendar'], ['zoya', 'sameer', 'Fill in the weekly work report', 'todo', 0, 'high', 'report'], ['harsh', 'harsh', 'Tidy the shared photo folder', 'todo', 3, 'low'],
      ['sameer', 'meera', 'Share the January team plan', 'doing', 2, 'high'], ['sara', 'arjun', 'Renew the test phone data plan', 'todo', 1, 'normal'], ['meera', 'meera', 'Review department targets', 'todo', 4, 'normal'], ['zoya', 'zoya', 'Update my work samples', 'done', -2, 'normal']];
    for (const [i, [to, by, title, status, d, priority, kind = '']] of own.entries()) {
      await setDoc(doc(db, 'tasks', `own${i}`), { projectId: null, projectName: '', title, details: '', assigneeId: to, assigneeName: P[to].name, assigneeManagerId: P[to].managerId, createdBy: by, createdByName: P[by].name, status, dueDate: day(d), createdAt: at(1, i), completedAt: status === 'done' ? at(2) : null, sentAt: null, postedOn: '', liveLink: '', priority, steps: [], comments: 0, kind, platform: '' });
      await setDoc(doc(db, 'activity', `own${i}`), { projectId: null, projectName: '', actorId: by, actorName: P[by].name, actorManagerId: P[by].managerId, text: to === by ? `added a task: ${title}` : `gave ${P[to].name} a task: ${title}`, createdAt: at(1, i) });
    }
    // Managers and management finish work of their own too.
    const desk = { sameer: ['Review the week with the team', 'Approve the content plan', 'Call the client'], priya: ['Check the ad budgets', 'Review the lead quality', 'Call the client'], nikhil: ['Check the website speed', 'Review the week with the team'], divya: ['Review the new designs', 'Plan the shoot'], meera: ['Review department targets', 'Meet a new brand', 'Monthly review with managers'] }, desks = [];
    for (const [who, titles] of Object.entries(desk)) for (let m = who === 'meera' ? 4 : 0; m >= 0; m--) for (let i = 0; i < 6; i++) { const d = start(m); d.setDate(3 + i * 4 + m % 2); const ago = since(d); if (ago > 0) desks.push([who, titles[i % titles.length], ago, i === 2 && ago > 1 ? 1 : 0, `desk-${who}-${m}-${i}`]); }
    await Promise.all(desks.map(([who, title, ago, late, id], i) => setDoc(doc(db, 'tasks', id), { projectId: null, projectName: '', title, details: '', assigneeId: who, assigneeName: P[who].name, assigneeManagerId: P[who].managerId, createdBy: who, createdByName: P[who].name, status: 'done', dueDate: day(-ago), createdAt: at(ago + 5), completedAt: finished(ago - late, i), sentAt: null, postedOn: '', liveLink: '', priority: 'normal', steps: [], comments: 0, kind: title.includes('week') || title.includes('onthly') ? 'report' : '', platform: '' })));
    // Meeting notes and monthly reports.
    const meet = (pid, id, who, d, f) => setDoc(doc(db, 'projects', pid, 'meetings', id), { day: day(d), decided: '', steps: [], ...f, authorId: who, authorName: P[who].name, createdAt: at(-d), updatedAt: at(-d) });
    await meet('bloom', 'm1', 'sameer', -9, { team: ['sameer', 'harsh', 'zoya'], client: 'Sample contact, owner', notes: 'Walked through the teaser week and the opening fortnight.\nThe owner likes the warm photos and wants more people in the frame.', decided: 'Post every day until the opening.\nReels go out at 7 in the evening.' });
    await meet('bloom', 'm2', 'sameer', -2, { team: ['sameer', 'zoya'], client: 'Sample contact, owner', notes: 'Went through the first posts. Saves and shares are good, and comments ask about parking.', decided: 'Add parking details to the profile and to one story.',
      steps: [{ id: 'a', t: 'Shoot the behind-the-counter reel', a: 'zoya', d: day(4), task: 't4' }, { id: 'b', t: 'Add parking details to the profile', a: '', d: '', task: '' }] });
    const month = (n) => { const d = start(n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
    const report = (pid, n, who, summary, next, results) => setDoc(doc(db, 'projects', pid, 'reports', month(n)), { summary, next, results, updatedBy: who, updatedByName: P[who].name, updatedAt: at(0.5) });
    await report('bloom', 1, 'sameer', '', '', { 'Instagram: Followers': 1840, 'Instagram: People reached': 9200, 'Facebook: Followers': 960 });
    await report('bloom', 0, 'sameer', 'The teaser posts did well, and the page grew every week. Reels brought in most of the new followers.', 'Opening week posts every day, two reels with the baristas, and a story each morning.', { 'Instagram: Followers': 2415, 'Instagram: People reached': 31800, 'Instagram: Likes and comments': 2960, 'Facebook: Followers': 1012, 'YouTube: Views': 4300 });
    for (const [pid, from, to, kind, message, status, when, reason] of requests) {
      const x = projects.find((q) => q.id === pid);
      await setDoc(doc(db, 'projects', pid, 'requests', to), { projectId: pid, projectName: x.name, fromId: from, fromName: P[from].name, fromManagerId: P[from].managerId, toId: to, toName: P[to].name, toManagerId: P[to].managerId, toDepartmentId: P[to].departmentId, kind, message, status, declineReason: reason ?? '', seen: false, createdAt: at(when), respondedAt: status === 'pending' ? null : at(when / 2) });
      await log(pid, x.name, from, `asked ${P[to].name} to join`, when);
    }
  });
  await env.cleanup();
  console.log('\n  Sample data is ready.\n');
}
if (process.argv[1]?.endsWith('seed.mjs')) await seed();
