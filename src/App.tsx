import { FolderKanban, History, House, Inbox, ListChecks, Search, Send, Settings, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { BRAND, inReview, roleText, taskRights, toFinish, today } from './lib';
import { ActivityPage } from './pages/Activity';
import { BrandPage } from './pages/Brand';
import { Home } from './pages/Home';
import { NoAccess, SignIn, Verify } from './pages/SignIn';
import { PeoplePage, PersonPage } from './pages/People';
import { PostsPage } from './pages/Posts';
import { ProjectPage, ProjectsPage } from './pages/Projects';
import { SearchDialog } from './pages/Search';
import { SettingsPage } from './pages/Settings';
import { TaskPanel } from './pages/TaskPanel';
import { WorkspacePage } from './pages/Workspace';
import { RequestPopup, RequestsPage } from './pages/Requests';
import { calm, Slide } from './motion';
import { Brands, useProjects, useTasksOf } from './queries';
import { useAct, useSession } from './state';
import type { Project, Status, Task } from './types';
import { Avatar, BrandMark, part, Empty, Loading } from './ui';

export const Logo = () => <span className="logo"><img src="/logo.png" width={1002} height={337} alt={BRAND} /></span>;

export function App() {
  const { phase } = useSession();
  if (phase === 'loading') return <div className="full"><Loading label="Opening your workspace" /></div>;
  if (phase === 'signed-out') return <SignIn />;
  if (phase === 'verify') return <Verify />;
  if (phase === 'no-access') return <NoAccess />;
  return <Shell />;
}
function Shell() {
  const { me, incoming } = useSession();
  const { pathname, hash } = useLocation(); const [search, setSearch] = useState(false);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); setSearch(true); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const f = () => setOnline(navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f); }; }, []);
  const { list } = useProjects(); const mineBrands = list.filter((p) => p.stage === 'active').sort((a, b) => a.name.localeCompare(b.name)).slice(0, 7);
  const mine = useTasksOf(me.id); const due = mine.data.filter((t) => toFinish(t) && t.dueDate <= today()).length; useNewTasks(mine, list); useReviews(list); const waiting = list.reduce((n, p) => n + (p.ownerIds.includes(me.id) ? inReview(p).length : 0), 0);
  const arrived = useRef(pathname); const route = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollTo(0, 0); if (arrived.current !== pathname) { document.getElementById('main')?.focus({ preventScroll: true }); if (!calm()) route.current?.animate([{ opacity: .35, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }); } arrived.current = pathname; }, [pathname]);
  useEffect(() => { if (hash) document.querySelector(hash)?.scrollIntoView({ block: 'start' }); }, [hash]);
  const links = [
    { to: '/', label: 'Home', icon: House, count: waiting, say: 'to review' }, { to: '/tasks', label: me.role === 'management' ? 'Tasks' : 'My tasks', short: 'Tasks', icon: ListChecks, count: due, say: 'due today or late' }, { to: '/posts', label: 'Posts', icon: Send }, { to: '/projects', label: 'Brands', short: 'Brands', icon: FolderKanban },
    ...(me.role === 'management' ? [] : [{ to: '/requests', label: 'Requests', icon: Inbox, count: incoming.length }]),
    { to: '/people', label: 'People', icon: Users }, ...(me.role === 'employee' ? [] : [{ to: '/activity', label: 'Activity', icon: History }]),
  ];
  return <Brands value={list}><div className="shell">
    <a className="skip" href="#main">Skip to content</a>
    <header className="navbar"><Link to="/" className="brand" aria-label={`${BRAND} home`}><Logo /></Link>
      <Link to={`/people/${me.id}`} className="profile" title="Your profile and dashboard"><span><b>{me.name}</b><span>{me.jobTitle || roleText[me.role]}</span></span><Avatar id={me.id} name={me.name} dept={me.departmentId} /></Link></header>
    <aside className="side"><button type="button" className="search" aria-keyshortcuts="Meta+K Control+K" onClick={() => setSearch(true)}><Search size={18} aria-hidden="true" />Search<kbd aria-hidden="true">{/Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>
      <Slide as="nav" className="menu" aria-label="Main">{links.map(({ to, label, short, icon: I, count, say }: { to: string; label: string; short?: string; icon: typeof House; count?: number; say?: string }) => <NavLink key={to} to={to} end={to === '/'}><I size={20} aria-hidden="true" /><span className="long">{label}</span><span className="brief">{short ?? label}</span>{!!count && <span key={count} className="count pop" aria-label={`${count} ${say ?? 'waiting'}`}>{count}</span>}</NavLink>)}</Slide>
      {mineBrands.length > 0 && <nav className="pinned" aria-label="Open brands"><h2>{me.role === 'management' ? 'Open brands' : 'Your brands'}</h2>{mineBrands.map((p) => <NavLink key={p.id} to={`/projects/${p.id}`}><BrandMark name={p.name} v={part(p)} size="s" /><span>{p.name}</span></NavLink>)}</nav>}
      <NavLink to="/settings" className="gear" aria-label="Settings" title="Settings"><Settings size={20} aria-hidden="true" /><span>Settings</span></NavLink>
    </aside>
    <main id="main" tabIndex={-1}>
      {!online && <p className="offline" role="alert">You are offline. You can look around, but changes will not save until you reconnect.</p>}
      <div className="route" ref={route}><Routes>
        <Route path="/" element={<Home />} /><Route path="/projects" element={<ProjectsPage />} /><Route path="/projects/new" element={<BrandPage />} />
        <Route path="/projects/:id" element={<ProjectPage />} /><Route path="/projects/:id/edit" element={<BrandPage />} />
        <Route path="/tasks" element={<WorkspacePage />} /><Route path="/posts" element={<PostsPage />} /><Route path="/requests" element={<RequestsPage />} /><Route path="/people" element={<PeoplePage />} /><Route path="/people/:id" element={<PersonPage />} />
        <Route path="/settings" element={<SettingsPage />} /><Route path="/activity" element={<ActivityPage />} /><Route path="*" element={<Empty action={<Link className="btn plain" to="/">Go to Home</Link>}>This page does not exist.</Empty>} />
      </Routes></div>
    </main>
    {search && <SearchDialog pages={[...links, { to: '/settings', label: 'Settings', icon: Settings }]} onClose={() => setSearch(false)} />}
    <TaskPanel />
    <RequestPopup />
  </div></Brands>;
}
/** Tells a brand's manager when work arrives for review while the app is open. */
function useReviews(list: Project[]) {
  const { me } = useSession(); const { say } = useAct(); const known = useRef<Map<string, Set<string>>>(new Map());
  useEffect(() => { for (const p of list) if (p.ownerIds.includes(me.id)) { const now = inReview(p), was = known.current.get(p.id); known.current.set(p.id, new Set(now)); const n = was ? now.filter((id) => !was.has(id) && p.tasks[id].a !== me.id).length : 0; if (n) say(`${p.name}: ${n === 1 ? 'work is' : `${n} pieces are`} ready for your review`); } }, [list, me.id, say]);
}
/** Says so when someone gives this person a task, approves their work or asks for changes while the app is open. */
function useNewTasks({ data, loading }: { data: Task[]; loading: boolean }, list: Project[]) {
  const { me, find } = useSession(); const { say } = useAct(); const known = useRef<Set<string> | null>(null); const news = useRef<Task[]>([]); const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const stage = useRef<Map<string, Status> | null>(null);
  useEffect(() => {
    if (loading) return; const was = stage.current; stage.current = new Map(data.map((t) => [t.id, t.status])); if (!was) return;
    // The person who can approve it is the one who did, so they do not need telling.
    for (const t of data) if (was.get(t.id) === 'review' && !taskRights(list.find((p) => p.id === t.projectId), me, t).check) { if (t.status === 'changes') say(`Changes needed: ${t.title}`); else if (t.status === 'done') say(`Approved: ${t.title}`); }
  }, [data, loading, say, list, me]);
  useEffect(() => {
    if (loading) return; const before = known.current; known.current = new Set([...(before ?? []), ...data.map((t) => t.id)]); if (!before) return;
    const fresh = data.filter((t) => !before.has(t.id) && t.createdBy !== me.id); if (!fresh.length) return;
    // A whole plan can arrive at once, so wait a moment and say it in one message.
    news.current.push(...fresh); clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const l = news.current; news.current = [];
      for (const by of new Set(l.map((t) => t.createdBy))) { const x = l.filter((t) => t.createdBy === by), who = find(by)?.name ?? x[0].createdByName; say(x.length === 1 ? `${who} gave you a task: ${x[0].title}` : `${who} gave you ${x.length} tasks`); }
    }, 2000);
  }, [data, loading, me.id, find, say]);
}
