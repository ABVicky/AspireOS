import { ChevronLeft, ChevronRight } from 'lucide-react';
import { collection, query, where } from 'firebase/firestore';
import { Link, useSearchParams } from 'react-router-dom';
import { db } from '../firebase';
import { dayText, goodDay, isPost, today } from '../lib';
import { useProjects, useRights } from '../queries';
import { shift } from '../review';
import { useLive, useSession } from '../state';
import type { Project, Task } from '../types';
import { Avatar, BrandMark, Btn, Empty, fill, PageTitle, PlatformMark, Problem, Skeleton } from '../ui';
import { Posted } from './Review';
import { workOf } from '../work';
import { StatusTag, TaskButtons, TaskLink } from './Tasks';

/** How far back to look for work that was due out but never marked as posted. */
const BACK = 7;
/** Everything that goes live on one day, brand by brand. */
export function PostsPage() {
  const { me } = useSession(); const { list, loading, error } = useProjects(); const [sp, setSp] = useSearchParams(); const asked = sp.get('on') ?? '', on = goodDay(asked) && !Number.isNaN(+new Date(asked)) ? asked : today(), now = on === today();
  const go = (d: string) => setSp(d === today() ? {} : { on: d }, { replace: true });
  const of = (p: Project) => { const all = Object.values(p.tasks).filter((t) => isPost(t.k)), day = all.filter((t) => t.d === on); return { p, day: day.length, out: day.filter((t) => t.p).length, missed: now ? all.filter((t) => t.d < on && t.d >= shift(on, -BACK) && !t.p).length : 0 }; };
  const rows = list.filter((p) => p.stage === 'active').map(of).filter((x) => x.day || x.missed).sort((a, b) => a.p.name.localeCompare(b.p.name)); const n = rows.reduce((s, x) => s + x.day, 0), out = rows.reduce((s, x) => s + x.out, 0), missed = rows.reduce((s, x) => s + x.missed, 0);
  const name = now ? 'Today' : on === shift(today(), 1) ? 'Tomorrow' : on === shift(today(), -1) ? 'Yesterday' : new Date(`${on}T12:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  return <><header className="page"><div><PageTitle>Posts</PageTitle><p className="soft">{me.role === 'management' ? 'What goes live each day, for every brand.' : 'What goes live each day, for the brands you work on.'}</p></div></header>
    <div className="dash-bar"><div className="month-name"><button type="button" className="icon-btn" aria-label="Previous day" onClick={() => go(shift(on, -1))}><ChevronLeft size={20} /></button><h2 aria-live="polite">{name}</h2><button type="button" className="icon-btn" aria-label="Next day" onClick={() => go(shift(on, 1))}><ChevronRight size={20} /></button></div>{!now && <Btn small onClick={() => go(today())}>Today</Btn>}
      {n > 0 && <span className="progress posts-done"><span className="bar" aria-hidden="true"><i style={fill(out / n)} /></span><span>{out} of {n} posted</span></span>}{missed > 0 && <span className="late-text">{missed} from earlier not posted</span>}</div>
    {error ? <Problem>{error}</Problem> : loading ? <Skeleton /> : rows.length ? rows.map((x) => <BrandPosts key={`${x.p.id}${on}`} p={x.p} on={on} missed={x.missed > 0} />) : <div className="panel"><Empty action={<Link className="btn plain" to="/projects">See the brands</Link>}>Nothing goes live {now ? 'today' : 'on this day'}. Stories, reels, posts, videos and articles appear here on their due date.</Empty></div>}</>;
}
function BrandPosts({ p, on, missed }: { p: Project; on: string; missed: boolean }) {
  const from = missed ? shift(on, -BACK) : on; const r = useLive<Task>(`posts:${p.id}:${from}:${on}`, () => query(collection(db, 'projects', p.id, 'tasks'), where('dueDate', '>=', from), where('dueDate', '<=', on)));
  const l = r.data.filter((t) => isPost(t.kind) && (t.dueDate === on || !t.postedOn)).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
  return <section className="panel posts" aria-label={p.name}><header><Link to={`/projects/${p.id}`} className="posts-brand"><BrandMark id={p.id} name={p.name} size="s" /><h2>{p.name}</h2></Link></header>{r.error ? <Problem>{r.error}</Problem> : <ul className="tasks">{l.map((t) => <PostRow key={t.id} t={t} old={t.dueDate < on} />)}</ul>}</section>;
}
function PostRow({ t, old }: { t: Task; old: boolean }) {
  const { me, find } = useSession(); const can = useRights()(t), x = find(t.assigneeId), name = x?.name ?? t.assigneeName;
  return <li className="task-row post-row"><PlatformMark name={t.platform || 'Website'} /><span className="lead"><TaskLink t={t}>{t.title}</TaskLink><span className="under"><span className="soft">{[workOf(t.kind)?.label, t.platform].filter(Boolean).join(', ')}</span><span className="who"><Avatar id={t.assigneeId} name={name} dept={x?.departmentId} size="s" />{name}</span>{old && <span className="late-text">Was due {dayText(t.dueDate)}</span>}</span></span>
    {t.status === 'done' ? <Posted t={t} /> : <><StatusTag s={t.status} />{(t.assigneeId === me.id || (can.check && t.status === 'review')) && <TaskButtons t={t} />}</>}</li>;
}
