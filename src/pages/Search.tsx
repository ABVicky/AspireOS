import { Search as Glass } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { brandOf, taskKey } from '../lib';
import { HALF_YEAR, useProjects, useTasksOf } from '../queries';
import { useSession } from '../state';
import { Avatar, Dialog, StageTag } from '../ui';
import { StatusTag } from './Tasks';

/** Opens from the menu, or with Cmd K / Ctrl K. Arrow keys move through the results. */
export function SearchDialog({ pages, onClose }: { pages: { to: string; label: string; icon: typeof Glass }[]; onClose: () => void }) {
  const { me, people, deptName } = useSession(); const { list } = useProjects(); const mine = useTasksOf(me.id, HALF_YEAR); const [q, setQ] = useState(''); const s = q.trim().toLowerCase();
  const has = (...x: string[]) => !!s && x.join(' ').toLowerCase().includes(s);
  const goTo = pages.filter((p) => !s || has(p.label)), brands = list.filter((p) => has(p.name)).slice(0, 5), tasks = mine.data.filter((t) => has(t.title, t.projectName)).slice(0, 5), staff = people.filter((p) => p.active && has(p.name, p.jobTitle)).slice(0, 5);
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('input, .found a')], at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus(); }
    if (e.key === 'Enter' && at === 0) { e.preventDefault(); all[1]?.click(); }
  };
  return <Dialog title="Search" onClose={onClose} wide><div className="body palette" onKeyDown={keys}>
    <div className="find"><Glass size={20} aria-hidden="true" /><input type="search" data-autofocus aria-label="Search everything" placeholder="Brand, person or one of your tasks" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <div className="found">
      {brands.length > 0 && <><h3>Brands</h3><ul>{brands.map((p) => <li key={p.id}><Link to={`/projects/${p.id}`} onClick={onClose}><span className="lead"><b>{p.name}</b><span className="soft">{p.services.join(', ')}</span></span><StageTag p={p} /></Link></li>)}</ul></>}
      {tasks.length > 0 && <><h3>Your tasks</h3><ul>{tasks.map((t) => <li key={taskKey(t)}><Link to={`/tasks?task=${t.projectId ? `${t.projectId}~` : ''}${t.id}`} onClick={onClose}><span className="lead"><b>{t.title}</b><span className="soft">{brandOf(t)}</span></span><StatusTag s={t.status} /></Link></li>)}</ul></>}
      {staff.length > 0 && <><h3>People</h3><ul>{staff.map((p) => <li key={p.id}><Link to={`/people?find=${encodeURIComponent(p.name)}`} onClick={onClose}><Avatar id={p.id} name={p.name} dept={p.departmentId} size="s" /><span className="lead"><b>{p.name}</b><span className="soft">{p.jobTitle}, {deptName(p.departmentId)}</span></span></Link></li>)}</ul></>}
      {goTo.length > 0 && <><h3>Go to</h3><ul className="go-to">{goTo.map(({ to, label, icon: I }) => <li key={to}><Link to={to} onClick={onClose}><I size={18} aria-hidden="true" />{label}</Link></li>)}</ul></>}
      {!goTo.length && !brands.length && !tasks.length && !staff.length && !mine.loading && <p className="soft">Nothing found for "{q.trim()}".</p>}</div></div></Dialog>;
}
