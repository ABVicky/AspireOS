import { Info, MessagesSquare, CalendarDays, CalendarPlus, CalendarRange, ClipboardList, Eye, FileChartColumn, NotebookPen, Columns3, ExternalLink, LayoutGrid, Lightbulb, Plus, UserPlus } from 'lucide-react';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { assign, cancelRequest, postUpdate, removeMember, sendRequest, setCompleted } from '../data';
import { useDraft } from '../draft';
import { db } from '../firebase';
import { ago, byUrgency, canOwn, errorText, inDept, iso, kindText, monthName, monthOf, needsCare, ownerNames, progress, sumMade, taskRights, thisMonth, today, toFinish, toPlan, names, toggle, managersFirst } from '../lib';
import { Glide, Slide } from '../motion';
import { useProjects, useTasksOf, withCurrentNames } from '../queries';
import { useAct, useLive, useSession } from '../state';
import type { Activity, ClientInfo, JoinRequest, Person, Project, Task, Update } from '../types';
import { Avatar, BrandMark, Btn, Confirm, Dialog, Empty, Field, FormEnd, PageTitle, PeoplePick, Panel, PeoplePicker, Problem, ProjectCards, Skeleton, StageTag } from '../ui';
import { MeetingsTab } from './Meetings';
import { MonthBoard, MonthPanel } from './Month';
import { PlanDialog } from './Plan';
import { ReportTab } from './Report';
import { DeliverablesDialog } from './Deliverables';
import { PageLinks, PagesDialog } from './BrandPages';
import { TaskBoard, TaskNext, TaskDialog, TaskLink, TaskRow } from './Tasks';
import { FillDialog } from './Fill';
import { UploadDialog } from './Upload';
import { Calendar } from './Workspace';

const FILTERS: [string, string, (p: Project) => boolean][] = [['open', 'Active', (p) => p.stage === 'active'], ['trouble', 'Need attention', needsCare], ['done', 'Completed', (p) => p.stage === 'completed']];
export function ProjectsPage() {
  const { me } = useSession(); const { list, loading, error } = useProjects(); const [sp, setSp] = useSearchParams(); const [q, setQ] = useState(''); 
  const boss = me.role === 'management', owns = list.some((p) => p.ownerIds.includes(me.id)), views = [['cards', 'Cards', LayoutGrid], ...(boss ? [['board', 'By manager', Columns3] as const] : []), ...(boss || owns ? [['month', 'By month', CalendarRange] as const] : [])] as const;
  const [kept, setKept] = useState(() => localStorage.getItem('view')); const view = views.find(([k]) => k === (sp.get('view') ?? kept))?.[0] ?? 'cards';
  const set = (k: string, v: string) => setSp(() => { const n = new URLSearchParams(window.location.search); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true }), pick = (v: string) => { setKept(v); localStorage.setItem('view', v); set('view', ''); };
  const f = FILTERS.find((x) => x[0] === sp.get('show')) ?? FILTERS[0]; const s = q.trim().toLowerCase();
  const shown = (f[0] === 'done' ? list : byUrgency(list)).filter(f[2]).filter((p) => boss || view !== 'month' || p.ownerIds.includes(me.id)).filter((p) => !s || `${p.name} ${p.services.join(' ')} ${(p.platforms ?? []).join(' ')} ${Object.values(p.members).map((m) => m.name).join(' ')}`.toLowerCase().includes(s));
  const managers = [...new Set(shown.map(ownerNames))].sort();
  return <><header className="page"><PageTitle>Brands</PageTitle>{boss && <Link to="/projects/new" className="btn main"><Plus size={18} aria-hidden="true" />Add a new brand</Link>}</header>
    <div className="filters"><Slide className="tabs show" role="group" aria-label="Show">{FILTERS.map(([k, t, fn]) => <button type="button" key={k} aria-pressed={k === f[0]} onClick={() => set('show', k === 'open' ? '' : k)}>{t} <span>{list.filter(fn).length}</span></button>)}</Slide><input type="search" aria-label="Search brands" placeholder="Filter this list" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {error && <Problem>{error}</Problem>}
    <div className="view brand-views"><p className="soft" role="status">{loading ? '' : `${shown.length} ${shown.length === 1 ? 'brand' : 'brands'}`}</p>{views.length > 1 && <Slide className="tabs views" role="group" aria-label="View">{views.map(([k, t, I]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => pick(k)}><I size={18} aria-hidden="true" />{t}</button>)}</Slide>}</div>
    {loading ? <Skeleton n={6} /> : !shown.length ? <div className="panel"><Empty>{s ? 'Nothing matches that search.' : f[0] === 'open' ? boss ? 'No active brands. Add one to get started.' : 'You are not on a brand yet.' : 'There are no brands here.'}</Empty></div> : view === 'month' ? <MonthBoard list={shown} title={boss ? 'All brands' : 'Your brands'} /> : view === 'cards' ? <ProjectCards list={shown} />
      : <div className="stages">{managers.map((name) => { const l = shown.filter((p) => ownerNames(p) === name); return <section key={name} aria-label={name}><h2>{name} <span className="n">{l.length}</span></h2><ProjectCards list={l} /></section>; })}</div>}</>;
}

export function ProjectPage() {
  const { id = '' } = useParams(); const { me, find } = useSession(); const { key } = useLocation(); const [again, setAgain] = useState(0);
  const [p, setP] = useState<Project | null>(null); const [state, setState] = useState<'loading' | 'ok' | 'none'>('loading');
  useEffect(() => { setState('loading'); return onSnapshot(doc(db, 'projects', id), (s) => { if (!s.exists()) { setState('none'); return; } setP({ ...s.data({ serverTimestamps: 'estimate' }), id: s.id } as Project); setState('ok'); }, () => setState('none')); }, [id, again]);
  // Being asked back leads to the same address, so look again if it was closed before.
  const closed = useRef(false); closed.current = state === 'none'; useEffect(() => { if (closed.current) setAgain((n) => n + 1); }, [key]);
  if (state === 'loading') return <Skeleton />;
  if (state === 'none' || !p) return <Empty title="You cannot open this brand" action={<Link className="btn plain" to="/projects">See your brands</Link>}>Only the people on it and management can.</Empty>;
  return <ProjectView key={`${id}:${p.memberIds.includes(me.id)}`} p={withCurrentNames(p, find)} />;
}
function ProjectView({ p }: { p: Project }) {
  const { me, people, find, deptName, deptsName } = useSession(); const { act, busy } = useAct();
  const boss = me.role === 'management', member = p.memberIds.includes(me.id), owner = p.ownerIds.includes(me.id), team = member && p.members[me.id]?.kind !== 'helper', inside = member || boss, live = p.stage === 'active';
  const sub = (n: string) => collection(db, 'projects', p.id, n);
  const tasks = useLive<Task>(inside ? `t:${p.id}` : null, () => query(sub('tasks')));
  // This person's private tasks for the brand. Only they see these on the board.
  const mineOnly = useTasksOf(me.id), own = mineOnly.data.filter((t) => t.own && t.projectId === p.id);
  const reqs = useLive<JoinRequest>(inside ? `r:${p.id}` : null, () => query(sub('requests')));
  const [sp, setSp] = useSearchParams(); const tab = inside ? TABS.find(([k]) => k === sp.get('tab'))?.[0] ?? 'work' : 'work', pick = (k: string) => setSp((s) => { const n = new URLSearchParams(s); if (k === 'work') n.delete('tab'); else n.set('tab', k); return n; }, { replace: true });
  // Read only when someone opens that tab.
  const updates = useLive<Update>(inside && tab === 'updates' ? `u:${p.id}` : null, () => query(sub('updates'), orderBy('createdAt', 'desc'), limit(50)));
  const log = useLive<Activity>(inside && tab === 'updates' ? `a:${p.id}` : null, () => query(sub('activity'), orderBy('createdAt', 'desc'), limit(15)));
  const seesClient = boss || owner;
  const [client, setClient] = useState<ClientInfo | null>(null);
  useEffect(() => { if (seesClient) return onSnapshot(doc(db, 'projects', p.id, 'private', 'client'), (s) => setClient((s.data() as ClientInfo) ?? null), (e) => console.error(errorText(e))); }, [p.id, seesClient]);
  const [open, setOpen] = useState<'amounts' | 'pages' | 'task' | 'plan' | 'upload' | 'ask' | 'own' | 'team' | 'done' | null | 'fill'>(null); const [month, setMonth] = useState(''); const plan = (m = '') => { setMonth(m); setOpen('plan'); }; const [view, setView] = useState(() => localStorage.getItem('brand:view') === 'calendar' ? 'calendar' : 'board'); const show = (v: string) => { setView(v); localStorage.setItem('brand:view', v); }; const [edit, setEdit] = useState<Task | null>(null); const [remove, setRemove] = useState<string | null>(null);
  const pending = reqs.data.filter((r) => r.status === 'pending');
  const mineToAdd = owner ? people.filter((x) => x.active && x.managerIds.includes(me.id) && !p.memberIds.includes(x.id)) : [];
  // The board keeps to this month and whatever is still open, so it stays short as months go by.
  const now = thisMonth(), recent = (t: Task) => t.status !== 'done' || t.dueDate.startsWith(now) || (!!t.completedAt && iso(t.completedAt.toDate()).startsWith(now)), current = tasks.data.filter(recent);
  const made = sumMade(monthOf(p));
  const pr = progress(p); const left = pr.total - pr.done;
  const mine = [...tasks.data, ...own].filter((t) => t.assigneeId === me.id && toFinish(t)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const reviews = owner ? tasks.data.filter((t) => t.status === 'review').sort((a, b) => a.dueDate.localeCompare(b.dueDate)) : [];
  const lateOnes = tasks.data.filter((t) => toFinish(t) && t.assigneeId !== me.id && t.dueDate < today()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const asker = reqs.data.find((r) => r.id === me.id)?.fromName;
  // One clear thing to do next, for the person looking.
  const next: { text: string; more?: string; button?: ReactNode } | null = !live || tasks.loading ? null
    : !member ? null
    : owner && p.memberIds.length === 1 && mineToAdd.length ? { text: 'Choose your team', more: 'They get the brand immediately.', button: <Btn look="main" onClick={() => setOpen('team')}><UserPlus size={18} aria-hidden="true" />Choose your team</Btn> }
    : reviews.length ? { text: reviews.length === 1 ? `Review: ${reviews[0].title}` : `${reviews.length} pieces of work need your review`, more: `${reviews.length === 1 ? '' : `Start with "${reviews[0].title}". `}Approve it, or ask for changes.`, button: <TaskLink t={reviews[0]} look="btn main"><Eye size={18} aria-hidden="true" />Review</TaskLink> }
    : mine.length && mine[0].dueDate <= today() ? { text: `Your next task: ${mine[0].title}`, more: mine.length > 1 ? `${mine.length} tasks here are yours.` : undefined, button: <TaskNext t={mine[0]} /> }
    : owner && lateOnes.length ? { text: lateOnes.length === 1 ? `Late: ${lateOnes[0].title}` : `${lateOnes.length} tasks are late`, more: `${lateOnes.length === 1 ? '' : `Start with "${lateOnes[0].title}". `}Check with ${find(lateOnes[0].assigneeId)?.name ?? lateOnes[0].assigneeName}, or change the date or the person.`, button: <Btn onClick={() => setEdit(lateOnes[0])}>Change task</Btn> }
    : owner && toPlan(p) ? { text: `Plan ${monthName(toPlan(p))}`, more: `${sumMade(monthOf(p, toPlan(p))).left} pieces of work are due to this brand in the month.`, button: <Btn look="main" onClick={() => plan(toPlan(p))}><CalendarRange size={18} aria-hidden="true" />Plan the month</Btn> }
    : team && !pr.total ? { text: 'Set up the work', more: 'Start from a ready plan for the service, or add tasks one by one.', button: <Btn look="main" onClick={() => plan()}><CalendarRange size={18} aria-hidden="true" />Plan the month</Btn> }
    : mine.length ? { text: `Your next task: ${mine[0].title}`, more: mine.length > 1 ? `${mine.length} tasks here are yours.` : undefined, button: <TaskNext t={mine[0]} /> }
    : owner && !left ? { text: 'Every task is done', more: made.left ? `${made.left} more are due to this brand this month.` : 'This month is finished. You can plan the next one.', button: <Btn look="main" onClick={() => plan()}><CalendarRange size={18} aria-hidden="true" />Plan more work</Btn> }
    : !team ? { text: 'You have no open tasks here', more: `${asker ?? 'The team'} can give you one. You can also post an update under Updates.` }
    : { text: 'You have no open tasks here', more: left ? `${left} ${left === 1 ? 'task is' : 'tasks are'} with other people.` : undefined };
  const lastOwner = !!remove && p.ownerIds.length === 1 && p.ownerIds[0] === remove;
  const theirOpen = remove ? Object.values(p.tasks).filter((t) => t.a === remove && t.s !== 'done').length : 0;
  const about = <div className="cols"><div><Panel title="Brief"><div className="prose"><p className="words">{p.brief}</p>{p.briefLink && <p><a href={p.briefLink} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true" />Open client files</a></p>}</div></Panel>
      {seesClient && client && <Panel title="Client contact"><dl className="facts">{([['Contact', client.contactName], ['Phone', client.phone], ['Email', client.email]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><p className="hint pad">Only management and the brand's manager see this.</p></Panel>}</div><div><Panel title="People" side={team && live ? <div className="btns">{mineToAdd.length > 0 && <Btn small onClick={() => setOpen('team')}><UserPlus size={16} aria-hidden="true" />Add my people</Btn>}<Btn small look={mineToAdd.length ? 'quiet' : 'plain'} onClick={() => setOpen('ask')}>Ask someone</Btn></div> : boss && live ? <Btn small onClick={() => setOpen('own')}><UserPlus size={16} aria-hidden="true" />Add a manager</Btn> : undefined}>
        {p.memberIds.length ? <ul className="crew">{[...p.memberIds].sort((a, b) => 'oeh'.indexOf(p.members[a].kind[0]) - 'oeh'.indexOf(p.members[b].kind[0])).map((i) => { const m = p.members[i]; return <li key={i}><Avatar id={i} name={m.name} dept={m.departmentId} size="s" open /><span className="lead">{boss || i === me.id || find(i)?.managerIds.includes(me.id) ? <Link to={`/people/${i}`}>{m.name}</Link> : <span>{m.name}</span>}<span className="soft">{find(i) ? deptsName(find(i)!) : deptName(m.departmentId)}</span></span><span className="soft">{kindText[m.kind]}</span>{(boss || (owner && m.kind !== 'owner')) && p.stage !== 'completed' && <Btn small look="quiet" aria-label={`Remove ${m.name}`} onClick={() => setRemove(i)}>Remove</Btn>}</li>; })}</ul> : <Empty>Nobody has joined yet.</Empty>}
        {pending.length > 0 && <div className="group"><h3>Asked, waiting for an answer</h3><ul className="crew">{pending.map((r) => <li key={r.id}><Avatar id={r.toId} name={r.toName} dept={r.toDepartmentId} size="s" open /><span className="lead"><span>{r.toName}</span><span className="soft">By {r.fromName}, {ago(r.createdAt)}</span></span>{(boss || owner || r.fromId === me.id) && <Btn small look="quiet" aria-label={`Cancel request to ${r.toName}`} disabled={busy} onClick={() => act(() => cancelRequest(db, r), 'Request cancelled')}>Cancel</Btn>}</li>)}</ul></div>}</Panel></div></div>;
  const faces = p.memberIds.slice(0, 5);
  return <><div className="panel brand-top"><header className="page project"><div className="p-head"><BrandMark id={p.id} name={p.name} size="l" /><div><div className="name-line"><PageTitle>{p.name}</PageTitle><StageTag p={p} why /></div><p className="brand-line">{p.services.join(', ')}{p.services.length > 0 && '. '}Managed by {ownerNames(p)}</p></div></div>
    <div className="btns">{boss && live && <Link className="btn plain small" to={`/projects/${p.id}/edit`}>Edit brand</Link>}
      {(owner || boss) && live && <Btn small disabled={reqs.loading} onClick={() => setOpen('done')}>Mark complete</Btn>}{(owner || boss) && p.stage === 'completed' && <Btn small disabled={busy} onClick={() => act(() => setCompleted(db, me, p, false), 'Brand reopened')}>Reopen</Btn>}</div></header>
    <div className="brand-more"><PageLinks p={p} onEdit={(owner || boss) && live ? () => setOpen('pages') : undefined} />
      {inside && faces.length > 0 && <button type="button" className="faces" title="See the people" aria-label={`See the ${p.memberIds.length} ${p.memberIds.length === 1 ? 'person' : 'people'} on this brand`} onClick={() => pick('about')}>{faces.map((i) => <Avatar key={i} id={i} name={p.members[i].name} dept={p.members[i].departmentId} size="s" />)}<span>{p.memberIds.length} {p.memberIds.length === 1 ? 'person' : 'people'}</span></button>}</div>
    {inside && <Slide swap className="brand-tabs" role="group" aria-label="Show">{TABS.map(([k, t, I]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => pick(k)}><I size={18} aria-hidden="true" />{t}</button>)}</Slide>}</div>
    {tab === 'meetings' ? <MeetingsTab p={p} tasks={tasks.data} loading={tasks.loading} canWrite={(team || boss) && live} /> : tab === 'report' ? <ReportTab p={p} tasks={tasks.data} loading={tasks.loading} canWrite={team || boss} />
      : tab === 'updates' ? <div className="cols"><div><Panel title="Updates">{member && live && <UpdateForm p={p} />}{updates.error ? <Problem>{updates.error}</Problem> : updates.data.length ? <Glide as="ul" className="updates">{updates.data.map((u) => <li key={u.id} data-glide={u.id}><Avatar id={u.authorId} name={u.authorName} dept={find(u.authorId)?.departmentId} open /><div><p><b>{u.authorName}</b> <span className="soft">{ago(u.createdAt)}</span></p><p className="words">{u.text}</p>{u.link && <a href={u.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true" />Open link</a>}</div></li>)}</Glide> : <Empty>No updates yet.</Empty>}</Panel></div><div><Panel title="History">{log.error ? <Problem>{log.error}</Problem> : <ul className="log">{log.data.map((a) => <li key={a.id}><b>{a.actorName}</b> {a.text} <span className="soft">{ago(a.createdAt)}</span></li>)}</ul>}</Panel></div></div> : tab === 'about' ? about : <>
    {next && <section className="nextstep" aria-label="Next step"><Lightbulb size={24} aria-hidden="true" /><div className="lead"><b>{next.text}</b>{next.more && <span className="soft">{next.more}</span>}</div>{next.button}</section>}
    <MonthPanel p={p} onChange={(owner || boss) && live ? () => setOpen('amounts') : undefined} onPlan={(team || boss) && live ? plan : undefined} />
    {inside && <section className="work" aria-label="Tasks"><header><h2>Tasks</h2><Slide className="tabs views" role="group" aria-label="Show tasks as"><button type="button" aria-pressed={view === 'board'} onClick={() => show('board')}><Columns3 size={18} aria-hidden="true" />Board</button><button type="button" aria-pressed={view === 'calendar'} onClick={() => show('calendar')}><CalendarDays size={18} aria-hidden="true" />Calendar</button></Slide>{inside && live && <Btn disabled={tasks.loading} className="fill-btn" aria-label="Fill calendar" title="Add many tasks at once" onClick={() => setOpen('fill')}><CalendarPlus size={18} aria-hidden="true" /><span>Fill calendar</span></Btn>}{inside && live && <Btn look="main" onClick={() => setOpen('task')}><Plus size={18} aria-hidden="true" />Add task</Btn>}</header>
      {tasks.error ? <Problem>{tasks.error}</Problem> : tasks.loading ? <Skeleton /> : view === 'calendar' ? <Calendar tasks={[...tasks.data, ...own]} many canEdit={(t) => taskRights(p, me, t).edit} row={(t) => <TaskRow key={t.id} t={t} canStatus={taskRights(p, me, t).move} who />} />
        : <TaskBoard tasks={[...current, ...own.filter(recent)]} canMove={(t) => taskRights(p, me, t).move} canEdit={(t) => taskRights(p, me, t).edit} onEdit={setEdit} />}</section>}
    {!inside && about}</>}
    {open === 'amounts' && <DeliverablesDialog p={p} onClose={() => setOpen(null)} />}{open === 'pages' && <PagesDialog p={p} onClose={() => setOpen(null)} />}{open === 'plan' && <PlanDialog p={p} month={month} onClose={() => setOpen(null)} />}
    {open === 'fill' && <FillDialog p={p} there={[...tasks.data, ...own]} onFile={() => setOpen('upload')} onClose={() => setOpen(null)} />}{open === 'upload' && <UploadDialog p={p} there={[...tasks.data, ...own]} onClose={() => setOpen(null)} />}{open === 'task' && <TaskDialog p={p} pick onClose={() => setOpen(null)} />}{edit && <TaskDialog p={p} task={edit} onClose={() => setEdit(null)} />}
    {open === 'ask' && <AskDialog p={p} pending={pending} onClose={() => setOpen(null)} />}{open === 'own' && <ManagerDialog p={p} onClose={() => setOpen(null)} />}{open === 'team' && <TeamDialog p={p} list={mineToAdd} onClose={() => setOpen(null)} />}
    {open === 'done' && left > 0 && <Confirm title="Some tasks are still open" text={`${left} ${left === 1 ? 'task is' : 'tasks are'} not finished. ${owner ? 'Finish or delete them first, then mark the brand complete.' : 'The brand\'s manager needs to finish or delete them first.'}`} action="OK" only onClose={() => setOpen(null)} onYes={() => setOpen(null)} />}
    {open === 'done' && !left && <Confirm title="Mark this brand complete?" text={`${pr.total ? 'All tasks are done.' : 'This brand has no tasks.'} ${pending.length ? 'Unanswered requests will be cancelled. ' : ''}You can reopen it later if needed.`} action="Mark complete" busy={busy} onClose={() => setOpen(null)} onYes={async () => { if ((await act(() => setCompleted(db, me, p, true, pending), 'Brand completed')).ok) setOpen(null); }} />}
    {remove && p.members[remove] && (lastOwner ? <Confirm title={`${p.members[remove].name} is the only manager here`} text="Add another manager first. They can take over any open tasks, and then you can remove this person." action="OK" only onClose={() => setRemove(null)} onYes={() => setRemove(null)} /> : theirOpen ? <Confirm title={`${p.members[remove].name} still has work`} text={`${owner ? 'Give' : 'Ask the brand\'s manager to give'} their ${theirOpen} open ${theirOpen === 1 ? 'task' : 'tasks'} to someone else first.`} action="OK" only onClose={() => setRemove(null)} onYes={() => setRemove(null)} /> : <Confirm title={`Remove ${p.members[remove].name}?`} text="They will lose access to this brand. What they already did stays on record." action="Remove" danger busy={busy} onClose={() => setRemove(null)} onYes={async () => { if ((await act(() => removeMember(db, me, p, remove), 'Removed from the brand')).ok) setRemove(null); }} />)}
  </>;
}
const TABS = [['work', 'Work', ClipboardList], ['updates', 'Updates', MessagesSquare], ['about', 'About', Info], ['meetings', 'Meetings', NotebookPen], ['report', 'Report', FileChartColumn]] as const;
function UpdateForm({ p }: { p: Project }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [text, setText] = useState(''); const [link, setLink] = useState(''); const [tried, setTried] = useState(false);
  const badLink = link.trim() && !/^https:\/\/.+/.test(link.trim()) ? 'Paste a full link that starts with https://' : ''; useDraft(!!(text.trim() || link.trim()));
  const send = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (text.trim().length < 2 || badLink) return; if ((await act(() => postUpdate(db, me, p, text.trim(), link.trim()), 'Update posted')).ok) { setText(''); setLink(''); setTried(false); } };
  return <form className="post" onSubmit={send} noValidate><Field must label="What did you do?" error={tried && text.trim().length < 2 ? 'Write a few words first.' : ''}>{(a) => <textarea {...a} rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    <div className="post-end"><Field label="Link to the file" optional error={tried ? badLink : ''}>{(a) => <input {...a} type="url" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}</Field><Btn type="submit" look="main" disabled={busy}>Post update</Btn></div></form>;
}
function AskDialog({ p, pending, onClose }: { p: Project; pending: JoinRequest[]; onClose: () => void }) {
  const { me, people } = useSession(); const { act, busy } = useAct(); const [to, setTo] = useState(''); const [msg, setMsg] = useState('');
  const asked = new Set(pending.map((r) => r.toId)), owner = p.ownerIds.includes(me.id);
  // A brand's manager adds their own people without asking.
  const list = people.filter((x) => x.active && x.id !== me.id && x.role !== 'management' && !asked.has(x.id) && !p.memberIds.includes(x.id) && !(owner && x.managerIds.includes(me.id)))
    .sort((a, b) => Number(inDept(me, b.departmentId)) - Number(inDept(me, a.departmentId)));
  const who = list.find((x) => x.id === to);
  return <Dialog title="Ask someone to help" onClose={onClose} wide><form onSubmit={async (e) => { e.preventDefault(); if (who && (await act(() => sendRequest(db, me, p, who, msg.trim()), `Request sent to ${who.name}`)).ok) onClose(); }}><div className="body">
    <PeoplePicker people={list} value={to} onChange={setTo} />
    <Field label="Message" optional hint="Say what you need and roughly how long it will take.">{(a) => <textarea {...a} rows={2} maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} />}</Field></div>
    <FormEnd onClose={onClose} off={busy || !who}>{who ? `Ask ${who.name.split(' ')[0]}` : 'Send request'}</FormEnd></form></Dialog>;
}
function ManagerDialog({ p, onClose }: { p: Project; onClose: () => void }) {
  const { me, people } = useSession(); const { act, busy } = useAct(); const { list: all } = useProjects(); const [to, setTo] = useState<string[]>([]);
  const list = managersFirst(people.filter((x) => canOwn(x, people) && !p.ownerIds.includes(x.id))), who = list.filter((x) => to.includes(x.id)), one = who.length === 1 ? who[0] : null;
  const note = (x: { id: string }) => { const n = all.filter((y) => y.stage === 'active' && y.ownerIds.includes(x.id)).length; return n ? `${n} ${n === 1 ? 'brand' : 'brands'} now` : 'No brands now'; };
  return <Dialog title="Add managers" onClose={onClose} wide><form onSubmit={async (e) => { e.preventDefault(); if (who.length && (await act(async () => { for (const x of who) await assign(db, me, p, x, true); }, `${names(who.map((x) => x.name))} now ${one ? 'manages' : 'manage'} ${p.name}`)).ok) onClose(); }}><div className="body"><PeoplePicker people={list} value={to} onChange={(x) => setTo((l) => toggle(l, x))} note={note} /></div>
    <FormEnd onClose={onClose} off={busy || !who.length}>{one ? `Add ${one.name.split(' ')[0]}` : who.length ? `Add ${who.length} managers` : 'Add manager'}</FormEnd></form></Dialog>;
}
/** A manager puts several of their own people on the brand at once. */
function TeamDialog({ p, list, onClose }: { p: Project; list: Person[]; onClose: () => void }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [first] = useState(list); const [on, setOn] = useState<string[]>([]);
  const chosen = list.filter((x) => on.includes(x.id));
  // One at a time: the rules check each person against the brand's list.
  const save = async (e: FormEvent) => { e.preventDefault(); if (chosen.length && (await act(async () => { for (const x of chosen) await assign(db, me, p, x, false); }, chosen.length === 1 ? `${chosen[0].name} is on the team` : `${chosen.length} people are on the team`)).ok) onClose(); };
  return <Dialog title="Choose your team" onClose={onClose}><form onSubmit={save}><div className="body"><p className="soft">They get the brand immediately. To bring in someone from another team, use "Ask someone".</p><PeoplePick label="Your people" must list={first} on={on} set={setOn} note={(x) => x.jobTitle} busy={busy} /></div>
    <FormEnd onClose={onClose} off={busy || !chosen.length}>{chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? 'person' : 'people'}` : 'Add to team'}</FormEnd></form></Dialog>;
}
