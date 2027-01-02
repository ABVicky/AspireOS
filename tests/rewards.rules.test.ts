// Who may see and change reward points. The points are only fair if nobody can write their own.
import { readFileSync } from 'node:fs';
import { assertFails as no, assertSucceeds as yes, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import * as data from '../src/data';
import { USUAL_RULES } from '../src/score';
import type { Ask, Person, Project, RewardRules, Task } from '../src/types';
// @ts-expect-error plain JS helper
import { seedPeople } from '../scripts/seed.mjs';
let env: RulesTestEnvironment;
const as = (id: string) => env.authenticatedContext(id, { email: `${id}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
async function admin<T>(fn: (db: Firestore) => Promise<T>) { let out: T; await env.withSecurityRulesDisabled(async (c) => { out = await fn(c.firestore() as unknown as Firestore); }); return out!; }
const get = <T>(...path: string[]) => admin(async (db) => { const s = await getDoc(doc(db, path[0], ...path.slice(1))); return { ...s.data(), id: s.id } as T; });
const person = (id: string) => get<Person>('users', id), project = () => get<Project>('projects', 'x'), brandTask = (id: string) => get<Task>('projects', 'x', 'tasks', id);
const india = (n = 0) => new Date(Date.now() + 330 * 6e4 + n * 864e5).toISOString().slice(0, 10), TODAY = india(), MONTH = TODAY.slice(0, 7);
const f = { title: 'Do it', details: '', dueDate: '2029-12-01', priority: 'normal' as const, kind: '', platform: '' };
const rules: RewardRules = { ...USUAL_RULES, start: TODAY, checksFrom: TODAY, team: ['fatima'] };
const add = async (who: string, to: string, kind = '') => data.addTask(as(who), await person(who), await project(), { ...f, kind, assigneeId: to }, await person(to), [], undefined, true);
const move = async (who: string, t: Task, s: Task['status'], o = {}) => data.setTaskStatus(as(who), await person(who), t, s, '', o);
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-rewards', firestore: { host: '127.0.0.1', port: Number(process.env.DB_PORT ?? 8080), rules: readFileSync('firestore.rules', 'utf8') } }); });
beforeEach(async () => {
  await env.clearFirestore(); await admin(seedPeople);
  await admin(async (db) => { const m = (id: string, kind: string) => ({ [id]: { name: id, departmentId: 'social', kind, joinedAt: null } }); await setDoc(doc(db, 'projects', 'x'), { name: 'X', stage: 'active', ownerIds: ['sameer'], memberIds: ['sameer', 'zoya', 'ananya'], members: { ...m('sameer', 'owner'), ...m('zoya', 'employee'), ...m('ananya', 'helper') }, tasks: {}, lastTaskId: null, monthly: {}, updatedAt: null, completedAt: null }); });
  await data.saveRules(as('meera'), await person('meera'), rules);
});
afterAll(() => env.cleanup());

test('only management sets the rules, and the start cannot be moved later', async () => {
  for (const w of ['sameer', 'zoya', 'fatima']) await no(data.saveRules(as(w), await person(w), rules)); await yes(data.saveRules(as('meera'), await person('meera'), { ...rules, least: 3 }));
  for (const bad of [{ start: india(-9) }, { checksFrom: india(-1) }, { weights: { time: 90, quality: 30, daily: 20 } }, { awards: { performance: 500 } }, { points: { ...rules.points, missed: 10 } }]) await no(data.saveRules(as('meera'), await person('meera'), { ...rules, ...bad }));
});
test('how often work came back is counted by itself, and nobody can change it', async () => {
  const id = await add('sameer', 'zoya', 'reel'); await yes(move('zoya', await brandTask(id), 'review')); let t = await brandTask(id); expect(t.firstSent).toBeTruthy(); await no(updateDoc(doc(as('zoya'), 'projects', 'x', 'tasks', id), { firstSent: null }));
  await yes(move('sameer', t, 'changes')); t = await brandTask(id); expect(t.returns).toBe(1); await no(updateDoc(doc(as('zoya'), 'projects', 'x', 'tasks', id), { returns: 0 }));
  // Only a manager can take a mistaken 'In changes' back, and then it does not count.
  await no(data.setTaskStatus(as('zoya'), await person('zoya'), { ...t, assigneeId: 'x' } as never, 'review', '', { undo: true })); await yes(data.setTaskStatus(as('sameer'), await person('sameer'), t, 'review', '', { undo: true })); t = await brandTask(id); expect(t.returns).toBe(0); await yes(move('sameer', t, 'changes')); t = await brandTask(id);
  await yes(move('zoya', t, 'review')); await yes(move('sameer', await brandTask(id), 'changes', { fair: false })); expect((await brandTask(id)).returns).toBe(1); await yes(move('zoya', await brandTask(id), 'review')); await yes(move('sameer', await brandTask(id), 'done')); await no(updateDoc(doc(as('sameer'), 'projects', 'x', 'tasks', id), { okBy: 'sameer' }));
  const own = await add('zoya', 'zoya'); await yes(move('zoya', await brandTask(own), 'done')); // Work without a review needs nobody else.
});
test('moving your own due date keeps the agreed one, a manager moves both', async () => {
  const id = await add('zoya', 'zoya'), me = await person('zoya'); await yes(data.editTask(as('zoya'), me, await brandTask(id), { ...f, assigneeId: 'zoya', dueDate: '2030-01-01' }, me)); expect((await brandTask(id)).agreedDue).toBe('2029-12-01');
  await no(updateDoc(doc(as('zoya'), 'projects', 'x', 'tasks', id), { agreedDue: '2030-01-01' })); await no(data.editTask(as('zoya'), me, await brandTask(id), { ...f, assigneeId: 'zoya', dueDate: '2030-02-01' }, me, true)); await no(updateDoc(doc(as('zoya'), 'projects', 'x', 'tasks', id), { size: 'large' }));
  await yes(data.editTask(as('sameer'), await person('sameer'), await brandTask(id), { ...f, assigneeId: 'zoya', dueDate: '2030-03-01', size: 'large' }, me, true)); expect(await brandTask(id)).toMatchObject({ agreedDue: '2030-03-01', size: 'large' });
  await yes(data.editTask(as('sameer'), await person('sameer'), await brandTask(id), { ...f, assigneeId: 'ananya', dueDate: '2030-03-01' }, await person('ananya'), true));
});
test('older tasks, saved before rewards, still move, get approved and get new dates', async () => {
  await admin(async (db) => { await setDoc(doc(db, 'projects', 'x', 'tasks', 'old'), { ...f, kind: 'reel', projectId: 'x', projectName: 'X', assigneeId: 'zoya', assigneeName: 'Zoya Ali', assigneeManagerIds: ['sameer'], createdBy: 'sameer', createdByName: 'Sameer Khan', status: 'todo', steps: [], comments: 0, createdAt: null, completedAt: null, sentAt: null, postedOn: '', liveLink: '' }); });
  await yes(move('zoya', await brandTask('old'), 'doing')); await yes(move('zoya', await brandTask('old'), 'review')); await yes(move('sameer', await brandTask('old'), 'done'));
  await yes(data.editTask(as('sameer'), await person('sameer'), await brandTask('old'), { ...f, kind: 'reel', assigneeId: 'zoya', dueDate: '2030-01-01' }, await person('zoya'), true));
});
test('a daily update is for yourself, for today, once', async () => {
  const z = await person('zoya'), s = await person('sameer'); await yes(data.checkIn(as('zoya'), z, TODAY, 3, [])); await no(data.checkIn(as('zoya'), z, TODAY, 3, [])); for (const d of [india(-1), india(1)]) await no(data.checkIn(as('harsh'), await person('harsh'), d, 3, [])); await no(data.checkIn(as('sameer'), z, TODAY, 3, []));
  await no(updateDoc(doc(as('zoya'), 'checks', `zoya_${MONTH}`), { [`days.${india(-1)}`]: { at: null, n: 1, notes: [] } })); await no(deleteDoc(doc(as('zoya'), 'checks', `zoya_${MONTH}`))); await yes(getDoc(doc(as('sameer'), 'checks', `zoya_${MONTH}`))); await no(getDoc(doc(as('priya'), 'checks', `zoya_${MONTH}`))); void s;
});
test('nobody can write points by hand, not even management', async () => { for (const w of ['meera', 'sameer', 'zoya', 'fatima']) { await no(setDoc(doc(as(w), 'points', 'p1'), { personId: 'zoya', managerIds: ['sameer'], month: MONTH, kind: 'praise', n: 20 })); await no(getDocs(collection(as(w), 'points'))); } });
test('more time: asked by the person, agreed by the brand\'s manager, and the date moves with it', async () => {
  const id = await add('sameer', 'zoya'), z = await person('zoya'), t = await brandTask(id); await no(data.askTime(as('harsh'), await person('harsh'), await project(), t, '2030-01-01', 'Waiting for photos')); await no(data.askTime(as('zoya'), z, await project(), t, '2029-01-01', 'Waiting for photos')); await yes(data.askTime(as('zoya'), z, await project(), t, '2030-01-01', 'Waiting for photos'));
  const a = await admin(async (db) => { const d = (await getDocs(collection(db, 'asks'))).docs[0]; return { ...d.data(), id: d.id } as Ask; }); await yes(getDocs(query(collection(as('sameer'), 'asks'), where('to', 'array-contains', 'sameer'), where('status', '==', 'open'))));
  for (const w of ['zoya', 'priya']) await no(data.answerAsk(as(w), await person(w), a, true, '', t)); await yes(data.answerAsk(as('sameer'), await person('sameer'), a, true, 'Fine', t)); expect(await brandTask(id)).toMatchObject({ dueDate: '2030-01-01', agreedDue: '2030-01-01' }); expect((await project()).tasks[id].d).toBe('2030-01-01'); await no(data.answerAsk(as('sameer'), await person('sameer'), a, false, '', t));
});
test('leave is set by a manager or HR, not by the person', async () => { const z = await person('zoya'); for (const w of ['sameer', 'meera', 'fatima']) await yes(data.addLeave(as(w), await person(w), z, TODAY, india(2))); for (const w of ['zoya', 'priya']) await no(data.addLeave(as(w), await person(w), z, TODAY, TODAY)); await no(data.addLeave(as('fatima'), await person('fatima'), await person('fatima'), TODAY, TODAY)); });
test('each Monday: only management\'s app saves the results, and a final month stays as it is', async () => {
  const r = { time: 90, quality: 80, daily: 70, score: 83, points: 120, done: 9, missed: 0, events: [] }, z = await person('zoya'), old = '2026-01'; const save = (w: string, x = {}, m = old) => data.publish(as(w), m, { places: { zoya: { p: 1, of: 2 } }, top: {}, winners: { performance: 'zoya' }, week: '2026-01-26', final: false, ...x }, [{ person: z, r }]);
  for (const w of ['sameer', 'zoya', 'fatima']) await no(save(w)); await yes(save('meera')); await yes(save('meera')); await no(save('meera', { week: '2026-01-19' })); await no(save('meera', { final: true })); await no(save('meera', { week: india(3) })); await no(save('meera', {}, '2026-02'));
  await yes(getDoc(doc(as('zoya'), 'results', `${old}_zoya`))); await yes(getDoc(doc(as('sameer'), 'results', `${old}_zoya`))); await no(getDoc(doc(as('harsh'), 'results', `${old}_zoya`))); await yes(getDoc(doc(as('harsh'), 'boards', old)));
  await no(updateDoc(doc(as('zoya'), 'boards', old), { winners: { performance: 'harsh' } })); await yes(save('meera', { week: '2026-02-02', final: true })); await no(save('meera', { week: '2026-02-09', final: true })); await no(updateDoc(doc(as('meera'), 'results', `${old}_zoya`), { points: 999 }));
});
test('quarterly ratings: the manager gives one, management the other, the person sees neither', async () => {
  const z = await person('zoya'), go = async (w: string, to: Person, by: 'manager' | 'management') => data.rate(as(w), await person(w), '2026-Q4', to, by, { n: 80, note: '' }); await yes(go('sameer', z, 'manager')); await no(go('sameer', z, 'management')); await yes(go('meera', z, 'management')); await no(go('meera', z, 'manager')); await no(go('zoya', z, 'manager')); await yes(go('meera', await person('sameer'), 'manager'));
  await no(getDoc(doc(as('zoya'), 'reviews', '2026-Q4_zoya'))); await yes(getDoc(doc(as('sameer'), 'reviews', '2026-Q4_zoya'))); await yes(getDoc(doc(as('fatima'), 'reviews', '2026-Q4_zoya')));
  for (const [w, mine] of [['sameer', true], ['fatima', false], ['meera', false]] as const) await yes(getDocs(query(collection(as(w), 'reviews'), ...(mine ? [where('managerIds', 'array-contains', w)] : []), where('quarter', '==', '2026-Q4')))); await no(getDocs(query(collection(as('harsh'), 'reviews'), where('quarter', '==', '2026-Q4'))));
});
test('with two managers, each gives their own rating, both see the record, and either can agree to more time', async () => {
  await data.checkIn(as('zoya'), await person('zoya'), TODAY, 1, []); await yes(data.setManagers(as('meera'), await person('zoya'), ['sameer', 'priya'])); const z = await person('zoya'), rate = async (w: string, n: number) => data.rate(as(w), await person(w), '2026-Q4', z, 'manager', { n, note: '' });
  await yes(rate('sameer', 80)); await yes(rate('priya', 60)); await yes(rate('sameer', 90)); await no(rate('divya', 10)); const v = await get<{ managers: Record<string, { n: number }> }>('reviews', '2026-Q4_zoya'); expect([v.managers.sameer.n, v.managers.priya.n]).toEqual([90, 60]);
  await no(updateDoc(doc(as('priya'), 'reviews', '2026-Q4_zoya'), { 'managers.sameer.n': 5 })); await no(updateDoc(doc(as('meera'), 'reviews', '2026-Q4_zoya'), { 'managers.sameer.n': 5 })); for (const w of ['sameer', 'priya']) { await yes(getDoc(doc(as(w), 'checks', `zoya_${MONTH}`))); await yes(data.addLeave(as(w), await person(w), z, india(5), india(6))); }
  const id = await data.addTask(as('priya'), await person('priya'), null, { ...f, dueDate: india(1), assigneeId: 'zoya' }, z), t = await get<Task>('tasks', id); await yes(data.askTime(as('zoya'), z, undefined, t, india(3), 'Waiting for photos'));
  const a = await admin(async (db) => { const d = (await getDocs(collection(db, 'asks'))).docs[0]; return { ...d.data(), id: d.id } as Ask; }); expect(a.to).toEqual(['sameer', 'priya']); await no(data.answerAsk(as('divya'), await person('divya'), a, true, '', t)); await yes(data.answerAsk(as('sameer'), await person('sameer'), a, true, '', t)); expect((await get<Task>('tasks', id)).dueDate).toBe(india(3));
});
test('someone\'s record follows them to a new manager', async () => {
  const z = await person('zoya'); await data.checkIn(as('zoya'), z, TODAY, 1, []);
  const { id: _, ...rest } = z; await yes(data.updatePerson(as('meera'), z, { ...rest, departmentId: 'performance', managerIds: ['priya'] })); await yes(getDoc(doc(as('priya'), 'checks', `zoya_${MONTH}`))); await no(getDoc(doc(as('sameer'), 'checks', `zoya_${MONTH}`)));
});
