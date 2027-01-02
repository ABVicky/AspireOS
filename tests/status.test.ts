// How a brand's month is judged. The numbers were agreed with the user on 2 January 2027.
import { describe, expect, test } from 'vitest';
import { brandHealth, byUrgency, judge } from '../src/lib';
import type { Project, Status } from '../src/types';
const base = { size: 20, planned: 20, done: 0, tasks: 20, late: 0, gone: 1, length: 31 }, is = (x: Partial<typeof base>) => judge({ ...base, tasks: x.planned ?? base.tasks, ...x }).health;
const brand = (name: string, tasks: [Status, string, string?][], o: object = {}) => ({ id: name, name, stage: 'active', monthly: { reels: 10 }, createdAt: { toDate: () => new Date('2026-11-05T12:00') }, tasks: Object.fromEntries(tasks.map(([s, d, k = 'reel'], i) => [`t${i}`, { s, d, a: 'x', k, p: '' }])), ...o }) as unknown as Project;
const plan = (n: number, done = 0): [Status, string][] => Array.from({ length: n }, (_, i) => [i < done ? 'done' : 'todo', '2027-01-28']);
describe('the rule', () => {
  test('0 of 33 done with almost nothing planned is not on track', () => expect(judge({ ...base, size: 33, planned: 2, tasks: 2 })).toMatchObject({ health: 'risk', why: '2 of 33 planned' }));
  test('a full plan at the start of the month is on track', () => expect(is({})).toBe('ok'));
  test('more than 25 points behind the calendar is behind, exactly 25 is not', () => { const x = { size: 100, planned: 100, gone: 15, length: 30 }; expect(is({ ...x, done: 24 })).toBe('behind'); expect(is({ ...x, done: 25 })).toBe('risk'); });
  test('more than 10 points behind is at risk, exactly 10 is not', () => { const x = { size: 100, planned: 100, gone: 15, length: 30 }; expect(is({ ...x, done: 39 })).toBe('risk'); expect(is({ ...x, done: 40 })).toBe('ok'); });
  test('one late piece is a risk; three are behind only when they are a tenth of the work', () => { expect(is({ late: 1 })).toBe('risk'); expect(is({ late: 2 })).toBe('risk'); expect(is({ late: 3 })).toBe('behind'); expect(is({ late: 3, size: 30, planned: 30 })).toBe('behind'); expect(is({ late: 3, size: 31, planned: 31 })).toBe('risk'); });
  test('work has to be planned a week ahead, with 10 points to spare', () => { const x = { size: 100, gone: 3, length: 30, done: 3 }; expect(is({ ...x, planned: 23 })).toBe('risk'); expect(is({ ...x, planned: 24 })).toBe('ok'); expect(is({ size: 100, gone: 29, length: 30, done: 89, planned: 89 })).toBe('risk'); });
  test('nothing planned, unless it is already behind', () => { expect(is({ planned: 0 })).toBe('unplanned'); expect(is({ planned: 0, late: 3 })).toBe('behind'); expect(is({ planned: 0, gone: 20 })).toBe('behind'); expect(is({ size: 0, planned: 0 })).toBe('unplanned'); });
});
describe('a brand', () => {
  test('counts late work from earlier months, but not work sent for review', () => { expect(brandHealth(brand('a', [...plan(10), ['todo', '2026-12-30']]), '2027-01-02')).toMatchObject({ health: 'risk', why: '1 late' }); expect(brandHealth(brand('a', [...plan(10), ['review', '2026-12-30']]), '2027-01-02').health).toBe('ok'); });
  test('work due today is not late', () => expect(brandHealth(brand('a', [...plan(9), ['todo', '2027-01-02']]), '2027-01-02').health).toBe('ok'));
  test('one that joined this month is measured from that day', () => { const on = '2027-01-20', x = plan(10, 1); expect(brandHealth(brand('a', x), on).health).toBe('behind'); expect(brandHealth(brand('a', x, { createdAt: { toDate: () => new Date('2027-01-19T12:00') } }), on).health).toBe('ok'); });
  test('one that joined on the last day still gets an answer', () => expect(brandHealth(brand('a', [], { createdAt: { toDate: () => new Date('2027-01-31T12:00') } }), '2027-01-31').health).toBe('unplanned'));
  test('a finished brand is never in trouble', () => expect(brandHealth(brand('a', [['todo', '2026-12-01']], { stage: 'completed' }), '2027-01-02').health).toBe('idle'));
  test('most urgent first, then the furthest behind', () => {
    const l = [brand('Fine', plan(10, 6)), brand('Risk', plan(10, 4)), brand('Worse', plan(10, 1)), brand('Bad', plan(10, 2)), brand('Empty', [], { createdAt: { toDate: () => new Date('2027-01-16T12:00') } }), brand('Over', [], { stage: 'completed' })];
    expect(byUrgency(l, '2027-01-17').map((p) => p.name)).toEqual(['Worse', 'Bad', 'Empty', 'Risk', 'Fine', 'Over']);
  });
});
