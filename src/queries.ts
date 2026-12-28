import { collection, collectionGroup, limit, orderBy, query, where } from 'firebase/firestore';
import { createContext, useContext } from 'react';
import { db } from './firebase';
import { OPEN, taskRights } from './lib';
import { useLive, useSession } from './state';
import type { Activity, Person, Project, Task } from './types';
const newest = (a: Project, b: Project) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0);
/** Shows people's current names and departments, not the ones saved when they joined. */
export function withCurrentNames(p: Project, find: (id: string) => Person | undefined): Project {
  const name = (id: string, old: string) => find(id)?.name || old;
  return { ...p, addedByName: name(p.addedBy, p.addedByName),
    members: Object.fromEntries(Object.entries(p.members).map(([id, m]) => { const x = find(id); return [id, x ? { ...m, name: x.name, departmentId: x.departmentId ?? m.departmentId } : m]; })) };
}
/** Every brand the signed-in person may open. */
export function useProjects() {
  const { me, find } = useSession(); const all = me.role === 'management'; const c = collection(db, 'projects');
  const a = useLive<Project>(all ? 'projects:all' : `projects:in:${me.id}`, () => all ? query(c) : query(c, where('memberIds', 'array-contains', me.id)));
  const list = a.data.map((p) => withCurrentNames(p, find)).sort(newest);
  return { list, loading: a.loading, error: a.error };
}
/** The brands on screen, shared so each task row can tell who may approve it. */
export const Brands = createContext<Project[]>([]);
export function useRights() { const { me } = useSession(); const list = useContext(Brands); return (t: Task) => taskRights(list.find((p) => p.id === t.projectId), me, t); }
/** Every unfinished task in the agency. Management only. */
export const useOpenTasks = (on: boolean) => useLive<Task>(on ? 'tasks:open' : null, () => query(collectionGroup(db, 'tasks'), where('status', 'in', OPEN)));
/** Work finished since a day, across the agency. Management only. Asks for no more months than the page shows, to stay inside the free daily limit. */
export const useDoneSince = (day: string | null) => useLive<Task>(day && `tasks:done:${day}`, () => query(collectionGroup(db, 'tasks'), where('completedAt', '>=', new Date(`${day}T00:00`))));
export function useTasksOf(personId: string | null) {
  const { me } = useSession(); const g = collectionGroup(db, 'tasks');
  const mine = personId === me.id || me.role === 'management';
  const r = useLive<Task>(personId && `tasks:${personId}:${me.id}`, () => mine ? query(g, where('assigneeId', '==', personId)) : query(g, where('assigneeManagerId', '==', me.id), where('assigneeId', '==', personId)));
  return { ...r, data: [...r.data].sort((x, y) => x.dueDate.localeCompare(y.dueDate)) };
}
/** Tasks of everyone who reports to the signed-in manager. */
export const useTeamTasks = (on = true) => { const { me } = useSession(); return useLive<Task>(on && me.role === 'manager' ? `teamtasks:${me.id}` : null, () => query(collectionGroup(db, 'tasks'), where('assigneeManagerId', '==', me.id))); };
export function useActivity(n: number) {
  const { me } = useSession(); const g = collectionGroup(db, 'activity');
  return useLive<Activity>(me.role === 'employee' ? null : `activity:${me.id}:${n}`, () => me.role === 'management' ? query(g, orderBy('createdAt', 'desc'), limit(n)) : query(g, where('actorManagerId', '==', me.id), orderBy('createdAt', 'desc'), limit(n)));
}
