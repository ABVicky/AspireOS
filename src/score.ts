// The reward points. They come only from the tasks and the daily updates: nobody approves, adds or changes them.
// Everything is worked out again each Monday, up to the Sunday before, so moving a task back and forth can never earn twice.
import { addMonths, iso, taskKey, today } from './lib';
import { daysFrom, shift, spanOf } from './review';
import type { Ask, AwardId, Leave, Person, PointKind, Result, RewardEvent, RewardRules, Size, Task } from './types';

export const POINTS: { id: PointKind; name: string; about: string }[] = [
  { id: 'onTime', name: 'Finished on time', about: 'Sent or finished on the due date' },
  { id: 'early', name: 'Finished early', about: 'Sent or finished before the due date. Instead of the on-time points' },
  { id: 'first', name: 'Approved first time', about: 'Reviewed work that needed no changes' },
  { id: 'daily', name: 'Daily update', about: 'Once each working day, when you confirm your tasks are up to date' },
  { id: 'week', name: 'Week with nothing late', about: 'A full week, Monday to Sunday, with no late work' },
  { id: 'missed', name: 'Missed deadline', about: 'Nothing was sent by the due date, and no new date was agreed' },
  { id: 'noUpdate', name: 'No daily update', about: 'A working day with open tasks and no daily update' },
];
export const pointName = (k: PointKind) => POINTS.find((p) => p.id === k)?.name ?? '';
export const AWARDS = [['performance', 'Performance Champion', 'The highest score'], ['consistency', 'Consistency Champion', 'The best record of daily updates'], ['accountability', 'Accountability Champion', 'The fewest missed deadlines, then the most work finished']] as const;
export const SIZES: [Size, string][] = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
const WEIGHT: Record<Size, number> = { small: 1, medium: 2, large: 3 };
/** The numbers in the agency's reward document. Management can change them on the Rewards page. */
export const USUAL_RULES: Omit<RewardRules, 'start' | 'checksFrom'> = {
  deductFrom: '', points: { onTime: 10, early: 15, first: 5, daily: 5, week: 20, missed: -10, noUpdate: -5 },
  weights: { time: 50, quality: 30, daily: 20 }, review: { score: 50, manager: 30, management: 20 },
  workdays: [1, 2, 3, 4, 5, 6], holidays: [], least: 5, team: [],
};
export const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
/** A weighted average. A part with no number is left out, and the others share its weight. */
export function blend(parts: [value: number | null | undefined, weight: number][]) {
  const l = parts.filter((p): p is [number, number] => typeof p[0] === 'number' && p[1] > 0), all = sum(l.map((p) => p[1]));
  return all ? Math.round(sum(l.map(([v, w]) => v * w)) / all) : null;
}
const on = (t: { toDate: () => Date } | null | undefined) => t ? iso(t.toDate()) : '';
/** The due date that counts: the one a manager gave or agreed to. */
export const agreed = (t: Task) => t.agreedDue ?? t.dueDate;
const given = (t: Task) => on(t.givenAt ?? t.createdAt) || today();
/** The day it was first sent or finished. Changes asked for after that do not make it a missed deadline. */
const firstReady = (t: Task) => on(t.firstSent) || on(t.sentAt) || (t.status === 'done' ? on(t.completedAt) || today() : '');
/** The day the finished version was handed in. */
const ready = (t: Task) => t.status === 'done' ? on(t.sentAt) || on(t.completedAt) || today() : '';
const away = (d: string, leave: Leave[]) => leave.some((l) => d >= l.from && d <= l.to);
/** Whether people are expected to give a daily update on this day. */
export const isWorkday = (d: string, rules: RewardRules, leave: Leave[]) => rules.workdays.includes(new Date(`${d}T12:00`).getDay()) && !rules.holidays.includes(d) && !away(d, leave);
/** A deadline that passed with nothing sent. */
const missedOn = (t: Task, now: string) => { const due = agreed(t), first = firstReady(t); return now > due && (!first || first > due) && given(t) <= due ? shift(due, 1) : ''; };

/** The Monday of this week. Points are worked out up to the day before it. */
export const thisMonday = () => spanOf('week', today()).from;
export const nextMonday = () => shift(thisMonday(), 7);
/** The newest month with something to show: the one last Sunday was in. */
export const countedMonth = (monday = thisMonday()) => shift(monday, -1).slice(0, 7);
/** The Monday a month is worked out for the last time. */
export const settlesOn = (month: string) => { const first = `${addMonths(month, 1)}-01`, w = spanOf('week', first).from; return w === first ? w : shift(w, 7); };
export interface Facts { tasks: Task[]; checked: string[]; leave: Leave[]; asks: Ask[] }
/** Points belong to the day the work was handed in, however long a review took. If that month was already settled, they go to the day it was finished, so nobody loses them. */
function countedOn(t: Task, monday: string) {
  const end = t.status === 'done' ? on(t.completedAt) || today() : ''; if (!end || end >= monday) return '';
  const d = ready(t); return end >= settlesOn(d.slice(0, 7)) ? end : d;
}
/** One person's month up to the day before `monday`: every point with its reason, and the score from 0 to 100. */
export function scoreOf({ tasks, checked, leave, asks }: Facts, rules: RewardRules, month: string, monday = thisMonday()): Result {
  const events: RewardEvent[] = [], P = rules.points, end = spanOf('month', `${month}-01`).to;
  const inMonth = (d: string) => !!d && d.startsWith(month) && d >= rules.start && d < monday;
  const add = (e: Omit<RewardEvent, 'off'>, held = false) => { events.push({ ...e, ...(held ? { off: 'asked' as const } : e.n < 0 && (!rules.deductFrom || e.day < rules.deductFrom) ? { off: 'pilot' as const } : {}) }); };
  let good = 0, all = 0, clean = 0, seen = 0, done = 0, missed = 0; const lateSpans: [string, string][] = [];
  for (const t of tasks) {
    const key = taskKey(t), w = WEIGHT[t.size ?? 'medium'], due = agreed(t), day = countedOn(t, monday), miss = missedOn(t, monday), about = { title: t.title, task: key };
    if (miss && miss >= rules.start && !away(due, leave)) {
      // While a request for more time is open, the deadline is not held against anyone.
      const held = asks.some((a) => a.status === 'open' && a.taskKey === key); if (!held) lateSpans.push([miss, firstReady(t) || monday]);
      if (inMonth(miss)) { add({ id: `late:${key}:${due}`, kind: 'missed', day: miss, n: P.missed, ...about }, held); if (!held) { all += w; missed++; } }
    }
    if (inMonth(day)) {
      const d = ready(t); done++; if (!miss) { all += w; if (d <= due) good += w; }
      if (d <= due) add({ id: `done:${key}`, kind: d < due ? 'early' : 'onTime', day, n: d < due ? P.early : P.onTime, ...about });
      if (t.sentAt) { seen += w; if (!t.returns) { clean += w; add({ id: `first:${key}`, kind: 'first', day, n: P.first, ...about }); } }
    }
  }
  const has = (d: string, from = d) => tasks.some((t) => given(t) <= d && (!firstReady(t) || (ready(t) || monday) >= from));
  let need = 0, made = 0;
  for (let d = `${month}-01`; d <= end && d < monday; d = shift(d, 1)) {
    if (d < rules.checksFrom || !isWorkday(d, rules, leave)) continue;
    if (checked.includes(d) && has(d)) { need++; made++; add({ id: `day:${d}`, kind: 'daily', day: d, n: P.daily }); }
    // Work that arrived during the day needs no update until the next one.
    else if (tasks.some((t) => given(t) < d && has(d) && (t.status !== 'done' || ready(t) >= d))) { need++; add({ id: `day:${d}`, kind: 'noUpdate', day: d, n: P.noUpdate }); }
  }
  for (let d = spanOf('week', `${month}-01`).to; d <= end && d < monday; d = shift(d, 7)) {
    const from = shift(d, -6); if (from < rules.start || !has(d, from) || ![0, 1, 2, 3, 4, 5, 6].some((i) => isWorkday(shift(from, i), rules, leave))) continue;
    if (!lateSpans.some(([a, b]) => a <= d && b >= from)) add({ id: `week:${d}`, kind: 'week', day: d, n: P.week });
  }
  events.sort((a, b) => b.day.localeCompare(a.day) || +(a.n > 0) - +(b.n > 0) || a.id.localeCompare(b.id));
  const part = (n: number, of: number) => of ? Math.round(100 * n / of) : null, time = part(good, all), quality = part(clean, seen), daily = part(made, need);
  return { time, quality, daily, score: blend([[time, rules.weights.time], [quality, rules.weights.quality], [daily, rules.weights.daily]]), points: sum(events.filter((e) => !e.off).map((e) => e.n)), done, missed, events };
}
export interface Row { person: Person; r: Result }
/** Managers are compared with managers, and everyone else inside their department. */
export const groupOf = (p: Person) => p.role === 'manager' ? 'managers' : p.departmentId ?? '';
/** Best first. People with the same score share a place, and people without a score have none. */
export function ranked(rows: Row[]): (Row & { place: number | null })[] {
  const l = [...rows].sort((a, b) => (b.r.score ?? -1) - (a.r.score ?? -1) || a.person.name.localeCompare(b.person.name));
  return l.map((x) => ({ ...x, place: x.r.score === null ? null : 1 + l.filter((y) => (y.r.score ?? -1) > x.r.score!).length }));
}
/** What everyone may see: each person's place, and the first three in each group. No points or deductions. */
export function publicBoard(rows: Row[]) {
  const places: Record<string, { p: number; of: number }> = {}, top: Record<string, { id: string; s: number }[]> = {};
  for (const g of new Set(rows.map((x) => groupOf(x.person)))) {
    const l = ranked(rows.filter((x) => groupOf(x.person) === g)).filter((x) => x.place !== null);
    l.forEach((x) => { places[x.person.id] = { p: x.place!, of: l.length }; }); if (l.length) top[g] = l.slice(0, 3).map((x) => ({ id: x.person.id, s: x.r.score! }));
  }
  return { places, top };
}
/** The champions of a month, chosen by the numbers alone. Nobody holds two at once. */
export function champions(rows: Row[], least: number): Partial<Record<AwardId, string>> {
  const n = (r: Result, k: PointKind) => r.events.filter((e) => e.kind === k).length, out: Partial<Record<AwardId, string>> = {};
  const by: Record<AwardId, (r: Result) => number[]> = { performance: (r) => [r.score!, r.quality ?? 0, r.done], consistency: (r) => [r.daily ?? -1, n(r, 'daily'), r.score!], accountability: (r) => [-r.missed, r.done, n(r, 'week'), r.score!] };
  for (const [id] of AWARDS) {
    const best = rows.filter((x) => x.r.score !== null && x.r.done >= least && (id !== 'consistency' || x.r.daily !== null) && !Object.values(out).includes(x.person.id))
      .sort((a, b) => { const x = by[id](a.r), y = by[id](b.r), i = x.findIndex((v, k) => v !== y[k]); return i < 0 ? a.person.name.localeCompare(b.person.name) : y[i] - x[i]; })[0];
    if (best) out[id] = best.person.id;
  }
  return out;
}
export const quarterOf = (month: string) => `${month.slice(0, 4)}-Q${Math.ceil(+month.slice(5) / 3)}`;
export const monthsIn = (q: string) => [1, 2, 3].map((i) => `${q.slice(0, 4)}-${String((+q.slice(6) - 1) * 3 + i).padStart(2, '0')}`);
export const moveQuarter = (q: string, n: number) => { const i = +q.slice(0, 4) * 4 + +q.slice(6) - 1 + n; return `${Math.floor(i / 4)}-Q${i % 4 + 1}`; };
export const quarterName = (q: string) => `${['January to March', 'April to June', 'July to September', 'October to December'][+q.slice(6) - 1]} ${q.slice(0, 4)}`;
/** The first day deductions may start: one month after daily updates began. */
export const pilotEnds = (r: RewardRules) => { const d = new Date(`${r.checksFrom}T12:00`); d.setMonth(d.getMonth() + 1); return iso(d); };
export const pilotLeft = (r: RewardRules) => Math.max(0, daysFrom(today(), pilotEnds(r)));
/** A spreadsheet file. A name that starts like a formula is kept as plain text. */
export const csv = (rows: (string | number | null)[][]) => `\ufeff${rows.map((r) => r.map((x) => { const s = String(x ?? ''); return `"${(typeof x === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; }).join(',')).join('\r\n')}`;
