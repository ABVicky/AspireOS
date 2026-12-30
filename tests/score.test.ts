import { describe, expect, test } from 'vitest';
import { blend, champions, countedMonth, csv, moveQuarter, monthsIn, publicBoard, quarterOf, ranked, scoreOf, settlesOn, USUAL_RULES, type Facts, type Row } from '../src/score';
import type { Ask, Person, Result, RewardRules, Task } from '../src/types';
const at = (s: string) => ({ toDate: () => new Date(s.length === 10 ? `${s}T10:00:00` : s), toMillis: () => +new Date(s) });
const rules: RewardRules = { ...USUAL_RULES, start: '2026-11-01', checksFrom: '2026-11-01', deductFrom: '2026-11-01', workdays: [1, 2, 3, 4, 5] };
let n = 0;
/** Given on 1 November unless said otherwise. */
const task = (dueDate: string, f: Record<string, unknown> = {}) => { const { sent, first, done, given, ...x } = f as Record<string, string>; return { id: `t${n++}`, projectId: 'b', title: 'Work', dueDate, agreedDue: dueDate, status: done ? 'done' : sent ? 'review' : 'todo', createdAt: at(given ?? '2026-11-01'), givenAt: at(given ?? '2026-11-01'), sentAt: sent ? at(sent) : null, firstSent: first || sent ? at(first ?? sent) : null, completedAt: done ? at(done) : null, returns: 0, ...x } as unknown as Task; };
const run = (tasks: Task[], f: Partial<Facts> = {}, now = '2026-11-30', r = rules) => scoreOf({ tasks, checked: [], leave: [], asks: [], ...f }, r, '2026-11', now);
const only = (r: Result, ...k: string[]) => r.events.filter((e) => k.includes(e.kind));

describe('reward points', () => {
  test('on time earns 10, early 15 instead, and late work earns nothing', () => {
    const r = run([task('2026-11-10', { done: '2026-11-10' }), task('2026-11-10', { done: '2026-11-09' }), task('2026-11-10', { done: '2026-11-12' })]);
    expect(only(r, 'onTime', 'early', 'missed').map((e) => [e.kind, e.n, e.day])).toEqual([['missed', -10, '2026-11-11'], ['onTime', 10, '2026-11-10'], ['early', 15, '2026-11-09']]); expect(r.time).toBe(67);
  });
  test('finished work counts by itself, and open work does not', () => { expect(only(run([task('2026-11-10', { done: '2026-11-10' })]), 'onTime').length).toBe(1); expect(only(run([task('2026-11-20', { sent: '2026-11-10' })]), 'onTime', 'early', 'first')).toEqual([]); });
  test('points go to the day the work was handed in, unless that month is settled', () => {
    const r = { ...rules, start: '2026-10-01' }, of = (done: string, month: string, monday: string) => only(scoreOf({ tasks: [task('2026-10-30', { given: '2026-10-01', sent: '2026-10-30', done })], checked: [], leave: [], asks: [] }, r, month, monday), 'onTime').map((e) => e.day);
    expect(settlesOn('2026-10')).toBe('2026-11-02'); expect(settlesOn('2026-12')).toBe('2027-01-04'); expect(settlesOn('2027-01')).toBe('2027-02-01'); expect(countedMonth('2026-11-02')).toBe('2026-11'); expect(countedMonth('2027-02-01')).toBe('2027-01'); expect(countedMonth('2026-12-28')).toBe('2026-12');
    expect(of('2026-11-01', '2026-10', '2026-11-02')).toEqual(['2026-10-30']); expect(of('2026-11-04', '2026-10', '2026-11-02')).toEqual([]); expect(of('2026-11-04', '2026-11', '2026-11-09')).toEqual(['2026-11-04']); expect(of('2026-11-01', '2026-11', '2026-11-09')).toEqual([]);
  });
  test('work finished on or after the Monday waits for the next one', () => { const t = task('2026-11-20', { done: '2026-11-16' }); expect(run([t], {}, '2026-11-16').done).toBe(0); expect(run([t], {}, '2026-11-23').done).toBe(1); });
  test('a slow approval never makes someone late', () => { const r = run([task('2026-11-10', { sent: '2026-11-10', done: '2026-11-20' })]); expect(only(r, 'onTime').length).toBe(1); expect(only(r, 'missed')).toEqual([]); });
  test('work sent on time but fixed after the date is no missed deadline, and earns no on-time points', () => {
    const r = run([task('2026-11-10', { first: '2026-11-10', sent: '2026-11-13', done: '2026-11-14', returns: 1 })]); expect(only(r, 'missed', 'onTime', 'early', 'first')).toEqual([]); expect([r.time, r.quality]).toEqual([0, 0]);
  });
  test('approved first time earns 5, only for reviewed work', () => { expect(only(run([task('2026-11-10', { sent: '2026-11-10', done: '2026-11-11' })]), 'first').map((e) => e.n)).toEqual([5]); expect(only(run([task('2026-11-10', { done: '2026-11-10' })]), 'first')).toEqual([]); });
  test('moving your own date does not help, an agreed date does', () => {
    expect(only(run([task('2026-11-25', { agreedDue: '2026-11-10', done: '2026-11-20' })]), 'missed').length).toBe(1); expect(only(run([task('2026-11-25', { done: '2026-11-25' })]), 'missed', 'onTime').map((e) => e.kind)).toEqual(['onTime']);
  });
  test('a deadline is not held against someone who got the work after it', () => expect(only(run([task('2026-11-10', { given: '2026-11-12' })]), 'missed')).toEqual([]));
  test('an open request for more time and leave on the day both stop the penalty', () => {
    const t = task('2026-11-10'), a = { type: 'time', status: 'open', taskKey: `b${t.id}` } as Ask, held = run([t], { asks: [a] }); expect(only(held, 'missed')[0].off).toBe('asked'); expect(held.time).toBeNull(); expect(held.missed).toBe(0); expect(run([t]).missed).toBe(1);
    expect(only(run([t], { leave: [{ from: '2026-11-09', to: '2026-11-10' } as never] }), 'missed')).toEqual([]);
  });
  test('daily updates: once a working day, not on leave, holidays, or days with nothing to do', () => {
    const r = run([task('2026-11-30', { given: '2026-11-02' })], { checked: ['2026-11-03', '2026-11-04', '2026-11-08'], leave: [{ from: '2026-11-05', to: '2026-11-05' } as never] }, '2026-11-10', { ...rules, holidays: ['2026-11-06'] });
    expect(only(r, 'daily').map((e) => e.day)).toEqual(['2026-11-04', '2026-11-03']); expect(only(r, 'noUpdate').map((e) => e.day)).toEqual(['2026-11-09']); expect(r.daily).toBe(67);
    expect(run([], { checked: ['2026-11-03'] }).events).toEqual([]); expect(run([]).score).toBeNull();
  });
  test('today is never held against anyone', () => expect(only(run([task('2026-11-30', { given: '2026-11-02' })], {}, '2026-11-03'), 'noUpdate')).toEqual([]));
  test('a full week with nothing late earns 20, and a late day in it stops that', () => {
    expect(only(run([task('2026-11-27')], {}, '2026-11-16'), 'week').map((e) => e.day)).toEqual(['2026-11-15', '2026-11-08']); expect(only(run([task('2026-11-10', { done: '2026-11-12' }), task('2026-11-27')], {}, '2026-11-16'), 'week').map((e) => e.day)).toEqual(['2026-11-08']);
  });
  test('in the pilot, deductions are shown but not counted', () => {
    const t = task('2026-11-10'), r = run([t], {}, '2026-11-12', { ...rules, deductFrom: '' }); expect(only(r, 'missed')[0].off).toBe('pilot'); expect(r.points).toBe(r.events.filter((e) => e.n > 0).reduce((s, e) => s + e.n, 0)); expect(run([t], {}, '2026-11-12').points).toBeLessThan(r.points);
  });
  test('nothing before the start counts', () => expect(run([task('2026-11-03'), task('2026-11-05', { done: '2026-11-05' })], {}, '2026-11-08', { ...rules, start: '2026-11-07', checksFrom: '2026-11-07' }).events).toEqual([]));
  test('a large task weighs more than a small one, so splitting work does not raise the score', () => {
    const late = task('2026-11-10', { done: '2026-11-12', size: 'large' }), small = [1, 2, 3].map(() => task('2026-11-10', { done: '2026-11-10', size: 'small' })); expect(run([late, ...small]).time).toBe(50);
  });
  test('the score is 50, 30 and 20, and a missing part gives its weight to the others', () => { expect(blend([[100, 50], [50, 30], [0, 20]])).toBe(65); expect(blend([[100, 50], [null, 30], [0, 20]])).toBe(71); expect(blend([[null, 50]])).toBeNull(); });
  test('places are shared, and people without a score have none', () => {
    const row = (id: string, score: number | null, f = {}) => ({ person: { id, name: id, role: 'employee', departmentId: 'seo' } as Person, r: { score, daily: score, quality: null, time: null, done: 9, points: 0, missed: 0, events: [], ...f } }) as Row; const l = [row('a', 80), row('b', 90), row('c', 80), row('d', null), row('e', 99, { done: 2 })];
    expect(ranked(l).map((x) => [x.person.id, x.place])).toEqual([['e', 1], ['b', 2], ['a', 3], ['c', 3], ['d', null]]); 
    const pub = publicBoard(l); expect(pub.places.a).toEqual({ p: 3, of: 4 }); expect(JSON.stringify(pub)).not.toContain('points'); expect(pub.top.seo.length).toBe(3);
  });
  test('champions come from the numbers, one title each, with enough finished work', () => {
    const row = (id: string, score: number, f = {}) => ({ person: { id, name: id } as Person, r: { score, daily: score, quality: 90, time: 90, done: 9, points: 0, missed: 0, events: [], ...f } }) as Row;
    expect(champions([row('a', 95), row('b', 90), row('c', 60), row('d', 70, { missed: 2 }), row('e', 99, { done: 4 })], 5)).toEqual({ performance: 'a', consistency: 'b', accountability: 'c' }); expect(champions([row('e', 99, { done: 4 })], 5)).toEqual({});
  });
  test('quarters and the spreadsheet', () => { expect(quarterOf('2026-12')).toBe('2026-Q4'); expect(monthsIn('2026-Q4')).toEqual(['2026-10', '2026-11', '2026-12']); expect(moveQuarter('2026-Q4', 1)).toBe('2027-Q1'); expect(moveQuarter('2027-Q1', -1)).toBe('2026-Q4'); expect(csv([['=1+1', -5, 'a "b"', null]])).toBe('\ufeff"\'=1+1","-5","a ""b""",""'); });
});
