import { collection, collectionGroup, getCountFromServer, getDocs, limit, orderBy, query, where, type QueryFieldFilterConstraint } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { db } from './firebase';
import { addMonths, errorText, OPEN, taskKey, taskRights, today } from './lib';
import { useLive, useSession, type Live } from './state';
import type { Activity, Person, Project, Task } from './types';
const newest = (a: Project, b: Project) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0);
/** Shows people's current names and departments, not the ones saved when they joined. */
export function withCurrentNames(p: Project, find: (id: string) => Person | undefined): Project {
  const name = (id: string, old: string) => find(id)?.name || old;
  return { ...p, addedByName: name(p.addedBy, p.addedByName),
    members: Object.fromEntries(Object.entries(p.members).map(([id, m]) => { const x = find(id); return [id, x ? { ...m, name: x.name, departmentId: x.departmentId ?? m.departmentId } : m]; })) };
}
/** Every brand the signed-in person may open. Asked for once, by the frame around the pages; everything else uses `useProjects`. */
export function useLoadProjects(): Live<Project> & { list: Project[] } {
  const { me, find } = useSession(); const all = me.role === 'management'; const c = collection(db, 'projects');
  const a = useLive<Project>(all ? 'projects:all' : `projects:in:${me.id}`, () => all ? query(c) : query(c, where('memberIds', 'array-contains', me.id)));
  return useMemo(() => ({ ...a, list: a.data.map((p) => withCurrentNames(p, find)).sort(newest) }), [a, find]);
}
export const Brands = createContext<ReturnType<typeof useLoadProjects>>({ list: [], data: [], loading: true, error: '' });
export const useProjects = () => useContext(Brands);
export function useRights() { const { me } = useSession(); const { list } = useProjects(); return (t: Task) => taskRights(list.find((p) => p.id === t.projectId), me, t); }

const tasks = () => collectionGroup(db, 'tasks'), OPEN_ONLY = where('status', 'in', OPEN);
const doneSince = (day: string) => where('completedAt', '>=', new Date(`${day}T00:00`));
/** Every unfinished task in the agency. Management only. */
export const useOpenTasks = (on: boolean) => useLive<Task>(on ? 'tasks:open' : null, () => query(tasks(), OPEN_ONLY));
/** Work finished since a day, across the agency. Management only. Asks for no more months than the page shows, to stay inside the free daily limit. */
export const useDoneSince = (day: string | null) => useLive<Task>(day && `tasks:done:${day}`, () => query(tasks(), doneSince(day!)));
/** How many months of finished work to load. Finished work only grows, so nothing loads all of it. */
export const RECENT = 1, HALF_YEAR = 6;
/** All open work, plus work finished in the last few months, soonest first. `on` moves those months back to an earlier day. */
function useWork(key: string | null, who: QueryFieldFilterConstraint[], months: number, on = today()): Live<Task> {
  const day = `${addMonths(on.slice(0, 7), -months)}-01`;
  const open = useLive<Task>(key && `${key}:open`, () => query(tasks(), ...who, OPEN_ONLY)), done = useLive<Task>(key && `${key}:done:${day}`, () => query(tasks(), ...who, doneSince(day)));
  return useMemo(() => ({ data: [...new Map([...done.data, ...open.data].map((t) => [taskKey(t), t])).values()].sort((x, y) => x.dueDate.localeCompare(y.dueDate)), loading: open.loading || done.loading, error: open.error || done.error }), [open, done]);
}
/** The signed-in person's private tasks. Nobody else can load these. */
function useOwn(on: boolean, months: number, day = today()): Live<Task> {
  const { me } = useSession(), { list } = useProjects(), from = `${addMonths(day.slice(0, 7), -months)}-01`, own = () => collection(db, 'users', me.id, 'own');
  const open = useLive<Task>(on ? `own:${me.id}:open` : null, () => query(own(), OPEN_ONLY)), done = useLive<Task>(on ? `own:${me.id}:done:${from}` : null, () => query(own(), doneSince(from)));
  return useMemo(() => ({ data: [...done.data, ...open.data].map((t) => ({ ...t, own: true, projectName: list.find((p) => p.id === t.projectId)?.name ?? t.projectName })), loading: open.loading || done.loading, error: open.error || done.error }), [open, done, list]);
}
/** Someone's tasks, with the private ones when it is your own list. */
export function useTasksOf(personId: string | null, months = RECENT, on?: string): Live<Task> {
  const { me } = useSession(), own = useOwn(personId === me.id, months, on), rest = useTasksFor(personId, months, on);
  return useMemo(() => personId !== me.id ? rest : { data: [...new Map([...rest.data, ...own.data].map((t) => [taskKey(t), t])).values()].sort((x, y) => x.dueDate.localeCompare(y.dueDate)), loading: rest.loading || own.loading, error: rest.error || own.error }, [personId, me.id, rest, own]);
}
function useTasksFor(personId: string | null, months: number, on?: string) {
  const { me } = useSession(); const direct = personId === me.id || me.role === 'management';
  return useWork(personId && `tasks:${personId}:${direct ? 'all' : me.id}`, [...(direct ? [] : [where('assigneeManagerIds', 'array-contains', me.id)]), where('assigneeId', '==', personId)], months, on);
}
/** Tasks of everyone who reports to the signed-in manager. */
export function useTeamTasks(on = true, months = RECENT, day?: string) { const { me } = useSession(); return useWork(on && me.role === 'manager' ? `teamtasks:${me.id}` : null, [where('assigneeManagerIds', 'array-contains', me.id)], months, day); }
/** How many shared tasks the agency finished since a day. Counted by the database, which costs one read instead of one for each task. Management only.
 * `again`: counts once more when this changes. */
export function useFinishedCount(day: string | null, again: unknown) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => { if (!day) return; let on = true; getCountFromServer(query(tasks(), doneSince(day))).then((r) => { if (on) setN(r.data().count); }, (e) => console.error(e)); return () => { on = false; }; }, [day, again]);
  return n;
}
/** Brand tasks read for search, kept for five minutes, so searching again costs nothing. */
const read = new Map<string, { at: number; job: Promise<Task[]> }>(), KEEP = 5 * 60_000;
const once = (key: string, get: () => Promise<Task[]>) => { const x = read.get(key); if (x && Date.now() - x.at < KEEP) return x.job; const job = get(); read.set(key, { at: Date.now(), job }); job.catch(() => read.delete(key)); return job; };
/** Every task this person is allowed to open: their own, their team's, and everyone's on their brands. Management: all of them.
 * Starts when `on`. Open work only, unless `old`, which adds work finished in the last six months. The rules decide what may be read. */
export function useSearchable(on: boolean, old: boolean): Live<Task> & { old: boolean } {
  const { me } = useSession(), { list } = useProjects(), boss = me.role === 'management', day = `${addMonths(today().slice(0, 7), -HALF_YEAR)}-01`;
  const mine = useTasksOf(on ? me.id : null, HALF_YEAR), team = useTeamTasks(on, old ? HALF_YEAR : RECENT), open = useOpenTasks(boss && on), done = useDoneSince(boss && on && old ? day : null);
  const [brand, setBrand] = useState<Live<Task>>({ data: [], loading: false, error: '' }), ids = list.map((p) => p.id).sort().join();
  useEffect(() => {
    if (!on || boss || !ids) return; let live = true; setBrand((b) => ({ ...b, loading: true, error: '' }));
    // The brand's own list already says whether anything is open there, so nothing is asked for in vain.
    const from = (pid: string) => collection(db, 'projects', pid, 'tasks'), get = (key: string, pid: string, w: ReturnType<typeof where>) => once(`${me.id}:${pid}:${key}`, async () => (await getDocs(query(from(pid), w))).docs.map((d) => ({ ...d.data(), id: d.id }) as Task));
    Promise.all(list.flatMap((p) => [...(Object.values(p.tasks).some((t) => t.s !== 'done') ? [get('open', p.id, OPEN_ONLY)] : []), ...(old && Object.values(p.tasks).some((t) => t.s === 'done') ? [get('done', p.id, doneSince(day))] : [])]))
      .then((l) => { if (live) setBrand({ data: l.flat(), loading: false, error: '' }); }, (e) => { if (live) setBrand({ data: [], loading: false, error: errorText(e) }); });
    return () => { live = false; };
  }, [on, old, boss, ids, me.id, day]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const all = [...new Map([...brand.data, ...done.data, ...open.data, ...team.data, ...mine.data].map((t) => [taskKey(t), t])).values()], now = new Map(list.map((p) => [p.id, p.tasks]));
    // What was read a few minutes ago may have moved on since. The brand's list is always current.
    const data = all.flatMap((t) => { const l = !t.own && t.projectId ? now.get(t.projectId) : undefined; return !l ? [t] : l[t.id] ? [{ ...t, status: l[t.id].s }] : []; }).filter((t) => old || t.status !== 'done' || t.assigneeId === me.id).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.dueDate.localeCompare(b.dueDate));
    const parts = [mine, team, open, done, brand]; return { data, old, loading: parts.some((x) => x.loading), error: parts.map((x) => x.error).find(Boolean) ?? '' };
  }, [mine, team, open, done, brand, list, old, me.id]);
}
/** Tasks the signed-in person gave to others or made for themselves. */
export function useGivenTasks(on: boolean) { const { me } = useSession(); return useWork(on ? `given:${me.id}` : null, [where('createdBy', '==', me.id)], HALF_YEAR); }
export function useActivity(n: number) {
  const { me } = useSession(); const g = collectionGroup(db, 'activity');
  return useLive<Activity>(me.role === 'employee' ? null : `activity:${me.role}:${me.id}:${n}`, () => me.role === 'management' ? query(g, orderBy('createdAt', 'desc'), limit(n)) : query(g, where('actorManagerIds', 'array-contains', me.id), orderBy('createdAt', 'desc'), limit(n)));
}
