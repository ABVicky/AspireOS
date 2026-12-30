import { ChartNoAxesColumn, ListChecks, Plus, Settings, Pencil } from 'lucide-react';
import { collection, collectionGroup, limit, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { cancelInvite, invitePerson, updatePerson } from '../data';
import { db } from '../firebase';
import { ago, kindText, roleText, taskKey, managersFirst } from '../lib';
import { Slide } from '../motion';
import { HALF_YEAR, useProjects, useTasksOf } from '../queries';
import { WinnerBadge } from './RewardBits';
import { useAct, useLive, useSession } from '../state';
import type { JoinRequest, Person, PersonFields, Role, Update } from '../types';
import { Avatar, Btn, Dialog, Empty, Field, FormEnd, Loading, MustNote, PageTitle, Panel, Problem } from '../ui';
import { Dashboard, viewOf } from './Dashboard';
import { TaskDialog, TaskRow } from './Tasks';

export function PeoplePage() {
  const { me, people, departments, deptName, find } = useSession(); const [sp, setSp] = useSearchParams(); const wanted = sp.get('find') ?? ''; const [q, setQ] = useState(wanted); useEffect(() => { if (wanted) setQ(wanted); }, [wanted]); const [add, setAdd] = useState(false); const boss = me.role === 'management'; const { act, busy } = useAct();
  const invites = useLive<PersonFields & { id: string }>(boss ? 'invites' : null, () => collection(db, 'invites'));
  const d = sp.get('department') ?? ''; const s = q.trim().toLowerCase();
  const match = (p: Person) => (!d || p.departmentId === d) && (!s || `${p.name} ${p.jobTitle} ${deptName(p.departmentId)}`.toLowerCase().includes(s)); const on = people.filter((p) => p.active && match(p)); const off = boss ? people.filter((p) => !p.active && match(p)) : [];
  const groups = [{ id: null as string | null, name: 'Management' }, ...departments].map((g) => ({ ...g, list: managersFirst(on.filter((p) => p.departmentId === g.id)) })).filter((g) => g.list.length);
  const sees = (p: Person) => boss || p.managerId === me.id || p.id === me.id;
  const row = (p: Person) => { const c = <><Avatar id={p.id} name={p.name} dept={p.departmentId} /><span className="lead"><span><b>{p.name}</b>{p.role === 'manager' && <span className="tag">Manager</span>}</span><span className="soft">{p.jobTitle || roleText[p.role]}</span><WinnerBadge id={p.id} /></span><span className="soft">{p.managerId ? `Reports to ${find(p.managerId)?.name ?? 'nobody'}` : ''}</span><span className="soft mail">{p.email}</span></>; return <li key={p.id} className={sees(p) ? '' : 'flat'}>{sees(p) ? <Link to={`/people/${p.id}`}>{c}</Link> : c}</li>; };
  return <><header className="page"><PageTitle>People</PageTitle>{boss && <Btn look="main" onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />Add a person</Btn>}</header>
    <div className="filters"><select aria-label="Department" value={d} onChange={(e) => setSp(e.target.value ? { department: e.target.value } : {}, { replace: true })}><option value="">All departments</option>{departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><input type="search" aria-label="Search people" placeholder="Filter this list" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {invites.data.length > 0 && <Panel title="Added, not signed up yet"><ul className="rows">{invites.data.map((i) => <li key={i.id} className="flat"><span className="lead"><b>{i.name}</b><span className="soft">{i.email}, {deptName(i.departmentId)}</span></span><Btn small disabled={busy} onClick={() => act(() => cancelInvite(db, i.id), `${i.name} can no longer sign up`)}>Cancel invite</Btn></li>)}</ul></Panel>}
    {groups.map((g) => <Panel key={g.name} title={g.name} side={<span className="soft">{g.list.length}</span>}><ul className="rows people staff">{g.list.map(row)}</ul></Panel>)}
    {off.length > 0 && <Panel title="Switched off"><ul className="rows people staff">{off.map(row)}</ul></Panel>}
    {!groups.length && !off.length && <Empty>Nobody matches that search.</Empty>}{add && <PersonDialog onClose={() => setAdd(false)} />}</>;
}
function PersonDialog({ person, onClose }: { person?: Person; onClose: () => void }) {
  const { me, people, departments } = useSession(); const { act, busy } = useAct(); const [tried, setTried] = useState(false);
  const [f, set] = useState<PersonFields>(person ? { name: person.name, email: person.email, role: person.role, departmentId: person.departmentId, managerId: person.managerId, jobTitle: person.jobTitle, active: person.active } : { name: '', email: '', role: 'employee', departmentId: departments[0]?.id ?? null, managerId: null, jobTitle: '', active: true });
  const work = useTasksOf(person?.id ?? me.id); const left = person ? work.data.filter((t) => t.status !== 'done').length : 0;
  const managers = people.filter((p) => p.active && p.role === 'manager' && p.departmentId === f.departmentId && p.id !== person?.id); const self = person?.id === me.id; const reports = person ? people.filter((p) => p.managerId === person.id && p.active) : [];
  const email = f.email.trim().toLowerCase();
  const bad = { name: f.name.trim().length < 2 ? 'Enter their name.' : '', email: !/^\S+@\S+\.\S+$/.test(email) ? 'Enter a full email address.' : !person && people.some((p) => p.email === email) ? 'This person already has an account.' : '', managerId: f.role === 'employee' && managers.length && !f.managerId ? 'Choose who they report to.' : '', role: reports.length && (f.role !== 'manager' || f.departmentId !== person?.departmentId || !f.active) ? `${reports.length} ${reports.length === 1 ? 'person reports' : 'people report'} to them. Move those people to another manager first.` : '' };
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (Object.values(bad).some(Boolean)) return; const v = { ...f, name: f.name.trim(), jobTitle: f.jobTitle.trim(), email }; if ((await act(() => person ? updatePerson(db, person, v) : invitePerson(db, v), person ? 'Changes saved' : `${v.name} can now create an account with ${v.email}`)).ok) onClose(); };
  return <Dialog title={person ? `Edit ${person.name}` : 'Add a person'} onClose={onClose}><form onSubmit={save} noValidate><div className="body"><MustNote />
    <div className="pair"><Field must label="Name" error={tried ? bad.name : ''}>{(a) => <input {...a} data-autofocus maxLength={80} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />}</Field><Field label="Job title" optional>{(a) => <input {...a} maxLength={80} value={f.jobTitle} onChange={(e) => set({ ...f, jobTitle: e.target.value })} />}</Field></div>
    <Field must label="Work email" error={tried ? bad.email : ''} hint={person ? 'The email cannot be changed.' : 'They sign up with this address.'}>{(a) => <input {...a} type="email" disabled={!!person} value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />}</Field>
    <div className="pair"><Field must label="Role" hint={self ? 'You cannot change your own role.' : undefined} error={tried ? bad.role : ''}>{(a) => <select {...a} disabled={self} value={f.role} onChange={(e) => { const role = e.target.value as Role; set({ ...f, role, managerId: null, departmentId: role === 'management' ? null : f.departmentId ?? departments[0]?.id ?? null }); }}>{(['employee', 'manager', 'management'] as const).map((r) => <option key={r} value={r}>{roleText[r]}</option>)}</select>}</Field>
      {f.role !== 'management' && <Field must label="Department">{(a) => <select {...a} value={f.departmentId ?? ''} onChange={(e) => set({ ...f, departmentId: e.target.value, managerId: null })}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}</Field>}</div>
    {f.role === 'employee' && (managers.length ? <Field must label="Reports to" error={tried ? bad.managerId : ''}>{(a) => <select {...a} value={f.managerId ?? ''} onChange={(e) => set({ ...f, managerId: e.target.value || null })}><option value="">Choose a manager</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}</Field> : <p className="hint">This department has no manager, so they report to management.</p>)}
    {f.role === 'management' && !self && <p className="callout">Management can see every brand and client, and can add or change people.</p>}
    {person && !self && <label className="switch"><input type="checkbox" checked={f.active} onChange={(e) => set({ ...f, active: e.target.checked })} /><span><b>Can sign in</b><span className="soft">Turn this off when someone leaves. Their work stays on record.</span></span></label>}
    {person?.active && !f.active && left > 0 && <p className="callout">They still have {left} open {left === 1 ? 'task' : 'tasks'}. Ask the brand managers to give {left === 1 ? 'it' : 'them'} to someone else.</p>}</div>
    <FormEnd onClose={onClose} off={busy}>{person ? 'Save changes' : 'Add person'}</FormEnd></form></Dialog>;
}
export function PersonPage() {
  const { id = '' } = useParams(); const { me, find } = useSession(); const p = find(id);
  if (!p) return <Empty action={<Link className="btn plain" to="/people">See everyone</Link>}>This person was not found.</Empty>;
  if (me.role !== 'management' && p.managerId !== me.id && p.id !== me.id) return <><PersonHead p={p} /><Empty>Only their manager and management can see their work.</Empty></>;
  return <PersonView key={id} p={p} />;
}
function PersonHead({ p, children }: { p: Person; children?: ReactNode }) {
  const { deptName, find } = useSession();
  return <header className="page person"><Avatar id={p.id} name={p.name} dept={p.departmentId} size="l" /><div><PageTitle>{p.name}</PageTitle><p className="soft">{p.jobTitle || roleText[p.role]}{p.departmentId && `, ${deptName(p.departmentId)}`}{p.managerId && `. Reports to ${find(p.managerId)?.name}`}{!p.active && '. Switched off'}</p><WinnerBadge id={p.id} /></div>{children && <div className="btns">{children}</div>}</header>;
}
function PersonView({ p }: { p: Person }) {
  const { me } = useSession(); const [sp, setSp] = useSearchParams(); const work = sp.get('view') === 'work', self = p.id === me.id; const show = (w: boolean) => { const n = new URLSearchParams(sp); if (w) n.set('view', 'work'); else n.delete('view'); setSp(n, { replace: true }); };
  const [edit, setEdit] = useState(false); const [give, setGive] = useState(false); const wide = me.role === 'management' || p.id === me.id;
  const tasks = useTasksOf(p.id, HALF_YEAR, viewOf(sp).on); const projects = useProjects(); const canOpen = new Set(projects.list.map((x) => x.id));
  const reqs = useLive<JoinRequest>(`pr:${wide}:${p.id}`, () => wide ? query(collectionGroup(db, 'requests'), where('toId', '==', p.id)) : query(collectionGroup(db, 'requests'), where('toManagerId', '==', me.id), where('toId', '==', p.id)));
  const ups = useLive<Update>(`pu:${wide}:${p.id}`, () => wide ? query(collectionGroup(db, 'updates'), where('authorId', '==', p.id), orderBy('createdAt', 'desc'), limit(20)) : query(collectionGroup(db, 'updates'), where('authorManagerId', '==', me.id), where('authorId', '==', p.id), orderBy('createdAt', 'desc'), limit(20)));
  const open = tasks.data.filter((t) => t.status !== 'done'), done = tasks.data.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt?.toMillis() ?? 0) - (a.completedAt?.toMillis() ?? 0)).slice(0, 10);
  // Management and the person can read the projects themselves. A manager goes by the requests.
  const on = wide ? projects.list.filter((x) => x.memberIds.includes(p.id)).map((x) => ({ projectId: x.id, projectName: x.name, kind: x.members[p.id].kind }))
    : reqs.data.filter((r) => ['accepted', 'assigned'].includes(r.status)).map((r) => ({ ...r, kind: r.kind === 'own' ? 'owner' as const : r.kind }));
  const wait = reqs.data.filter((r) => r.status === 'pending');
  const err = tasks.error || reqs.error || ups.error;
  return <><PersonHead p={p}>{p.active && <Btn look="main" onClick={() => setGive(true)}><Plus size={18} aria-hidden="true" />{self ? 'Add task' : 'Give a task'}</Btn>}{me.role === 'management' && <Btn className="round" aria-label="Edit person" title="Edit person" onClick={() => setEdit(true)}><Pencil size={17} aria-hidden="true" /></Btn>}{self && <Link to="/settings" className="btn plain round" aria-label="Picture and password" title="Picture and password"><Settings size={18} aria-hidden="true" /></Link>}</PersonHead>{err && <Problem>{err}</Problem>}
    <Slide swap className="tabs person-tabs" role="group" aria-label="Show"><button type="button" aria-pressed={!work} onClick={() => show(false)}><ChartNoAxesColumn size={18} aria-hidden="true" />Dashboard</button><button type="button" aria-pressed={work} onClick={() => show(true)}><ListChecks size={18} aria-hidden="true" />Tasks and brands</button></Slide>
    {!work ? tasks.loading ? <Loading /> : <Dashboard p={p} tasks={tasks.data} canOpen={canOpen} /> : <div className="cols"><div><Panel title="Open tasks" side={<div className="btns"><Link to={p.id === me.id ? '/tasks' : `/tasks?who=${p.id}`} className="btn plain small">See all tasks</Link></div>}>{tasks.loading ? <Loading /> : open.length ? <ul className="tasks">{open.map((t) => <TaskRow key={taskKey(t)} t={t} canStatus={p.id === me.id} linked={canOpen.has(t.projectId ?? '')} />)}</ul> : <Empty>No open tasks.</Empty>}</Panel>
      <Panel title="Recent updates">{ups.data.length ? <ul className="updates">{ups.data.map((u) => <li key={u.id}><div><p><b>{u.projectName}</b> <span className="soft">{ago(u.createdAt)}</span></p><p className="words">{u.text}</p>{u.link && <a href={u.link} target="_blank" rel="noopener noreferrer">Open link</a>}</div></li>)}</ul> : <Empty>No updates yet.</Empty>}</Panel>
      {done.length > 0 && <Panel title="Finished recently"><ul className="tasks">{done.map((t) => <TaskRow key={taskKey(t)} t={t} canStatus={false} linked={canOpen.has(t.projectId ?? '')} />)}</ul></Panel>}</div>
      <div><Panel title="Brands" side={<span className="soft">{on.length}</span>}>{on.length ? <ul className="crew">{on.map((r) => <li key={r.projectId}><span className="lead">{canOpen.has(r.projectId) ? <Link to={`/projects/${r.projectId}`}>{r.projectName}</Link> : <span>{r.projectName}</span>}</span><span className="soft">{kindText[r.kind]}</span></li>)}</ul> : <Empty>Not on any brand yet.</Empty>}</Panel>
        {wait.length > 0 && <Panel title="Requests they haven't answered"><ul className="crew">{wait.map((r) => <li key={r.projectId}><span className="lead"><span>{r.projectName}</span><span className="soft">From {r.fromName}, {ago(r.createdAt)}</span></span></li>)}</ul></Panel>}</div></div>}
    {give && <TaskDialog p={null} pick forId={p.id} onClose={() => setGive(false)} />}{edit && <PersonDialog person={p} onClose={() => setEdit(false)} />}</>;
}
