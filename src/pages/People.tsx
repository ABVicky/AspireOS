import { ChartNoAxesColumn, ListChecks, Plus, Settings, Pencil } from 'lucide-react';
import { collection, collectionGroup, limit, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { cancelInvite, invitePerson, setManagers, updatePerson } from '../data';
import { db } from '../firebase';
import { ago, deptsOf, inDept, kindText, names, roleText, taskKey, toggle, managersFirst } from '../lib';
import { Slide } from '../motion';
import { HALF_YEAR, useProjects, useTasksOf } from '../queries';
import { WinnerBadge } from './RewardBits';
import { useAct, useLive, useSession } from '../state';
import type { JoinRequest, Person, PersonFields, Role, Update } from '../types';
import { Avatar, Face, Btn, Dialog, Empty, Field, FormEnd, Loading, MustNote, PageTitle, Panel, PeoplePick, Problem } from '../ui';
import { Dashboard, viewOf } from './Dashboard';
import { TaskDialog, TaskRow } from './Tasks';

export function PeoplePage() {
  const { me, people, departments, deptsName, find } = useSession(); const [sp, setSp] = useSearchParams(); const wanted = sp.get('find') ?? ''; const [q, setQ] = useState(wanted); useEffect(() => { if (wanted) setQ(wanted); }, [wanted]); const [add, setAdd] = useState(false); const boss = me.role === 'management'; const { act, busy } = useAct();
  const invites = useLive<PersonFields & { id: string }>(boss ? 'invites' : null, () => collection(db, 'invites'));
  const d = sp.get('department') ?? ''; const s = q.trim().toLowerCase();
  const match = (p: Person) => (!d || inDept(p, d)) && (!s || `${p.name} ${p.jobTitle} ${deptsName(p)}`.toLowerCase().includes(s)); const on = people.filter((p) => p.active && match(p)); const off = boss ? people.filter((p) => !p.active && match(p)) : [];
  const groups = [{ id: null as string | null, name: 'Management' }, ...departments].map((g) => ({ ...g, list: managersFirst(on.filter((p) => inDept(p, g.id))) })).filter((g) => g.list.length && (!d || g.id === d));
  const sees = (p: Person) => boss || p.managerIds.includes(me.id) || p.id === me.id;
  const row = (p: Person) => { const c = <><Avatar id={p.id} name={p.name} dept={p.departmentId} open={!sees(p)} /><span className="lead"><span><b>{p.name}</b>{p.role === 'manager' && <span className="tag">Manager</span>}</span><span className="soft">{p.jobTitle || roleText[p.role]}</span><WinnerBadge id={p.id} /></span><span className="soft">{p.managerIds.length > 0 && `Reports to ${names(p.managerIds.map((i) => find(i)?.name ?? 'Unknown'))}`}</span><span className="soft mail">{p.email}</span></>; return <li key={p.id} className={sees(p) ? '' : 'flat'}>{sees(p) ? <><Link to={`/people/${p.id}`}>{c}</Link><Face id={p.id} name={p.name} over /></> : c}</li>; };
  return <><header className="page"><PageTitle>People</PageTitle>{boss && <Btn look="main" onClick={() => setAdd(true)}><Plus size={18} aria-hidden="true" />Add a person</Btn>}</header>
    <div className="filters"><select aria-label="Department" value={d} onChange={(e) => setSp(e.target.value ? { department: e.target.value } : {}, { replace: true })}><option value="">All departments</option>{departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><input type="search" aria-label="Search people" placeholder="Filter this list" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    {invites.data.length > 0 && <Panel title="Added, not signed up yet"><ul className="rows">{invites.data.map((i) => <li key={i.id} className="flat"><span className="lead"><b>{i.name}</b><span className="soft">{i.email}, {deptsName(i)}</span></span><Btn small disabled={busy} onClick={() => act(() => cancelInvite(db, i.id), `${i.name} can no longer sign up`)}>Cancel invite</Btn></li>)}</ul></Panel>}
    {groups.map((g) => <Panel key={g.name} title={g.name} side={<span className="soft">{g.list.length}</span>}><ul className="rows people staff">{g.list.map(row)}</ul></Panel>)}
    {off.length > 0 && <Panel title="Switched off"><ul className="rows people staff">{off.map(row)}</ul></Panel>}
    {!groups.length && !off.length && <Empty>Nobody matches that search.</Empty>}{add && <PersonDialog onClose={() => setAdd(false)} />}</>;
}
const MOST = 5;
function PersonDialog({ person, onClose }: { person?: Person; onClose: () => void }) {
  const { me, people, departments, deptName, deptsName, find } = useSession(); const { act, busy } = useAct(); const [tried, setTried] = useState(false);
  const leads = (d: string | null) => people.filter((p) => p.active && p.role === 'manager' && inDept(p, d) && p.id !== person?.id);
  const [f, set] = useState<PersonFields>(() => person ? { name: person.name, email: person.email, role: person.role, departmentId: person.departmentId, managerIds: person.managerIds.filter((i) => people.some((p) => p.id === i && p.active && p.role === 'manager')), jobTitle: person.jobTitle, active: person.active, alsoManages: person.alsoManages ?? [] } : { name: '', email: '', role: 'employee', departmentId: departments[0]?.id ?? null, managerIds: leads(departments[0]?.id ?? null).map((p) => p.id), jobTitle: '', active: true, alsoManages: [] });
  const work = useTasksOf(person?.id ?? me.id); const left = person ? work.data.filter((t) => t.status !== 'done').length : 0;
  const self = person?.id === me.id, own = leads(f.departmentId), managers = [...own, ...people.filter((p) => p.active && p.role === 'manager' && p.id !== person?.id && !own.includes(p))];
  // A manager's team can be set here too, so a second manager can share a whole team in one go.
  const reports = person ? people.filter((p) => p.active && p.managerIds.includes(person.id)) : [], [team, setTeam] = useState(reports.map((p) => p.id)), stays = f.role === 'manager' && f.active, lead = person?.role === 'manager' && stays;
  // Their own people first, then everyone else in the departments they manage.
  const heads = f.role === 'manager' ? deptsOf(f) : [], [base] = useState(() => people.filter((p) => p.active && p.role === 'employee').sort((a, b) => +reports.includes(b) - +reports.includes(a) || +(b.departmentId === person?.departmentId) - +(a.departmentId === person?.departmentId))), near = (x: Person) => reports.includes(x) || heads.includes(x.departmentId ?? '') ? 0 : 1, staff = [...base].sort((a, b) => near(a) - near(b));
  // People of the departments added here are offered, and only join when asked to.
  const extra = (f.alsoManages ?? []).filter((d) => !person?.alsoManages?.includes(d)), offer = lead ? staff.filter((x) => extra.includes(x.departmentId ?? '') && !team.includes(x.id) && x.managerIds.length < MOST) : [];
  const moved = person ? [...reports.filter((p) => !stays || !team.includes(p.id)).map((p) => ({ p, ids: p.managerIds.filter((i) => i !== person.id) })), ...(lead ? staff.filter((p) => team.includes(p.id) && !reports.includes(p)).map((p) => ({ p, ids: [...p.managerIds, person.id] })) : [])] : [];
  const alone = moved.filter((x) => !x.ids.length).map((x) => x.p.name), full = moved.filter((x) => x.ids.length > MOST).map((x) => x.p.name), orphans = alone.length ? `${names(alone)} would have no manager. Give them another manager first.` : '';
  const email = f.email.trim().toLowerCase();
  const bad = { name: f.name.trim().length < 2 ? 'Enter their name.' : '', email: !/^\S+@\S+\.\S+$/.test(email) ? 'Enter a full email address.' : !person && people.some((p) => p.email === email) ? 'This person already has an account.' : '', managerIds: f.role === 'employee' && own.length && !f.managerIds.length ? 'Choose at least one manager.' : '', role: stays ? '' : orphans, team: !stays ? '' : orphans || (full.length ? `${names(full)} already has ${MOST} managers.` : '') };
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (Object.values(bad).some(Boolean)) return; const v = { ...f, name: f.name.trim(), jobTitle: f.jobTitle.trim(), email }; if ((await act(async () => { await Promise.all(moved.map((x) => setManagers(db, x.p, x.ids))); await (person ? updatePerson(db, person, v) : invitePerson(db, v)); }, person ? 'Changes saved' : `${v.name} can now create an account with ${v.email}`)).ok) onClose(); };
  return <Dialog title={person ? `Edit ${person.name}` : 'Add a person'} onClose={onClose}><form onSubmit={save} noValidate><div className="body"><MustNote />
    <div className="pair"><Field must label="Name" error={tried ? bad.name : ''}>{(a) => <input {...a} data-autofocus maxLength={80} value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} />}</Field><Field label="Job title" optional>{(a) => <input {...a} maxLength={80} value={f.jobTitle} onChange={(e) => set({ ...f, jobTitle: e.target.value })} />}</Field></div>
    <Field must label="Work email" error={tried ? bad.email : ''} hint={person ? 'The email cannot be changed.' : 'They sign up with this address.'}>{(a) => <input {...a} type="email" disabled={!!person} value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />}</Field>
    <div className="pair"><Field must label="Role" hint={self ? 'You cannot change your own role.' : undefined} error={tried ? bad.role : ''}>{(a) => <select {...a} disabled={self} value={f.role} onChange={(e) => { const role = e.target.value as Role; const d = role === 'management' ? null : f.departmentId ?? departments[0]?.id ?? null; set({ ...f, role, departmentId: d, managerIds: role === 'employee' ? leads(d).map((p) => p.id) : [], alsoManages: [] }); }}>{(['employee', 'manager', 'management'] as const).map((r) => <option key={r} value={r}>{roleText[r]}</option>)}</select>}</Field>
      {f.role !== 'management' && <Field must label={f.role === 'manager' ? 'Main department' : 'Department'}>{(a) => <select {...a} value={f.departmentId ?? ''} onChange={(e) => set({ ...f, departmentId: e.target.value, managerIds: f.role === 'employee' ? leads(e.target.value).map((p) => p.id) : [], alsoManages: f.alsoManages?.filter((x) => x !== e.target.value) })}>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}</Field>}</div>
    {f.role === 'employee' && managers.length > 0 && <PeoplePick label="Reports to" must={own.length > 0} list={managers} on={f.managerIds} set={(managerIds) => set({ ...f, managerIds })} note={(m) => deptsName(m)} error={tried ? bad.managerIds : ''} most={MOST} />}
    {f.role === 'employee' && !own.length && !f.managerIds.length && <p className="hint">This department has no manager. Choose one from another department, or leave it empty and they report to management.</p>}
    {f.role === 'manager' && departments.length > 1 && <fieldset className="picker"><legend className="label">Also manages <span className="soft">(optional)</span></legend><div className="options checks">{departments.filter((x) => x.id !== f.departmentId).map((x) => { const l = f.alsoManages ?? [], has = l.includes(x.id); return <label key={x.id} className={has ? 'on' : ''}><input type="checkbox" checked={has} disabled={!has && l.length >= MOST} onChange={() => set({ ...f, alsoManages: toggle(l, x.id) })} />{x.name}</label>; })}</div></fieldset>}
    {f.role === 'manager' && !lead && f.active && <p className="hint">{person ? 'Save this first, then open Edit person again to choose their team.' : 'Once they have signed up, open Edit person to choose their team.'}</p>}
    {offer.length > 0 && <div className="callout offer" role="status"><span>{offer.length === 1 ? `${offer[0].name} does` : `${offer.length} people in ${deptsName({ departmentId: extra[0], alsoManages: extra.slice(1) })} do`} not report to {person!.name} yet.</span><Btn small onClick={() => setTeam([...team, ...offer.map((x) => x.id)])}>Add to their team</Btn></div>}
    {lead && staff.length > 0 && <PeoplePick label="Their team" list={staff} on={team} set={setTeam} note={(x) => { const l = x.managerIds.filter((i) => i !== person!.id).map((i) => find(i)?.name ?? 'Unknown'); return l.length ? `Also reports to ${names(l)}` : deptName(x.departmentId); }} error={tried ? bad.team : ''} />}
    {f.role === 'management' && !self && <p className="callout">Management can see every brand and client, and can add or change people.</p>}
    {person && !self && <label className="switch"><input type="checkbox" checked={f.active} onChange={(e) => set({ ...f, active: e.target.checked })} /><span><b>Can sign in</b><span className="soft">Turn this off when someone leaves. Their work stays on record.</span></span></label>}
    {person?.active && !f.active && left > 0 && <p className="callout">They still have {left} open {left === 1 ? 'task' : 'tasks'}. Ask the brand managers to give {left === 1 ? 'it' : 'them'} to someone else.</p>}</div>
    <FormEnd onClose={onClose} off={busy}>{person ? 'Save changes' : 'Add person'}</FormEnd></form></Dialog>;
}
export function PersonPage() {
  const { id = '' } = useParams(); const { me, find } = useSession(); const p = find(id);
  if (!p) return <Empty title="This person was not found" action={<Link className="btn plain" to="/people">See everyone</Link>}>The link may be old or mistyped.</Empty>;
  if (me.role !== 'management' && !p.managerIds.includes(me.id) && p.id !== me.id) return <><PersonHead p={p} /><Empty>Only their managers and management can see their work.</Empty></>;
  return <PersonView key={id} p={p} />;
}
function PersonHead({ p, children }: { p: Person; children?: ReactNode }) {
  const { deptsName, find } = useSession();
  return <header className="page person"><Avatar id={p.id} name={p.name} dept={p.departmentId} size="l" open /><div><PageTitle>{p.name}</PageTitle><p className="soft">{p.jobTitle || roleText[p.role]}{p.departmentId && `, ${deptsName(p)}`}{p.managerIds.length > 0 && `. Reports to ${names(p.managerIds.map((i) => find(i)?.name ?? 'Unknown'))}`}{!p.active && '. Switched off'}</p><WinnerBadge id={p.id} /></div>{children && <div className="btns">{children}</div>}</header>;
}
function PersonView({ p }: { p: Person }) {
  const { me } = useSession(); const [sp, setSp] = useSearchParams(); const work = sp.get('view') === 'work', self = p.id === me.id; const show = (w: boolean) => { const n = new URLSearchParams(sp); if (w) n.set('view', 'work'); else n.delete('view'); setSp(n, { replace: true }); };
  const [edit, setEdit] = useState(false); const [give, setGive] = useState(false); const wide = me.role === 'management' || p.id === me.id;
  const tasks = useTasksOf(p.id, HALF_YEAR, viewOf(sp).on); const projects = useProjects(); const canOpen = new Set(projects.list.map((x) => x.id));
  const reqs = useLive<JoinRequest>(`pr:${wide}:${p.id}`, () => wide ? query(collectionGroup(db, 'requests'), where('toId', '==', p.id)) : query(collectionGroup(db, 'requests'), where('toManagerIds', 'array-contains', me.id), where('toId', '==', p.id)));
  const ups = useLive<Update>(`pu:${wide}:${p.id}`, () => wide ? query(collectionGroup(db, 'updates'), where('authorId', '==', p.id), orderBy('createdAt', 'desc'), limit(20)) : query(collectionGroup(db, 'updates'), where('authorManagerIds', 'array-contains', me.id), where('authorId', '==', p.id), orderBy('createdAt', 'desc'), limit(20)));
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
        {wait.length > 0 && <Panel title="Requests they have not answered"><ul className="crew">{wait.map((r) => <li key={r.projectId}><span className="lead"><span>{r.projectName}</span><span className="soft">From {r.fromName}, {ago(r.createdAt)}</span></span></li>)}</ul></Panel>}</div></div>}
    {give && <TaskDialog p={null} pick forId={p.id} onClose={() => setGive(false)} />}{edit && <PersonDialog person={p} onClose={() => setEdit(false)} />}</>;
}
