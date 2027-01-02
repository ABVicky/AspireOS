import { ArrowRight, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addTask } from '../data';
import { useDraft } from '../draft';
import { db } from '../firebase';
import { ago, AGENCY, byUrgency, canOwn, dayText, daysUntil, hello, inReview, iso, isPost, monthName, needsCare, ownerNames, PRIORITIES, sumMade, taskRights, thisMonth, today, toFinish, toPlan, type Made, taskKey } from '../lib';
import { calm, Glide, Slide, Curves, useIntro } from '../motion';
import { useActivity, useFinishedCount, useOpenTasks, useProjects, useTasksOf, useTeamTasks } from '../queries';
import { count, ofDue, spanOf } from '../review';
import { useAct, useSession } from '../state';
import type { Person, Project, Task } from '../types';
import { Avatar, BrandMark, Btn, Empty, fill, Load, PageTitle, Panel, part, PlatformMark, Problem, Skeleton, StageTag } from '../ui';
import { outputsIn, PLATFORMS } from '../work';
import { Welcome } from './Guide';
import { Outputs } from './Month';
import { AnsweredRows, RequestCard } from './Requests';
import { ReviewPanel } from './Review';
import { AskPanel, DailyCheck } from './RewardBits';
import { TaskDialog, TaskRow } from './Tasks';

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
  const tasks = useMemo(() => [...new Map([...(boss ? every.data : manager ? team.data : []), ...mine.data].map((t) => [taskKey(t), t])).values()], [boss, manager, every.data, team.data, mine.data]);
  const slots = slotsFor(tasks); const [picked, setPicked] = useState<string | null>(null); const first = useRef<string | null>(null);
  // Opens on the day that needs attention, then stays put while tasks are finished.
  if (!loading && !first.current) first.current = [today(), ...slots].find((s) => tasks.some((t) => open(t) && inSlot(s)(t))) ?? today();
  const slot = [picked, first.current].find((s) => s && slots.includes(s)) ?? today();
  const P = projects.list; const name = me.name.split(' ')[0];
  const live = P.filter((p) => p.stage === 'active'), own = live.filter((p) => p.ownerIds.includes(me.id)); const hasTeam = people.some((x) => x.active && x.managerIds.includes(me.id));
  // Brands that cannot move on until this person does something.
  const wait = (boss ? live.flatMap((p): [Project, string, string, string][] => p.ownerIds.every((i) => find(i)?.active === false) ? [[p, 'Its manager has left. Add another one.', 'Add a manager', '']] : [])
    : own.flatMap((p): [Project, string, string, string][] => p.memberIds.length === 1 && hasTeam ? [[p, 'No team has been chosen yet.', 'Choose your team', '']] : toPlan(p) ? [[p, `Nothing is planned for ${monthName(toPlan(p))} yet.`, 'Plan the month', '']] : []));
  const n = incoming.length + wait.length;
  const todo = mine.data.filter(toFinish), check = own.reduce((s, p) => s + inReview(p).length, 0), post = live.flatMap((p) => Object.values(p.tasks)).filter((t) => t.d === today() && isPost(t.k) && !t.p).length, late = todo.filter((t) => t.dueDate < today()).length, due = todo.filter((t) => t.dueDate === today()).length;
  const say: [string, string][] = []; if (n) say.push([`${n} ${n === 1 ? 'item' : 'items'} waiting for you`, '#waiting']); if (check) say.push([`${check} ${check === 1 ? 'piece' : 'pieces'} of work to review`, '#review']); if (late) say.push([`${late} late ${late === 1 ? 'task' : 'tasks'}`, `/tasks?who=${me.id}&show=late`]); if (due) say.push([`${due} ${due === 1 ? 'task' : 'tasks'} due today`, `/tasks?who=${me.id}&show=today`]); if (post) say.push([`${post} ${post === 1 ? 'post' : 'posts'} to publish today`, '/posts']);
  const [allWait, setAllWait] = useState(false);
  const intro = useIntro(); const day = <DayPanel tasks={tasks} slot={slot} slots={slots} many={boss || manager} projects={P} />;
  return <><section className={`stage${intro ? ' intro' : ''}`} aria-label="Your week"><Curves draw={intro} /><header className="hello"><div><p>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p><PageTitle name={name}>{`${hello()}, ${name}`}</PageTitle>
      <p className="today-line">{loading ? 'Loading your day.' : say.length ? <>You have {say.map(([t, to], i) => <span key={t}>{i > 0 && (i === say.length - 1 ? ' and ' : ', ')}<Link to={to}>{t}</Link></span>)}.</> : 'Nothing needs your attention.'}</p></div>
      <div className="btns">{boss && <Link to="/projects/new" className="btn main"><Plus size={18} aria-hidden="true" />Add a new brand</Link>}<Btn look={boss ? 'plain' : 'main'} onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />Add task</Btn></div></header>
      <Slide className="week" role="group" aria-label={boss ? 'Work due across the agency' : manager ? 'Work due in your team' : 'Your work by day'}>{slots.map((s) => <DayButton key={s} slot={s} on={!loading && s === slot} tasks={loading ? [] : tasks.filter(inSlot(s))} onPick={() => setPicked(s)} />)}</Slide></section>
    {add && <TaskDialog p={null} pick forId={me.id} onClose={() => setAdd(false)} />}{error && <Problem>{error}</Problem>}
    {loading ? <Skeleton /> : <>
      <Glance tasks={tasks} brands={live} many={boss || manager} boss={boss} />
      {n > 0 && <Panel id="waiting" title="Waiting for you" turn side={<span className="count">{n}</span>}>
        {incoming.length > 0 && <ul className="requests">{incoming.map((r) => <RequestCard key={r.projectId} r={r} />)}</ul>}
        {wait.length > 0 && <ul className="rows">{(allWait ? wait : wait.slice(0, 5)).map(([p, why, act, to]) => <li key={p.id} className="flat"><BrandMark id={p.id} name={p.name} /><span className="lead"><b>{p.name}</b><span className="soft">{why}</span></span><Link className="btn main small" to={`/projects/${p.id}${to}`}>{act}</Link></li>)}</ul>}{wait.length > 5 && <p className="pad"><Btn small look="quiet" onClick={() => setAllWait(!allWait)}>{allWait ? 'Show fewer' : `Show all ${wait.length}`}</Btn></p>}
      </Panel>}
      <ReviewPanel list={own} />
      <DailyCheck /><AskPanel />
      {answered.length > 0 && <Panel title="Answers to your requests"><AnsweredRows list={answered} /></Panel>}
      <div className="cols home"><div>{day}{(boss || own.length > 0) && <AtRisk list={boss ? live : own} all={boss} />}{boss && <Managers list={live} tasks={tasks} />}{manager && <Live />}{!boss && !manager && <MyMonth tasks={mine.data} />}</div><div>{manager && <Team tasks={team.data} />}{!boss && live.some((p) => !p.ownerIds.includes(me.id)) && <MyBrands list={live.filter((p) => !p.ownerIds.includes(me.id))} helping={own.length > 0} />}<Places tasks={tasks} all={boss || manager} />{boss && <Live n={5} />}</div></div>
      <Welcome />
    </>}</>;
}
/** The state of things in six numbers, the ones to act on first. Each one opens the work behind it. */
function Glance({ tasks, brands, many, boss }: { tasks: Task[]; brands: Project[]; many: boolean; boss: boolean }) {
  const o = tasks.filter(open), all = many ? '?who=all&' : '?', late = o.filter(inSlot('late')).length, soon = o.filter((t) => { const n = daysUntil(t.dueDate); return n >= 0 && n < 7; }).length, m = thisMonth();
  // The same sums as the dashboard. Management has only open tasks loaded here, so its work due comes from the brands' own lists, and the database counts what was finished.
  const s = spanOf('month', today()), name = monthName(m).split(' ')[0], x = count(tasks, s), work = brands.flatMap((p) => Object.values(p.tasks)).filter((t) => t.d.startsWith(m)), counted = useFinishedCount(boss ? s.from : null, o.length);
  const due = boss ? { due: work.length, dueDone: work.filter((t) => t.s === 'done').length } : x, done = boss ? counted ?? '-' : x.done;
  const l: [string, number | string, string, string, boolean?][] = [['Due today', o.filter(inSlot(today())).length, `/tasks${all}show=today`, 'still to finish'], ['Late', late, `/tasks${all}show=late`, late ? 'past the due date' : 'nothing is late', late > 0], ['Waiting for approval', o.filter((t) => t.status === 'review').length, `/tasks${all}show=review`, 'under review'], ['Due in 7 days', soon, `/tasks${all}show=week`, 'counting today'], [`${boss ? 'Brand work due' : 'Due'} in ${name}`, ofDue(due), '/dashboard', due.due ? 'finished' : 'nothing is due'], [`Finished in ${name}`, done, '/dashboard', 'whenever it was due']];
  return <section className="glance panel" aria-label="At a glance"><ul>{l.map(([k, n, to, note, bad]) => <li key={k}><Link to={to.replace(/[?&]$/, '')}><span>{k}</span><strong className={bad ? 'late-text' : ''}>{n}</strong><span className="soft">{note}</span></Link></li>)}</ul></section>;
}
function DayButton({ slot, on, tasks, onPick }: { slot: string; on: boolean; tasks: Task[]; onPick: () => void }) {
  const left = tasks.filter(open); const d = slot.length === 10 ? new Date(`${slot}T12:00`) : null;
  const top = d ? slot === today() ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }) : slot === 'late' ? 'Late' : 'Later';
  const count = `${left.length} ${left.length === 1 ? 'task' : 'tasks'} to finish`;
  const label = left.length ? `${left.length} ${left.length === 1 ? 'task' : 'tasks'}` : tasks.length ? 'All done' : 'No tasks';
  const Sign = slot === 'late' ? TriangleAlert : ArrowRight; // Late and Later are not dates, so a sign stands where the date would be.
  return <button type="button" className={`daycell ${slot === 'late' ? 'late' : ''}`} aria-pressed={on} aria-label={`${top}${d ? ` ${d.getDate()}` : ''}, ${label}${left.length ? ' to finish' : ''}${d ? `, ${dayText(slot)}` : ''}`} title={count} onClick={onPick}>
    <span>{top}</span>{' '}<b>{d ? d.getDate() : <Sign size={23} strokeWidth={2.3} aria-hidden="true" />}</b>{' '}<span className="day-n-tasks">{label}</span></button>;
}
/** The chosen day's work. It slides in from the side that day is on. */
function DayPanel({ tasks, slot, slots, many, projects }: { tasks: Task[]; slot: string; slots: string[]; many: boolean; projects: Project[] }) {
  const { me } = useSession(); const box = useRef<HTMLDivElement>(null); const at = slots.indexOf(slot), was = useRef(at);
  useEffect(() => { const by = at - was.current; was.current = at; if (by && !calm()) box.current?.animate([{ opacity: 0, transform: `translateX(${by > 0 ? 28 : -28}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); }, [at]);
  const list = tasks.filter(inSlot(slot)).sort((a, b) => Number(!open(a)) - Number(!open(b)) || a.dueDate.localeCompare(b.dueDate) || PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)); const done = list.filter((t) => !open(t)).length;
  const isDay = slot.length === 10, title = slot === 'late' ? 'Late' : slot === 'later' ? 'Later' : slot === today() ? 'Today' : new Date(`${slot}T12:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const map = new Map(projects.map((p) => [p.id, p])); const all = me.role === 'employee' ? '/tasks' : '/tasks?who=all';
  return <Panel title={title} side={<span className="side-note">{isDay && list.length > 0 && done > 0 && <span className="soft">{done} of {list.length} done</span>}<Link to={all}>See all tasks</Link></span>}><div ref={box} key="day" className={`day-list${isDay ? ' on-day' : ''}`} aria-live="polite">
    {list.length ? <Glide as="ul" className="tasks">{list.slice(0, 6).map((t) => <TaskRow key={taskKey(t)} t={t} canStatus={taskRights(map.get(t.projectId ?? ''), me, t).move} linked={map.has(t.projectId ?? '')} who={many} />)}</Glide> : <p className="free">{slot === today() ? 'Nothing is due today.' : 'Nothing is due on this day.'}</p>}
    {list.length > 6 && <p className="pad"><Link to={all}>See {list.length - 6} more</Link></p>}</div>
    {isDay && <QuickAdd date={slot} />}</Panel>;
}
/** Type and press Enter: the task is yours, due on the day you are looking at. Anything typed while it saves stays. */
function QuickAdd({ date }: { date: string }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [title, setTitle] = useState(''); useDraft(title.trim().length > 1);
  const save = async (e: FormEvent) => { e.preventDefault(); const t = title.trim(); if (t.length < 2 || busy) return; if ((await act(() => addTask(db, me, null, { title: t, details: '', assigneeId: me.id, dueDate: date, priority: 'normal', kind: '', platform: '' }, me), 'Task added. Only you can see it')).ok) setTitle((x) => x.trim() === t ? '' : x); };
  return <form className="quick" onSubmit={save}><Plus size={20} aria-hidden="true" /><input aria-label="Add a task for yourself" placeholder={`Add something for yourself, due ${date === today() ? 'today' : dayText(date)}`} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />{title.trim().length > 1 && <Btn type="submit" small look="main" disabled={busy}>Add</Btn>}</form>;
}
/** The five brands that need help soonest. The full month is on the Brands page. */
function AtRisk({ list, all }: { list: Project[]; all: boolean }) {
  const care = byUrgency(list).filter(needsCare), rest = care.length - 5;
  return <Panel title="Brands that need attention" side={<Link className="no-wrap" to="/projects?view=month">{list.length === 1 ? 'See the month' : `See ${all ? 'all' : 'your'} ${list.length} brands`}</Link>}>{care.length ? <ul className="rows at-risk">{care.slice(0, 5).map((p) => <li key={p.id}><Link to={`/projects/${p.id}`}><BrandMark id={p.id} name={p.name} v={part(p)} /><span className="lead"><b>{p.name}</b><span className="soft">{ownerNames(p)}</span></span><span className="at-state"><StageTag p={p} why /></span></Link></li>)}</ul> : <p className="free">Every brand is on track.</p>}
    {rest > 0 && <p className="pad"><Link to="/projects?show=trouble">See {rest} more</Link></p>}</Panel>;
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
  return <Panel title={`Your ${monthName(thisMonth())}`} side={<span className="side-note"><span className="soft">{all.done} of {all.size} due are finished</span><Link to={`/people/${me.id}`}>See your dashboard</Link></span>}><Outputs made={made} /></Panel>;
}
/** Everyone who can be given a brand, the brands they have, and how their work is going. */
function Managers({ list, tasks }: { list: Project[]; tasks: Task[] }) {
  const { people, deptsName } = useSession(); const l = people.filter((x) => canOwn(x, people) && (x.role === 'manager' || list.some((p) => p.ownerIds.includes(x.id)))).map((x) => { const b = list.filter((p) => p.ownerIds.includes(x.id)), ids = new Set(b.map((p) => p.id)), o = tasks.filter((t) => open(t) && ids.has(t.projectId ?? '')); return { x, b, open: o.length, late: o.filter((t) => t.dueDate < today()).length }; }).sort((a, b) => b.late - a.late || b.b.length - a.b.length);
  return <Panel title="Managers" side={<Link to="/people">{l.length > 5 ? `See all ${l.length}` : 'See everyone'}</Link>}><ul className="rows loads managers">{l.slice(0, 5).map(({ x, b, open: o, late }) => <li key={x.id}><Link to={`/people/${x.id}`}><Avatar id={x.id} name={x.name} dept={x.departmentId} /><span className="lead"><b>{x.name}</b><span className="soft">{deptsName(x)}</span></span><span className="marks">{b.slice(0, 4).map((p) => <span key={p.id} title={p.name}><BrandMark id={p.id} name={p.name} size="s" /></span>)}<span className={b.length ? 'sr' : 'soft'}>{b.length ? b.map((p) => p.name).join(', ') : 'No brands'}</span></span><Load n={`${o} open`} late={late} /></Link></li>)}</ul></Panel>;
}
/** Open work on each platform. Choose one to see its tasks. */
function Places({ tasks, all }: { tasks: Task[]; all: boolean }) {
  const rows = PLATFORMS.map((x) => [x, tasks.filter((t) => open(t) && t.platform === x)] as const).filter(([, l]) => l.length); if (!rows.length) return null;
  return <Panel title="Work by platform"><ul className="rows places-list">{rows.map(([x, l]) => { const late = l.filter((t) => t.dueDate < today()).length; return <li key={x}><Link to={`/tasks?${all ? 'who=all&' : ''}platform=${x}`}><PlatformMark name={x} /><span className="lead"><b>{x}</b></span><Load n={`${l.length} open`} late={late} /></Link></li>; })}</ul></Panel>;
}
function Team({ tasks }: { tasks: Task[] }) {
  const { me, people } = useSession(); const team = people.filter((p) => p.managerIds.includes(me.id) && p.active); if (!team.length) return null;
  const load = (p: Person) => tasks.filter((t) => t.assigneeId === p.id && open(t)); const max = Math.max(1, ...team.map((p) => load(p).length));
  return <Panel id="team" title="Your team" side={<Link to="/tasks?who=all">See their tasks</Link>}><ul className="rows loads">{team.map((p) => { const o = load(p), late = o.filter((t) => t.dueDate < today()).length; return <li key={p.id}><Link to={`/people/${p.id}`}><Avatar id={p.id} name={p.name} dept={p.departmentId} /><span className="lead"><b>{p.name}</b><span className="bar" aria-hidden="true"><i style={fill(o.length / max)} /></span></span><Load n={o.length ? `${o.length} open` : 'Free'} late={late} /></Link></li>; })}</ul></Panel>;
}
/** What people are doing, as it happens. */
function Live({ n = 7 }: { n?: number }) {
  const { find } = useSession(); const a = useActivity(n);
  return <Panel title="Recent activity" side={<Link to="/activity">See all</Link>}>{a.error ? <Problem>{a.error}</Problem> : !a.data.length ? <Empty>{a.loading ? 'Loading' : 'Nothing yet.'}</Empty> : <Glide as="ul" className="live">{a.data.map((x) => <li key={taskKey(x)} data-glide={taskKey(x)}><Avatar id={x.actorId} name={x.actorName} dept={find(x.actorId)?.departmentId} size="s" /><div><p><b>{x.actorName}</b> {x.text}</p><p className="soft">{x.projectName || AGENCY}, {ago(x.createdAt)}</p></div></li>)}</Glide>}</Panel>;
}
