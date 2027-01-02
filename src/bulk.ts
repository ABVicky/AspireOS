// Changing several tasks at once: what would change, and which tasks are left out and why. Each task has the same rights as when it is edited alone.
import { canGiveTo, dayText, goodDay, judges, priorityText, taskRights } from './lib';
import { shift } from './review';
import type { Person, Priority, Project, Task } from './types';
export type Change = { kind: 'who'; id: string } | { kind: 'due'; day: string } | { kind: 'move'; days: number } | { kind: 'priority'; to: Priority };
/** The most tasks in one go, so one action never uses much of the free daily limit. */
export const MOST = 50;
export interface Line { t: Task; from: string; to: string; /** Why this task is left out. Empty when it will change. */ skip: string }
/** Finished work and work this person cannot edit cannot be selected. */
export const canSelect = (p: Project | undefined, me: Person, t: Task) => t.status !== 'done' && !!taskRights(p, me, t).edit;
/** People who can take every one of these tasks. Private tasks are not counted: they are never given away in bulk. */
export function takers(tasks: Task[], brands: Map<string, Project>, me: Person, people: Person[]): Person[] {
  const places = [...new Set(tasks.filter((t) => !t.own && canSelect(brands.get(t.projectId ?? ''), me, t)).map((t) => t.projectId ?? ''))];
  return places.reduce<Person[] | null>((l, id) => { const ok = canGiveTo(brands.get(id) ?? null, me, people); return l ? l.filter((x) => ok.some((y) => y.id === x.id)) : ok; }, null) ?? [];
}
/** The new values a change gives a task. */
export const after = (t: Task, c: Change) => ({ assigneeId: c.kind === 'who' ? c.id : t.assigneeId, dueDate: c.kind === 'due' ? c.day : c.kind === 'move' ? shift(t.dueDate, c.days) : t.dueDate, priority: c.kind === 'priority' ? c.to : t.priority });
export function preview(t: Task, c: Change, p: Project | undefined, me: Person, name: (id: string) => string): Line {
  const x = after(t, c), from = c.kind === 'who' ? name(t.assigneeId) : c.kind === 'priority' ? priorityText[t.priority] : dayText(t.dueDate), to = c.kind === 'who' ? name(x.assigneeId) : c.kind === 'priority' ? priorityText[x.priority] : goodDay(x.dueDate) ? dayText(x.dueDate) : '';
  const skip = t.status === 'done' ? 'Already finished.' : !canSelect(p, me, t) ? 'You cannot change this task.' : c.kind === 'who' && t.own ? 'Private task. Open it to give it to someone.'
    : x.assigneeId === t.assigneeId && x.dueDate === t.dueDate && x.priority === t.priority ? `Already ${c.kind === 'who' ? `assigned to ${to}` : c.kind === 'priority' ? to.toLowerCase() : `due ${to}`}.` : '';
  return { t, from, to, skip };
}
/** Whether a change can be taken back exactly. Giving a task to someone restarts its history, and a manager's new date becomes the agreed one. */
export const canUndo = (t: Task, c: Change, p: Project | undefined, me: Person) => c.kind === 'priority' || c.kind !== 'who' && (t.own || !judges(p, me, t) || (t.agreedDue ?? t.dueDate) === t.dueDate);
