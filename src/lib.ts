import type { Timestamp } from 'firebase/firestore';
import type { Older, Person, Priority, Project, Status, Step, Task } from './types';
import { needsCheck, outputsIn, POSTS, type Output } from './work';
/** The name shown in the app. Change it here only. */
/** The app's name. */
export const BRAND = 'Orbit';
/** The company that uses it. Clients see this one, on reports and meeting notes. */
export const COMPANY = 'Aspire';
export const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const today = () => iso(new Date());
/** Task ids are only unique within a brand. */
/** The task's place in the address: `own~` for a private one, the brand's id for brand work. */
export const taskAt = (t: Task) => t.own ? `own~${t.id}` : t.projectId ? `${t.projectId}~${t.id}` : t.id;
export const taskKey = (t: { projectId?: string | null; id: string }) => (t.projectId ?? '') + t.id;
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
/** A real date in a sensible year. Date boxes let people type years like 20271. */
export const goodDay = (s: string) => /^20\d\d-\d\d-\d\d$/.test(s);
export const daysUntil = (s: string) => Math.round((parse(s).getTime() - parse(today()).getTime()) / 864e5);
export function dayText(s: string) {
  const d = parse(s);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
export function dueText(s: string) {
  const n = daysUntil(s);
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  if (n < 0) return `${-n} ${n === -1 ? 'day' : 'days'} late`;
  return `Due ${dayText(s)}`;
}
export function ago(t: Timestamp | null | undefined) {
  if (!t) return 'just now';
  const m = Math.floor((Date.now() - t.toMillis()) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} hr ago`;
  if (m < 2880) return 'yesterday';
  if (m < 10080) return `${Math.floor(m / 1440)} days ago`;
  return t.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
/** The taskboard, in order. */
export const STATUSES: Status[] = ['todo', 'doing', 'changes', 'review', 'done'];
export const statusText: Record<Status, string> = { todo: 'To do', doing: 'In progress', changes: 'Changes requested', review: 'Under review', done: 'Completed' };
export const OPEN = STATUSES.filter((s) => s !== 'done');
/** Still on this person's own plate: not finished, and not with someone else for review. */
export const toFinish = (t: Task) => t.status !== 'done' && t.status !== 'review';
export const priorityText: Record<Priority, string> = { urgent: 'Urgent', high: 'High', normal: 'Normal', low: 'Low' };
export const PRIORITIES: Priority[] = ['urgent', 'high', 'normal', 'low'];
/** The checklist, skipping anything that is not a proper line. */
export const stepsOf = (t: Task): Step[] => (Array.isArray(t.steps) ? t.steps : []).filter((s) => s && typeof s.t === 'string' && typeof s.id === 'string').map((s) => ({ id: s.id, t: s.t, d: s.d === true }));
/** What this person may do with a task. The same rules are enforced by firestore.rules. */
export function taskRights(p: Project | undefined, me: Person, t: Task) {
  const boss = me.role === 'management', mine = t.assigneeId === me.id, made = t.createdBy === me.id;
  // Private: nobody else is involved, so there is nobody to approve it or talk to.
  if (t.own) return { edit: true, move: true, talk: false, check: true, post: false };
  if (!t.projectId) { const edit = boss || made || !!t.assigneeManagerIds?.includes(me.id); return { edit, move: edit || mine, talk: edit || mine, check: edit, post: false }; }
  const live = p?.stage === 'active', on = !!p?.memberIds.includes(me.id), edit = live && (boss || (on && (made || p!.ownerIds.includes(me.id))));
  const check = live && (boss || (on && p!.ownerIds.includes(me.id)));
  return { edit, move: edit || (live && on && mine), talk: live && (on || boss), check, post: live && (boss || (on && (mine || p!.members[me.id]?.kind !== 'helper'))) };
}
/** Whether this person may agree to a new due date and set the size of the work: a manager of the work, and never the person who did it. The same as `judges` in firestore.rules. */
export const judges = (p: Project | undefined, me: Person, t: Task) => t.assigneeId !== me.id && (me.role === 'management' || (t.projectId ? !!p?.ownerIds.includes(me.id) : !!t.assigneeManagerIds?.includes(me.id)));
/** Creative work for a brand goes to its manager first. `check` says whether this person is the one who approves. */
export const mustSend = (t: Task, check: boolean) => !t.own && !!t.projectId && !check && needsCheck(t.kind);
/** The stages this person can move a task to. */
export const canGo = (t: Task, check: boolean) => t.own ? STATUSES.filter((s) => s !== 'changes' && s !== 'review') : STATUSES.filter((s) => s === t.status || (s === 'changes' ? check : s !== 'done' || !mustSend(t, check)));
export const isPost = (kind: string) => POSTS.includes(kind);
/** Tasks of a brand waiting for its manager to look at them. */
export const inReview = (p: Project) => p.stage === 'active' ? Object.entries(p.tasks).filter(([, t]) => t.s === 'review').map(([id]) => id) : [];
/** Who this person can give a task to. `p` is null for agency work. */
export function canGiveTo(p: Project | null, me: Person, people: Person[]) {
  const boss = me.role === 'management';
  const ok = people.filter((x) => x.active && (p ? p.memberIds.includes(x.id) && (boss || p.memberIds.includes(me.id)) : boss || x.id === me.id || x.managerIds.includes(me.id)));
  return ok.sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id));
}
/** Tasks without a brand are the agency's own work. */
export const AGENCY = 'Agency work';
export const brandOf = (t: Task) => t.projectName || AGENCY;
export const kindText = { owner: 'Manager', employee: 'Team', helper: 'Helping' } as const;
export const roleText = { management: 'Management', manager: 'Manager', employee: 'Employee' } as const;
export function progress(p: Project) {
  const all = Object.values(p.tasks);
  return { total: all.length, done: all.filter((t) => t.s === 'done').length, late: all.filter((t) => t.s !== 'done' && t.d < today()).length };
}
export const thisMonth = () => today().slice(0, 7);
export const monthName = (m: string) => parse(`${m}-01`).toLocaleDateString('en-IN', { month: 'long', ...(m.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' }) });
export const addMonths = (m: string, n: number) => { const d = parse(`${m}-01`); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1, 12)).slice(0, 7); };
/** One output in one month: how many are wanted, given out as tasks, and done. */
export interface Made { o: Output; want: number; planned: number; done: number }
/** Counts by due date, from the brand's own list, so no extra reading is needed. */
export function monthOf(p: Project, m = thisMonth()): Made[] {
  const all = Object.values(p.tasks).filter((t) => t.d.startsWith(m));
  return outputsIn([...Object.keys(p.monthly ?? {}), ...all.map((t) => t.k)]).map((o) => { const l = all.filter((t) => o.kinds.includes(t.k)); return { o, want: p.monthly?.[o.id] ?? 0, planned: l.length, done: l.filter((t) => t.s === 'done').length }; });
}
/** Several brands or outputs added together. Extra work on one never hides what is missing on another. */
export function sumMade(list: Made[]) {
  return list.reduce((n, x) => { const size = Math.max(x.want, x.planned); return { size: n.size + size, planned: n.planned + x.planned, done: n.done + x.done, left: n.left + size - x.planned }; }, { size: 0, planned: 0, done: 0, left: 0 });
}
const lastDay = (m: string) => iso(new Date(+m.slice(0, 4), +m.slice(5), 0, 12));
/** How a brand's month is going. Agreed with the user on 2 January 2027, with the numbers below. */
export type Health = 'behind' | 'unplanned' | 'risk' | 'ok' | 'idle';
export const healthText: Record<Health, string> = { behind: 'Behind', unplanned: 'Nothing planned', risk: 'At risk', ok: 'On track', idle: 'Completed' };
/** Most urgent first. */
const URGENCY: Health[] = ['behind', 'unplanned', 'risk', 'ok', 'idle'];
/** Parts of the month's work: this far behind the calendar is Behind or At risk, and planning may be this much short of a week ahead. */
const FAR = 0.25, NEAR = 0.1, AHEAD = 7, SLACK = 0.1;
/** This many late pieces, when they are also this part of the month's work, is Behind. */
const MANY = 3, MUCH = 0.1;
const more = (a: number, b: number) => a - b > 1e-9;
/** The rule itself. `gone` is the full days that have passed out of `length`, `tasks` is everything due this month, and the rest counts the month's work. */
export function judge({ size, planned, done, tasks, late, gone, length }: { size: number; planned: number; done: number; tasks: number; late: number; gone: number; length: number }): { health: Health; why: string; gap: number } {
  const gap = size ? gone / length - done / size : 0, slow = `${done} of ${size} done`, lates = `${late} late`;
  const say = (health: Health, why = '') => ({ health, why, gap });
  if (more(gap, FAR)) return say('behind', slow);
  if (late >= MANY && !more(size * MUCH, late)) return say('behind', lates);
  if (!tasks) return say('unplanned');
  if (more(gap, NEAR)) return say('risk', slow);
  if (late) return say('risk', lates);
  if (size && more(Math.min(1, (gone + AHEAD) / length) - SLACK, planned / size)) return say('risk', `${planned} of ${size} planned`);
  return say('ok');
}
/** How a brand is doing this month, and why in a few words. Work sent for review is not late. A brand that joined this month is measured from that day. */
export function brandHealth(p: Project, on = today()) {
  if (p.stage === 'completed') return { health: 'idle' as Health, why: '', gap: 0 };
  const m = on.slice(0, 7), all = Object.values(p.tasks), joined = p.createdAt ? iso(p.createdAt.toDate()) : on, from = joined > on ? on : joined > `${m}-01` ? joined : `${m}-01`, day = (s: string) => +s.slice(8);
  return judge({ ...sumMade(monthOf(p, m)), tasks: all.filter((t) => t.d.startsWith(m)).length, late: all.filter((t) => t.s !== 'done' && t.s !== 'review' && t.d < on).length, gone: day(on) - day(from), length: day(lastDay(m)) - day(from) + 1 });
}
export const needsCare = (p: Project) => !['ok', 'idle'].includes(brandHealth(p).health);
/** The brands that need help soonest come first, and among those the ones furthest behind the calendar. */
export function byUrgency(list: Project[], on = today()) {
  return list.map((p) => ({ p, h: brandHealth(p, on) })).sort((a, b) => URGENCY.indexOf(a.h.health) - URGENCY.indexOf(b.h.health) || b.h.gap - a.h.gap || a.p.name.localeCompare(b.p.name)).map((x) => x.p);
}
/** The month a manager should plan next, or empty. In the last week of a month, that is the next one. */
export function toPlan(p: Project) {
  const m = daysUntil(lastDay(thisMonth())) > 6 ? thisMonth() : addMonths(thisMonth(), 1), x = sumMade(monthOf(p, m));
  return x.left && !x.planned ? m : '';
}
export const names = (list: string[]) => list.length < 3 ? list.join(' and ') : `${list[0]} and ${list.length - 1} others`;
export const ownerNames = (p: Project) => names(p.ownerIds.map((i) => p.members[i]?.name ?? 'Unknown'));
/** Everyone this person reports to, also from the older form with one manager. */
export const managersOf = (p: { managerIds?: string[] } & Older) => p.managerIds ?? (p.managerId ? [p.managerId] : []);
/** Every department this person belongs to or manages, their own first. */
export const deptsOf = (p: Pick<Person, 'departmentId' | 'alsoManages'>) => p.departmentId ? [p.departmentId, ...(p.alsoManages ?? [])] : [];
export const inDept = (p: Person, id: string | null) => p.departmentId === id || !!id && deptsOf(p).includes(id);
/** People who can be given a brand: managers, and people in departments without one. */
export const canOwn = (x: Person, people: Person[]) => x.active && x.role !== 'management'
  && (x.role === 'manager' || (!x.managerIds.length && !people.some((m) => m.active && m.role === 'manager' && inDept(m, x.departmentId))));
export function errorText(e: unknown) {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('permission-denied')) return 'That was not allowed. Someone may have changed this at the same time. Reload the page and try again.';
  if (code.includes('resource-exhausted')) return 'The free daily limit has been reached. Changes will work again tomorrow.';
  if (code.includes('unavailable') || code.includes('network')) return 'No connection. Check your internet and try again.';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return 'That email and password do not match.';
  if (code.includes('email-already-in-use')) return 'This email already has an account. Sign in instead.';
  if (code.includes('weak-password')) return 'Use a longer password, at least 10 characters.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a few minutes, then try again.';
  console.error(e);
  return 'That did not save. Try again.';
}
export const managersFirst = (l: Person[]) => [...l].sort((a, b) => Number(b.role === 'manager') - Number(a.role === 'manager'));
/** Adds to a list, or takes away if it is already there. */
export const toggle = <T,>(l: T[], x: T) => l.includes(x) ? l.filter((y) => y !== x) : [...l, x];
export const hello = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
/** Who used this device last, so the sign-in page can greet them. Only their first name and email, never the password. */
export const lastHere = {
  get: (): { name: string; email: string } | null => { try { const x = JSON.parse(localStorage.getItem('last-here') ?? 'null'); return x?.name && x?.email ? x : null; } catch { return null; } },
  set: (p: { name: string; email: string }) => localStorage.setItem('last-here', JSON.stringify({ name: p.name.split(' ')[0], email: p.email })),
  forget: () => localStorage.removeItem('last-here'),
};
