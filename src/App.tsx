import { Award, ChartNoAxesColumn, FolderKanban, History, House, Inbox, ListChecks, Menu, PanelLeftClose, PanelLeftOpen, Search, Send, Settings, Users } from 'lucide-react';
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { Link, NavLink, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { BRAND, brandHealth, healthText, inReview, lastHere, roleText, taskRights, toFinish, today } from './lib';
import { Home } from './pages/Home';
import { NoAccess, Offline, SignIn, Verify } from './pages/SignIn';
import { useFresh } from './pwa';
import { SearchDialog } from './pages/Search';
import { TaskPanel } from './pages/TaskPanel';
import { RequestPopup, RequestsPage } from './pages/Requests';
import { Boundary, LeaveGuard, MissingFile } from './leave';
import { Slide, comeIn, slideSide, useSideDrag, useSlim } from './motion';
import { Brands, useLoadProjects, useTasksOf } from './queries';
import { hideOwn, moveManagers } from './data';
import { db } from './firebase';
import { useCount, useDue, useRules } from './rewards';
import { useAct, useSession } from './state';
import type { Project, Status, Task } from './types';
import { Avatar, BrandMark, Dialog, Empty, Loading, Skeleton, StageMark, type Hue } from './ui';

export const Logo = () => <span className="logo"><img src="/orbit.svg" width={634} height={225} alt={BRAND} /></span>;

// Home loads first. The other pages follow quietly, so opening one is instant.
const load = { activity: () => import('./pages/Activity'), brand: () => import('./pages/Brand'), dashboard: () => import('./pages/Dashboard'), people: () => import('./pages/People'), posts: () => import('./pages/Posts'), rewards: () => import('./pages/Rewards'), projects: () => import('./pages/Projects'), settings: () => import('./pages/Settings'), tasks: () => import('./pages/Workspace') };
const page = <K extends string>(get: () => Promise<Record<K, ComponentType>>, name: K) => lazy(() => get().then((m) => ({ default: m[name] }), (e) => { throw new MissingFile(e); }));
const ActivityPage = page(load.activity, 'ActivityPage'), BrandPage = page(load.brand, 'BrandPage'), DashboardPage = page(load.dashboard, 'DashboardPage'), PeoplePage = page(load.people, 'PeoplePage'), PersonPage = page(load.people, 'PersonPage'), PostsPage = page(load.posts, 'PostsPage'), ProjectPage = page(load.projects, 'ProjectPage'), ProjectsPage = page(load.projects, 'ProjectsPage'), RewardsPage = page(load.rewards, 'RewardsPage'), SettingsPage = page(load.settings, 'SettingsPage'), WorkspacePage = page(load.tasks, 'WorkspacePage');

const KEYS = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ K' : 'Ctrl K';
/** The colour of each page's picture in the menus. */
const HUES: Record<string, Hue> = { '/': 'pink', '/tasks': 'blue', '/posts': 'aqua', '/projects': 'violet', '/dashboard': 'blue', '/rewards': 'amber', '/requests': 'green', '/people': 'aqua', '/activity': 'violet' };
const ORDER = ['', 'tasks', 'posts', 'projects', 'dashboard', 'rewards', 'requests', 'people', 'activity', 'settings'];
/** Which side a page comes from: its place in the menu, or deeper and back within the same part of the app. */
const way = (from: string, to: string) => { const a = from.split('/').slice(1), b = to.split('/').slice(1); return a[0] === b[0] ? Math.sign(b.length - a.length) : Math.sign(ORDER.indexOf(b[0]) - ORDER.indexOf(a[0])); };

export function App() {
  const { phase } = useSession();
  if (phase === 'loading') return <div className="full"><Loading label="Opening your workspace" /></div>;
  if (phase === 'signed-out') return <SignIn />;
  if (phase === 'verify') return <Verify />;
  if (phase === 'offline') return <Offline />;
  if (phase === 'no-access') return <NoAccess />;
  return <Shell />;
}
function Shell() {
  const { me, incoming } = useSession();
  const { pathname, hash, key } = useLocation(); const back = useNavigationType() === 'POP'; const [search, setSearch] = useState(false); const [menu, setMenu] = useState(false);
  useEffect(() => { const t = setTimeout(() => Object.values(load).forEach((f) => void f().catch(() => {})), 1200); return () => clearTimeout(t); }, []);
  useEffect(() => lastHere.set(me), [me.name, me.email]); // eslint-disable-line react-hooks/exhaustive-deps
  // Remembers how far down each page was, so going back returns to the same place.
  const spots = useRef(new Map<string, number>());
  useLayoutEffect(() => { history.scrollRestoration = 'manual'; const f = () => spots.current.set(key, scrollY); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, [key]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) { e.preventDefault(); setSearch(true); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const fresh = useFresh(); const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const f = () => setOnline(navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f); }; }, []);
  const brands = useLoadProjects(), { list } = brands; const live = list.filter((p) => p.stage === 'active').sort((a, b) => a.name.localeCompare(b.name)), recent = useRecent(me.id, pathname), many = live.length > SIDE;
  // The brands opened last, then the ones that changed last. Shown by name, so they do not jump about when one is pressed.
  const mineBrands = many ? [...recent.flatMap((id) => live.filter((p) => p.id === id)), ...list.filter((p) => p.stage === 'active')].filter((p, i, l) => l.indexOf(p) === i).slice(0, SIDE - 1).sort((a, b) => a.name.localeCompare(b.name)) : live, brandsTitle = many ? 'Recent brands' : me.role === 'management' ? 'Open brands' : 'Your brands';
  const mine = useTasksOf(me.id); const due = mine.data.filter((t) => toFinish(t) && t.dueDate <= today()).length; useNewTasks(mine, list); useReviews(list); const waiting = list.reduce((n, p) => n + (p.ownerIds.includes(me.id) ? inReview(p).length : 0), 0);
  // Hidden from everyone else until management starts it.
  const rewards = !!useRules().rules || me.role === 'management', uncounted = useDue(); const { people } = useSession(), older = me.role === 'management' && people.some((p) => 'managerId' in p);
  const arrived = useRef(pathname); const route = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const want = back ? spots.current.get(key) ?? 0 : 0; scrollTo(0, want); if (!want) return;
    // The list may still be loading, so keep trying for a moment, unless the person scrolls first.
    let on = true; const stop = () => { on = false; }, end = Date.now() + 2000;
    const go = () => { if (!on) return; scrollTo(0, want); if (Math.abs(scrollY - want) > 2 && Date.now() < end) requestAnimationFrame(go); }; go();
    addEventListener('touchstart', stop, { once: true, passive: true }); addEventListener('wheel', stop, { once: true, passive: true });
    return () => { stop(); removeEventListener('touchstart', stop); removeEventListener('wheel', stop); };
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (arrived.current !== pathname) { document.getElementById('main')?.focus({ preventScroll: true }); comeIn(route.current, way(arrived.current, pathname)); } arrived.current = pathname; }, [pathname]);
  useEffect(() => { if (hash) document.querySelector(hash)?.scrollIntoView({ block: 'start' }); }, [hash]);
  const links = [
    { to: '/', label: 'Home', icon: House, count: waiting, say: 'to review' }, { to: '/tasks', label: me.role === 'management' ? 'Tasks' : 'My tasks', short: 'Tasks', icon: ListChecks, count: due, say: 'due today or late' }, { to: '/posts', label: 'Posts', icon: Send }, { to: '/projects', label: 'Brands', short: 'Brands', icon: FolderKanban },
    { to: '/dashboard', label: 'Dashboard', icon: ChartNoAxesColumn }, ...(rewards ? [{ to: '/rewards', label: 'Rewards', icon: Award }] : []),
    ...(me.role === 'management' ? [] : [{ to: '/requests', label: 'Requests', icon: Inbox, count: incoming.length }]),
    { to: '/people', label: 'People', icon: Users }, ...(me.role === 'employee' ? [] : [{ to: '/activity', label: 'Activity', icon: History }]),
  ];
  const shell = useRef<HTMLDivElement>(null), [kept, keep] = useSlim(), { slim, edge } = useSideDrag(shell, kept, keep), flipText = slim ? 'Expand the side bar' : 'Collapse the side bar';
  // A phone has room for four pages and a menu with the rest.
  const FIRST = 4, rest = links.slice(FIRST), inRest = !links.slice(0, FIRST).some((l) => l.to === '/' ? pathname === '/' : pathname.startsWith(l.to)); useEffect(() => setMenu(false), [pathname]);
  return <Brands value={brands}><div ref={shell} className={slim ? 'shell slim' : 'shell'}>
    <a className="skip" href="#main">Skip to content</a>
    <header className="navbar"><Link to="/" className="brand" aria-label={`${BRAND} home`}><Logo /></Link>
      <Link to={`/people/${me.id}`} className="profile" title="Your profile and dashboard"><span><b>{me.name}</b><span>{me.jobTitle || roleText[me.role]}</span></span><Avatar id={me.id} name={me.name} dept={me.departmentId} /></Link></header>
    <aside className="side"><button type="button" className="search side-search" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" title={`Search (${KEYS})`} onClick={() => setSearch(true)}><Search size={18} aria-hidden="true" /><span>Search</span><kbd aria-hidden="true">{KEYS}</kbd></button><div className="side-list"><Slide as="nav" className="menu" aria-label="Main">{links.map(({ to, label, short, icon: I, count, say }: { to: string; label: string; short?: string; icon: typeof House; count?: number; say?: string }, i) => <Fragment key={to}>{i === FIRST && <h2 className="menu-part"><span>Team</span></h2>}<NavLink to={to} end={to === '/'} data-rest={i >= FIRST || undefined}><I size={20} data-c={HUES[to]} aria-hidden="true" /><span className="long">{label}</span><span className="brief">{short ?? label}</span>{!!count && <span key={count} className="count pop" aria-label={`${count} ${say ?? 'waiting'}`}>{count}</span>}</NavLink></Fragment>)}<button type="button" className={inRest ? 'menu-tab active' : 'menu-tab'} aria-haspopup="dialog" onClick={() => setMenu(true)}><Menu size={20} aria-hidden="true" />Menu{incoming.length > 0 && <span key={incoming.length} className="count pop" aria-label={`${incoming.length} waiting`}>{incoming.length}</span>}</button></Slide>
      {mineBrands.length > 0 && <nav className="pinned" aria-label={brandsTitle}><h2>{brandsTitle}</h2>{mineBrands.map((p) => <NavLink key={p.id} to={`/projects/${p.id}`} title={`${p.name}: ${healthText[brandHealth(p).health]}`}><BrandMark id={p.id} name={p.name} size="s" /><span className="nm">{p.name}</span><StageMark p={p} /></NavLink>)}{many && <Link to="/projects" title={`See all ${live.length} brands`}><FolderKanban size={18} aria-hidden="true" /><span className="nm">See all {live.length}</span></Link>}</nav>}</div>
      <div className="side-foot"><button type="button" className="icon-btn side-flip" aria-expanded={!slim} aria-label={flipText} title={flipText} onClick={(e) => { const s = e.currentTarget.closest<HTMLElement>('.side')!, was = s.offsetWidth; flushSync(() => keep(!slim)); slideSide(s, route.current, was); }}>{slim ? <PanelLeftOpen size={20} aria-hidden="true" /> : <PanelLeftClose size={20} aria-hidden="true" />}</button>
      <NavLink to="/settings" className="gear" aria-label="Settings" title="Settings"><Settings size={20} aria-hidden="true" /><span>Settings</span></NavLink></div>
      {/* For a mouse or a finger. The button above does the same from the keyboard. */}
      <div className="side-edge" aria-hidden="true" title="Drag to expand or collapse" {...edge} />
    </aside>
    <main id="main" tabIndex={-1}>
      {fresh && online && <p className="offline fresh no-print" role="status"><span>A new version of Orbit is ready.</span><button type="button" onClick={() => location.reload()}>Refresh now</button></p>}
      {!online && <p className="offline" role="alert">You are offline. You can look around, but changes will not save until you reconnect.</p>}
      <div className="route" ref={route}><Boundary at={pathname}><Suspense fallback={<Skeleton />}><Routes>
        <Route path="/" element={<Home />} /><Route path="/projects" element={<ProjectsPage />} /><Route path="/projects/new" element={<BrandPage />} />
        <Route path="/projects/:id" element={<ProjectPage />} /><Route path="/projects/:id/edit" element={<BrandPage />} />
        <Route path="/tasks" element={<WorkspacePage />} /><Route path="/dashboard" element={<DashboardPage />} /><Route path="/rewards" element={<RewardsPage />} /><Route path="/posts" element={<PostsPage />} /><Route path="/requests" element={<RequestsPage />} /><Route path="/people" element={<PeoplePage />} /><Route path="/people/:id" element={<PersonPage />} />
        <Route path="/settings" element={<SettingsPage />} /><Route path="/activity" element={<ActivityPage />} /><Route path="*" element={<Empty title="This page does not exist" action={<Link className="btn plain" to="/">Go to Home</Link>}>The link may be old or mistyped.</Empty>} />
      </Routes></Suspense></Boundary></div>
    </main>
    {menu && <Dialog title="Menu" onClose={() => setMenu(false)}><nav className="body menu-sheet" aria-label="More pages">
      <button type="button" className="search" onClick={() => { setMenu(false); setSearch(true); }}><Search size={18} aria-hidden="true" />Search</button>
      <ul>{[...rest, { to: '/settings', label: 'Settings', icon: Settings, count: 0 }].map(({ to, label, icon: I, count }: { to: string; label: string; icon: typeof House; count?: number }) => <li key={to}><NavLink to={to} onClick={() => setMenu(false)}><I size={21} data-c={HUES[to]} aria-hidden="true" />{label}{!!count && <span className="count">{count}<span className="sr"> waiting</span></span>}</NavLink></li>)}</ul>
      {mineBrands.length > 0 && <><h3>{brandsTitle}</h3><ul>{mineBrands.map((p) => <li key={p.id}><NavLink to={`/projects/${p.id}`} onClick={() => setMenu(false)}><BrandMark id={p.id} name={p.name} size="s" />{p.name}</NavLink></li>)}{many && <li><Link to="/projects" onClick={() => setMenu(false)}><FolderKanban size={21} aria-hidden="true" />See all {live.length}</Link></li>}</ul></>}</nav></Dialog>}
    {search && <SearchDialog pages={[...links, { to: '/settings', label: 'Settings', icon: Settings }]} onClose={() => setSearch(false)} />}
    {older ? <MoveManagers /> : uncounted.length > 0 && <Count key={uncounted.join()} months={uncounted} />}{!brands.loading && !brands.error && <HideOwn list={list} />}<TaskPanel />
    <RequestPopup /><LeaveGuard />
  </div></Brands>;
}
/** How many lines the brands take in the side bar, with "See all" as the last one. */
const SIDE = 7;
/** The brands this person opened last, newest first. Kept on this device. */
function useRecent(me: string, pathname: string) {
  const key = `recent-brands:${me}`, at = pathname.match(/^\/projects\/([^/]+)/)?.[1]; const [l, setL] = useState<string[]>(() => { try { const x: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(x) ? x : []; } catch { return []; } });
  useEffect(() => { if (at && at !== 'new') setL((x) => [at, ...x.filter((y) => y !== at)].slice(0, 12)); }, [at]);
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(l)); } catch { /* Nothing to remember. */ } }, [key, l]);
  return l;
}
/** Once, after the change from one manager to several: gives everyone's older records the new form. */
function MoveManagers() { const { people } = useSession(), began = useRef(false); useEffect(() => { if (began.current) return; began.current = true; moveManagers(db, people).catch((e) => console.error(e)); }, [people]); return null; }
/** Once on each device: tasks this person made for themselves before those were private become private. */
function HideOwn({ list }: { list: Project[] }) {
  const { me } = useSession(), began = useRef(false), key = `own:${me.id}`;
  useEffect(() => { if (began.current || localStorage.getItem(key)) return; began.current = true; hideOwn(db, me, list).then(() => localStorage.setItem(key, '1')).catch((e) => console.error(e)); }, [key, me, list]); return null;
}
/** Works out the rewards, quietly, the first time management has Orbit open on or after a Monday. */
function Count({ months }: { months: string[] }) { useCount(months); return null; }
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
    }, 3500);
  }, [data, loading, me.id, find, say]);
}
