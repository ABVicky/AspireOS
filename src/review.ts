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
