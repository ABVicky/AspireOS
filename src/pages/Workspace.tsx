import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Columns3, List, ListChecks, Plus, SlidersHorizontal } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { canSelect, MOST } from '../bulk';
import { editTask } from '../data';
import { db } from '../firebase';
import { AGENCY, brandOf, dayText, daysUntil, iso, PRIORITIES, priorityText, statusText, taskRights, today, taskKey, toggle } from '../lib';
import { Glide, Slide } from '../motion';
import { HALF_YEAR, useDoneSince, useGivenTasks, useOpenTasks, useProjects, useTasksOf, useTeamTasks } from '../queries';
import { finishedOn, shift } from '../review';
import { useAct, useSession } from '../state';
import type { Task } from '../types';
import { Btn, Empty, PageTitle, Problem, Skeleton } from '../ui';
import { PLATFORMS, WORK, workOf } from '../work';
import { BulkBar, BulkDialog, type Bulk } from './Bulk';
import { TaskBoard, TaskDialog, TaskLink, TaskRow } from './Tasks';

const VIEWS = [['list', 'List', List], ['board', 'Board', Columns3], ['calendar', 'Calendar', CalendarDays]] as const;
const open = (t: Task) => t.status !== 'done';
/** Stands for work without a brand in the address. */
const NONE = 'agency';
const SHOW: [string, string, (t: Task) => boolean][] = [['open', 'To finish', open], ['late', 'Late', (t) => open(t) && t.dueDate < today()], ['today', 'Today', (t) => open(t) && t.dueDate === today()], ['week', 'Next 7 days', (t) => open(t) && daysUntil(t.dueDate) >= 0 && daysUntil(t.dueDate) <= 7], ['review', 'Waiting for approval', (t) => t.status === 'review'], ['done', 'Finished', (t) => !open(t)]];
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
  const staff = people.filter((p) => p.active && p.id !== me.id && (boss || p.managerIds.includes(me.id)));
  const asked = sp.get('who') ?? (boss ? 'all' : me.id), who = asked === me.id || asked === 'given' || (asked === 'all' && (boss || manager)) || staff.some((p) => p.id === asked) ? asked : me.id;
  const one = useTasksOf(who === 'all' || who === 'given' ? null : who, HALF_YEAR), team = useTeamTasks(manager && who === 'all', HALF_YEAR);
  const every = useOpenTasks(boss && who === 'all');
  const given = useGivenTasks(who === 'given');
  const src = who === 'given' ? given : who === 'all' ? boss ? every : team : one;
  const tasks = useMemo(() => (who === 'given' ? src.data.filter((t) => t.assigneeId !== me.id) : src.data).map((t) => ({ ...t, assigneeName: find(t.assigneeId)?.name ?? t.assigneeName })), [src.data, who, me.id, find]);
  const person = who === me.id ? null : find(who); const title = who === me.id ? 'My tasks' : who === 'given' ? 'Tasks I gave' : who === 'all' ? boss ? 'Everyone\'s tasks' : 'My team\'s tasks' : `${person?.name}'s tasks`;
  // From the address itself: two quick changes would otherwise both start from the older one, and the first would be lost.
  const set = (k: string, v: string) => setSp(() => { const n = new URLSearchParams(window.location.search); if (v) n.set(k, v); else k.split(' ').forEach((x) => n.delete(x)); return n; }, { replace: true });
  return <><header className="page"><div><PageTitle>{title}</PageTitle><p className="soft">{boss || manager ? 'Assign work and follow its progress.' : 'Everything you are working on, from every brand.'}</p></div><Btn look="main" onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />Add task</Btn></header>
    <Views who={who} whose={(boss || manager) && <select aria-label="Show tasks of" value={who} onChange={(e) => set('who', e.target.value)}><option value={me.id}>Me</option><option value="all">{boss ? 'Everyone' : 'My whole team'}</option><option value="given">People I gave tasks to</option><optgroup label="One person">{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup></select>}
      src={src} tasks={tasks} many={who === 'all' || who === 'given'} openOnly={boss && who === 'all'} mine={who === me.id} set={set} sp={sp} onAdd={() => setAdd(true)} />
    {add && <TaskDialog p={null} pick brand={sp.get('brand') ?? ''} forId={person?.id ?? (who === me.id ? me.id : '')} onClose={() => setAdd(false)} />}</>;
}
/** How far back the board's Completed column goes, counting today. */
const WEEK = 7;
/** One bar of controls, then the work. Filters live in the address, so a view can be shared and survives a refresh. */
function Views({ who, whose, src, tasks, many, openOnly, mine, sp, set, onAdd }: { who: string; whose: ReactNode; src: { loading: boolean; error: string }; tasks: Task[]; many: boolean; openOnly: boolean; mine: boolean; sp: URLSearchParams; set: (k: string, v: string) => void; onAdd: () => void }) {
  const { me, find } = useSession(); const { list: projects } = useProjects(); const map = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const remember = (k: string, first: string): [string, (v: string) => void] => { const [v, s] = useState(() => localStorage.getItem(k) ?? first); return [v, (x) => { s(x); localStorage.setItem(k, x); }]; };
  const [view, setView] = remember('tasks:view', 'list'); const [by, setBy] = remember('tasks:by', 'due'); const [edit, setEdit] = useState<Task | null>(null); const [more, setMore] = useState(false);
  // The box keeps what is typed by itself, so the address can follow a moment later.
  const [q, setQ] = useState(sp.get('q') ?? ''), type = (v: string) => { setQ(v); set('q', v.trim()); };
  const platform = PLATFORMS.find((x) => x === sp.get('platform')) ?? '', brands = new Map(tasks.map((t) => [t.projectId ?? NONE, brandOf(t)])), asked = sp.get('brand') ?? '', brand = asked && (brands.has(asked) || map.has(asked) || asked === NONE) ? asked : '';
  if (brand && !brands.has(brand)) brands.set(brand, map.get(brand)?.name ?? AGENCY);
  const chosen = Number(!!brand) + Number(!!platform) + Number(!!q.trim()), panel = useId(), bar = useRef<HTMLButtonElement>(null);
  const clear = () => { setQ(''); set('brand platform q', ''); bar.current?.focus(); };
  // Everyone's finished work is not loaded, because it only grows. The board asks for the last week of it.
  const since = shift(today(), 1 - WEEK), week = useDoneSince(openOnly && view === 'board' ? since : null);
  const can = (t: Task) => taskRights(map.get(t.projectId ?? ''), me, t); const s = q.trim().toLowerCase();
  const fits = (t: Task) => (!brand || (t.projectId ?? NONE) === brand) && (!platform || t.platform === platform) && (!s || `${t.title} ${workOf(t.kind)?.label ?? ''} ${t.platform} ${t.projectName} ${t.assigneeName}`.toLowerCase().includes(s)), base = tasks.filter(fits);
  const onBoard = view !== 'board' ? [] : [...new Map([...week.data.map((t) => ({ ...t, assigneeName: find(t.assigneeId)?.name ?? t.assigneeName })).filter(fits), ...base].map((t) => [taskKey(t), t])).values()].filter((t) => open(t) || finishedOn(t) >= since);
  const shows = SHOW.filter(([k]) => !openOnly || k !== 'done'), f = shows.find((x) => x[0] === (sp.get('show') ?? 'open')) ?? SHOW[0], g = GROUPS[by] && (many || by !== 'person') ? by : 'due';
  const shown = base.filter(f[2]).sort(f[0] === 'done' ? (a, b) => (b.completedAt?.toMillis() ?? 0) - (a.completedAt?.toMillis() ?? 0) : soonest);
  const groups = (f[0] === 'done' && g === 'due' ? [['Finished', shown] as Group] : GROUPS[g][1](shown)).filter(([, l]) => l.length);
  const none = tasks.length && chosen ? 'Nothing matches those filters.' : f[0] === 'done' ? 'Nothing finished yet.' : f[0] === 'late' ? 'Nothing is late.' : f[0] === 'review' ? 'Nothing is waiting for approval.' : mine ? 'No tasks here. Add one to track what you are working on.' : 'No tasks here.';
  // Selecting several. Only what is on screen counts, so a filter can never leave something selected out of sight.
  const [picking, setPicking] = useState(false), [keys, setKeys] = useState<string[]>([]), [bulk, setBulk] = useState<{ kind: Bulk; picked: Task[] } | null>(null), starter = useRef<HTMLButtonElement>(null), latest = useRef(new Map<string, Task>());
  latest.current = new Map(tasks.map((t) => [taskKey(t), t]));
  const may = (t: Task) => canSelect(map.get(t.projectId ?? ''), me, t), ready = shown.filter(may), picked = ready.filter((t) => keys.includes(taskKey(t))), most = ready.slice(0, MOST), all = most.length > 0 && picked.length >= most.length;
  const end = () => { setPicking(false); setKeys([]); setBulk(null); setTimeout(() => starter.current?.focus()); };
  useEffect(() => { setPicking(false); setKeys([]); setBulk(null); }, [who, view]);
  const choice = (label: string, value: string, go: (v: string) => void, children: ReactNode) => <div className="mini-field"><label htmlFor={`${panel}${label}`}>{label}</label><select id={`${panel}${label}`} value={value} onChange={(e) => go(e.target.value)}>{children}</select></div>;
  return <><div className="task-bar" role="group" aria-label="Choose what to see">{whose}
      {view === 'list' && <select aria-label="Show" value={f[0]} onChange={(e) => set('show', e.target.value === 'open' ? '' : e.target.value)}>{shows.map(([k, t, fn]) => <option key={k} value={k}>{t}{src.loading ? '' : ` (${base.filter(fn).length})`}</option>)}</select>}
      <button ref={bar} type="button" className="btn plain filter-btn" aria-expanded={more} aria-controls={panel} onClick={() => setMore(!more)}><SlidersHorizontal size={17} aria-hidden="true" />Filters{chosen > 0 && <span className="n">{chosen}<span className="sr"> on</span></span>}</button>{chosen > 0 && <Btn look="quiet" className="clear-btn" onClick={clear}>Clear all</Btn>}
      <Slide className="tabs views" role="group" aria-label="View">{VIEWS.map(([k, t, I]) => <button type="button" key={k} title={t} aria-pressed={view === k} onClick={() => setView(k)}><I size={18} aria-hidden="true" /><span>{t}</span></button>)}</Slide></div>
    <div className="filter-panel" id={panel} hidden={!more}><div className="mini-field"><label htmlFor={`${panel}q`}>Filter tasks</label><input id={`${panel}q`} type="search" placeholder="In the task, brand or person" value={q} onChange={(e) => type(e.target.value)} /></div>
      {choice('Brand', brand, (v) => set('brand', v), <><option value="">All</option>{[...brands].sort((a, b) => Number(a[0] === NONE) - Number(b[0] === NONE) || a[1].localeCompare(b[1])).map(([id, n]) => <option key={id} value={id}>{n}</option>)}</>)}
      {choice('Platform', platform, (v) => set('platform', v), <><option value="">All</option>{PLATFORMS.map((x) => <option key={x}>{x}</option>)}</>)}
      {view === 'list' && choice('Group by', g, setBy, Object.entries(GROUPS).filter(([k]) => many || k !== 'person').map(([k, [t]]) => <option key={k} value={k}>{t}</option>))}</div>
    {src.error ? <Problem>{src.error}</Problem> : src.loading ? <Skeleton /> : <>
    {view === 'list' && <>{!shown.length ? <div className="panel"><Empty action={chosen ? <Btn onClick={clear}>Clear all filters</Btn> : mine && f[0] === 'open' ? <Btn look="main" onClick={onAdd}>Create a task</Btn> : undefined}>{none}</Empty></div> : <>{(ready.length > 1 || picking) && <div className="pick-line">{picking ? <label><input type="checkbox" checked={all} ref={(x) => { if (x) x.indeterminate = picked.length > 0 && !all; }} onChange={() => setKeys(all ? [] : most.map(taskKey))} />{ready.length > MOST ? `Select the first ${MOST}` : 'Select all shown'}<span className="soft">{ready.length > MOST ? `${MOST} at a time` : ready.length}</span></label> : <button ref={starter} type="button" className="btn quiet small" onClick={() => setPicking(true)}><ListChecks size={17} aria-hidden="true" />Select tasks</button>}</div>}<Glide key={who} className="task-groups">{groups.map(([name, l]) => <details key={name} className={`panel tg ${name === 'Late' ? 'is-late' : ''}`} open><summary><ChevronDown size={19} aria-hidden="true" /><h2>{name}</h2><span className="n">{l.length}</span></summary><ul className="tasks">{l.map((t) => <TaskRow key={taskKey(t)} t={t} canStatus={can(t).move} linked={map.has(t.projectId ?? '')} who={many} pick={picking ? { on: picked.includes(t), can: may(t), full: picked.length >= MOST, set: () => setKeys(toggle(keys, taskKey(t))) } : undefined} />)}</ul></details>)}</Glide>{picking && <BulkBar n={picked.length} go={(kind) => setBulk({ kind, picked })} stop={end} />}</>}
      {f[0] === 'done' && <p className="soft pad">Showing work finished in the last six months.</p>}</>}
    {view === 'board' && <>{week.error && <Problem>{week.error}</Problem>}<section className="work" aria-label="Task board"><h2 className="sr">Task board</h2><TaskBoard key={who} tasks={onBoard} brands canMove={(t) => can(t).move} canEdit={(t) => can(t).edit} onEdit={setEdit} doneDays={WEEK} doneWait={week.loading} /></section></>}
    {view === 'calendar' && <Calendar tasks={base} many={many} canEdit={(t) => can(t).edit} row={(t) => <TaskRow key={taskKey(t)} t={t} canStatus={can(t).move} linked={map.has(t.projectId ?? '')} who={many} />} />}</>}
    {bulk && <BulkDialog kind={bulk.kind} picked={bulk.picked} latest={latest} brands={map} onClose={() => setBulk(null)} onDone={end} />}
    {edit && <TaskDialog task={edit} p={map.get(edit.projectId ?? '') ?? null} onClose={() => setEdit(null)} />}</>;
}

/** A month of due dates. Tasks this person manages can be dragged to another day. */
export function Calendar({ tasks, many, canEdit, row }: { tasks: Task[]; many: boolean; canEdit: (t: Task) => boolean; row: (t: Task) => React.ReactNode }) {
  const { me, find } = useSession(); const { act } = useAct(); const [month, setMonth] = useState(() => today().slice(0, 7)); const [day, setDay] = useState(today()); const [drag, setDrag] = useState<Task | null>(null); const [over, setOver] = useState('');
  const [y, m] = month.split('-').map(Number); const first = new Date(y, m - 1, 1); const lead = (first.getDay() + 6) % 7; const weeks = Math.ceil((lead + new Date(y, m, 0).getDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => iso(new Date(y, m - 1, 1 - lead + i, 12))); const on = (d: string) => tasks.filter((t) => t.dueDate === d).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || rank(a) - rank(b));
  const go = (n: number) => { const d = new Date(y, m - 1 + n, 1, 12); setMonth(iso(d).slice(0, 7)); setDay(iso(d).slice(0, 7) === today().slice(0, 7) ? today() : iso(d)); };
  const move = (t: Task, d: string) => { const to = (x: string, from: string) => editTask(db, me, { ...t, dueDate: from }, { title: t.title, details: t.details, assigneeId: t.assigneeId, priority: t.priority, kind: t.kind, platform: t.platform, dueDate: x }, find(t.assigneeId) ?? { name: t.assigneeName, managerIds: t.assigneeManagerIds }); return act(() => to(d, t.dueDate), `${t.title}: now due ${dayText(d)}`, () => to(t.dueDate, d)); };
  const picked = on(day);
  return <><section className="panel cal-box" aria-label="Calendar"><header><h2 aria-live="polite">{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2><div className="btns"><Btn small onClick={() => { setMonth(today().slice(0, 7)); setDay(today()); }}>Today</Btn><button type="button" className="icon-btn" aria-label="Previous month" onClick={() => go(-1)}><ChevronLeft size={20} /></button><button type="button" className="icon-btn" aria-label="Next month" onClick={() => go(1)}><ChevronRight size={20} /></button></div></header>
    <div className="cal-names" aria-hidden="true">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}</div>
    <div className="cal">{days.map((d) => { const l = on(d), busy = l.filter(open).length; return <div key={d} data-day={d} className={`day${d.startsWith(month) ? '' : ' other'}${d === today() ? ' today' : ''}${d === day ? ' picked' : ''}${over === d ? ' over' : ''}`} onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(d); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(''); }} onDrop={(e) => { e.preventDefault(); if (drag && drag.dueDate !== d) void move(drag, d); setDrag(null); setOver(''); }}>
      <button type="button" className="day-n" aria-pressed={d === day} aria-label={`${Number(d.slice(8))}, ${l.length} ${l.length === 1 ? 'task' : 'tasks'}, ${dayText(d)}`} onClick={() => setDay(d)}>{Number(d.slice(8))}{' '}{l.length > 0 && <span className={`dot-n${busy && d < today() ? ' late' : busy ? '' : ' done'}`}>{l.length}</span>}</button>
      <ul>{l.slice(0, 3).map((t) => <li key={taskKey(t)} draggable={canEdit(t)} onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.title); e.dataTransfer.effectAllowed = 'move'; setDrag(t); }} onDragEnd={() => { setDrag(null); setOver(''); }} className={`cal-task p-${t.priority}${t.status === 'done' ? ' done' : ''}`}><TaskLink t={t}>{many ? `${t.assigneeName.split(' ')[0]}: ${t.title}` : t.title}</TaskLink></li>)}</ul>{l.length > 3 && <button type="button" className="more-day" onClick={() => setDay(d)}>{l.length - 3} more</button>}</div>; })}</div></section>
    <section className="panel" aria-label={`Due ${dayText(day)}`}><header><h2>{day === today() ? 'Due today' : `Due ${dayText(day)}`}</h2><span className="soft">{picked.length}</span></header>{picked.length ? <ul className="tasks">{picked.map(row)}</ul> : <Empty>Nothing is due on this day.</Empty>}</section></>;
}
