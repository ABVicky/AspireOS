import { Search as Glass } from 'lucide-react';
import { useDeferredValue, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { brandOf, taskAt, taskKey } from '../lib';
import { useProjects, useSearchable } from '../queries';
import { useSession } from '../state';
import type { Task } from '../types';
import { Avatar, Btn, Dialog, Problem, StageTag } from '../ui';
import { StatusTag } from './Tasks';

const MOST = 8;
/** Opens from the side bar, the phone menu, or with Cmd K / Ctrl K. Finds only what this person may open. Arrow keys move through the results. */
export function SearchDialog({ pages, onClose }: { pages: { to: string; label: string; icon: typeof Glass }[]; onClose: () => void }) {
  const { me, people, find, deptsName } = useSession(); const { list } = useProjects(); const [q, setQ] = useState(''), [old, setOld] = useState(false); const s = useDeferredValue(q.trim().toLowerCase());
  // Tasks are fetched once someone starts typing, so opening the window costs nothing.
  const [began, setBegan] = useState(false), tasks = useSearchable(began, old);
  const has = (...x: string[]) => { const t = x.join(' ').toLowerCase(); return !!s && s.split(/\s+/).every((w) => t.includes(w)); }, who = (t: Task) => find(t.assigneeId)?.name ?? t.assigneeName;
  const goTo = pages.filter((p) => !s || has(p.label)), brands = list.filter((p) => has(p.name)).slice(0, 5), hits = tasks.data.filter((t) => has(t.title, brandOf(t), who(t))), staff = people.filter((p) => p.active && has(p.name, p.jobTitle)).slice(0, 5);
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('input, .found a')], at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus(); }
    if (e.key === 'Enter' && at === 0) { e.preventDefault(); all[1]?.click(); }
  };
  return <Dialog title="Search" onClose={onClose} wide><div className="body palette" onKeyDown={keys}>
    <div className="find"><Glass size={20} aria-hidden="true" /><input type="search" data-autofocus aria-label="Search everything" placeholder="Search tasks, brands and people" value={q} onChange={(e) => { setQ(e.target.value); setBegan(true); }} /></div>
    <div className="found">
      {brands.length > 0 && <><h3>Brands</h3><ul>{brands.map((p) => <li key={p.id}><Link to={`/projects/${p.id}`} onClick={onClose}><span className="lead"><b>{p.name}</b><span className="soft">{p.services.join(', ')}</span></span><StageTag p={p} /></Link></li>)}</ul></>}
      {hits.length > 0 && <><h3>Tasks</h3><ul aria-label="Tasks">{hits.slice(0, MOST).map((t) => <li key={taskKey(t)}><Link to={`/tasks?task=${taskAt(t)}`} onClick={onClose}><span className="lead"><b>{t.title}</b><span className="soft">{brandOf(t)}, {t.assigneeId === me.id ? 'you' : who(t)}</span></span><StatusTag s={t.status} /></Link></li>)}</ul>{hits.length > MOST && <p className="soft">{hits.length - MOST} more. Type a little more to narrow it down.</p>}</>}
      {staff.length > 0 && <><h3>People</h3><ul>{staff.map((p) => <li key={p.id}><Link to={`/people?find=${encodeURIComponent(p.name)}`} onClick={onClose}><Avatar id={p.id} name={p.name} dept={p.departmentId} size="s" /><span className="lead"><b>{p.name}</b><span className="soft">{p.jobTitle}, {deptsName(p)}</span></span></Link></li>)}</ul></>}
      {goTo.length > 0 && <><h3>Go to</h3><ul className="go-to">{goTo.map(({ to, label, icon: I }) => <li key={to}><Link to={to} onClick={onClose}><I size={18} aria-hidden="true" />{label}</Link></li>)}</ul></>}
      {!!s && <div className="found-end" role="status">{tasks.error ? <Problem>{`Some tasks could not be searched. ${tasks.error}`}</Problem> : tasks.loading ? <p className="soft">Looking through tasks...</p> : <>{!hits.length && <p className="soft">{goTo.length || brands.length || staff.length ? 'No tasks match.' : `Nothing found for "${q.trim()}".`}</p>}
        {!old ? <Btn small look="quiet" onClick={() => setOld(true)}>Search finished work too</Btn> : <p className="soft">Includes work finished in the last six months.</p>}</>}</div>}</div></div></Dialog>;
}
