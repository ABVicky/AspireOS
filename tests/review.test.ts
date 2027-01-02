import { describe, expect, test } from 'vitest';
import { before, count, enough, heading, lines, margin, middle, move, monthsTo, pace, pieces, spanOf, timing } from '../src/review';
import type { Task } from '../src/types';
const task = (dueDate: string, done?: string) => ({ dueDate, status: done ? 'done' : 'todo', completedAt: done ? { toDate: () => new Date(done), toMillis: () => +new Date(done) } : null }) as unknown as Task;
describe('personal dashboard sums', () => {
  test('weeks run Monday to Sunday, months to their last day', () => {
    expect(spanOf('week', '2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' }); expect(spanOf('week', '2026-12-28').from).toBe('2026-12-28');
    expect(spanOf('month', '2028-02-10').to).toBe('2028-02-29'); expect(move('month', '2026-03-31', -1)).toBe('2026-02-01'); expect(move('week', '2027-01-01', -1)).toBe('2026-12-21');
  });
  test('the weeks of a month cover every day once', () => {
    const p = pieces('month', '2026-12-05'); expect(p.map((x) => x.from)).toEqual(['2026-12-01', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']); expect(p.at(-1)!.to).toBe('2026-12-31');
    expect(pieces('day', '2026-12-27')).toHaveLength(7); expect(monthsTo('2026-02-03').map((x) => x.from.slice(0, 7))).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  });
  test('a running month is compared with the same days of the last one', () => {
    expect(before('month', '2026-12-01', '2026-12-10')).toEqual({ from: '2026-11-01', to: '2026-11-10' }); expect(before('month', '2026-03-01', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(before('month', '2026-11-01', '2026-12-10')).toEqual({ from: '2026-10-01', to: '2026-10-31' }); expect(before('week', '2026-12-23', '2026-12-23')).toEqual({ from: '2026-12-14', to: '2026-12-16' });
  });
  test('early and late are counted from the due date', () => {
    const l = [task('2026-12-05', '2026-12-01T10:00:00'), task('2026-12-05', '2026-12-05T10:00:00'), task('2026-12-05', '2026-12-07T10:00:00'), task('2026-12-05', '2026-12-20T10:00:00')];
    expect(l.map(margin)).toEqual([-4, 0, 2, 15]); expect(timing(l).map((x) => x.n)).toEqual([1, 0, 1, 1, 1]); expect(middle([-4, 0, 15])).toBe(0); expect(middle([])).toBeNull();
    expect(margin({ ...l[3], sentAt: { toDate: () => new Date('2026-12-04T09:00:00') } } as Task)).toBe(-1);
  });
  test('pace adds up day by day and stops at today', () => {
    const p = pace([task('2026-12-02', '2026-12-03T10:00:00'), task('2026-12-05', '2026-12-04T10:00:00'), task('2026-12-20'), task('2026-11-30', '2026-11-30T10:00:00')], '2026-12-01', '2026-12-10');
    expect(p).toHaveLength(31); expect(p[2]).toEqual({ day: '2026-12-03', done: 1, due: 1, was: 0 }); expect(p[9].done).toBe(2); expect(p[10].done).toBeNull(); expect(p[30]).toEqual({ day: '2026-12-31', done: null, due: 3, was: null }); expect(p[29].was).toBe(1);
  });
  test('says where a month is heading only once there is enough to go on', () => {
    const s = spanOf('month', '2026-12-01'); expect(heading(5, s, '2026-12-05')).toBeNull(); expect(heading(10, s, '2026-12-10')).toBe(31); expect(heading(10, s, '2026-12-31')).toBeNull(); expect(heading(0, s, '2026-12-10')).toBeNull();
  });
  test('a breakdown counts finished, earlier, open and late work for each line', () => {
    const l = [task('2026-12-05', '2026-12-05T10:00:00'), task('2026-11-05', '2026-11-06T10:00:00'), task('2026-12-01'), task('2026-12-20')].map((t) => ({ ...t, platform: 'Instagram' }) as Task);
    expect(lines(l, (t) => t.platform, spanOf('month', '2026-12-01'), spanOf('month', '2026-11-01'), '2026-12-10')).toMatchObject([{ key: 'Instagram', was: 1, open: 2, late: 1, x: { done: 1, onTime: 1 } }]);
  });
  test('waiting for approval never makes someone late', () => {
    const t = { ...task('2026-12-05', '2026-12-09T10:00:00'), sentAt: { toDate: () => new Date('2026-12-05T18:00:00') } } as Task; expect(count([t], spanOf('month', '2026-12-01'))).toMatchObject({ done: 1, onTime: 1, late: 0 });
  });
  test('counts by the day work was finished, and on time by its due date', () => {
    const l = [task('2026-12-05', '2026-12-05T23:50:00'), task('2026-12-05', '2026-12-06T00:10:00'), task('2026-11-30', '2026-12-01T09:00:00'), task('2026-12-20'), task('2026-12-30', '2027-01-02T09:00:00')];
    expect(count(l, spanOf('month', '2026-12-01'))).toEqual({ done: 3, onTime: 1, late: 2, due: 4, dueDone: 3 }); expect(count(l, spanOf('month', '2026-11-01'))).toEqual({ done: 0, onTime: 0, late: 0, due: 1, dueDone: 1 });
  });
});

test('a best week needs ten finished tasks, in three different weeks', () => {
  const x = (done: number) => ({ done, onTime: done, late: 0, due: 0, dueDone: 0 });
  expect([enough(9), enough(10)]).toEqual([false, true]);
  expect([enough(12, [x(6), x(6)]), enough(12, [x(6), x(5), x(1)]), enough(9, [x(3), x(3), x(3)])]).toEqual([false, true, false]);
});
