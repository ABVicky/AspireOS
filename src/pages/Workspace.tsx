import { collectionGroup, query, where } from 'firebase/firestore';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Columns3, List, Plus, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { editTask } from '../data';
import { db } from '../firebase';
import { AGENCY, brandOf, dayText, daysUntil, iso, PRIORITIES, priorityText, statusText, taskRights, today } from '../lib';
import { Glide, Slide } from '../motion';
import { useOpenTasks, useProjects, useTasksOf, useTeamTasks } from '../queries';
import { useAct, useLive, useSession } from '../state';
import type { Task } from '../types';
import { Btn, Empty, PageTitle, Problem, Skeleton } from '../ui';
import { PLATFORMS, WORK, workOf } from '../work';
import { TaskBoard, TaskDialog, TaskLink, TaskRow } from './Tasks';

const VIEWS = [['list', 'List', List], ['board', 'Board', Columns3], ['calendar', 'Calendar', CalendarDays]] as const;
const open = (t: Task) => t.status !== 'done';
const SHOW: [string, string, (t: Task) => boolean][] = [['open', 'To finish', open], ['late', 'Late', (t) => open(t) && t.dueDate < today()], ['today', 'Today', (t) => open(t) && t.dueDate === today()], ['week', 'Next 7 days', (t) => open(t) && daysUntil(t.dueDate) >= 0 && daysUntil(t.dueDate) <= 7], ['done', 'Finished', (t) => !open(t)]];
const rank = (t: Task) => PRIORITIES.indexOf(t.priority);
const soonest = (a: Task, b: Task) => a.dueDate.localeCompare(b.dueDate) || rank(a) - rank(b);
type Group = [string, Task[]];
const GROUPS: Record<string, [string, (l: Task[]) => Group[]]> = {
  due: ['Due date', (l) => [['Late', l.filter((t) => t.dueDate < today())], ['Today', l.filter((t) => t.dueDate === today())], ['Next 7 days', l.filter((t) => { const n = daysUntil(t.dueDate); return n > 0 && n <= 7; })], ['Later', l.filter((t) => daysUntil(t.dueDate) > 7)]]],
  brand: ['Brand', (l) => [...new Set(l.map(brandOf))].sort((a, b) => Number(a === AGENCY) - Number(b === AGENCY) || a.localeCompare(b)).map((b) => [b, l.filter((t) => brandOf(t) === b)])],
  type: ['Type of work', (l) => [...WORK.map((w): Group => [w.label, l.filter((t) => t.kind === w.id)]), ['Something else', l.filter((t) => !workOf(t.kind))]]],
  platform: ['Platform', (l) => [...PLATFORMS.map((x): Group => [x, l.filter((t) => t.platform === x)]), ['Not for one platform', l.filter((t) => !t.platform)]]],
  priority: ['Priority', (l) => PRIORITIES.map((p) => [priorityText[p], l.filter((t) => t.priority === p)])],
  status: ['Status', (l) => (['changes', 'doing', 'todo', 'review', 'done'] as const).map((s) => [statusText[s], l.filter((t) => t.status === s)])],
  person: ['Person', (l) => [...new Set(l.map((t) => t.assigneeName))].sort().map((n) => [n, l.filter((t) => t.assigneeName === n)])],
};

/** Each person's tasks from every brand, in one place. Managers and management can switch to someone else's. */
export function WorkspacePage() {
  const { me, people, find } = useSession(); const [sp, setSp] = useSearchParams(); const [add, setAdd] = useState(false);
  const boss = me.role === 'management', manager = me.role === 'manager';
  const staff = people.filter((p) => p.active && p.id !== me.id && (boss || p.managerId === me.id));
  const asked = sp.get('who') ?? (boss ? 'all' : me.id), who = asked === me.id || asked === 'given' || (asked === 'all' && (boss || manager)) || staff.some((p) => p.id === asked) ? asked : me.id;
  const one = useTasksOf(who === 'all' || who === 'given' ? null : who), team = useTeamTasks(manager && who === 'all');
  const every = useOpenTasks(boss && who === 'all');
  const given = useLive<Task>(who === 'given' ? `given:${me.id}` : null, () => query(collectionGroup(db, 'tasks'), where('createdBy', '==', me.id)));
  const src = who === 'given' ? given : who === 'all' ? boss ? every : team : one;
  const tasks = useMemo(() => (who === 'given' ? src.data.filter((t) => t.assigneeId !== me.id) : src.data).map((t) => ({ ...t, assigneeName: find(t.assigneeId)?.name ?? t.assigneeName })), [src.data, who, me.id, find]);
  const person = who === me.id ? null : find(who); const title = who === me.id ? 'My tasks' : who === 'given' ? 'Tasks I gave' : who === 'all' ? boss ? 'Everyone\'s tasks' : 'My team\'s tasks' : `${person?.name}'s tasks`;
  const set = (k: string, v: string) => setSp((s) => { const n = new URLSearchParams(s); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  return <><header className="page"><div><PageTitle>{title}</PageTitle><p className="soft">{boss || manager ? 'Give work, and see how it is going.' : 'Everything you are working on, from every brand.'}</p></div><Btn look="main" onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />Add task</Btn></header>
    {(boss || manager) && <div className="whose"><label htmlFor="whose">Show tasks of</label><select id="whose" value={who} onChange={(e) => set('who', e.target.value)}><option value={me.id}>Me</option><option value="all">{boss ? 'Everyone' : 'My whole team'}</option><option value="given">People I gave tasks to</option><optgroup label="One person">{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup></select></div>}
    {src.error ? <Problem>{src.error}</Problem> : src.loading ? <Skeleton /> : <Views key={who} tasks={tasks} many={who === 'all' || who === 'given'} openOnly={boss && who === 'all'} mine={who === me.id} set={set} show={sp.get('show') ?? 'open'} platform={PLATFORMS.find((x) => x === sp.get('platform')) ?? ''} onAdd={() => setAdd(true)} />}
    {add && <TaskDialog p={null} pick forId={person?.id ?? (who === me.id ? me.id : '')} onClose={() => setAdd(false)} />}</>;
}
function Views({ tasks, many, openOnly, mine, show, platform, set, onAdd }: { platform: string; tasks: Task[]; many: boolean; openOnly: boolean; mine: boolean; show: string; set: (k: string, v: string) => void; onAdd: () => void }) {
  const { me } = useSession(); const { list: projects } = useProjects(); const map = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const remember = (k: string, first: string): [string, (v: string) => void] => { const [v, s] = useState(() => localStorage.getItem(k) ?? first); return [v, (x) => { s(x); localStorage.setItem(k, x); }]; };
  const [view, setView] = remember('tasks:view', 'list'); const [by, setBy] = remember('tasks:by', 'due'); const [brand, setBrand] = useState(''); const [q, setQ] = useState(''); const [edit, setEdit] = useState<Task | null>(null); const [more, setMore] = useState(false); const chosen = Number(!!brand) + Number(!!platform);
  const can = (t: Task) => taskRights(map.get(t.projectId ?? ''), me, t); const brands = [...new Set(tasks.map(brandOf))].sort(); const s = q.trim().toLowerCase();
  const base = tasks.filter((t) => (!brand || brandOf(t) === brand) && (!platform || t.platform === platform) && (!s || `${t.title} ${workOf(t.kind)?.label ?? ''} ${t.platform} ${t.projectName} ${t.assigneeName}`.toLowerCase().includes(s)));
  const f = SHOW.find((x) => x[0] === show) ?? SHOW[0], g = GROUPS[by] && (many || by !== 'person') ? by : 'due';
  const shown = base.filter(f[2]).sort(f[0] === 'done' ? (a, b) => (b.completedAt?.toMillis() ?? 0) - (a.completedAt?.toMillis() ?? 0) : soonest);
  const groups = (f[0] === 'done' && g === 'due' ? [['Finished', shown] as Group] : GROUPS[g][1](shown)).filter(([, l]) => l.length);
  const none = tasks.length && (brand || platform || s) ? 'Nothing matches those filters.' : f[0] === 'done' ? 'Nothing finished yet.' : f[0] === 'late' ? 'Nothing is late.' : mine ? 'No tasks here. Add one to track what you are working on.' : 'No tasks here.';
  return <><div className="filters tools"><Slide className="tabs views" role="group" aria-label="View">{VIEWS.map(([k, t, I]) => <button type="button" key={k} aria-pressed={view === k} onClick={() => setView(k)}><I size={18} aria-hidden="true" />{t}</button>)}</Slide>
      <div className={more ? 'tool-set open' : 'tool-set'}>{view === 'list' && <div className="mini-field"><label htmlFor="group-by">Group by</label><select id="group-by" value={g} onChange={(e) => setBy(e.target.value)}>{Object.entries(GROUPS).filter(([k]) => many || k !== 'person').map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}</select></div>}
        <div className="mini-field"><label htmlFor="brand-is">Brand</label><select id="brand-is" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">All</option>{brands.map((b) => <option key={b}>{b}</option>)}</select></div><div className="mini-field"><label htmlFor="platform-is">Platform</label><select id="platform-is" value={platform} onChange={(e) => set('platform', e.target.value)}><option value="">All</option>{PLATFORMS.map((x) => <option key={x}>{x}</option>)}</select></div><input type="search" aria-label="Filter tasks" placeholder="Filter tasks" value={q} onChange={(e) => setQ(e.target.value)} /><Btn className="filter-btn" aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={17} aria-hidden="true" />Filters{chosen > 0 && <span className="n">{chosen}<span className="sr"> on</span></span>}</Btn></div></div>
    {view === 'list' && <><Slide className="tabs show" role="group" aria-label="Show">{SHOW.filter(([k]) => !openOnly || k !== 'done').map(([k, t, fn]) => <button type="button" key={k} aria-pressed={f[0] === k} onClick={() => set('show', k === 'open' ? '' : k)}>{t} <span>{base.filter(fn).length}</span></button>)}</Slide>
      {!shown.length ? <div className="panel"><Empty action={mine && f[0] === 'open' && !s && !brand && !platform ? <Btn look="main" onClick={onAdd}>Create a task</Btn> : undefined}>{none}</Empty></div> : <Glide className="task-groups">{groups.map(([name, l]) => <details key={name} className={`panel tg ${name === 'Late' ? 'is-late' : ''}`} open><summary><ChevronDown size={19} aria-hidden="true" /><h2>{name}</h2><span className="n">{l.length}</span></summary><ul className="tasks">{l.map((t) => <TaskRow key={(t.projectId ?? '') + t.id} t={t} canStatus={can(t).move} linked={map.has(t.projectId ?? '')} who={many} />)}</ul></details>)}</Glide>}</>}
    {view === 'board' && <section className="work" aria-label="Task board"><TaskBoard tasks={base} brands canMove={(t) => can(t).move} canEdit={(t) => can(t).edit} onEdit={setEdit} doneNote={openOnly ? 'Pick one person to see finished tasks.' : undefined} /></section>}
    {view === 'calendar' && <Calendar tasks={base} many={many} canEdit={(t) => can(t).edit} row={(t) => <TaskRow key={(t.projectId ?? '') + t.id} t={t} canStatus={can(t).move} linked={map.has(t.projectId ?? '')} who={many} />} />}
    {edit && <TaskDialog task={edit} p={map.get(edit.projectId ?? '') ?? null} onClose={() => setEdit(null)} />}</>;
}

/** A month of due dates. Tasks this person manages can be dragged to another day. */
export function Calendar({ tasks, many, canEdit, row }: { tasks: Task[]; many: boolean; canEdit: (t: Task) => boolean; row: (t: Task) => React.ReactNode }) {
  const { me, find } = useSession(); const { act } = useAct(); const [month, setMonth] = useState(() => today().slice(0, 7)); const [day, setDay] = useState(today()); const [drag, setDrag] = useState<Task | null>(null); const [over, setOver] = useState('');
  const [y, m] = month.split('-').map(Number); const first = new Date(y, m - 1, 1); const lead = (first.getDay() + 6) % 7; const weeks = Math.ceil((lead + new Date(y, m, 0).getDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => iso(new Date(y, m - 1, 1 - lead + i, 12))); const on = (d: string) => tasks.filter((t) => t.dueDate === d).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || rank(a) - rank(b));
  const go = (n: number) => { const d = new Date(y, m - 1 + n, 1, 12); setMonth(iso(d).slice(0, 7)); setDay(iso(d).slice(0, 7) === today().slice(0, 7) ? today() : iso(d)); };
  const move = (t: Task, d: string) => { const to = (x: string, from: string) => editTask(db, me, { ...t, dueDate: from }, { title: t.title, details: t.details, assigneeId: t.assigneeId, priority: t.priority, kind: t.kind, platform: t.platform, dueDate: x }, find(t.assigneeId) ?? { name: t.assigneeName, managerId: t.assigneeManagerId }); return act(() => to(d, t.dueDate), `${t.title}: now due ${dayText(d)}`, () => to(t.dueDate, d)); };
  const picked = on(day);
  return <><section className="panel cal-box" aria-label="Calendar"><header><h2 aria-live="polite">{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2><div className="btns"><Btn small onClick={() => { setMonth(today().slice(0, 7)); setDay(today()); }}>Today</Btn><button type="button" className="icon-btn" aria-label="Previous month" onClick={() => go(-1)}><ChevronLeft size={20} /></button><button type="button" className="icon-btn" aria-label="Next month" onClick={() => go(1)}><ChevronRight size={20} /></button></div></header>
    <div className="cal-names" aria-hidden="true">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}</div>
    <div className="cal">{days.map((d) => { const l = on(d), busy = l.filter(open).length; return <div key={d} data-day={d} className={`day${d.startsWith(month) ? '' : ' other'}${d === today() ? ' today' : ''}${d === day ? ' picked' : ''}${over === d ? ' over' : ''}`} onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(d); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(''); }} onDrop={(e) => { e.preventDefault(); if (drag && drag.dueDate !== d) void move(drag, d); setDrag(null); setOver(''); }}>
      <button type="button" className="day-n" aria-pressed={d === day} aria-label={`${dayText(d)}, ${l.length} ${l.length === 1 ? 'task' : 'tasks'}`} onClick={() => setDay(d)}>{Number(d.slice(8))}{l.length > 0 && <span className={`dot-n${busy && d < today() ? ' late' : busy ? '' : ' done'}`}>{l.length}</span>}</button>
      <ul>{l.slice(0, 3).map((t) => <li key={(t.projectId ?? '') + t.id} draggable={canEdit(t)} onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.title); e.dataTransfer.effectAllowed = 'move'; setDrag(t); }} onDragEnd={() => { setDrag(null); setOver(''); }} className={`cal-task p-${t.priority}${t.status === 'done' ? ' done' : ''}`}><TaskLink t={t}>{many ? `${t.assigneeName.split(' ')[0]}: ${t.title}` : t.title}</TaskLink></li>)}</ul>{l.length > 3 && <button type="button" className="more-day" onClick={() => setDay(d)}>{l.length - 3} more</button>}</div>; })}</div></section>
    <section className="panel" aria-label={`Due ${dayText(day)}`}><header><h2>{day === today() ? 'Due today' : `Due ${dayText(day)}`}</h2><span className="soft">{picked.length}</span></header>{picked.length ? <ul className="tasks">{picked.map(row)}</ul> : <Empty>Nothing is due on this day.</Empty>}</section></>;
}
