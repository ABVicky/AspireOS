// Changing several tasks at once: who may change what, and what is left out.
import { describe, expect, test } from 'vitest';
import { after, canSelect, canUndo, preview, takers } from '../src/bulk';
import type { Person, Project, Task } from '../src/types';
const person = (id: string, role: string, managerIds: string[] = [], active = true) => ({ id, name: id, role, managerIds, active, departmentId: 'x' }) as unknown as Person;
const boss = person('boss', 'management'), lead = person('lead', 'manager'), other = person('other', 'manager'), ana = person('ana', 'employee', ['lead']), ben = person('ben', 'employee', ['lead']), cy = person('cy', 'employee', ['other']), gone = person('gone', 'employee', ['lead'], false), all = [boss, lead, other, ana, ben, cy, gone];
const brand = (id: string, memberIds: string[], ownerIds = ['lead'], stage = 'active') => ({ id, name: id, stage, memberIds, ownerIds, members: {} }) as unknown as Project;
const one = brand('one', ['lead', 'ana', 'ben', 'gone']), two = brand('two', ['other', 'cy', 'ana'], ['other']), closed = brand('closed', ['lead', 'ana'], ['lead'], 'completed'), brands = new Map([one, two, closed].map((p) => [p.id, p]));
const task = (o: object = {}) => ({ id: 't', projectId: 'one', title: 'T', assigneeId: 'ana', assigneeName: 'ana', assigneeManagerIds: ['lead'], createdBy: 'lead', status: 'todo', dueDate: '2027-01-30', priority: 'normal', ...o }) as unknown as Task;
const may = (me: Person, o: object = {}) => { const t = task(o); return canSelect(brands.get(t.projectId ?? ''), me, t); }, name = (id: string) => id;
describe('who can select a task', () => {
  test('management and the brand\'s manager can', () => { expect(may(boss)).toBe(true); expect(may(lead)).toBe(true); });
  test('the manager of another brand cannot', () => expect(may(other)).toBe(false));
  test('the person doing it cannot, unless they created it', () => { expect(may(ana)).toBe(false); expect(may(ana, { createdBy: 'ana' })).toBe(true); });
  test('nobody can change finished work or a closed brand', () => { expect(may(boss, { status: 'done' })).toBe(false); expect(may(boss, { projectId: 'closed' })).toBe(false); });
  test('agency work: its manager can, a colleague cannot', () => { expect(may(lead, { projectId: null })).toBe(true); expect(may(ben, { projectId: null })).toBe(false); });
});
describe('who can take the tasks', () => {
  const who = (me: Person, ...l: object[]) => takers(l.map(task), brands, me, all).map((x) => x.id).sort();
  test('only active people of the brand', () => expect(who(boss, {})).toEqual(['ana', 'ben', 'lead']));
  test('only people who are on every brand', () => expect(who(boss, {}, { projectId: 'two' })).toEqual(['ana']));
  test('tasks this person cannot change do not shorten the list', () => expect(who(lead, {}, { projectId: 'two' })).toEqual(['ana', 'ben', 'lead']));
  test('a manager gives agency work only to their own people', () => expect(who(lead, { projectId: null })).toEqual(['ana', 'ben', 'lead']));
  test('private tasks are never given away', () => expect(who(ana, { own: true, assigneeId: 'ana', createdBy: 'ana' })).toEqual([]));
});
describe('the preview', () => {
  const see = (o: object, c: Parameters<typeof preview>[1], me = lead) => preview(task(o), c, one, me, name);
  test('moving crosses the end of a month, both ways', () => { expect(after(task(), { kind: 'move', days: 3 }).dueDate).toBe('2027-02-02'); expect(after(task({ dueDate: '2027-03-01' }), { kind: 'move', days: -1 }).dueDate).toBe('2027-02-28'); });
  test('only the chosen value changes', () => expect(after(task(), { kind: 'priority', to: 'urgent' })).toEqual({ assigneeId: 'ana', dueDate: '2027-01-30', priority: 'urgent' }));
  test('a task that already has the value is left out', () => { expect(see({}, { kind: 'who', id: 'ana' }).skip).toBe('Already assigned to ana.'); expect(see({}, { kind: 'priority', to: 'normal' }).skip).toMatch(/^Already/); expect(see({}, { kind: 'due', day: '2027-01-30' }).skip).toMatch(/^Already due/); });
  test('a task that was finished meanwhile is left out', () => expect(see({ status: 'done' }, { kind: 'priority', to: 'high' }).skip).toBe('Already finished.'));
  test('a private task can move but not change hands', () => { const o = { own: true, assigneeId: 'ana', createdBy: 'ana' }; expect(see(o, { kind: 'move', days: 1 }, ana).skip).toBe(''); expect(see(o, { kind: 'who', id: 'ben' }, ana).skip).toMatch(/^Private/); });
});
describe('undo', () => {
  const back = (o: object, c: Parameters<typeof canUndo>[1], me = lead) => canUndo(task(o), c, one, me);
  test('never after giving a task to someone', () => expect(back({}, { kind: 'who', id: 'ben' })).toBe(false));
  test('always for priority', () => expect(back({ agreedDue: '2027-01-20' }, { kind: 'priority', to: 'low' })).toBe(true));
  test('for a date, only when the agreed date comes back too', () => { expect(back({}, { kind: 'move', days: 1 })).toBe(true); expect(back({ agreedDue: '2027-01-20' }, { kind: 'move', days: 1 })).toBe(false); expect(back({ agreedDue: '2027-01-20', createdBy: 'ana' }, { kind: 'move', days: 1 }, ana)).toBe(true); });
});
