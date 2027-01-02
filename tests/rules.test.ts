import { readFileSync } from 'node:fs';
import { assertFails as no, assertSucceeds as yes, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import * as data from '../src/data';
import { managersOf } from '../src/lib';
import { CHECKED, OUTPUTS, pageLink, pageProblem, PLANS, PLATFORMS, POSTS, RESULTS, resultKey, SERVICES, USUAL, WORK, workOf } from '../src/work';
import { monthOf, OPEN } from '../src/lib';
import type { JoinRequest, Meeting, Person, Project, Status, Task } from '../src/types';
// @ts-expect-error plain JS helper
import { seedPeople } from '../scripts/seed.mjs';

let env: RulesTestEnvironment;
const brand = { name: 'Test brand', brief: 'A brief that is long enough.', briefLink: '', services: ['SEO'], platforms: ['Instagram'], monthly: { stories: 4, reels: 2 } as Record<string, number>, logo: '', links: {} as Record<string, string> };
const client = { contactName: 'A', phone: '1', email: 'a@b.c' };
const task = { title: 'Do it', details: '', dueDate: '2029-12-01', priority: 'normal' as const, kind: '', platform: '' };

const as = (id: string, verified = true, email = `${id}@example.com`) => env.authenticatedContext(id, { email, email_verified: verified }).firestore() as unknown as Firestore;
async function admin<T>(fn: (db: Firestore) => Promise<T>) { let out: T; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore() as unknown as Firestore); }); return out!; }
const person = (id: string) => admin(async (db) => ({ id, ...(await getDoc(doc(db, 'users', id))).data() }) as Person);
const project = (id: string) => admin(async (db) => ({ id, ...(await getDoc(doc(db, 'projects', id))).data() }) as Project);
const req = (pid: string, to: string) => admin(async (db) => ({ id: to, ...(await getDoc(doc(db, 'projects', pid, 'requests', to))).data() }) as JoinRequest);
const taskOf = (pid: string, id: string) => admin(async (db) => ({ id, ...(await getDoc(doc(db, 'projects', pid, 'tasks', id))).data() }) as Task);
const ask = async (from: string, pid: string, to: string) => data.sendRequest(as(from), await person(from), await project(pid), await person(to), '');
const put = async (from: string, pid: string, to: string, own = false) => data.assign(as(from), await person(from), await project(pid), await person(to), own);
const start = async (who: string, manager: string, f = brand) => data.addBrand(as(who), await person(who), f, client, await person(manager));
const accept = async (who: string, pid: string) => data.acceptRequest(as(who), await person(who), await req(pid, who));
// Work the team sees, whoever does it. Use `self` for a private one.
const add = async (who: string, pid: string, to: string) => data.addTask(as(who), await person(who), await project(pid), { ...task, assigneeId: to }, await person(to), [], undefined, true);
const self = async (who: string, pid: string | null) => data.addTask(as(who), await person(who), pid ? await project(pid) : null, { ...task, assigneeId: who }, await person(who));
const give = async (who: string, to: string) => data.addTask(as(who), await person(who), null, { ...task, assigneeId: to }, await person(to), [], undefined, true);
const loose = (id: string) => admin(async (db) => ({ id, ...(await getDoc(doc(db, 'tasks', id))).data() }) as Task);
const status = async (who: string, pid: string, tid: string, s: Status, words = '') => data.setTaskStatus(as(who), await person(who), await taskOf(pid, tid), s, words);

/** Added by Meera, managed by Sameer, with Zoya (his employee) and Ananya (helper from Design). */
async function live() {
  const id = await start('meera', 'sameer');
  await put('sameer', id, 'zoya');
  await ask('zoya', id, 'ananya'); await accept('ananya', id);
  return id;
}

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { host: '127.0.0.1', port: Number(process.env.DB_PORT ?? 8080), rules: readFileSync(process.env.RULES ?? 'firestore.rules', 'utf8') } }); });
beforeEach(async () => { await env.clearFirestore(); await admin(seedPeople); });
afterAll(() => env.cleanup());

describe('the full workflow', () => {
  test('from a new brand to finished work', async () => {
    const id = await live();
    let p = await project(id);
    expect(p.stage).toBe('active');
    expect(p.ownerIds).toEqual(['sameer']);
    expect(Object.fromEntries(Object.entries(p.members).map(([k, v]) => [k, v.kind]))).toEqual({ sameer: 'owner', zoya: 'employee', ananya: 'helper' });
    const t = await yes(add('zoya', id, 'ananya'));
    await yes(status('ananya', id, t, 'done'));
    await yes(data.postUpdate(as('ananya'), await person('ananya'), p, 'Done it', 'https://drive.google.com/x'));
    p = await project(id);
    expect(p.tasks[t].s).toBe('done');
    await yes(data.setCompleted(as('sameer'), await person('sameer'), p, true));
    await no(add('zoya', id, 'zoya'));
    await yes(data.setCompleted(as('meera'), await person('meera'), await project(id), false));
  });
  test('people are told when they are put on a brand', async () => {
    const id = await start('meera', 'sameer'); const r = await req(id, 'sameer');
    expect([r.status, r.kind, r.seen, r.fromName]).toEqual(['assigned', 'own', false, 'Meera Kapoor']);
    await no(data.markSeen(as('zoya'), r)); await yes(data.markSeen(as('sameer'), r));
  });
  test('management adds a second manager, even someone already on the brand', async () => {
    const id = await live();
    await yes(put('arjun', id, 'divya', true)); await ask('sameer', id, 'kabir'); await accept('kabir', id); await yes(put('meera', id, 'kabir', true)); // SEO has no manager
    const p = await project(id); expect(p.ownerIds).toEqual(['sameer', 'divya', 'kabir']); expect(p.members.kabir.kind).toBe('owner'); expect(p.memberIds.length).toBe(5);
  });
  test('decline, then ask again', async () => {
    const id = await live(); await ask('zoya', id, 'vivek');
    await yes(data.declineRequest(as('vivek'), await person('vivek'), await req(id, 'vivek'), 'Full this month'));
    await yes(ask('zoya', id, 'vivek')); await yes(accept('vivek', id));
  });
  test('management corrects a brand, and its tasks follow the new name', async () => {
    const id = await live(); const t = await add('sameer', id, 'zoya'); await ask('zoya', id, 'vivek');
    await yes(data.editBrand(as('meera'), await person('meera'), await project(id), { ...brand, name: 'Better name', monthly: { reels: 9 } }, client));
    expect((await taskOf(id, t)).projectName).toBe('Better name'); expect((await req(id, 'vivek')).projectName).toBe('Better name'); expect((await project(id)).monthly).toEqual({ reels: 9 });
    await yes(status('zoya', id, t, 'done')); await yes(accept('vivek', id));
    await no(data.editBrand(as('sameer'), await person('sameer'), await project(id), brand, client));
  });
});

describe('who can add a brand and choose people', () => {
  test('only management adds brands, and only gives them to managers or people without one', async () => {
    for (const w of ['sameer', 'zoya', 'fatima']) await no(start(w, 'sameer'));
    for (const m of ['zoya', 'arjun']) await no(start('meera', m));
    await yes(start('meera', 'kabir'));
  });
  test('amounts for the month must make sense', async () => {
    for (const monthly of [{ reels: -1 }, { reels: 99 }, { reels: 1.5 }, { money: 5 }, { reels: 'x' }]) await no(start('meera', 'sameer', { ...brand, monthly: monthly as never }));
  });
  test('a manager puts only their own people on, and nobody else can', async () => {
    const id = await live();
    await no(put('sameer', id, 'karan')); await no(put('sameer', id, 'sameer')); await no(put('sameer', id, 'zoya')); // another team, themselves, already on it
    await no(put('zoya', id, 'harsh')); await no(put('priya', id, 'karan')); await no(put('ananya', id, 'vivek')); await no(put('meera', id, 'harsh')); // not the brand's manager
    await no(put('sameer', id, 'divya', true)); await no(put('sameer', id, 'harsh', true)); await no(put('meera', id, 'harsh', true)); // only management makes managers, from managers
    await yes(put('sameer', id, 'harsh'));
  });
  test('nobody is put on a brand without being told, or told without being put on it', async () => {
    const id = await live(); const h = await person('harsh'), db = as('sameer'), line = { name: h.name, departmentId: h.departmentId, kind: 'employee', joinedAt: serverTimestamp() };
    await no(updateDoc(doc(db, 'projects', id), { memberIds: ['sameer', 'zoya', 'ananya', 'harsh'], 'members.harsh': line, updatedAt: serverTimestamp() }));
    const good = await req(id, 'zoya'); const { id: _, ...r } = good;
    await no(setDoc(doc(db, 'projects', id, 'requests', 'harsh'), { ...r, toId: 'harsh', toName: h.name, createdAt: serverTimestamp(), respondedAt: serverTimestamp() }));
  });
  test('someone already asked can be put on instead', async () => {
    const id = await live(); await ask('zoya', id, 'harsh'); await yes(put('sameer', id, 'harsh')); await no(accept('harsh', id));
  });
});

describe('requests', () => {
  test('helpers and outsiders cannot ask people to join', async () => {
    const id = await live();
    await no(ask('ananya', id, 'vivek'));
    await no(ask('karan', id, 'vivek'));
    await no(ask('rohan', id, 'vivek'));
  });
  test('only the person asked can accept', async () => {
    const id = await live(); await ask('zoya', id, 'vivek');
    await no(data.acceptRequest(as('ananya'), await person('ananya'), await req(id, 'vivek')));
    await no(updateDoc(doc(as('zoya'), 'projects', id, 'requests', 'vivek'), { status: 'accepted', respondedAt: serverTimestamp() }));
  });
  test('cannot join without a request, or claim a bigger role than offered', async () => {
    const id = await live();
    await no(updateDoc(doc(as('karan'), 'projects', id), { memberIds: ['sameer', 'zoya', 'ananya', 'karan'] }));
    await ask('zoya', id, 'vivek');
    const r = await req(id, 'vivek');
    await no(data.acceptRequest(as('vivek'), await person('vivek'), { ...r, kind: 'own' }));
    await no(data.acceptRequest(as('vivek'), await person('vivek'), { ...r, kind: 'employee' }));
  });
  test('no duplicate request, and a cancelled one cannot be accepted', async () => {
    const id = await live(); await ask('zoya', id, 'vivek');
    await no(ask('sameer', id, 'vivek'));
    await yes(data.cancelRequest(as('sameer'), await req(id, 'vivek')));
    await no(accept('vivek', id));
    await no(ask('sameer', id, 'zoya')); // already on it
  });
});

describe('privacy', () => {
  test('outsiders cannot open a brand, but its people and management can', async () => {
    const id = await live();
    for (const w of ['karan', 'divya', 'isha', 'rohan']) await no(getDoc(doc(as(w), 'projects', id)));
    for (const w of ['meera', 'arjun', 'sameer', 'ananya']) await yes(getDoc(doc(as(w), 'projects', id)));
    await no(getDocs(collection(as('karan'), 'projects')));
  });
  test('client contacts are for management and the brand manager', async () => {
    const id = await live();
    const c = (w: string) => getDoc(doc(as(w), 'projects', id, 'private', 'client'));
    for (const w of ['meera', 'arjun', 'sameer']) await yes(c(w));
    for (const w of ['zoya', 'ananya', 'divya', 'isha']) await no(c(w));
  });
  test('a manager sees their own people, not others', async () => {
    const id = await live(); await add('zoya', id, 'ananya');
    const tasks = (w: string, f: string, v: string) => getDocs(query(collectionGroup(as(w), 'tasks'), where(f, f.endsWith('Ids') ? 'array-contains' : '==', v)));
    expect((await yes(tasks('divya', 'assigneeManagerIds', 'divya'))).size).toBe(1);
    await no(tasks('divya', 'assigneeManagerIds', 'sameer'));
    await no(tasks('divya', 'assigneeId', 'zoya'));
    await no(getDocs(collection(as('divya'), 'projects', id, 'tasks')));
    await yes(getDocs(query(collectionGroup(as('divya'), 'requests'), where('toManagerIds', 'array-contains', 'divya'))));
    await yes(getDocs(query(collectionGroup(as('divya'), 'updates'), where('authorManagerIds', 'array-contains', 'divya'), where('authorId', '==', 'ananya'))));
    await yes(getDocs(query(collectionGroup(as('divya'), 'activity'), where('actorManagerIds', 'array-contains', 'divya'))));
    await no(getDocs(collectionGroup(as('divya'), 'activity')));
    await yes(getDocs(collectionGroup(as('meera'), 'activity')));
  });
  test('removed people lose access', async () => {
    const id = await live();
    await no(data.removeMember(as('zoya'), await person('zoya'), await project(id), 'ananya'));
    await yes(data.removeMember(as('sameer'), await person('sameer'), await project(id), 'ananya'));
    await no(getDoc(doc(as('ananya'), 'projects', id)));
    await yes(ask('sameer', id, 'ananya'));
  });
  test('owners cannot remove owners; management can, but never the last one', async () => {
    const id = await live();
    await no(data.removeMember(as('meera'), await person('meera'), await project(id), 'sameer'));
    await put('meera', id, 'divya', true);
    await no(data.removeMember(as('sameer'), await person('sameer'), await project(id), 'sameer'));
    await yes(data.removeMember(as('meera'), await person('meera'), await project(id), 'sameer'));
    expect((await project(id)).ownerIds).toEqual(['divya']);
  });
});

describe('tasks', () => {
  test('tasks go only to people on the project', async () => {
    const id = await live();
    await no(add('sameer', id, 'karan')); await no(add('karan', id, 'karan'));
  });
  test('status changes: assignee, creator and owner only', async () => {
    const id = await live(); const t = await add('sameer', id, 'zoya');
    await no(status('ananya', id, t, 'done'));
    await yes(status('zoya', id, t, 'doing'));
    const x = await taskOf(id, t);
    await no(data.editTask(as('zoya'), await person('zoya'), x, { ...task, title: 'Easier', assigneeId: 'zoya' }, await person('zoya')));
    await yes(data.editTask(as('sameer'), await person('sameer'), x, { ...task, assigneeId: 'ananya' }, await person('ananya')));
  });
  test('the project index cannot be faked', async () => {
    const id = await live(); const t = await add('sameer', id, 'zoya');
    await no(updateDoc(doc(as('zoya'), 'projects', id), { [`tasks.${t}`]: { s: 'done', d: task.dueDate, a: 'zoya', k: '', p: '' }, lastTaskId: t }));
    await no(updateDoc(doc(as('zoya'), 'projects', id, 'tasks', t), { status: 'done', completedAt: serverTimestamp() }));
    await no(updateDoc(doc(as('zoya'), 'projects', id), { 'tasks.fake': { s: 'done', d: task.dueDate, a: 'zoya', k: '', p: '' }, lastTaskId: 'fake' }));
  });
  test('delete: owner or creator', async () => {
    const id = await live(); const t = await add('sameer', id, 'zoya');
    await no(data.deleteTask(as('zoya'), await person('zoya'), await taskOf(id, t)));
    await yes(data.deleteTask(as('sameer'), await person('sameer'), await taskOf(id, t)));
    expect((await project(id)).tasks).toEqual({});
  });
});

describe('accounts', () => {
  const invite = { name: 'New Person', email: 'new@example.com', role: 'employee' as const, departmentId: 'design', managerIds: ['divya'], jobTitle: 'Designer', active: true };
  test('only invited, verified people get in, exactly as invited', async () => {
    await no(data.invitePerson(as('divya'), invite)); await yes(data.invitePerson(as('meera'), invite));
    const N = 'new@example.com';
    await no(data.claimInvite(as('n1', false, N), 'n1', invite));
    await no(data.claimInvite(as('n2', true, 'other@example.com'), 'n2', { ...invite, email: 'other@example.com' }));
    await no(data.claimInvite(as('n1', true, N), 'n1', { ...invite, role: 'management', departmentId: null, managerIds: [] }));
    await yes(data.claimInvite(as('n1', true, N), 'n1', invite));
    await yes(getDocs(collection(as('n1', true, N), 'users')));
  });
  test('nobody promotes themselves, and switched-off people are locked out', async () => {
    for (const w of ['zoya', 'sameer']) await no(updateDoc(doc(as(w), 'users', w), { role: 'management' }));
    await no(updateDoc(doc(as('meera'), 'users', 'meera'), { active: false }));
    await yes(data.updatePerson(as('meera'), await person('zoya'), { ...(({ id: _, ...f }) => f)(await person('zoya')), active: false }));
    await no(getDocs(collection(as('zoya'), 'users')));
    await no(getDocs(query(collection(as('zoya'), 'projects'), where('memberIds', 'array-contains', 'zoya'))));
  });
  test('changing manager moves what the new manager can see', async () => {
    const id = await live(); await add('zoya', id, 'ananya');
    const { id: _, ...f } = await person('ananya');
    await yes(data.updatePerson(as('meera'), await person('ananya'), { ...f, departmentId: 'web', managerIds: ['nikhil'] }));
    const r = await getDocs(query(collectionGroup(as('nikhil'), 'tasks'), where('assigneeManagerIds', 'array-contains', 'nikhil')));
    expect(r.size).toBe(1);
  });
  test('someone with two managers is seen, given work and put on brands by both, and by nobody else', async () => {
    const id = await live(); await add('zoya', id, 'ananya'); await yes(data.setManagers(as('meera'), await person('ananya'), ['divya', 'sameer'])); const own = await yes(give('ananya', 'ananya'));
    const seen = (w: string) => getDocs(query(collectionGroup(as(w), 'tasks'), where('assigneeManagerIds', 'array-contains', w), where('assigneeId', '==', 'ananya')));
    for (const w of ['divya', 'sameer']) expect((await yes(seen(w))).size).toBe(2);
    for (const w of ['divya', 'sameer']) { await yes(give(w, 'ananya')); await yes(data.editTask(as(w), await person(w), await loose(own), { ...task, assigneeId: 'ananya', title: `Checked by ${w}` }, await person('ananya'))); }
    await no(give('priya', 'ananya')); await no(getDoc(doc(as('priya'), 'tasks', own)));
    const b = await start('meera', 'divya', { ...brand, name: 'Second' }), c = await start('meera', 'sameer', { ...brand, name: 'Third' }); await yes(put('divya', b, 'ananya')); await yes(put('sameer', c, 'ananya'));
    await yes(data.setManagers(as('meera'), await person('ananya'), ['sameer'])); await no(getDoc(doc(as('divya'), 'tasks', own))); await no(give('divya', 'ananya')); await yes(give('sameer', 'ananya'));
  });
  test('a manager can head several departments: only set by management, only real ones, and it opens nothing by itself', async () => {
    const set = (w: string, id: string, l: unknown) => updateDoc(doc(as(w), 'users', id), { alsoManages: l });
    for (const w of ['divya', 'sameer', 'zoya']) await no(set(w, 'divya', ['web']));
    for (const bad of [['nowhere'], ['design'], ['web', 'web'], ['hr', 'social', 'web', 'performance', 'seo', 'hr'], [], 'web', [1], ['web', 'nowhere']]) await no(set('meera', 'divya', bad));
    for (const id of ['zoya', 'arjun']) await no(set('meera', id, ['web']));
    await yes(set('meera', 'divya', ['hr', 'social', 'web', 'performance', 'seo'])); await yes(set('meera', 'divya', ['web', 'seo']));
    // Dev is in web and reports to Nikhil, so nothing of Dev's opens, and Divya cannot give Dev work.
    const t = await yes(give('nikhil', 'dev')); await no(getDoc(doc(as('divya'), 'tasks', t))); await no(give('divya', 'dev'));
    // Once Dev also reports to Divya, both do.
    await yes(data.setManagers(as('meera'), await person('dev'), ['nikhil', 'divya'])); await yes(getDoc(doc(as('divya'), 'tasks', t))); await yes(give('divya', 'dev'));
    // Someone who stops being a manager no longer heads anything.
    const { id: _, ...f } = await person('divya'); await no(updateDoc(doc(as('meera'), 'users', 'divya'), { role: 'employee' })); await yes(data.updatePerson(as('meera'), await person('divya'), { ...f, role: 'employee' })); expect(await person('divya')).not.toHaveProperty('alsoManages');
    await yes(data.updatePerson(as('meera'), await person('divya'), { ...f, alsoManages: [] })); expect(await person('divya')).not.toHaveProperty('alsoManages');
  });
  test('an invited manager starts with the departments in the invitation, no more and no fewer', async () => {
    const N = 'new@example.com', lead = { ...invite, role: 'manager' as const, managerIds: [], alsoManages: ['web', 'seo'] };
    await no(data.invitePerson(as('meera'), { ...lead, alsoManages: ['nowhere'] })); await yes(data.invitePerson(as('meera'), lead));
    for (const l of [undefined, ['web'], ['web', 'seo', 'hr']]) await no(data.claimInvite(as('n1', true, N), 'n1', { ...lead, alsoManages: l }));
    await yes(data.claimInvite(as('n1', true, N), 'n1', lead)); expect((await person('n1')).alsoManages).toEqual(['web', 'seo']);
    await yes(data.invitePerson(as('meera'), { ...invite, email: 'two@example.com', alsoManages: [] })); // An employee's empty list is not saved.
  });
  test('asking someone in any of your departments counts them as your team', async () => {
    const id = await live(); await yes(updateDoc(doc(as('meera'), 'users', 'sameer'), { alsoManages: ['web'] }));
    await yes(data.sendRequest(as('sameer'), await person('sameer'), await project(id), await person('dev'), '')); await yes(data.sendRequest(as('sameer'), await person('sameer'), await project(id), await person('karan'), ''));
    const kind = async (w: string) => (await getDoc(doc(as('sameer'), 'projects', id, 'requests', w))).data()!.kind; expect(await kind('dev')).toBe('employee'); expect(await kind('karan')).toBe('helper');
  });
  test('only management chooses managers: up to five different ones, and only managers', async () => {
    const set = (w: string, l: string[]) => updateDoc(doc(as(w), 'users', 'zoya'), { managerIds: l }); for (const w of ['sameer', 'zoya', 'divya']) await no(set(w, ['sameer', 'divya']));
    for (const bad of [['karan'], ['sameer', 'zoya'], ['sameer', 'sameer'], ['nobody'], ['meera']]) await no(set('meera', bad)); await no(updateDoc(doc(as('meera'), 'users', 'divya'), { managerIds: ['sameer'] }));
    await admin(async (db) => { for (const i of ['m5', 'm6']) await setDoc(doc(db, 'users', i), { ...(await person('divya')), email: `${i}@example.com` }); }); await yes(set('meera', ['sameer', 'divya', 'priya', 'nikhil', 'm5'])); await no(set('meera', ['sameer', 'divya', 'priya', 'nikhil', 'm5', 'm6']));
  });
  test('records from when people had one manager keep working, and are moved to the new form', async () => {
    const id = await live(), t = await add('zoya', id, 'ananya'), own = await give('ananya', 'ananya'); await data.postUpdate(as('ananya'), await person('ananya'), await project(id), 'Half done', '');
    // Turns everything back into the older form.
    await admin(async (db) => {
      const back = async (list: Awaited<ReturnType<typeof getDocs>>) => { for (const d of list.docs) { const o: Record<string, unknown> = {}; for (const [k, v] of Object.entries(d.data() as object)) if (/anagerIds$/.test(k)) { o[k.slice(0, -1)] = v[0] ?? null; o[k] = deleteField(); } if (Object.keys(o).length) await updateDoc(d.ref, o); } };
      for (const g of ['tasks', 'updates', 'requests', 'activity']) await back(await getDocs(collectionGroup(db, g))); await back(await getDocs(collection(db, 'users')));
      await setDoc(doc(db, 'invites', 'old@example.com'), { name: 'Old Invite', email: 'old@example.com', role: 'employee', departmentId: 'design', managerId: 'divya', jobTitle: '', active: true });
      await setDoc(doc(db, 'reviews', '2026-Q3_ananya'), { quarter: '2026-Q3', personId: 'ananya', managerId: 'divya', manager: { n: 70, note: '', byName: 'Divya Menon' } });
    });
    await yes(data.setManagers(as('meera'), await person('kabir'), ['divya'])); expect(await person('kabir')).not.toHaveProperty('managerId'); // Edited before it was moved.
    expect((await person('ananya')).managerIds).toBeUndefined(); const older = async (w: string) => { const p = await person(w); return { ...p, managerIds: managersOf(p) }; };
    await yes(data.setTaskStatus(as('ananya'), await older('ananya'), await taskOf(id, t), 'doing')); await yes(data.addTask(as('divya'), await older('divya'), null, { ...task, assigneeId: 'ananya' }, await older('ananya')));
    const all = await admin(async (db) => (await getDocs(collection(db, 'users'))).docs.map((d) => ({ ...d.data(), id: d.id }) as Person)); await yes(data.moveManagers(as('meera'), all.map((p) => ({ ...p, managerIds: managersOf(p) }))));
    const a = await person('ananya'); expect(a.managerIds).toEqual(['divya']); expect('managerId' in a).toBe(false); expect((await person('meera')).managerIds).toEqual([]); expect((await person('kabir')).managerIds).toEqual(['divya']);
    for (const [g, k, n] of [['tasks', 'assigneeManagerIds', 3], ['updates', 'authorManagerIds', 1], ['requests', 'toManagerIds', 1]] as const) { const r = await yes(getDocs(query(collectionGroup(as('divya'), g), where(k, 'array-contains', 'divya')))); expect([g, r.size]).toEqual([g, n]); expect(r.docs.some((d) => k.slice(0, -1) in d.data())).toBe(false); }
    expect((await yes(getDocs(query(collectionGroup(as('divya'), 'activity'), where('actorManagerIds', 'array-contains', 'divya'))))).size).toBeGreaterThan(0); expect((await loose(own)).assigneeManagerIds).toEqual(['divya']);
    const v = (await yes(getDoc(doc(as('divya'), 'reviews', '2026-Q3_ananya')))).data()!; expect(v.managers.divya.n).toBe(70); expect('manager' in v).toBe(false);
    const inv = (await getDoc(doc(as('meera'), 'invites', 'old@example.com'))).data()!; expect(inv.managerIds).toEqual(['divya']); expect('managerId' in inv).toBe(false);
    const line = (await admin((db) => getDocs(collection(db, 'projects', id, 'activity')))).docs[0]; await no(updateDoc(doc(as('meera'), line.ref.path), { actorManagerIds: ['sameer'] })); await no(updateDoc(doc(as('meera'), line.ref.path), { text: 'changed' }));
  });
  test('signed-out and unverified people see nothing; logs cannot be changed', async () => {
    const id = await live();
    await no(getDocs(collection(env.unauthenticatedContext().firestore() as unknown as Firestore, 'users')));
    await no(getDocs(collection(as('meera', false), 'users')));
    const a = await admin((db) => getDocs(collection(db, 'projects', id, 'activity')));
    await no(deleteDoc(doc(as('meera'), 'projects', id, 'activity', a.docs[0].id)));
    await no(setDoc(doc(as('zoya'), 'projects', id, 'activity', 'x'), { ...a.docs[0].data(), actorId: 'meera', createdAt: serverTimestamp() }));
  });
});

// Each of these was a real gap found by the security review.
describe('gaps found in review stay closed', () => {
  test('an invitation works once', async () => {
    const i = { name: 'New Person', email: 'new@example.com', role: 'employee' as const, departmentId: 'design', managerIds: ['divya'], jobTitle: '', active: true };
    await data.invitePerson(as('meera'), i);
    await no(setDoc(doc(as('n1', true, i.email), 'users', 'n1'), { ...i, createdAt: serverTimestamp() }));
    await yes(data.claimInvite(as('n1', true, i.email), 'n1', i));
    await no(data.claimInvite(as('n2', true, i.email), 'n2', i));
  });
  test('times come from the server, so nobody can break lists or backdate work', async () => {
    const id = await live(); const p = (w: string) => doc(as(w), 'projects', id);
    for (const bad of ['boom', new Date(0)]) await no(updateDoc(p('ananya'), { lastTaskId: 'none', updatedAt: bad }));
    await no(updateDoc(p('sameer'), { stage: 'completed', completedAt: new Date(0), updatedAt: serverTimestamp() }));
    const t = await add('sameer', id, 'zoya'); const z = as('zoya'); const b = writeBatch(z);
    b.update(doc(z, 'projects', id, 'tasks', t), { status: 'done', completedAt: 'x' });
    b.update(doc(z, 'projects', id), { [`tasks.${t}`]: { s: 'done', d: task.dueDate, a: 'zoya', k: '', p: '' }, lastTaskId: t, updatedAt: serverTimestamp() });
    await no(b.commit());
    await no(updateDoc(doc(as('zoya'), 'projects', id, 'tasks', t), { completedAt: serverTimestamp() }));
    await yes(status('zoya', id, t, 'done'));
    await yes(data.editTask(as('sameer'), await person('sameer'), await taskOf(id, t), { ...task, title: 'Renamed', assigneeId: 'zoya' }, await person('zoya')));
    await yes(status('zoya', id, t, 'todo'));
  });
  test('names on tasks cannot be forged', async () => {
    const id = await live(); const z = await person('zoya'), pr = await project(id);
    await no(data.addTask(as('zoya'), { ...z, name: 'Meera Kapoor' }, pr, { ...task, assigneeId: 'zoya' }, z, [], undefined, true));
    await no(data.addTask(as('zoya'), z, { ...pr, name: 'Other project' }, { ...task, assigneeId: 'zoya' }, z, [], undefined, true));
  });
  test('a member who was also made a manager can be removed by management only', async () => {
    const id = await live(); await ask('sameer', id, 'kabir'); await accept('kabir', id); await put('meera', id, 'kabir', true);
    await no(data.removeMember(as('sameer'), await person('sameer'), await project(id), 'kabir'));
    await yes(data.removeMember(as('meera'), await person('meera'), await project(id), 'kabir')); await no(getDoc(doc(as('kabir'), 'projects', id)));
  });
  test('removed people cannot keep writing to the log', async () => {
    const id = await live(); const pr = await project(id), a = await person('ananya');
    await data.removeMember(as('sameer'), await person('sameer'), pr, 'ananya');
    await no(setDoc(doc(as('ananya'), 'projects', id, 'activity', 'x'), { projectId: id, projectName: pr.name, actorId: 'ananya', actorName: a.name, actorManagerIds: a.managerIds, text: 'still here', createdAt: serverTimestamp() }));
  });
  test('work survives a rename, a removal and a leaver', async () => {
    const id = await live(); const t = await add('sameer', id, 'zoya'), u = await add('sameer', id, 'ananya');
    const { id: _, ...z } = await person('zoya');
    await yes(data.updatePerson(as('meera'), await person('zoya'), { ...z, name: 'Zoya A Khan' }));
    await yes(status('zoya', id, t, 'doing')); await yes(status('sameer', id, t, 'todo'));
    await yes(status('ananya', id, u, 'done'));
    await yes(data.removeMember(as('sameer'), await person('sameer'), await project(id), 'ananya'));
    await yes(status('sameer', id, u, 'todo'));
    await no(data.editTask(as('sameer'), await person('sameer'), await taskOf(id, t), { ...task, assigneeId: 'ananya' }, await person('ananya')));
    await ask('sameer', id, 'karan');
    const { id: _k, ...k } = await person('karan');
    await yes(data.updatePerson(as('meera'), await person('karan'), { ...k, active: false }));
    expect((await req(id, 'karan')).status).toBe('cancelled');
    const { id: _z, ...z2 } = await person('zoya');
    await yes(data.updatePerson(as('meera'), await person('zoya'), { ...z2, active: false }));
    await yes(data.editTask(as('sameer'), await person('sameer'), await taskOf(id, t), { ...task, title: 'Renamed', assigneeId: 'zoya' }, await person('zoya')));
    await yes(data.editTask(as('sameer'), await person('sameer'), await taskOf(id, t), { ...task, assigneeId: 'sameer' }, await person('sameer')));
    await no(add('sameer', id, 'zoya'));
  });
  test('completing a project cancels unanswered requests', async () => {
    const id = await live(); await ask('zoya', id, 'vivek');
    await yes(data.setCompleted(as('sameer'), await person('sameer'), await project(id), true, [await req(id, 'vivek')]));
    await no(accept('vivek', id));
  });
  test('checklists, priority and dates: who can change what', async () => {
    const id = await live(); const t = await add('sameer', id, 'zoya'); const steps = [{ id: 'a', t: 'First', d: true }];
    await yes(data.setSteps(as('zoya'), await taskOf(id, t), steps)); await yes(data.setSteps(as('sameer'), await taskOf(id, t), []));
    await no(data.setSteps(as('ananya'), await taskOf(id, t), steps)); await no(data.setSteps(as('karan'), await taskOf(id, t), steps));
    await no(data.setSteps(as('zoya'), await taskOf(id, t), Array.from({ length: 31 }, (_, i) => ({ id: `${i}`, t: 'x', d: false }))));
    await no(updateDoc(doc(as('zoya'), 'projects', id, 'tasks', t), { priority: 'low' })); await no(updateDoc(doc(as('zoya'), 'projects', id, 'tasks', t), { steps: 'x' }));
    await no(data.editTask(as('sameer'), await person('sameer'), await taskOf(id, t), { ...task, assigneeId: 'zoya', priority: 'now' as never }, await person('zoya')));
    await yes(data.editTask(as('sameer'), await person('sameer'), await taskOf(id, t), { ...task, assigneeId: 'zoya', priority: 'urgent' }, await person('zoya')));
    await no(updateDoc(doc(as('sameer'), 'projects', id, 'tasks', t), { projectName: 'Someone else' }));
  });
  test('comments: the project and management write, only they and the manager read, nobody rewrites', async () => {
    const id = await live(); const t = await add('sameer', id, 'ananya'); const say = async (w: string) => data.addComment(as(w), await person(w), await taskOf(id, t), 'Hello');
    const read = (w: string) => getDocs(collection(as(w), 'projects', id, 'tasks', t, 'comments'));
    await yes(say('ananya')); await yes(say('zoya')); await yes(say('meera')); await no(say('karan')); await no(say('divya')); await no(say('rohan'));
    expect((await taskOf(id, t)).comments).toBe(3);
    expect((await yes(read('divya'))).size).toBe(3); await yes(read('ananya')); await no(read('karan')); await no(read('rohan')); await no(read('priya'));
    const z = as('zoya'), first = (await read('zoya')).docs[0].ref;
    await no(updateDoc(first, { text: 'Changed' })); await no(deleteDoc(first));
    await no(setDoc(doc(collection(z, 'projects', id, 'tasks', t, 'comments')), { authorId: 'zoya', authorName: 'Zoya Ali', text: 'Uncounted', createdAt: serverTimestamp() }));
    await no(data.addComment(z, { ...(await person('zoya')), name: 'Meera Kapoor' }, await taskOf(id, t), 'Forged'));
    await no(updateDoc(doc(z, 'projects', id, 'tasks', t), { comments: 99 }));
    await yes(status('ananya', id, t, 'done')); await yes(data.setCompleted(as('sameer'), await person('sameer'), await project(id), true)); await no(say('zoya'));
  });
  test('management can list every open task, others cannot', async () => {
    const id = await live(); await add('sameer', id, 'zoya'); const all = (w: string) => getDocs(query(collectionGroup(as(w), 'tasks'), where('status', 'in', OPEN)));
    expect((await yes(all('meera'))).size).toBe(1); await no(all('sameer')); await no(all('zoya'));
  });
  test('giving agency work: management to anyone, managers to their people, employees to themselves', async () => {
    await yes(give('meera', 'zoya')); await yes(give('meera', 'sameer')); await yes(give('meera', 'meera')); await yes(give('sameer', 'zoya')); await yes(give('zoya', 'zoya'));
    await no(give('sameer', 'ananya')); await no(give('sameer', 'divya')); await no(give('zoya', 'harsh')); await no(give('zoya', 'sameer')); await no(give('zoya', 'meera'));
  });
  test('a task for yourself is private, on a brand too', async () => {
    const id = await live(), mine = (w: string, t: string) => admin(async (db) => ({ ...(await getDoc(doc(db, 'users', w, 'own', t))).data(), id: t, own: true }) as Task), dates = (t: string) => admin(async (db) => (await getDoc(doc(db, 'dates', t))).data());
    for (const make of [() => self('zoya', null), () => self('zoya', id)]) {
      const t = await yes(make()), z = as('zoya'), Z = await person('zoya'); const now = () => mine('zoya', t);
      expect((await project(id)).tasks[t]).toBeUndefined(); expect((await loose(t)).title).toBeUndefined(); expect((await taskOf(id, t)).title).toBeUndefined();
      for (const w of ['sameer', 'meera', 'harsh', 'ananya']) { await no(getDoc(doc(as(w), 'users', 'zoya', 'own', t))); await no(getDocs(collection(as(w), 'users', 'zoya', 'own'))); await no(getDocs(collectionGroup(as(w), 'own'))); await no(updateDoc(doc(as(w), 'users', 'zoya', 'own', t), { title: 'Mine' })); await no(deleteDoc(doc(as(w), 'users', 'zoya', 'own', t))); }
      expect((await yes(getDocs(collection(z, 'users', 'zoya', 'own')))).size).toBeGreaterThan(0);
      // Management can read the dates for points, and nothing that says what it was.
      expect(Object.keys((await yes(getDoc(doc(as('meera'), 'dates', t)))).data()!).sort()).toEqual(['agreedDue', 'completedAt', 'dueDate', 'givenAt', 'personId', 'status']); await no(getDoc(doc(as('sameer'), 'dates', t)));
      await yes(data.setTaskStatus(z, Z, await now(), 'doing')); await yes(data.setTaskStatus(z, Z, await now(), 'done')); expect((await dates(t))!.status).toBe('done'); await yes(data.setTaskStatus(z, Z, await now(), 'todo')); await yes(data.setSteps(z, await now(), [{ id: 'a', t: 'x', d: true }]));
      await yes(data.editTask(z, Z, await now(), { ...task, title: 'Changed', dueDate: '2030-01-01', assigneeId: 'zoya' }, Z)); expect(await dates(t)).toMatchObject({ dueDate: '2030-01-01', agreedDue: '2029-12-01' });
      // The dates that count cannot be changed on their own, or in the person's favour.
      await no(updateDoc(doc(z, 'dates', t), { status: 'done' })); await no(deleteDoc(doc(z, 'dates', t))); await no(updateDoc(doc(z, 'users', 'zoya', 'own', t), { status: 'doing' })); await no(updateDoc(doc(z, 'users', 'zoya', 'own', t), { title: 'x'.repeat(200) }));
      const b = writeBatch(z); b.update(doc(z, 'users', 'zoya', 'own', t), { agreedDue: '2031-01-01' }); b.update(doc(z, 'dates', t), { agreedDue: '2031-01-01' }); await no(b.commit());
      await yes(data.deleteTask(z, Z, await now())); expect(await dates(t)).toBeUndefined();
    }
    expect(await admin(async (db) => (await getDocs(collection(db, 'activity'))).size)).toBe(0);
  });
  test('a private task given to someone else becomes a normal one', async () => {
    const id = await live(), P = await project(id), t = await self('zoya', id), own = await admin(async (db) => ({ ...(await getDoc(doc(db, 'users', 'zoya', 'own', t))).data(), id: t, own: true }) as Task);
    await no(data.shareTask(as('zoya'), await person('zoya'), P, own, { ...task, assigneeId: 'karan' }, await person('karan')));
    const n = await yes(data.shareTask(as('zoya'), await person('zoya'), P, own, { ...task, assigneeId: 'ananya' }, await person('ananya')));
    expect((await taskOf(id, n)).assigneeId).toBe('ananya'); expect((await project(id)).tasks[n].a).toBe('ananya'); await admin(async (db) => { expect((await getDoc(doc(db, 'users', 'zoya', 'own', t))).exists()).toBe(false); expect((await getDoc(doc(db, 'dates', t))).exists()).toBe(false); });
  });
  test('older tasks people made for themselves become private, and shared work stays', async () => {
    const id = await live(), z = await person('zoya'), P = await project(id), old = (p: Project | null, to = z, by = z, f = {}) => data.addTask(as(by.id), by, p, { ...task, assigneeId: to.id, ...f }, to, [], undefined, true);
    const strip = (path: string[]) => admin((db) => updateDoc(doc(db, path[0], ...path.slice(1)), { shared: deleteField() }));
    const a = await old(null), b = await old(P), c = await old(P), seen = await old(null), plan = await old(P), given = await old(P, z, await person('sameer')); // `plan` keeps its mark
    await data.setTaskStatus(as('zoya'), z, await loose(a), 'done'); await data.addComment(as('zoya'), z, await loose(seen), 'Hi'); await data.setTaskStatus(as('zoya'), z, await taskOf(id, c), 'done');
    await strip(['tasks', a]); await strip(['tasks', seen]); await strip(['projects', id, 'tasks', b]); await strip(['projects', id, 'tasks', c]);
    await no(data.hideOwn(as('sameer'), z, [await project(id)])); await yes(data.hideOwn(as('zoya'), z, [await project(id)])); await yes(data.hideOwn(as('zoya'), z, [await project(id)]));
    const now = await admin(async (db) => (await getDocs(collection(db, 'users', 'zoya', 'own'))).docs.map((d) => d.id)); expect(now.sort()).toEqual([a, b].sort());
    expect(Object.keys((await project(id)).tasks).sort()).toEqual([c, plan, given].sort()); expect((await loose(seen)).title).toBe('Do it'); expect((await loose(a)).title).toBeUndefined();
    // Nobody can hide work that was given to them.
    const g = await taskOf(id, given), db = as('zoya'), w = writeBatch(db), { id: _, ...x } = g; w.set(doc(db, 'users', 'zoya', 'own', given), { ...x, assigneeManagerIds: [] }); await no(w.commit());
  });
  test('agency work: who can see and change it', async () => {
    const id = await give('meera', 'zoya'); const t = () => loose(id); const see = (w: string) => getDoc(doc(as(w), 'tasks', id));
    for (const w of ['zoya', 'sameer', 'meera', 'arjun']) await yes(see(w)); for (const w of ['harsh', 'divya', 'rohan']) await no(see(w));
    const to = async (w: string, f: object, who = 'zoya') => data.editTask(as(w), await person(w), await t(), { ...task, assigneeId: 'zoya', ...f }, await person(who));
    await no(to('zoya', { dueDate: '2030-02-02' })); await no(to('harsh', { title: 'Mine now' })); await yes(to('sameer', { dueDate: '2030-02-02' })); await yes(to('arjun', { priority: 'high' }));
    await no(to('sameer', { assigneeId: 'divya' }, 'divya')); await yes(to('sameer', { assigneeId: 'harsh' }, 'harsh')); await no(see('zoya')); await yes(to('meera', {}));
    await yes(data.setTaskStatus(as('zoya'), await person('zoya'), await t(), 'done')); await no(data.setTaskStatus(as('harsh'), await person('harsh'), await t(), 'todo'));
    await yes(data.setSteps(as('zoya'), await t(), [{ id: 'a', t: 'x', d: false }]));
    await yes(data.addComment(as('zoya'), await person('zoya'), await t(), 'Hi')); await yes(data.addComment(as('sameer'), await person('sameer'), await t(), 'Hi')); await no(data.addComment(as('harsh'), await person('harsh'), await t(), 'Hi'));
    await yes(getDocs(collection(as('zoya'), 'tasks', id, 'comments'))); await no(getDocs(collection(as('harsh'), 'tasks', id, 'comments')));
    await no(updateDoc(doc(as('zoya'), 'tasks', id), { projectId: 'x' })); await no(updateDoc(doc(as('zoya'), 'tasks', id), { createdBy: 'zoya' }));
    await no(data.deleteTask(as('zoya'), await person('zoya'), await t())); await yes(data.deleteTask(as('meera'), await person('meera'), await t()));
  });
  test('management gives tasks on any brand, and everyone on a brand, helpers too, to anyone on it', async () => {
    const id = await live(); const t = await yes(add('meera', id, 'zoya')); await no(add('meera', id, 'karan'));
    await yes(data.editTask(as('arjun'), await person('arjun'), await taskOf(id, t), { ...task, priority: 'high', assigneeId: 'sameer' }, await person('sameer'))); await yes(status('sameer', id, t, 'doing'));
    const h = await yes(add('ananya', id, 'ananya')); await yes(add('ananya', id, 'zoya')); await no(add('ananya', id, 'karan'));
    await no(data.editTask(as('ananya'), await person('ananya'), await taskOf(id, t), { ...task, title: 'Not theirs', assigneeId: 'sameer' }, await person('sameer'))); await yes(data.editTask(as('ananya'), await person('ananya'), await taskOf(id, h), { ...task, assigneeId: 'zoya' }, await person('zoya')));
    await yes(data.deleteTask(as('meera'), await person('meera'), await taskOf(id, t))); await no(add('rohan', id, 'zoya'));
    const by = (w: string, v: string) => getDocs(query(collectionGroup(as(w), 'tasks'), where('createdBy', '==', v)));
    expect((await yes(by('ananya', 'ananya'))).size).toBe(2); await no(by('zoya', 'ananya'));
  });
  test('the agency log cannot be forged or changed', async () => {
    const line = { projectId: null, projectName: '', actorId: 'zoya', actorName: 'Zoya Ali', actorManagerIds: ['sameer'], text: 'did a thing', createdAt: serverTimestamp() };
    const ref = doc(as('zoya'), 'activity', 'x'); await yes(setDoc(ref, line)); await no(updateDoc(ref, { text: 'other' })); await no(deleteDoc(ref));
    await no(setDoc(doc(as('zoya'), 'activity', 'y'), { ...line, actorId: 'meera' })); await no(getDoc(doc(as('harsh'), 'activity', 'x')));
    expect((await yes(getDocs(query(collectionGroup(as('sameer'), 'activity'), where('actorManagerIds', 'array-contains', 'sameer'))))).size).toBe(1);
  });
  test('people set only their own picture; management can only remove one', async () => {
    const pic = 'data:image/jpeg;base64,/9j/4AAQ+w=='; const mine = (who: string, id: string, photo: unknown) => updateDoc(doc(as(who), 'users', id), { photo });
    await yes(data.setPhoto(as('zoya'), 'zoya', pic, pic + 'AAAA')); const big = (who: string, id = 'zoya') => doc(as(who), 'photos', id); expect((await yes(getDoc(big('harsh')))).data()!.large).toBe(pic + 'AAAA'); await no(getDocs(collection(as('harsh'), 'photos')));
    for (const who of ['harsh', 'sameer', 'meera']) await no(setDoc(big(who), { small: pic, large: pic })); for (const bad of [{ small: pic + 'BB', large: pic }, { small: pic, large: 'https://example.com/a.jpg' }, { small: pic, large: 'data:image/jpeg;base64,' + 'A'.repeat(150000) }, { small: pic, large: pic, note: 'x' }, { large: pic }]) await no(setDoc(big('zoya'), bad)); await no(deleteDoc(big('harsh')));
    await yes(data.setPhoto(as('zoya'), 'zoya', '')); expect((await yes(getDoc(big('harsh')))).exists()).toBe(false); await yes(data.setPhoto(as('zoya'), 'zoya', pic, pic)); await yes(deleteDoc(big('meera'))); await no(mine('harsh', 'zoya', pic)); await no(mine('meera', 'zoya', pic + 'AA'));
    for (const bad of ['https://example.com/a.jpg', 'data:image/svg+xml;base64,AAAA', 5, 'data:image/jpeg;base64,' + 'A'.repeat(40000)]) await no(mine('zoya', 'zoya', bad));
    await no(updateDoc(doc(as('zoya'), 'users', 'zoya'), { photo: '', jobTitle: 'Boss' })); await no(updateDoc(doc(as('zoya'), 'users', 'zoya'), { role: 'management' }));
    const z = await person('zoya'); await yes(updateDoc(doc(as('meera'), 'users', 'zoya'), { jobTitle: z.jobTitle })); await yes(mine('meera', 'zoya', ''));
  });
  test('every service, platform and type of work in the app is allowed, and nothing else', async () => {
    await yes(start('meera', 'sameer', { ...brand, services: SERVICES, platforms: PLATFORMS, monthly: Object.fromEntries(OUTPUTS.map((o) => [o.id, 31])) }));
    for (const u of Object.values(USUAL)) for (const k of Object.keys(u)) expect(OUTPUTS.map((o) => o.id)).toContain(k);
    for (const o of OUTPUTS) { expect(o.kinds).toContain(o.make[0]); for (const k of o.kinds) expect(workOf(k), k).toBeTruthy(); }
    await no(start('meera', 'sameer', { ...brand, platforms: ['MySpace'] })); expect(Object.keys(USUAL).sort()).toEqual([...SERVICES].sort()); expect(Object.keys(PLANS).sort()).toEqual([...SERVICES].sort());
    const me = await person('zoya'), make = (kind: string, platform = '', list?: string[]) => data.addTask(as('zoya'), me, null, { ...task, assigneeId: 'zoya', kind, platform }, me, list, undefined, true);
    for (const w of WORK) await yes(make(w.id, w.on, w.steps));
    for (const x of PLATFORMS) await yes(make('', x));
    await no(make('invoice')); await no(make('reel', 'MySpace'));
    for (const [title, kind, on] of Object.values(PLANS).flat()) { expect(workOf(kind), title).toBeTruthy(); expect(['', ...PLATFORMS]).toContain(on); }
  });
  test('management can type a service that is not on the list', async () => {
    const of = (services: unknown) => start('meera', 'sameer', { ...brand, services } as typeof brand), many = (n: number) => Array.from({ length: n }, (_, i) => `Service ${i}`);
    await yes(of(['SEO', 'Influencer marketing'])); await yes(of(many(10)));
    for (const bad of [[], ['A'], ['x'.repeat(51)], ['SEO', 'SEO'], many(11), [...many(9), 5], ['SEO', 12345], ['SEO', { x: 1 }], ['One\nTwo'.repeat(20)], 'SEO']) await no(of(bad));
  });
  test('a brand keeps a small logo and links to its own pages', async () => {
    const logo = 'data:image/jpeg;base64,/9j/4AAQ+w==', links = Object.fromEntries(PLATFORMS.map((x) => [x, 'https://example.com/' + 'a'.repeat(270)]));
    const of = (v: object) => start('meera', 'sameer', { ...brand, ...v } as typeof brand); await yes(of({ logo, links })); await yes(of({ logo: '', links: {} })); await yes(of({ links: { Website: 'http://old-site.example' } }));
    const badLinks = [{ MySpace: 'https://a.example' }, { Website: 'javascript:alert(1)' }, { Website: '' }, { Website: 5 }, { Website: 'https://' + 'a'.repeat(2000) }, { Website: 'https://a.example x' }, { Website: 'https://a.example\nhttps://b.example' }, { Instagram: 'https://a.example', Website: 'no' }, 'https://a.example'];
    for (const l of badLinks) await no(of({ links: l })).catch(() => { throw new Error(`accepted ${JSON.stringify(l).slice(0, 80)}`); }); for (const l of ['https://example.com/a.jpg', 'data:image/svg+xml;base64,AAAA', 5, 'data:image/jpeg;base64,' + 'A'.repeat(24000)]) await no(of({ logo: l }));
    const id = await live(), set = async (who: string, v = { logo, links }) => data.setPages(as(who), await person(who), await project(id), v);
    for (const n of [32, -1, 1.5, '5', null, true]) await no(of({ monthly: { reels: 4, seo: n } })); await yes(of({ monthly: {} }));
    await yes(set('sameer')); await yes(set('meera')); await no(set('zoya')); await no(set('priya')); await no(set('sameer', { logo: 'x', links: {} }));
    await no(updateDoc(doc(as('sameer'), 'projects', id), { links: {}, name: 'New name' }));
    // The longest links and every kind of change still fit the limit on rule size.
    await yes(data.editBrand(as('meera'), await person('meera'), await project(id), { ...brand, logo, links, services: Array.from({ length: 10 }, (_, i) => `Service ${i}`), platforms: PLATFORMS, monthly: Object.fromEntries(OUTPUTS.map((o) => [o.id, 31])) } as typeof brand, client));
  });
  test('the manager changes the monthly deliverables and adds their own', async () => {
    const own = { 'own:Podcast episodes': 4 }, of = (monthly: object) => start('meera', 'sameer', { ...brand, monthly } as typeof brand);
    await yes(of(own)); await yes(of({ ...Object.fromEntries(OUTPUTS.map((o) => [o.id, 31])), ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`own:Deliverable ${i}`, 31])) }));
    for (const m of [{ 'own:': 1 }, { 'own:x': 1 }, { 'own:Fine': '3' }, { 'own:Fine': 32 }, { Podcasts: 2 }, { ['own:' + 'a'.repeat(41)]: 1 }, Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`own:Deliverable ${i}`, 1]))]) await no(of(m));
    const id = await live(), set = async (who: string, m: Record<string, number>) => data.setMonthly(as(who), await person(who), await project(id), m);
    await yes(set('sameer', { ...own, reels: 3 })); expect((await project(id)).monthly).toEqual({ ...own, reels: 3 }); await yes(set('meera', own)); await no(set('zoya', own)); await no(set('priya', own)); await no(set('sameer', { money: 5 }));
    await no(updateDoc(doc(as('sameer'), 'projects', id), { monthly: own, services: ['Other'] })); await no(updateDoc(doc(as('meera'), 'projects', id), { dueDate: '2030-01-01' }));
    // Its tasks count towards it, and the manager checks them.
    await data.addTask(as('sameer'), await person('sameer'), await project(id), { ...task, assigneeId: 'zoya', kind: 'own:Podcast episodes' }, await person('zoya'), []);
    const now = await project(id), key = Object.keys(now.tasks).find((k) => now.tasks[k].k === 'own:Podcast episodes')!; expect(monthOf(now, '2029-12').find((x) => x.o.id === 'own:Podcast episodes')).toMatchObject({ want: 4, planned: 1, done: 0 });
    await no(data.setTaskStatus(as('zoya'), await person('zoya'), await taskOf(id, key), 'done')); await yes(data.setTaskStatus(as('zoya'), await person('zoya'), await taskOf(id, key), 'review')); await yes(data.setTaskStatus(as('sameer'), await person('sameer'), await taskOf(id, key), 'done'));
    // Taking it off the list keeps the finished work.
    await yes(set('sameer', {})); expect(monthOf(await project(id), '2029-12').find((x) => x.o.id === 'own:Podcast episodes')).toMatchObject({ want: 0, planned: 1, done: 1 });
  });
  test('typed links become full ones, and a link to the wrong place is caught', () => {
    expect(pageLink('Instagram', ' @bloom ')).toBe('https://www.instagram.com/bloom'); expect(pageLink('YouTube', '@bloom')).toBe('https://www.youtube.com/@bloom'); expect(pageLink('Website', 'bloom.example')).toBe('https://bloom.example'); expect(pageLink('Website', 'HTTP://bloom.example')).toBe('http://bloom.example'); expect(pageLink('Facebook', '')).toBe('');
    for (const [on, s] of [['Instagram', 'instagram.com/a'], ['Facebook', 'https://m.facebook.com/a'], ['YouTube', 'youtu.be/a'], ['LinkedIn', 'in.linkedin.com/company/a'], ['Google', 'https://maps.app.goo.gl/a'], ['Google', 'google.co.in/maps/a'], ['Website', 'https://a.co.in']]) expect(pageProblem(on, s), s).toBe('');
    for (const [on, s] of [['Instagram', 'facebook.com/a'], ['Facebook', 'notfacebook.com/a'], ['Website', 'hello'], ['Website', 'two words.com'], ['Google', 'evilgoogle.com'], ['Website', 'javascript:alert(1)'], ['Instagram', 'bloomcafe']]) expect(pageProblem(on, s), s).not.toBe('');
  });
  test('money cannot be saved with a brand', async () => {
    await no(data.addBrand(as('meera'), await person('meera'), brand, { ...client, value: '100' } as typeof client, await person('sameer')));
    await no(start('meera', 'sameer', { ...brand, price: '100' } as typeof brand));
  });
  test('the person doing a task cannot change its type or platform', async () => {
    const id = await live(), t = await add('sameer', id, 'zoya'), at = (who: string) => doc(as(who), 'projects', id, 'tasks', t);
    await no(updateDoc(at('zoya'), { kind: 'reel' })); await no(updateDoc(at('zoya'), { platform: 'YouTube' }));
    await yes(data.editTask(as('sameer'), await person('sameer'), await taskOf(id, t), { ...task, assigneeId: 'zoya', kind: 'reel', platform: 'Instagram' }, await person('zoya')));
  });
  test('malformed brands are refused', async () => {
    await no(start('meera', 'sameer', { ...brand, services: [{ x: 1 }] as unknown as string[] }));
  });
});

describe('creative reviews', () => {
  const make = async (who: string, pid: string, to: string, kind = 'reel') => data.addTask(as(who), await person(who), await project(pid), { ...task, kind, assigneeId: to }, await person(to), [], undefined, true);
  const edit = async (who: string, pid: string, id: string, f: object) => data.editTask(as(who), await person(who), await taskOf(pid, id), { ...task, assigneeId: 'zoya', kind: 'reel', ...f }, await person('zoya'));
  const said = (pid: string, id: string) => admin(async (db) => (await getDocs(collection(db, 'projects', pid, 'tasks', id, 'comments'))).docs.map((d) => d.data()));
  test('sent, sent back, sent again, approved', async () => {
    const id = await live(), t = await make('sameer', id, 'zoya');
    await yes(status('zoya', id, t, 'doing')); await no(status('zoya', id, t, 'done'));
    await yes(status('zoya', id, t, 'review', 'First cut https://x.y/1')); const sent = (await taskOf(id, t)).sentAt; expect(sent).toBeTruthy();
    for (const w of ['zoya', 'ananya', 'karan']) { await no(status(w, id, t, 'done')); await no(status(w, id, t, 'changes', 'Mine')); }
    await yes(status('sameer', id, t, 'changes', 'Shorter, please')); await no(status('zoya', id, t, 'done'));
    await yes(status('zoya', id, t, 'review', 'Shorter now')); await yes(status('meera', id, t, 'done'));
    expect((await taskOf(id, t)).status).toBe('done'); expect((await project(id)).tasks[t].s).toBe('done'); expect((await said(id, t)).filter((c) => c.about).length).toBeGreaterThanOrEqual(3);
  });
  test('only creative work on a brand needs it, and the manager finishes their own', async () => {
    const id = await live();
    for (const w of WORK) { const t = await make('sameer', id, 'zoya', w.id); await (CHECKED.includes(w.id) ? no : yes)(status('zoya', id, t, 'done')); }
    const own = await make('sameer', id, 'sameer'); await yes(status('sameer', id, own, 'done'));
    const me = await person('zoya'), a = await data.addTask(as('zoya'), me, null, { ...task, kind: 'reel', assigneeId: 'zoya' }, me, [], undefined, true); await yes(data.setTaskStatus(as('zoya'), me, await loose(a), 'done'));
  });
  test('the review cannot be stepped around', async () => {
    const id = await live(), mine = await make('zoya', id, 'zoya'), other = await make('zoya', id, 'zoya', '');
    await no(status('zoya', id, mine, 'done')); await no(edit('zoya', id, mine, { kind: '' })); await no(edit('zoya', id, mine, { kind: 'replies' }));
    await yes(status('zoya', id, other, 'done')); await no(edit('zoya', id, other, { kind: 'reel' }));
    const z = as('zoya'), b = writeBatch(z); b.update(doc(z, 'projects', id, 'tasks', mine), { status: 'done', completedAt: serverTimestamp() });
    b.update(doc(z, 'projects', id), { [`tasks.${mine}`]: { s: 'done', d: task.dueDate, a: 'zoya', k: 'reel', p: '' }, lastTaskId: mine, updatedAt: serverTimestamp() }); await no(b.commit());
    await no(updateDoc(doc(z, 'projects', id, 'tasks', mine), { sentAt: new Date('2020-01-01') }));
    await no(setDoc(doc(z, 'projects', id, 'tasks', mine, 'comments', 'x'), { authorId: 'zoya', authorName: 'Zoya Ali', text: 'Approved', about: 'done', createdAt: serverTimestamp() }));
  });
  test('only finished posts are marked as posted, by the people on the brand', async () => {
    const id = await live(), t = await make('sameer', id, 'zoya'); const post = async (w: string, link = '', on = '2026-12-01', x = t) => data.setPosted(as(w), await person(w), await taskOf(id, x), on, link);
    await no(post('sameer')); await status('sameer', id, t, 'done');
    await no(post('karan')); await no(post('zoya', 'javascript:alert(1)')); await no(post('zoya', '', 'soon'));
    await yes(post('zoya', 'https://www.instagram.com/reel/1')); expect((await taskOf(id, t)).liveLink).toContain('instagram'); expect((await project(id)).tasks[t].p).toBe('2026-12-01');
    await yes(post('sameer', '', '')); expect((await project(id)).tasks[t].p).toBe('');
    const d = await make('sameer', id, 'zoya', 'design'); await status('sameer', id, d, 'done'); await no(post('sameer', '', '2026-12-01', d));
    for (const k of POSTS) { expect(CHECKED).toContain(k); const x = await make('sameer', id, 'zoya', k); await status('sameer', id, x, 'done'); await yes(post('sameer', '', '2026-12-01', x)); }
    await yes(post('sameer')); await yes(edit('sameer', id, t, { kind: 'design' })); expect((await project(id)).tasks[t].p).toBe(''); // No longer a post, so no longer posted.
  });
});

describe('meeting notes and reports', () => {
  const notes = { day: '2026-12-01', team: ['sameer', 'zoya'], client: 'The owner', notes: 'Talked about reels.', decided: 'Two a week.', steps: [{ id: 'a', t: 'Shoot the reel', a: '', d: '', task: '' }] };
  const save = async (w: string, pid: string, old: Meeting | null = null, f: object = {}) => data.saveMeeting(as(w), await person(w), await project(pid), old, { ...notes, ...f });
  test('the team writes notes, everyone on the brand reads them', async () => {
    const id = await live(), m = await yes(save('zoya', id)) as Meeting; const read = (w: string) => getDocs(collection(as(w), 'projects', id, 'meetings'));
    for (const w of ['sameer', 'zoya', 'ananya', 'meera']) expect((await yes(read(w))).size).toBe(1); for (const w of ['karan', 'divya', 'rohan']) await no(read(w));
    await no(save('ananya', id)); await no(save('karan', id)); await no(save('sameer', id, null, { notes: '' })); await no(save('sameer', id, null, { day: 'today' }));
    await yes(save('sameer', id, m, { decided: 'Three a week.' })); await no(updateDoc(doc(as('sameer'), 'projects', id, 'meetings', m.id), { authorName: 'Someone' }));
    const del = async (w: string) => data.deleteMeeting(as(w), await person(w), await project(id), m); await no(del('ananya')); await no(del('karan')); await yes(del('sameer'));
  });
  test('a next step becomes a task once', async () => {
    const id = await live(), m = await save('sameer', id); const after = await yes(data.stepToTask(as('sameer'), await person('sameer'), await project(id), m, 'a', await person('zoya'), '2026-12-09')) as Meeting;
    const t = await taskOf(id, after.steps[0].task); expect([t.title, t.assigneeId, t.dueDate]).toEqual(['Shoot the reel', 'zoya', '2026-12-09']);
  });
  test('reports: every result in the app is allowed, and nothing else', async () => {
    const id = await live(); const results = Object.fromEntries(Object.entries(RESULTS).flatMap(([x, l]) => l.map((n) => [resultKey(x, n), 12]))); const put = async (w: string, r: object = results, month = '2026-12') => data.saveReport(as(w), await person(w), await project(id), month, { summary: 'Good', next: '', results: r as Record<string, number> });
    await yes(put('sameer')); await yes(put('zoya')); await yes(put('meera')); await no(put('ananya')); await no(put('karan'));
    for (const bad of [{ Money: 5 }, { 'Instagram: Followers': 'lots' }, { 'Instagram: Followers': -1 }]) await no(put('sameer', bad)); await no(put('sameer', results, '2026-13'));
    await yes(getDoc(doc(as('ananya'), 'projects', id, 'reports', '2026-12'))); await no(getDoc(doc(as('karan'), 'projects', id, 'reports', '2026-12')));
  });
});
