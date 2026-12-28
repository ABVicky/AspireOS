import { ArrowRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addTask } from '../data';
import { db } from '../firebase';
import { ago, AGENCY, canOwn, dayText, daysUntil, inReview, iso, isPost, monthName, PRIORITIES, sumMade, taskRights, thisMonth, today, toFinish, toPlan, type Made } from '../lib';
import { calm, Glide, Slide, Curves, useIntro } from '../motion';
import { useActivity, useOpenTasks, useProjects, useTasksOf, useTeamTasks } from '../queries';
import { useAct, useSession } from '../state';
import type { Person, Project, Task } from '../types';
import { Avatar, BrandMark, Btn, Empty, fill, PageTitle, Panel, part, PlatformMark, Problem, Skeleton } from '../ui';
import { outputsIn, PLATFORMS } from '../work';
import { Welcome } from './Guide';
import { MonthBoard, Outputs } from './Month';
import { AnsweredRows, RequestCard } from './Requests';
import { ReviewPanel } from './Review';
import { TaskDialog, TaskRow } from './Tasks';

const hello = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const ahead = (n: number) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() + n); return iso(d); };
const open = (t: Task) => t.status !== 'done';
const inSlot = (slot: string) => (t: Task) => slot === 'late' ? open(t) && t.dueDate < today() : slot === 'later' ? open(t) && daysUntil(t.dueDate) > 6 : t.dueDate === slot;
/** Late work, the next seven days, then everything after. */
const slotsFor = (tasks: Task[]) => [...(tasks.some(inSlot('late')) ? ['late'] : []), ...Array.from({ length: 7 }, (_, i) => ahead(i)), 'later'];

export function Home() {
  const { me, people, find, incoming, answered } = useSession(); const projects = useProjects(); const [add, setAdd] = useState(false);
  const boss = me.role === 'management', manager = me.role === 'manager'; const mine = useTasksOf(me.id), team = useTeamTasks();
  const every = useOpenTasks(boss);
  const loading = projects.loading || mine.loading || team.loading || every.loading; const error = projects.error || mine.error || team.error || every.error;
  const tasks = useMemo(() => [...new Map([...(boss ? every.data : manager ? team.data : []), ...mine.data].map((t) => [(t.projectId ?? '') + t.id, t])).values()], [boss, manager, every.data, team.data, mine.data]);
  const slots = slotsFor(tasks); const [picked, setPicked] = useState<string | null>(null); const first = useRef<string | null>(null);
  // Opens on the day that needs attention, then stays put while tasks are finished.
  if (!loading && !first.current) first.current = [today(), ...slots].find((s) => tasks.some((t) => open(t) && inSlot(s)(t))) ?? today();
  const slot = [picked, first.current].find((s) => s && slots.includes(s)) ?? today();
  const P = projects.list; const name = me.name.split(' ')[0];
  const live = P.filter((p) => p.stage === 'active'), own = live.filter((p) => p.ownerIds.includes(me.id)); const hasTeam = people.some((x) => x.active && x.managerId === me.id);
  // Brands that cannot move on until this person does something.
  const wait = (boss ? live.flatMap((p): [Project, string, string, string][] => p.ownerIds.every((i) => find(i)?.active === false) ? [[p, 'Its manager has left. Add another one.', 'Add a manager', '']] : [])
    : own.flatMap((p): [Project, string, string, string][] => p.memberIds.length === 1 && hasTeam ? [[p, 'Nobody is on it yet.', 'Choose your team', '']] : toPlan(p) ? [[p, `Nothing is planned for ${monthName(toPlan(p))} yet.`, 'Plan the month', '']] : []));
  const n = incoming.length + wait.length;
  const todo = mine.data.filter(toFinish), check = own.reduce((s, p) => s + inReview(p).length, 0), post = live.flatMap((p) => Object.values(p.tasks)).filter((t) => t.d === today() && isPost(t.k) && !t.p).length, late = todo.filter((t) => t.dueDate < today()).length, due = todo.filter((t) => t.dueDate === today()).length;
  const say: [string, string][] = []; if (n) say.push([`${n} ${n === 1 ? 'thing' : 'things'} waiting on you`, '#waiting']); if (check) say.push([`${check} ${check === 1 ? 'piece' : 'pieces'} of work to review`, '#review']); if (late) say.push([`${late} late ${late === 1 ? 'task' : 'tasks'}`, `/tasks?who=${me.id}&show=late`]); if (due) say.push([`${due} ${due === 1 ? 'task' : 'tasks'} due today`, `/tasks?who=${me.id}&show=today`]); if (post) say.push([`${post} ${post === 1 ? 'post' : 'posts'} to publish today`, '/posts']);
  const intro = useIntro(); const day = <DayPanel tasks={tasks} slot={slot} slots={slots} many={boss || manager} projects={P} />;
  return <><section className={intro ? 'stage intro' : 'stage'} aria-label="Your week"><Curves draw={intro} /><header className="hello"><div><p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p><PageTitle name={name}>{`${hello()}, ${name}`}</PageTitle>
      <p className="today-line">{loading ? 'Getting your day ready.' : say.length ? <>You have {say.map(([t, to], i) => <span key={t}>{i > 0 && (i === say.length - 1 ? ' and ' : ', ')}<Link to={to}>{t}</Link></span>)}.</> : 'You are all caught up. Nothing is waiting on you.'}</p></div>
      <div className="btns">{boss && <Link to="/projects/new" className="btn main"><Plus size={18} aria-hidden="true" />Add a new brand</Link>}<Btn look={boss ? 'plain' : 'main'} onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />Add task</Btn></div></header>
      <Slide className="week" role="group" aria-label={boss ? 'Work due across the agency' : manager ? 'Work due in your team' : 'Your work by day'}>{slots.map((s) => <DayButton key={s} slot={s} on={!loading && s === slot} tasks={loading ? [] : tasks.filter(inSlot(s))} onPick={() => setPicked(s)} />)}</Slide></section>
    {add && <TaskDialog p={null} pick forId={me.id} onClose={() => setAdd(false)} />}{error && <Problem>{error}</Problem>}
    {loading ? <Skeleton /> : <>
      <Glance tasks={tasks} brands={boss ? live : own} many={boss || manager} />
      {n > 0 && <Panel id="waiting" title="Waiting on you" turn side={<span className="count">{n}</span>}>
        {incoming.length > 0 && <ul className="requests">{incoming.map((r) => <RequestCard key={r.projectId} r={r} />)}</ul>}
        {wait.length > 0 && <ul className="rows">{wait.map(([p, why, act, to]) => <li key={p.id} className="flat"><BrandMark id={p.id} name={p.name} /><span className="lead"><b>{p.name}</b><span className="soft">{why}</span></span><Link className="btn main small" to={`/projects/${p.id}${to}`}>{act}</Link></li>)}</ul>}
      </Panel>}
      <ReviewPanel list={own} />
      {answered.length > 0 && <Panel title="Answers to your requests"><AnsweredRows list={answered} /></Panel>}
      {(boss || own.length > 0) && <MonthBoard list={boss ? P : P.filter((p) => p.ownerIds.includes(me.id))} title={boss ? 'All brands' : 'Your brands'} />}
      <div className="cols home"><div>{day}{boss && <Managers list={live} tasks={tasks} />}{manager && <Live />}{!boss && !manager && <MyMonth tasks={mine.data} />}</div><div>{manager && <Team tasks={team.data} />}{!boss && live.some((p) => !p.ownerIds.includes(me.id)) && <MyBrands list={live.filter((p) => !p.ownerIds.includes(me.id))} helping={own.length > 0} />}<Places tasks={tasks} all={boss || manager} />{boss && <Live n={5} />}</div></div>
      <Welcome />
    </>}</>;
}
/** The state of things in five numbers. Each one opens the work behind it. */
function Glance({ tasks, brands, many }: { tasks: Task[]; brands: Project[]; many: boolean }) {
  const o = tasks.filter(open), all = many ? '?who=all&' : '?', late = o.filter(inSlot('late')).length, soon = o.filter((t) => { const n = daysUntil(t.dueDate); return n >= 0 && n < 7; }).length, m = thisMonth();
  const month = brands.length ? brands.flatMap((p) => Object.values(p.tasks)).filter((t) => t.d.startsWith(m)).map((t) => t.s === 'done') : tasks.filter((t) => t.dueDate.startsWith(m)).map((t) => !open(t)), done = month.filter(Boolean).length;
  const l: [string, number | string, string, string, boolean?][] = [['Open', o.length, `/tasks${all}`, 'tasks to finish'], ['Late', late, `/tasks${all}show=late`, late ? 'past the due date' : 'nothing is late', late > 0], ['Under review', o.filter((t) => t.status === 'review').length, `/tasks${all}`, 'waiting for approval'], ['Due in 7 days', soon, `/tasks${all}`, 'counting today'], [`${monthName(m).split(' ')[0]} so far`, month.length ? `${Math.round(100 * done / month.length)}%` : '-', '/dashboard', month.length ? `${done} of ${month.length} tasks finished` : 'nothing planned']];
  return <section className="glance panel" aria-label="At a glance"><ul>{l.map(([k, n, to, note, bad]) => <li key={k}><Link to={to.replace(/[?&]$/, '')}><span>{k}</span><strong className={bad ? 'late-text' : ''}>{n}</strong><span className="soft">{note}</span></Link></li>)}</ul></section>;
}
function DayButton({ slot, on, tasks, onPick }: { slot: string; on: boolean; tasks: Task[]; onPick: () => void }) {
  const left = tasks.filter(open).sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)); const d = slot.length === 10 ? new Date(`${slot}T12:00`) : null;
  const top = d ? slot === today() ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }) : slot === 'late' ? 'Late' : 'Later';
  const count = `${left.length} ${left.length === 1 ? 'task' : 'tasks'} to finish`;
  return <button type="button" className={`daycell ${slot === 'late' ? 'late' : ''}`} aria-pressed={on} aria-label={`${top}${d ? ` ${dayText(slot)}` : ''}, ${count}`} title={count} onClick={onPick}>
    <span>{top}</span><b>{d ? d.getDate() : slot === 'later' && left.length ? `+${left.length}` : left.length}</b><span className="pips">{left.slice(0, 5).map((t) => <i key={(t.projectId ?? '') + t.id} className={`p-${t.priority}`} />)}{left.length > 5 && <em>+{left.length - 5}</em>}{!left.length && tasks.length > 0 && <em>Done</em>}</span></button>;
}
/** The chosen day's work. It slides in from the side that day is on. */
function DayPanel({ tasks, slot, slots, many, projects }: { tasks: Task[]; slot: string; slots: string[]; many: boolean; projects: Project[] }) {
  const { me } = useSession(); const box = useRef<HTMLDivElement>(null); const at = slots.indexOf(slot), was = useRef(at);
  useEffect(() => { const by = at - was.current; was.current = at; if (by && !calm()) box.current?.animate([{ opacity: 0, transform: `translateX(${by > 0 ? 28 : -28}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); }, [at]);
  const list = tasks.filter(inSlot(slot)).sort((a, b) => Number(!open(a)) - Number(!open(b)) || a.dueDate.localeCompare(b.dueDate) || PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)); const done = list.filter((t) => !open(t)).length;
  const isDay = slot.length === 10, title = slot === 'late' ? 'Late' : slot === 'later' ? 'Later' : slot === today() ? 'Today' : new Date(`${slot}T12:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const map = new Map(projects.map((p) => [p.id, p])); const all = me.role === 'employee' ? '/tasks' : '/tasks?who=all';
  return <Panel title={title} side={<span className="side-note">{isDay && list.length > 0 && done > 0 && <span className="soft">{done} of {list.length} done</span>}<Link to={all}>See all tasks</Link></span>}><div ref={box} key="day" className={`day-list${isDay ? ' on-day' : ''}`} aria-live="polite">
    {list.length ? <Glide as="ul" className="tasks">{list.slice(0, 8).map((t) => <TaskRow key={(t.projectId ?? '') + t.id} t={t} canStatus={taskRights(map.get(t.projectId ?? ''), me, t).move} linked={map.has(t.projectId ?? '')} who={many} />)}</Glide> : <p className="free">{slot === today() ? 'Nothing is due today.' : 'Nothing is due on this day.'}</p>}
    {list.length > 8 && <p className="pad"><Link to={all}>See {list.length - 8} more</Link></p>}</div>
    {isDay && <QuickAdd date={slot} />}</Panel>;
}
/** Type and press Enter: the task is yours, due on the day you are looking at. */
function QuickAdd({ date }: { date: string }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [title, setTitle] = useState('');
  const save = async (e: FormEvent) => { e.preventDefault(); const t = title.trim(); if (t.length < 2 || busy) return; if ((await act(() => addTask(db, me, null, { title: t, details: '', assigneeId: me.id, dueDate: date, priority: 'normal', kind: '', platform: '' }, me), 'Task added')).ok) setTitle(''); };
  return <form className="quick" onSubmit={save}><Plus size={20} aria-hidden="true" /><input aria-label="Add a task for yourself" placeholder={`Add something for yourself, due ${date === today() ? 'today' : dayText(date)}`} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />{title.trim().length > 1 && <Btn type="submit" small look="main" disabled={busy}>Add</Btn>}</form>;
}
/** Brands someone works on but does not manage. */
function MyBrands({ list, helping }: { list: Project[]; helping: boolean }) {
  const { me } = useSession();
  return <Panel title={helping ? 'Brands you help on' : 'Your brands'} side={<Link to="/projects">See all</Link>}><ul className="rows brands">{list.slice(0, 5).map((p) => { const all = Object.values(p.tasks).filter((t) => t.a === me.id && t.s !== 'done'), late = all.filter((t) => t.d < today()).length; return <li key={p.id}><Link to={`/projects/${p.id}`}><BrandMark id={p.id} name={p.name} v={part(p)} /><span className="lead"><b>{p.name}</b><span className="soft">{all.length ? `${all.length} open for you` : 'Nothing open for you'}</span></span>{late > 0 ? <span className="late-text">{late} late</span> : <ArrowRight size={18} aria-hidden="true" />}</Link></li>; })}</ul></Panel>;
}
/** What one person is making this month, by type. */
function MyMonth({ tasks }: { tasks: Task[] }) {
  const { me } = useSession();
  const l = tasks.filter((t) => t.dueDate.startsWith(thisMonth())); const made = outputsIn(l.map((t) => t.kind)).map((o): Made => { const x = l.filter((t) => o.kinds.includes(t.kind)); return { o, want: 0, planned: x.length, done: x.filter((t) => !open(t)).length }; }).filter((x) => x.planned); if (!made.length) return null;
  const all = sumMade(made);
  return <Panel title={`Your ${monthName(thisMonth())}`} side={<span className="side-note"><span className="soft">{all.done} of {all.size} done</span><Link to={`/people/${me.id}`}>See your dashboard</Link></span>}><Outputs made={made} /></Panel>;
}
/** Everyone who can be given a brand, the brands they have, and how their work is going. */
function Managers({ list, tasks }: { list: Project[]; tasks: Task[] }) {
  const { people, deptName } = useSession(); const l = people.filter((x) => canOwn(x, people) && (x.role === 'manager' || list.some((p) => p.ownerIds.includes(x.id)))).map((x) => { const b = list.filter((p) => p.ownerIds.includes(x.id)), ids = new Set(b.map((p) => p.id)), o = tasks.filter((t) => open(t) && ids.has(t.projectId ?? '')); return { x, b, open: o.length, late: o.filter((t) => t.dueDate < today()).length }; }).sort((a, b) => b.late - a.late || b.b.length - a.b.length);
  return <Panel title="Managers" side={<Link to="/projects">See their brands</Link>}><ul className="rows loads managers">{l.map(({ x, b, open: o, late }) => <li key={x.id}><Link to={`/people/${x.id}`}><Avatar id={x.id} name={x.name} dept={x.departmentId} /><span className="lead"><b>{x.name}</b><span className="soft">{deptName(x.departmentId)}</span></span><span className="marks">{b.slice(0, 4).map((p) => <span key={p.id} title={p.name}><BrandMark id={p.id} name={p.name} size="s" /></span>)}<span className={b.length ? 'sr' : 'soft'}>{b.length ? b.map((p) => p.name).join(', ') : 'No brands'}</span></span><span className="load"><span>{o} open</span>{late > 0 && <span className="late-text">{late} late</span>}</span></Link></li>)}</ul></Panel>;
}
/** Open work on each platform. Choose one to see its tasks. */
function Places({ tasks, all }: { tasks: Task[]; all: boolean }) {
  const rows = PLATFORMS.map((x) => [x, tasks.filter((t) => open(t) && t.platform === x)] as const).filter(([, l]) => l.length); if (!rows.length) return null;
  return <Panel title="Work by platform"><ul className="rows places-list">{rows.map(([x, l]) => { const late = l.filter((t) => t.dueDate < today()).length; return <li key={x}><Link to={`/tasks?${all ? 'who=all&' : ''}platform=${x}`}><PlatformMark name={x} /><span className="lead"><b>{x}</b></span><span className="load"><span>{l.length} open</span>{late > 0 && <span className="late-text">{late} late</span>}</span></Link></li>; })}</ul></Panel>;
}
function Team({ tasks }: { tasks: Task[] }) {
  const { me, people } = useSession(); const team = people.filter((p) => p.managerId === me.id && p.active); if (!team.length) return null;
  const load = (p: Person) => tasks.filter((t) => t.assigneeId === p.id && open(t)); const max = Math.max(1, ...team.map((p) => load(p).length));
  return <Panel id="team" title="Your team" side={<Link to="/tasks?who=all">See their tasks</Link>}><ul className="rows loads">{team.map((p) => { const o = load(p), late = o.filter((t) => t.dueDate < today()).length; return <li key={p.id}><Link to={`/people/${p.id}`}><Avatar id={p.id} name={p.name} dept={p.departmentId} /><span className="lead"><b>{p.name}</b><span className="bar" aria-hidden="true"><i style={fill(o.length / max)} /></span></span><span className="load"><span>{o.length ? `${o.length} open` : 'Free'}</span>{late > 0 && <span className="late-text">{late} late</span>}</span></Link></li>; })}</ul></Panel>;
}
/** What people are doing, as it happens. */
function Live({ n = 7 }: { n?: number }) {
  const { find } = useSession(); const a = useActivity(n);
  return <Panel title="Happening now" side={<Link to="/activity">See all</Link>}>{a.error ? <Problem>{a.error}</Problem> : !a.data.length ? <Empty>{a.loading ? 'Loading' : 'Nothing yet.'}</Empty> : <Glide as="ul" className="live">{a.data.map((x) => <li key={(x.projectId ?? '') + x.id} data-glide={(x.projectId ?? '') + x.id}><Avatar id={x.actorId} name={x.actorName} dept={find(x.actorId)?.departmentId} size="s" /><div><p><b>{x.actorName}</b> {x.text}</p><p className="soft">{x.projectName || AGENCY}, {ago(x.createdAt)}</p></div></li>)}</Glide>}</Panel>;
}
