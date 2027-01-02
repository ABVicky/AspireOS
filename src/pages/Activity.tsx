import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ago, AGENCY, taskKey } from '../lib';
import { useActivity } from '../queries';
import { useSession } from '../state';
import type { Activity } from '../types';
import { Avatar, Btn, Empty, Loading, Panel, Problem, PageTitle } from '../ui';
export function ActivityPage() {
  const { me, find } = useSession(); const [n, setN] = useState(40); const a = useActivity(n);
  if (me.role === 'employee') return <Empty title="You cannot open this page" action={<Link className="btn plain" to="/">Go to Home</Link>}>Only managers and management can see activity.</Empty>;
  const days: [string, Activity[]][] = [];
  a.data.forEach((x) => { const d = (x.createdAt?.toDate() ?? new Date()).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }); const l = days[days.length - 1]; if (l?.[0] === d) l[1].push(x); else days.push([d, [x]]); });
  return <><header className="page"><div><PageTitle>Activity</PageTitle><p className="soft">{me.role === 'management' ? 'All activity across the agency, newest first.' : 'What your team has been doing, newest first.'}</p></div></header>
    {a.error && <Problem>{a.error}</Problem>}{a.loading && !a.data.length ? <Loading /> : !days.length ? <Empty>No activity yet.</Empty> : days.map(([d, l]) => <Panel key={d} title={d}><ul className="rows">{l.map((x) => <li key={taskKey(x)} className="flat"><Avatar id={x.actorId} name={x.actorName} dept={find(x.actorId)?.departmentId} size="s" /><span className="lead"><span><b>{x.actorName}</b> {x.text}</span><span className="soft meta">{!x.projectId ? <span>{AGENCY}</span> : me.role === 'management' ? <Link className="soft" to={`/projects/${x.projectId}`}>{x.projectName}</Link> : x.projectName}<span>{ago(x.createdAt)}</span></span></span></li>)}</ul></Panel>)}
    {a.data.length >= n && <Btn onClick={() => setN(n + 40)}>Show older</Btn>}</>;
}
