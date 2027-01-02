import { iso, today } from './lib';
import type { Task } from './types';
/** One person's work, counted by day, week or month. Weeks run Monday to Sunday. */
export type By = 'day' | 'week' | 'month';
export interface Span { from: string; to: string }
const day = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 12);
export const shift = (s: string, n: number) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const gap = (a: string, b: string) => Math.round((day(b).getTime() - day(a).getTime()) / 864e5);
export function spanOf(by: By, on: string): Span {
  if (by === 'day') return { from: on, to: on };
  if (by === 'week') { const from = shift(on, -((day(on).getDay() + 6) % 7)); return { from, to: shift(from, 6) }; }
  const d = day(on); return { from: `${on.slice(0, 7)}-01`, to: iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)) };
}
/** The first day of the period `n` steps away. */
export function move(by: By, on: string, n: number) {
  if (by !== 'month') return shift(spanOf(by, on).from, by === 'week' ? 7 * n : n);
  const d = day(on); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1, 12));
}
const inside = (d: string, s: Span) => !!d && d >= s.from && d <= s.to;
/** The day a task was finished, or empty. A task finished a moment ago has no saved time yet. */
export const finishedOn = (t: Task) => t.status !== 'done' ? '' : t.completedAt ? iso(t.completedAt.toDate()) : today();
/** On time means sent for review, or finished, by the due date. A slow approval never makes someone late. */
export const onTime = (t: Task) => (t.sentAt ? iso(t.sentAt.toDate()) : finishedOn(t)) <= t.dueDate;
export interface Count { done: number; onTime: number; late: number; due: number; dueDone: number }
export function count(tasks: Task[], s: Span): Count {
  const done = tasks.filter((t) => inside(finishedOn(t), s)), due = tasks.filter((t) => inside(t.dueDate, s)), good = done.filter(onTime).length;
  return { done: done.length, onTime: good, late: done.length - good, due: due.length, dueDone: due.filter((t) => t.status === 'done').length };
}
/** "0 of 3": how much of the work due in a period is finished, whenever that was. Home and the dashboard both say it this way. */
export const ofDue = (x: Pick<Count, 'due' | 'dueDone'>) => x.due ? `${x.dueDone} of ${x.due}` : '0';
export const finishedIn = (tasks: Task[], s: Span) => tasks.filter((t) => inside(finishedOn(t), s)).sort((a, b) => (b.completedAt?.toMillis() ?? Infinity) - (a.completedAt?.toMillis() ?? Infinity));
/** The period before. While a week or month is still running, only the same number of days, so the comparison is fair. */
export function before(by: By, on: string, now = today()): Span {
  const s = spanOf(by, on), p = spanOf(by, move(by, on, -1));
  if (!inside(now, s)) return p;
  const to = shift(p.from, gap(s.from, now)); return { from: p.from, to: to < p.to ? to : p.to };
}
/** The columns of the chart: the days of a week, or the weeks of a month. */
export function pieces(by: By, on: string): Span[] {
  const s = spanOf(by === 'day' ? 'week' : by, on);
  if (by !== 'month') return Array.from({ length: 7 }, (_, i) => { const d = shift(s.from, i); return { from: d, to: d }; });
  const out: Span[] = []; for (let from = s.from; from <= s.to;) { const end = spanOf('week', from).to, to = end < s.to ? end : s.to; out.push({ from, to }); from = shift(to, 1); } return out;
}
export const monthsTo = (on: string, n = 6) => Array.from({ length: n }, (_, i) => spanOf('month', move('month', on, i - n + 1)));
/** Finished work grouped by anything, most first. */
export function groups(tasks: Task[], key: (t: Task) => string) {
  const m = new Map<string, number>(); for (const t of tasks) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
/** Days between the due date and the day the work was ready. Below zero is early. */
export const margin = (t: Task) => gap(t.dueDate, t.sentAt && iso(t.sentAt.toDate()) < finishedOn(t) ? iso(t.sentAt.toDate()) : finishedOn(t));
export const daysFrom = gap;
/** The middle value, so one very late task does not change the picture. */
export function middle(l: number[]) { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); }
export const rate = (x: Count) => x.done ? Math.round(100 * x.onTime / x.done) : null;
/** Finished work by how close to its due date it was ready. */
export const timing = (done: Task[]) => ([['3 or more days early', -Infinity, -3], ['1 or 2 days early', -2, -1], ['On the day', 0, 0], ['1 or 2 days late', 1, 2], ['3 or more days late', 3, Infinity]] as const).map(([name, a, b]) => ({ name, late: a > 0, n: done.filter((t) => { const m = margin(t); return m >= a && m <= b; }).length }));
/** Running totals for each day of a month: finished, due, and finished in the month before. Days to come have no finished total. */
export function pace(tasks: Task[], on: string, now = today()) {
  const s = spanOf('month', on), p = spanOf('month', move('month', on, -1)), n = gap(s.from, s.to) + 1;
  const total = (days: string[], from: string, i: number) => { const to = shift(from, i); return days.filter((d) => d >= from && d <= to).length; };
  const fin = tasks.map(finishedOn).filter(Boolean), due = tasks.map((t) => t.dueDate);
  return Array.from({ length: n }, (_, i) => { const d = shift(s.from, i); return { day: d, done: d > now ? null : total(fin, s.from, i), due: total(due, s.from, i), was: shift(p.from, i) > p.to ? null : total(fin, p.from, i) }; });
}
/** Where a running month is heading if work keeps finishing at the same speed. Too early to say in the first week. */
export function heading(done: number, s: Span, now = today()) { const gone = gap(s.from, now) + 1, all = gap(s.from, s.to) + 1; return gone < 7 || gone >= all || !done ? null : Math.round(done / gone * all); }
/** The least finished work that says anything about a habit, such as the best week or the usual day: this many tasks, in this many different weeks or days. Below it the dashboard says so instead. */
export const ENOUGH = { tasks: 10, parts: 3 };
export const enough = (done: number, parts?: Count[]) => done >= ENOUGH.tasks && (!parts || parts.filter((x) => x.done).length >= ENOUGH.parts);
export interface Line { key: string; x: Count; was: number; open: number; late: number }
/** One line for each brand, person or type of work: what was finished in the period, and what is open now. */
export function lines(tasks: Task[], key: (t: Task) => string, s: Span, prev: Span, now = today()): Line[] {
  const m = new Map<string, Task[]>(); for (const t of tasks) { const k = key(t); if (k) m.set(k, [...(m.get(k) ?? []), t]); }
  return [...m].map(([k, l]) => { const o = l.filter((t) => t.status !== 'done'); return { key: k, x: count(l, s), was: count(l, prev).done, open: o.length, late: o.filter((t) => t.dueDate < now).length }; })
    .filter((r) => r.x.done || r.was || r.open).sort((a, b) => b.x.done - a.x.done || b.open - a.open || a.key.localeCompare(b.key));
}
