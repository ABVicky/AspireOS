import { CalendarCheck, CalendarClock, CircleCheckBig, Clock, Eye, Gauge, Minus, Star, TrendingDown, TrendingUp, TriangleAlert, Users, type LucideIcon } from 'lucide-react';
import { useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AGENCY, brandOf, dayText, monthName, OPEN, statusText, today, taskKey } from '../lib';
import { Slide, usePhone } from '../motion';
import { before, count, daysFrom, ENOUGH, enough, finishedIn, finishedOn, groups, heading, lines, margin, middle, monthsTo, move, ofDue, onTime, pace, pieces, rate, shift, spanOf, timing, type By, type Count, type Line, type Span } from '../review';
import { HALF_YEAR, useDoneSince, useOpenTasks, useProjects, useTasksOf, useTeamTasks } from '../queries';
import { useSession } from '../state';
import type { Person, Project, Task } from '../types';
import { Avatar, BrandMark, Btn, Empty, fill, Loading, PageTitle, Panel, PlatformMark, Problem, Stepper } from '../ui';
import { workOf } from '../work';
import { TaskRow } from './Tasks';

const OTHER = 'Other work';
const VIEWS: [By, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month']];
const local = (s: string, o: Intl.DateTimeFormatOptions) => new Date(`${s}T12:00`).toLocaleDateString('en-IN', o);
const some = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const range = (s: Span) => s.from === s.to ? dayText(s.from) : s.from.slice(0, 7) === s.to.slice(0, 7) ? `${+s.from.slice(8)} to ${dayText(s.to)}` : `${dayText(s.from)} to ${dayText(s.to)}`;
const inWords = (x: Count) => x.done ? `${x.done} finished, ${x.onTime} on time, ${x.late} late` : 'Nothing finished';
const kindOf = (t: Task) => workOf(t.kind)?.label ?? OTHER;
const isLate = (t: Task) => t.status !== 'done' && t.dueDate < today();
function nameOf(by: By, s: Span) {
  if (by === 'month') return monthName(s.from.slice(0, 7));
  const now = spanOf(by, today()).from, last = move(by, today(), -1);
  if (by === 'week') return s.from === now ? 'This week' : s.from === last ? 'Last week' : range(s);
  return s.from === now ? 'Today' : s.from === last ? 'Yesterday' : local(s.from, { weekday: 'short', day: 'numeric', month: 'short' });
}
/** The period in the address. A wrong or future date means today. */
export function viewOf(sp: URLSearchParams) {
  const by = VIEWS.find(([k]) => k === sp.get('by'))?.[0] ?? 'month', asked = sp.get('on') ?? '';
  return { by, on: /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(asked) && asked < today() ? asked : today() };
}

/** Management sees the agency, a manager their team, and everyone their own work. */
export function DashboardPage() {
  const { me, people } = useSession(); const [sp, setSp] = useSearchParams(); const boss = me.role === 'management', lead = me.role === 'manager';
  const wide = (boss || lead) && sp.get('of') !== 'me'; const { by, on } = viewOf(sp);
  const projects = useProjects(), mine = useTasksOf(me.id, HALF_YEAR, on), team = useTeamTasks(wide, HALF_YEAR, on), open = useOpenTasks(boss && wide);
  // Enough finished work for the period, the one before it and the six weeks of the chart.
  const done = useDoneSince(boss && wide ? spanOf('month', by === 'month' ? move('month', on, -1) : move('week', on, -6)).from : null);
  const show = (all: boolean) => { const n = new URLSearchParams(sp); if (all) n.delete('of'); else n.set('of', 'me'); setSp(n, { replace: true }); };
  const tasks = [...new Map((!wide ? mine.data : boss ? [...done.data, ...open.data] : [...team.data, ...mine.data]).map((t) => [taskKey(t), t])).values()];
  const from = wide ? boss ? [projects, open, done] : [projects, team, mine] : [projects, mine]; const error = from.map((x) => x.error).find(Boolean);
  const group = !wide ? undefined : boss ? people.filter((x) => x.active) : people.filter((x) => x.active && (x.managerIds.includes(me.id) || x.id === me.id));
  return <><header className="page"><div><PageTitle>{!wide ? 'Your dashboard' : boss ? 'Agency dashboard' : 'Team dashboard'}</PageTitle><p className="soft">{!wide ? 'How your own work is going.' : boss ? 'How work is going across every brand and team.' : 'How work is going for you and the people who report to you.'}</p></div>
      {(boss || lead) && <Slide className="tabs views" role="group" aria-label="Whose work"><button type="button" aria-pressed={wide} onClick={() => show(true)}>{boss ? 'Agency' : 'Team'}</button><button type="button" aria-pressed={!wide} onClick={() => show(false)}>Just you</button></Slide>}</header>
    {error ? <Problem>{error}</Problem> : <Dashboard loading={from.some((x) => x.loading)} p={me} group={group} tasks={tasks} canOpen={new Set(projects.list.map((x) => x.id))} brands={boss && wide ? projects.list : undefined} />}</>;
}

/** The numbers for one person, or for a group: what was finished, whether it was on time, where the work went and what is coming.
 * `brands` is given when only recent tasks were loaded. The six months then come from the brands' own lists. */
export function Dashboard({ p, group, tasks, canOpen, brands: listed, loading }: { loading?: boolean; p: Person; group?: Person[]; tasks: Task[]; canOpen: Set<string>; brands?: Project[] }) {
  const { me } = useSession(); const [sp, setSp] = useSearchParams(); const { by, on } = viewOf(sp);
  const go = (b: By, d: string) => { const n = new URLSearchParams(sp); n.set('by', b); if (d >= today()) n.delete('on'); else n.set('on', d); setSp(n, { replace: true }); };
  const mine = !group && p.id === me.id, who = group ? listed ? 'The agency' : 'Your team' : mine ? 'You' : p.name.split(' ')[0]; const s = spanOf(by, on), prev = before(by, on), running = today() >= s.from && today() <= s.to, name = nameOf(by, s);
  const x = count(tasks, s), done = finishedIn(tasks, s), open = tasks.filter((t) => t.status !== 'done'), late = open.filter(isLate), brands = groups(done, brandOf);
  // Only compare when there was already some work to compare with. A day that is still going has no fair match.
  const was = tasks.some((t) => finishedOn(t) && finishedOn(t) < s.from) && !(by === 'day' && running) ? count(tasks, prev) : null;
  const last = by === 'day' ? 'the day before' : by === 'week' ? 'the week before' : monthName(move('month', on, -1).slice(0, 7)), than = running && by !== 'day' ? `by this point last ${by}` : last;
  const change = !was ? '' : was.done === x.done ? `Same as ${than}` : `${Math.abs(x.done - was.done)} ${x.done > was.done ? 'more' : 'fewer'} than ${than}`;
  // Work due in a period and work finished in it are different counts, so each tile names its period.
  const when = by === 'month' ? `in ${name}` : running ? by === 'day' ? 'today' : 'this week' : `that ${by}`;
  const left = x.due - x.dueDone, parts = pieces(by, on), usual = middle(done.map(margin)), before_ = was && rate(was);
  const bars = parts.map((c): Bar => ({ span: c, x: count(tasks, c), top: by === 'month' ? `${+c.from.slice(8)}${c.to === c.from ? '' : `-${+c.to.slice(8)}`}` : local(c.from, { weekday: 'short' }), full: by === 'month' ? range(c) : local(c.from, { weekday: 'long', day: 'numeric', month: 'long' }), on: by === 'day' && c.from === on }));
  const steps = <Panel title={by === 'month' ? 'Week by week' : by === 'week' ? 'Day by day' : `The week of ${range(spanOf('week', on))}`} side={<Key />}><Columns key={`${by}${parts[0].from}`} bars={bars} head={by === 'month' ? 'Week' : 'Day'} pick={(d) => go(by === 'month' ? 'week' : 'day', d)} /></Panel>;
  return <><div className="dash-bar"><Slide className="tabs views" role="group" aria-label="Show numbers by">{VIEWS.map(([k, t]) => <button key={k} type="button" aria-pressed={by === k} onClick={() => go(k, on)}>{t}</button>)}</Slide>
      <Stepper what={by} name={name} back={() => go(by, move(by, on, -1))} next={() => go(by, move(by, on, 1))} last={s.to >= today()} />
      {!running && <Btn small onClick={() => go(by, today())}>{by === 'day' ? 'Today' : `This ${by}`}</Btn>}</div>
    {loading ? <Loading /> : <><ul className="tiles six" key={`${by} ${on}`}>
      <Tile label={`Finished ${when}`} value={x.done} note={change || (running ? 'So far' : '')} />
      <Tile label="Finished on time" value={x.done ? `${rate(x)}%` : '-'} note={x.done ? `${x.onTime} of ${x.done}${before_ === null ? ', by the due date' : `. It was ${before_}% ${running ? `last ${by}` : 'before'}`}` : running ? 'Nothing finished yet' : 'Nothing was finished'} />
      <Tile label={`Due ${when}`} value={ofDue(x)} note={!x.due ? 'Nothing was due' : left ? `finished, ${left} still to do` : 'All finished'} />
      <Tile label="Usually ready" value={usual === null ? '-' : usual === 0 ? 'On the day' : <>{Math.abs(usual)}<small> {Math.abs(usual) === 1 ? 'day' : 'days'} {usual < 0 ? 'early' : 'late'}</small></>} note={usual === null ? 'Nothing finished yet' : usual === 0 ? 'Most work is ready when it is due' : 'Compared with the due date'} />
      <Tile label="Open now" value={open.length} note={late.length ? <span className="late-text">{late.length} late</span> : open.length ? 'None are late' : 'Nothing to do'} />
      {group ? <Tile label="People who finished work" value={<>{new Set(done.map((t) => t.assigneeId)).size}<small> of {group.length}</small></>} note={brands.length ? `For ${some(brands.filter(([b]) => b !== AGENCY).length, 'brand')}` : 'None yet'} />
        : <Tile label="Brands worked on" value={brands.filter(([b]) => done.some((t) => t.projectId && brandOf(t) === b)).length} note={done.some((t) => !t.projectId) ? done.some((t) => t.projectId) ? 'Plus agency work' : 'Only agency work' : brands.length ? brands.slice(0, 2).map(([b]) => b).join(', ') + (brands.length > 2 ? ` and ${brands.length - 2} more` : '') : running ? 'None yet' : 'None'} />}
    </ul>
    {by !== 'day' && <Review {...{ by, tasks, on, s, x, done, change, brands, bars, left, running, who, listed }} pick={(d) => go(by, d)} />}
    {running && <Look {...{ by, tasks, open, late, done, x, s, group }} />}
    {by !== 'day' && <Breakdown {...{ tasks, s, prev, group, canOpen, than }} was={!!was} />}
    {by === 'month' ? <><div className="cols dash"><Pace tasks={tasks} on={on} last={last} was={!!was} /><Timing done={done} /></div><div className="cols dash">{steps}<Weekdays done={done} /></div></>
      : by === 'week' ? <div className="cols dash">{steps}<Timing done={done} /></div> : steps}
    {by === 'day' && <><Panel title={running ? 'Finished today' : 'Finished this day'} side={<span className="soft">{done.length}</span>}>{done.length ? <ul className="tasks">{done.map((t) => <TaskRow key={taskKey(t)} t={t} canStatus={false} linked={canOpen.has(t.projectId ?? '')} who={!!group} />)}</ul> : <Empty>{running ? 'Nothing finished yet today.' : 'Nothing was finished on this day.'}</Empty>}</Panel>
      {left > 0 && <Panel title={running ? 'Still to finish today' : 'Was due, still open'} side={<span className="soft">{left}</span>}><ul className="tasks">{tasks.filter((t) => t.dueDate === on && t.status !== 'done').map((t) => <TaskRow key={taskKey(t)} t={t} canStatus={mine} linked={canOpen.has(t.projectId ?? '')} who={!!group} />)}</ul></Panel>}</>}
    {running && open.length > 0 && <div className="cols dash"><Ahead open={open} /><Stages open={open} late={late} /></div>}</>}
  </>;
}
const Tile = ({ label, value, note }: { label: string; value: ReactNode; note: ReactNode }) => <li className="panel tile"><span className="tile-name">{label}</span><strong>{value}</strong><span className="soft">{note}</span></li>;
const Key = ({ due }: { due?: boolean }) => <span className="legend keys" aria-hidden="true"><i className="k-done" />{due ? 'Finished' : 'On time'}<i className={due ? '' : 'k-late'} />{due ? 'Not finished' : 'Late'}</span>;

/** With `due`, `x.due` is the height of the column and `x.dueDone` the finished part of it. */
interface Bar { span: Span; x: Count; top: string; full: string; on?: boolean }
/** Columns that open the period they stand for. The same numbers are in the table below them. */
function Columns({ bars, pick, head, due }: { bars: Bar[]; pick: (day: string) => void; head: string; due?: boolean }) {
  const size = (x: Count) => due ? x.due : x.done, good = (x: Count) => due ? x.dueDone : x.onTime, words = (x: Count) => due ? x.due ? `${x.dueDone} of ${x.due} finished` : 'Nothing was due' : inWords(x);
  const max = Math.max(1, ...bars.map((b) => size(b.x)));
  return <><ul className="columns">{bars.map((b) => { const n = size(b.x), g = good(b.x); const top = due ? g : n; return <li key={b.span.from}><button type="button" className={b.on ? 'on' : ''} aria-current={b.on ? 'date' : undefined} disabled={b.span.from > today()} aria-label={`${top ? `${top} ` : ''}${b.top}, ${b.full}: ${words(b.x)}`} onClick={() => pick(b.span.from)}>
      <span className="col-area" aria-hidden="true"><b>{top || ''}</b><span className="col-stack" style={{ '--h': n / max } as CSSProperties}>{n > g && <i className={due ? 'k-rest' : 'k-late'} style={{ flexGrow: n - g }} />}{g > 0 && <i className="k-done" style={{ flexGrow: g }} />}</span></span>{' '}<span className="col-name" aria-hidden="true">{b.top}</span>{' '}
      <span className="col-tip" aria-hidden="true"><b>{b.full}</b> {words(b.x)}</span></button></li>; })}</ul>
    <Numbers heads={due ? [head, 'Due', 'Finished', 'Not finished'] : [head, 'Finished', 'On time', 'Late', 'Due']} rows={bars.map((b) => [b.full, ...(due ? [b.x.due, b.x.dueDone, b.x.due - b.x.dueDone] : [b.x.done, b.x.onTime, b.x.late, b.x.due])])} /></>;
}
const Numbers = ({ heads, rows }: { heads: string[]; rows: (string | number)[][] }) => <details className="numbers"><summary>See the numbers</summary><table><thead><tr>{heads.map((t) => <th key={t} scope="col">{t}</th>)}</tr></thead><tbody>{rows.map(([a, ...r]) => <tr key={a}><th scope="row">{a}</th>{r.map((n, i) => <td key={i}>{n}</td>)}</tr>)}</tbody></table></details>;

/** The week or month in a few plain sentences, beside the five before it. */
function Review({ by, tasks, on, s, x, done, change, brands, bars, left, running, who, pick, listed }: { by: By; tasks: Task[]; on: string; s: Span; x: Count; done: Task[]; change: string; brands: [string, number][]; bars: Bar[]; left: number; running: boolean; who: string; pick: (day: string) => void; listed?: Project[] }) {
  const month = by === 'month', when = month ? `in ${monthName(on.slice(0, 7))}` : running ? 'this week' : 'that week', best = [...bars].sort((a, b) => b.x.done - a.x.done)[0], late = done.filter((t) => !onTime(t)), you = who === 'You', top = groups(done, kindOf).find(([k]) => k !== OTHER)?.[0], forWhom = brands[0]?.[0] === AGENCY ? 'the agency itself' : brands[0]?.[0];
  const days = late.length ? Math.round(late.reduce((n, t) => n + Math.max(1, daysFrom(t.dueDate, finishedOn(t))), 0) / late.length) : 0; type Said = [LucideIcon, string, string];
  const where = brands.length === 1 ? `All of it was for ${forWhom}.` : brands[0]?.[1] * 2 > x.done ? `Most of it was for ${forWhom}.` : `Shared across ${some(brands.filter(([b]) => b !== AGENCY).length, 'brand')}.`, part = month ? 'week' : 'day', over = month || !running, spread = enough(x.done, bars.map((b) => b.x));
  const say: Said[] = !x.done ? [[TrendingUp, `Nothing finished ${when}${running ? ' yet' : ''}.`, left ? `${some(left, 'task')} due ${when} ${left === 1 ? 'is' : 'are'} still open.` : '']] : [
    [TrendingUp, `${who} finished ${some(x.done, 'task')}.`, change && `${change}.`],
    [CircleCheckBig, late.length ? `${x.onTime} of ${x.done} were on time.` : x.done === 1 ? 'It was on time.' : 'Everything was on time.', late.length ? `Late work was finished about ${some(days, 'day')} after its due date.` : ''],
    [Star, !enough(x.done) ? where : top ? `Top type of work: ${top}.` : 'No type was set on this work.', enough(x.done) ? where : ''],
    // Two weeks can tie, and then neither was the best.
    ...(over && spread && bars.filter((b) => b.x.done === best.x.done).length === 1 ? [[CalendarCheck, month ? `The best week was ${range(best.span)}.` : `The best day was ${local(best.span.from, { weekday: 'long' })}.`, `${some(best.x.done, 'task')} finished.`] as Said] : []),
    ...(!enough(x.done) ? [[CalendarCheck, 'Not enough data yet.', `The ${over ? `best ${part} and the top type of work show` : 'top type of work shows'} after ${ENOUGH.tasks} finished tasks.`] as Said] : over && !spread ? [[CalendarCheck, 'Not enough data yet.', `The best ${part} shows once work is finished in ${ENOUGH.parts} different ${part}s.`] as Said] : []),
    ...(left ? [[Clock, `${some(left, 'task')} due ${when} ${left === 1 ? 'is' : 'are'} still open.`, running ? `The ${by} ends on ${dayText(s.to)}.` : `${you ? 'Finish' : 'They should be finished'} or ${you ? 'move them' : 'moved'} to a new date.`] as Said] : [])];
  const due = month && !!listed, spans = month ? monthsTo(on) : Array.from({ length: 6 }, (_, i) => spanOf('week', move('week', on, i - 5)));
  const all = due ? listed.flatMap((p) => Object.values(p.tasks)) : [];
  const six = spans.map((c): Bar => { const l = all.filter((t) => t.d >= c.from && t.d <= c.to); return { span: c, x: due ? { done: 0, onTime: 0, late: 0, due: l.length, dueDone: l.filter((t) => t.s === 'done').length } : count(tasks, c), top: local(c.from, month ? { month: 'short' } : { day: 'numeric', month: 'short' }), full: month ? monthName(c.from.slice(0, 7)) : range(c), on: c.from === s.from }; });
  return <section className="panel review" aria-label={month ? 'Monthly review' : 'Weekly review'}><div><header><h2>{month ? 'Monthly review' : 'Weekly review'}</h2></header><Says list={say} /></div>
    <div><header><h2>{due ? 'Brand work due, last six months' : `Last six ${by}s`}</h2><Key due={due} /></header><Columns bars={six} head={month ? 'Month' : 'Week'} pick={pick} due={due} /></div></section>;
}
const Says = ({ list }: { list: [LucideIcon, string, string][] }) => <ul className="says">{list.map(([I, a, b]) => <li key={a}><I size={20} aria-hidden="true" /><p><b>{a}</b>{b && <span className="soft"> {b}</span>}</p></li>)}</ul>;

/** What the numbers point to: things someone can still act on. */
function Look({ by, tasks, open, late, done, x, s, group }: { by: By; tasks: Task[]; open: Task[]; late: Task[]; done: Task[]; x: Count; s: Span; group?: Person[] }) {
  const { find } = useSession(); const l: [LucideIcon, string, string][] = []; const nameOfId = (id: string) => find(id)?.name ?? tasks.find((t) => t.assigneeId === id)?.assigneeName ?? 'Someone';
  const end = by === 'month' && enough(x.done) ? heading(x.done, s) : null; if (end) l.push([Gauge, `At this pace, about ${some(end, 'task')} by ${dayText(s.to)}.`, `${x.due} ${x.due === 1 ? 'is' : 'are'} due this month.`]);
  if (late.length) { const n = Math.max(...late.map((t) => daysFrom(t.dueDate, today()))), top = groups(late, brandOf)[0]; l.push([TriangleAlert, `${some(late.length, 'task')} ${late.length === 1 ? 'is' : 'are'} late now.`, late.length === 1 ? `It is ${some(n, 'day')} late, for ${top[0]}.` : `The oldest is ${some(n, 'day')} late.${top[1] > 1 ? ` ${top[1]} are for ${top[0]}.` : ''}`]); }
  const wait = open.filter((t) => t.status === 'review'); if (wait.length) { const n = Math.max(0, ...wait.map((t) => t.sentAt ? Math.floor((Date.now() - t.sentAt.toMillis()) / 864e5) : 0)); l.push([Eye, `${some(wait.length, 'task')} ${wait.length === 1 ? 'is' : 'are'} waiting for review.`, n ? `The longest has waited ${some(n, 'day')}.` : 'Sent in the last day.']); }
  // Three finished tasks is the least that says anything about a kind of work.
  const weak = enough(done.length) && lines(done, kindOf, s, s).filter((r) => r.key !== OTHER && r.x.done > 2 && rate(r.x)! < 80).sort((a, b) => rate(a.x)! - rate(b.x)!)[0]; if (weak) l.push([Clock, `${weak.key} work runs late most often.`, `${weak.x.late} of ${weak.x.done} ${weak.x.late === 1 ? 'was' : 'were'} late.`]);
  const days = groups(open.filter((t) => t.dueDate > today() && t.dueDate <= shift(today(), 13)), (t) => t.dueDate); if (days.length > 1 && days[0][1] > 2 && days[0][1] > days[1][1]) l.push([CalendarClock, `${local(days[0][0], { weekday: 'long', day: 'numeric', month: 'short' })} is the busiest day ahead.`, `${days[0][1]} tasks are due.`]);
  if (group && group.length > 1 && open.length > 3) {
    const [id, n] = groups(open, (t) => t.assigneeId)[0]; if (n > 2 && n > 1.5 * open.length / group.length) l.push([Users, `${nameOfId(id)} has the most open work.`, `${n} of ${open.length} open tasks.`]);
    const free = group.filter((g) => g.role !== 'management' && !open.some((t) => t.assigneeId === g.id)); if (free.length) l.push([Users, free.length === 1 ? `${free[0].name} has nothing open.` : `${free.length} people have nothing open.`, free.length === 1 ? 'They may be able to take something on.' : `${free.slice(0, 3).map((f) => f.name.split(' ')[0]).join(', ')}${free.length > 3 ? ` and ${free.length - 3} more` : ''}.`]);
  }
  return l.length ? <Panel title="Worth a look"><div className="look"><Says list={l} /></div></Panel> : null;
}

/** Running totals through the month. Point anywhere to read a day. */
function Pace({ tasks, on, last, was }: { tasks: Task[]; on: string; last: string; was: boolean }) {
  const l = pace(tasks, on), n = l.length, max = Math.max(4, ...l.map((d) => Math.max(d.done ?? 0, d.due, was ? d.was ?? 0 : 0))), top = Math.ceil(max / 4) * 4; const [at, setAt] = useState<number | null>(null);
  const path = (k: 'done' | 'due' | 'was') => l.flatMap((d, i) => d[k] === null ? [] : [`${(100 * i / (n - 1)).toFixed(2)},${(100 - 100 * d[k]! / top).toFixed(2)}`]).join(' ');
  const move_ = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (n - 1))))); };
  const now = l.findLast((d) => d.done !== null), d = at === null ? null : l[at], behind = now ? now.due - now.done! : 0;
  const keys: [string, string][] = [['l-done', 'Finished'], ['l-due', 'Due by then'], ...(was ? [['l-was', last] as [string, string]] : [])];
  return <Panel title="Pace through the month" side={<span className="legend lines" aria-hidden="true">{keys.map(([c, t]) => <span key={c}><i className={c} />{t}</span>)}</span>}>
    <p className="pace-say">{!now ? '' : behind > 0 ? <><b>{behind} behind the due dates.</b> <span className="soft">{now.done} finished, and {now.due} {now.due === 1 ? 'was' : 'were'} due by {dayText(now.day)}.</span></> : behind < 0 ? <><b>{-behind} ahead of the due dates.</b> <span className="soft">{now.done} finished, and {now.due} {now.due === 1 ? 'was' : 'were'} due by {dayText(now.day)}.</span></> : <><b>Level with the due dates.</b> <span className="soft">{now.done} finished by {dayText(now.day)}.</span></>}</p>
    <div className="pace" aria-hidden="true"><div className="pace-y">{[top, top / 2, 0].map((v) => <span key={v}>{v}</span>)}</div>
      <div className="pace-area" onPointerMove={move_} onPointerDown={move_} onPointerLeave={() => setAt(null)}><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path className="grid" d="M0 0H100M0 50H100M0 100H100" />{was && <polyline className="l-was" points={path('was')} />}<polyline className="l-due" points={path('due')} /><polyline className="l-done" points={path('done')} /></svg>
        {now && <i className="pace-dot" style={{ left: `${100 * l.indexOf(now) / (n - 1)}%`, top: `${100 - 100 * now.done! / top}%` }} />}
        {d && <><i className="pace-line" style={{ left: `${100 * at! / (n - 1)}%` }} /><span className={`pace-tip${at! > n / 2 ? ' left' : ''}`} style={{ left: `${100 * at! / (n - 1)}%` }}><b>{dayText(d.day)}</b>{d.done !== null && <span>{d.done} finished</span>}<span>{d.due} due by then</span>{was && d.was !== null && <span>{d.was} in {last}</span>}</span></>}</div>
      <div className="pace-x">{[0, 7, 14, 21, n - 1].map((i) => <span key={i} style={{ left: `${100 * i / (n - 1)}%` }}>{i + 1}</span>)}</div></div>
    <Numbers heads={['Up to', 'Finished', 'Due', ...(was ? [last] : [])]} rows={l.filter((_, i) => i % 7 === 6 || i === n - 1).map((r) => [dayText(r.day), r.done ?? '-', r.due, ...(was ? [r.was ?? '-'] : [])])} /></Panel>;
}
/** How close to the due date finished work was ready. */
function Timing({ done }: { done: Task[] }) {
  return <Bars title="Early or late" none={!done.length} rows={timing(done).map((r) => [r.name, r.n, r.late ? 'k-late' : 'k-done'])} />;
}
function Weekdays({ done }: { done: Task[] }) {
  const l = Array.from({ length: 7 }, (_, i): [string, number, string] => { const n = done.filter((t) => (new Date(`${finishedOn(t)}T12:00`).getDay() + 6) % 7 === i).length; return [local(shift('2026-12-21', i), { weekday: 'long' }), n, 'k-dark']; });
  return <Bars title="Finished by weekday" none={!enough(done.length)} say={done.length ? `Not enough data yet. This shows after ${ENOUGH.tasks} finished tasks.` : undefined} rows={l.filter((r, i) => i < 5 || r[1])} />;
}
function Bars({ title, rows, none, say = 'Nothing finished yet.', foot }: { title: string; rows: [string, number, string][]; none?: boolean; say?: string; foot?: ReactNode }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return <Panel title={title}>{none ? <Empty>{say}</Empty> : <ul className="split tight">{rows.map(([k, n, c]) => <li key={k}><span className="lead"><span className="split-name"><span>{k}</span><b>{n}</b></span><span className={`bar ${c}`} aria-hidden="true"><i style={fill(n / max)} /></span></span></li>)}</ul>}{foot}</Panel>;
}
/** Open work due on each of the coming days. */
function Ahead({ open }: { open: Task[] }) {
  const phone = usePhone(), days = Array.from({ length: phone ? 7 : 14 }, (_, i) => { const d = shift(today(), i), l = open.filter((t) => t.dueDate === d); return { d, n: l.length, high: l.filter((t) => t.priority === 'urgent' || t.priority === 'high').length }; }), max = Math.max(1, ...days.map((x) => x.n)), later = open.filter((t) => t.dueDate > days.at(-1)!.d).length;
  return <Panel title={phone ? 'Coming up, next seven days' : 'Coming up, next two weeks'} side={<span className="legend keys" aria-hidden="true"><i className="k-high" />High or urgent<i className="k-dark" />Other</span>}>
    <ul className="columns ahead">{days.map((x, i) => <li key={x.d}><span className="sr">{local(x.d, { weekday: 'long', day: 'numeric', month: 'long' })}: {some(x.n, 'task')} due{x.high ? `, ${x.high} high or urgent` : ''}</span><span className="col-area" aria-hidden="true"><b>{x.n || ''}</b><span className="col-stack" style={{ '--h': x.n / max } as CSSProperties}>{x.high > 0 && <i className="k-high" style={{ flexGrow: x.high }} />}{x.n > x.high && <i className="k-dark" style={{ flexGrow: x.n - x.high }} />}</span></span><span className="col-name" aria-hidden="true">{i ? local(x.d, { weekday: 'short' }) : 'Today'}<br />{+x.d.slice(8)}</span></li>)}</ul>
    {later > 0 && <p className="soft pad">{some(later, 'more task')} due after that.</p>}</Panel>;
}
function Stages({ open, late }: { open: Task[]; late: Task[] }) {
  return <Bars title="Open work by stage" rows={OPEN.map((s) => [statusText[s], open.filter((t) => t.status === s).length, `s-${s}`])} foot={<p className="pad">{late.length ? <span className="late-text">{some(late.length, 'task')} late</span> : <span className="soft">None are late.</span>}</p>} />;
}
/** The same numbers for each person, brand, type of work or platform. */
function Breakdown({ tasks, s, prev, group, canOpen, than, was }: { tasks: Task[]; s: Span; prev: Span; group?: Person[]; canOpen: Set<string>; than: string; was: boolean }) {
  const { find } = useSession(); const [sp] = useSearchParams(); const TABS = [...(group ? ['People'] : []), 'Brands', 'Type of work', 'Platforms']; const [picked, setTab] = useState(''), tab = TABS.includes(picked) ? picked : TABS[0]; const [all, setAll] = useState(false);
  const key = { People: (t: Task) => t.assigneeId, Brands: (t: Task) => t.projectId ?? '-', 'Type of work': kindOf, Platforms: (t: Task) => t.platform || 'No platform' }[tab]!;
  const rows = lines(tasks, key, s, prev); if (tab === 'People') for (const g of group!) if (g.role !== 'management' && !rows.some((r) => r.key === g.id)) rows.push({ key: g.id, x: count([], s), was: 0, open: 0, late: 0 });
  const max = Math.max(1, ...rows.map((r) => r.x.done)), shown = all ? rows : rows.slice(0, 8), on = new URLSearchParams([...sp].filter(([k]) => k === 'by' || k === 'on')).toString();
  const face = (r: Line): [ReactNode, string, string] => { if (tab === 'People') { const g = find(r.key), n = g?.name ?? tasks.find((t) => t.assigneeId === r.key)?.assigneeName ?? 'Someone'; return [<Avatar id={r.key} name={n} dept={g?.departmentId} size="s" />, n, g ? `/people/${r.key}${on && `?${on}`}` : '']; } if (tab === 'Brands') { const n = r.key === '-' ? AGENCY : brandOf(tasks.find((t) => t.projectId === r.key)!); return [<BrandMark id={r.key} name={n} size="s" />, n, canOpen.has(r.key) ? `/projects/${r.key}` : '']; } return [tab === 'Platforms' && r.key !== 'No platform' ? <PlatformMark name={r.key} /> : null, r.key, '']; };
  return <section className="panel split-table" aria-label="Where the work went"><header><h2>Where the work went</h2><Slide className="tabs views" role="group" aria-label="Break down by">{TABS.map((t) => <button key={t} type="button" aria-pressed={t === tab} onClick={() => { setTab(t); setAll(false); }}>{t}</button>)}</Slide></header>
    {rows.length ? <table><thead><tr><th scope="col">{{ People: 'Person', Brands: 'Brand', Platforms: 'Platform' }[tab] ?? tab}</th><th scope="col">Finished</th>{was && <th scope="col" className="opt">Change</th>}<th scope="col">On time</th><th scope="col">Open now</th><th scope="col">Late now</th></tr></thead>
      <tbody>{shown.map((r) => { const [mark, name, to] = face(r), n = r.x.done - r.was, pc = rate(r.x), I = n > 0 ? TrendingUp : n < 0 ? TrendingDown : Minus; return <tr key={r.key}><th scope="row"><span className="cell-name">{mark}{to ? <Link to={to}>{name}</Link> : <span>{name}</span>}</span></th>
        <td className="cell-bar"><b>{r.x.done}</b><span className="bar k-dark" aria-hidden="true"><i style={fill(r.x.done / max)} /></span></td>{was && <td className="opt"><span className="diff"><I size={16} aria-hidden="true" />{n ? `${Math.abs(n)} ${n > 0 ? 'more' : 'fewer'}` : 'Same'}</span></td>}
        <td>{pc === null ? <span className="soft">-</span> : <span className={pc < 70 ? 'late-text' : ''}>{pc}%</span>}</td><td>{r.open}</td><td>{r.late ? <span className="late-text">{r.late}</span> : <span className="soft">0</span>}</td></tr>; })}</tbody></table> : <Empty>Nothing to show yet.</Empty>}
    {was && rows.length > 0 && <p className="soft pad note-line">Change compares with {than.replace(/^by /, '')}.</p>}
    {rows.length > 8 && <p className="pad"><Btn small look="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</Btn></p>}</section>;
}
