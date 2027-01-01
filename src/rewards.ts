// Reads what the reward points need. Everyone sees saved results: their own, their team's, or everyone's.
// The free plan has no server, so the app of the first person from management who is in Orbit on or after a Monday works everything out.
import { collection, documentId, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useRef } from 'react';
import { publish } from './data';
import { db } from './firebase';
import { addMonths, OPEN, thisMonth, today } from './lib';
import { useDoneSince, useOpenTasks } from './queries';
import { champions, countedMonth, publicBoard, scoreOf, settlesOn, thisMonday, type Row } from './score';
import { useLive, useSession } from './state';
import type { Ask, Board, Checks, Dates, Leave, RewardRules, SavedResult, Task } from './types';
export type Scope = 'me' | 'team' | 'all';
/** The reward rules, or nothing while rewards are off. */
export function useRules() { const r = useLive<RewardRules & { id: string }>('rewards:rules', () => collection(db, 'rewards')); return { rules: r.data[0] as RewardRules | undefined, loading: r.loading, error: r.error }; }
/** The last twelve months: places and champions, newest first. */
export function useBoards(on = true) { const b = useLive<Board>(on ? 'boards' : null, () => query(collection(db, 'boards'), where(documentId(), '>=', addMonths(thisMonth(), -12)))); return { ...b, data: useMemo(() => [...b.data].sort((x, y) => y.id.localeCompare(x.id)), [b.data]) }; }
export const useLooksAfter = () => { const { me } = useSession(), { rules } = useRules(); return me.role === 'management' || !!rules?.team.includes(me.id); };
const whose = (scope: Scope, id: string) => scope === 'all' ? [] : [scope === 'me' ? where('personId', '==', id) : where('managerIds', 'array-contains', id)];
export const useLeave = (scope: Scope | null) => { const { me } = useSession(); return useLive<Leave>(scope && `leave:${scope}:${me.id}`, () => query(collection(db, 'leave'), ...whose(scope!, me.id))); };
export const useMyChecks = (on: boolean, month: string) => { const { me } = useSession(); return useLive<Checks>(on ? `checks:${me.id}:${month}` : null, () => query(collection(db, 'checks'), where('personId', '==', me.id), where('month', '==', month))); };
/** What this person has asked for. */
export const useMyAsks = (on = true) => { const { me } = useSession(); return useLive<Ask>(on ? `asks:mine:${me.id}` : null, () => query(collection(db, 'asks'), where('personId', '==', me.id))); };
const openAsks = () => query(collection(db, 'asks'), where('status', '==', 'open'));
/** Requests for more time that this person can answer. */
export function useAsksForMe(on = true) {
  const { me } = useSession(), boss = me.role === 'management', a = useLive<Ask>(on ? boss ? 'asks:open' : `asks:for:${me.id}` : null, () => boss ? openAsks() : query(collection(db, 'asks'), where('to', 'array-contains', me.id), where('status', '==', 'open')));
  return a.data.filter((x) => x.personId !== me.id);
}
/** Saved months for one person, a team or everyone. */
export const useSaved = (scope: Scope | null, months: string[]) => { const { me } = useSession(); return useLive<SavedResult>(scope && `results:${scope}:${me.id}:${months}`, () => query(collection(db, 'results'), ...whose(scope!, me.id), where('month', 'in', months))); };
/** One month as it was worked out on the last Monday. */
export interface Month { rows: Row[]; loading: boolean; error: string; board?: Board }
export function useMonth(month: string, scope: Scope): { rows: Row[]; loading: boolean; error: string; board?: Board } {
  const { me, people } = useSession(), boards = useBoards(), saved = useSaved(scope, [month]);
  const rows = useMemo(() => saved.data.flatMap((r) => { const person = people.find((p) => p.id === r.personId); return person && (scope !== 'team' || person.id !== me.id) ? [{ person, r }] : []; }), [saved.data, people, scope, me.id]);
  return { rows, loading: boards.loading || saved.loading, error: boards.error || saved.error, board: boards.data.find((b) => b.id === month) };
}
/** The months this Monday's count is still missing for. Empty for everyone but management. */
export function useDue(): string[] {
  const { me } = useSession(), { rules } = useRules(), on = me.role === 'management' && !!rules, b = useBoards(on), monday = thisMonday(); if (!on || b.loading || b.error || rules!.start >= monday) return [];
  const last = countedMonth(monday), l: string[] = []; for (let i = 0; i < 4; i++) { const m = addMonths(last, -i), x = b.data.find((y) => y.id === m); if (m >= rules!.start.slice(0, 7) && !x?.final && x?.week !== monday) l.unshift(m); } return l;
}
/** Works out these months and saves them for everyone. */
export function useCount(months: string[]) {
  const { people } = useSession(), { rules } = useRules(), monday = thisMonday(), key = months.join(), open = useOpenTasks(true), done = useDoneSince(`${months[0]}-01`), leave = useLeave('all'), busy = useRef(false);
  // Private tasks count too, from their dates alone.
  const ownOpen = useLive<Dates>('dates:open', () => query(collection(db, 'dates'), where('status', 'in', OPEN))), ownDone = useLive<Dates>(`dates:done:${key}`, () => query(collection(db, 'dates'), where('completedAt', '>=', new Date(`${months[0]}-01T00:00`))));
  const checks = useLive<Checks>(`checks:all:${key}`, () => query(collection(db, 'checks'), where('month', 'in', months))), asks = useLive<Ask>('asks:open', openAsks), from = [open, done, ownOpen, ownDone, leave, checks, asks], ready = !!rules && from.every((x) => !x.loading && !x.error);
  useEffect(() => {
    if (!ready || busy.current) return; busy.current = true;
    const own = new Map([...ownDone.data, ...ownOpen.data].map((d) => [d.id, { ...d, assigneeId: d.personId, title: 'Private task' } as unknown as Task])), tasks = [...done.data, ...open.data.filter((t) => t.status !== 'done'), ...own.values()], team = people.filter((p) => p.role !== 'management' && p.active);
    void (async () => {
      for (const m of key.split(',')) {
        const rows = team.map((person) => { const own = (x: { personId: string }) => x.personId === person.id; return { person, r: scoreOf({ tasks: tasks.filter((t) => t.assigneeId === person.id), checked: checks.data.filter(own).flatMap((c) => Object.keys(c.days)), leave: leave.data.filter(own), asks: asks.data.filter(own) }, rules!, m, monday) }; });
        await publish(db, m, { ...publicBoard(rows), winners: champions(rows, rules!.least), week: monday, final: monday >= settlesOn(m) }, rows);
      }
    })().catch((e) => console.error(e));
  }, [ready, key, monday, rules, people, open.data, done.data, ownOpen.data, ownDone.data, leave.data, checks.data, asks.data]);
}
export const doneToday = (c: Checks[]) => c.some((x) => x.days[today()]);
