import { CalendarClock, Check, CirclePlay, ClipboardPlus, Eye, FileText, FolderKanban, MessageSquare, NotebookPen, Pencil, PencilLine, RotateCcw, Send, Trash2, UserMinus, UserPlus, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AGENCY, dayText, iso, monthName, taskKey, today } from '../lib';
import { Slide } from '../motion';
import { useActivity, useProjects } from '../queries';
import { shift } from '../review';
import { useSession } from '../state';
import type { Activity } from '../types';
import { Avatar, BrandMark, Btn, Empty, Loading, PageTitle, Panel, Problem } from '../ui';
type Group = 'done' | 'tasks' | 'team' | 'updates';
const GROUPS: [Group | '', string][] = [['', 'Everything'], ['done', 'Finished'], ['tasks', 'Tasks'], ['team', 'Brands and teams'], ['updates', 'Updates']];
/** What a line is about, read from its words (see `log` in data.ts). The first match wins. */
const KINDS: [RegExp, Group, string, LucideIcon][] = [
  [/^(finished|approved): /, 'done', 'green', Check], [/^posted: /, 'done', 'green', Send],
  [/^posted an update/, 'updates', 'pink', MessageSquare], [/ the meeting notes of /, 'updates', 'pink', NotebookPen], [/^wrote the monthly report/, 'updates', 'pink', FileText],
  [/^sent for review: /, 'tasks', 'amber', Eye], [/^asked for changes: /, 'tasks', 'violet', PencilLine], [/^started: /, 'tasks', 'blue', CirclePlay],
  [/^(moved back|took back|marked as not posted)/, 'tasks', 'slate', RotateCcw], [/^(added a task: |gave .+ a task: |gave the task ")/, 'tasks', 'aqua', ClipboardPlus],
  [/^(moved|agreed to move) the due date/, 'tasks', 'amber', CalendarClock], [/^deleted the task/, 'tasks', 'orange', Trash2], [/^edited the task/, 'tasks', 'slate', Pencil],
  [/^removed .+ from the brand|^declined the request/, 'team', 'orange', UserMinus], [/ to join$|^joined the brand|^put .+ on the team|^made .+ a manager/, 'team', 'aqua', UserPlus], [/./, 'team', 'violet', FolderKanban],
];
const kindOf = (x: Activity) => KINDS.find(([r]) => r.test(x.text)) ?? KINDS[KINDS.length - 1];
/** The words of a line, with the task's name standing out and dates written as people say them. */
function Words({ text }: { text: string }) {
  const say = (s: string) => s.replace(/\b\d{4}-\d{2}-\d{2}\b/g, dayText).replace(/\b\d{4}-\d{2}$/, monthName);
  const colon = /^(.*?(?:task|finished|approved|posted|review|changes|started|"To do")): (.+)$/s.exec(text); if (colon) return <>{colon[1]}: <b>{colon[2]}</b></>;
  const quoted = /^([^"]*)"(.+)"([^"]*)$/s.exec(text); if (quoted) return <>{quoted[1]}<b>{quoted[2]}</b>{say(quoted[3])}</>;
  return <>{say(text)}</>;
}
const MOST = 6, when = (x: Activity) => x.createdAt?.toDate() ?? new Date();
/** What one person did in a row, under their name once. A long run is folded. */
function Run({ list }: { list: Activity[] }) {
  const { me, find } = useSession(); const { list: brands } = useProjects(); const [all, setAll] = useState(false);
  const { actorId: id, actorName: name } = list[0], x = find(id), open = me.role === 'management' || id === me.id || !!x?.managerIds.includes(me.id), few = all || list.length <= MOST + 1 ? list : list.slice(0, MOST);
  return <li className="run"><div className="run-who"><Avatar id={id} name={name} dept={x?.departmentId} size="s" /><span className="lead">{x && open ? <Link to={`/people/${id}`}>{name}</Link> : <b>{name}</b>}{x?.jobTitle && <span className="soft">{x.jobTitle}</span>}</span></div>
    <ul aria-label={name}>{few.map((a) => { const [, , c, I] = kindOf(a), can = a.projectId && brands.some((p) => p.id === a.projectId); return <li key={taskKey(a)}><span className="run-sign" data-c={c} aria-hidden="true"><I size={16} /></span><span className="run-words"><Words text={a.text} /></span>
      <span className="run-brand">{a.projectId && <BrandMark id={a.projectId} name={a.projectName} size="s" />}{can ? <Link to={`/projects/${a.projectId}`}>{a.projectName}</Link> : <span>{a.projectId ? a.projectName : AGENCY}</span>}</span><time dateTime={when(a).toISOString()}>{when(a).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</time></li>; })}
      {few.length < list.length && <li className="run-more"><Btn small look="quiet" aria-label={`Show ${list.length - few.length} more by ${name}`} onClick={() => setAll(true)}>Show {list.length - few.length} more</Btn></li>}</ul></li>;
}
const dayName = (d: string) => { const t = today(), near = d === t ? 'Today' : d === shift(t, -1) ? 'Yesterday' : ''; return `${near && `${near}, `}${new Date(`${d}T12:00`).toLocaleDateString('en-IN', { ...(near ? {} : { weekday: 'long' }), day: 'numeric', month: 'long', ...(near || d.slice(0, 4) === t.slice(0, 4) ? {} : { year: 'numeric' }) })}`; };
export function ActivityPage() {
  const { me } = useSession(); const [n, setN] = useState(40); const a = useActivity(n); const [sp, setSp] = useSearchParams();
  // While older lines load, the page keeps what it has, so it does not jump.
  const kept = useRef<Activity[]>([]); if (!a.loading) kept.current = a.data; const every = a.loading ? kept.current : a.data;
  if (me.role === 'employee') return <Empty title="You cannot open this page" action={<Link className="btn plain" to="/">Go to Home</Link>}>Only managers and management can see activity.</Empty>;
  const boss = me.role === 'management', show = GROUPS.find(([k]) => k === sp.get('show'))?.[0] ?? '', who = sp.get('who') ?? '', brand = sp.get('brand') ?? '', some = !!(show || who || brand);
  const set = (k: string, v: string) => setSp((s) => { const x = new URLSearchParams(s); if (v) x.set(k, v); else x.delete(k); return x; }, { replace: true });
  const pairs = (l: [string, string][]) => [...new Map(l)].sort((x, y) => x[1].localeCompare(y[1]));
  const people = pairs(every.map((x) => [x.actorId, x.actorName])), brands = pairs(every.map((x) => x.projectId ? [x.projectId, x.projectName] : ['agency', AGENCY]));
  const list = every.filter((x) => (!who || x.actorId === who) && (!brand || (x.projectId ?? 'agency') === brand) && (!show || kindOf(x)[1] === show));
  const days: [string, Activity[][]][] = [];
  list.forEach((x) => { const d = iso(when(x)); let day = days[days.length - 1]; if (day?.[0] !== d) days.push(day = [d, []]); const run = day[1][day[1].length - 1]; if (run?.[0].actorId === x.actorId) run.push(x); else day[1].push([x]); });
  const more = a.loading || every.length >= n, last = every[every.length - 1];
  return <><header className="page"><div><PageTitle>Activity</PageTitle><p className="soft">{boss ? 'All activity across the agency, newest first.' : 'What your team has been doing, newest first.'}</p></div></header>
    {a.error && <Problem>{a.error}</Problem>}{a.loading && !every.length ? <Loading /> : !every.length ? !a.error && <div className="panel"><Empty>No activity yet.</Empty></div> : <>
      <div className="filters log-bar"><Slide className="tabs show" role="group" aria-label="Show">{GROUPS.map(([k, t]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => set('show', k)}>{t}</button>)}</Slide>
        <div className="log-picks"><select aria-label="Person" value={people.some(([k]) => k === who) ? who : ''} onChange={(e) => set('who', e.target.value)}><option value="">Everyone</option>{people.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          <select aria-label="Brand" value={brands.some(([k]) => k === brand) ? brand : ''} onChange={(e) => set('brand', e.target.value)}><option value="">All brands</option>{brands.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></div></div>
      {!days.length && <div className="panel"><Empty action={<Btn onClick={() => setSp({}, { replace: true })}>Clear filters</Btn>}>Nothing matches in the latest {every.length} entries.</Empty></div>}
      {days.map(([d, runs]) => { const count = runs.reduce((s, r) => s + r.length, 0); return <Panel key={d} title={dayName(d)} side={<span className="soft">{count} {count === 1 ? 'entry' : 'entries'}</span>}><ul className="runs">{runs.map((r) => <Run key={taskKey(r[r.length - 1])} list={r} />)}</ul></Panel>; })}
      <div className="log-end">{more && <Btn disabled={a.loading} onClick={() => setN(n + 40)}>{a.loading ? 'Loading' : 'Show older'}</Btn>}<p className="soft" role="status">{more ? `${some ? 'Searched' : 'Showing'} the latest ${every.length} entries, back to ${dayText(iso(when(last)))}.` : 'There is nothing older.'}</p></div></>}</>;
}
