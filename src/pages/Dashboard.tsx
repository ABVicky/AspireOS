import { CalendarCheck, ChevronLeft, ChevronRight, CircleCheckBig, Clock, Star, TrendingUp, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AGENCY, brandOf, dayText, monthName, today } from '../lib';
import { Slide } from '../motion';
import { before, count, finishedIn, finishedOn, groups, monthsTo, move, onTime, pieces, shift, spanOf, type By, type Count, type Span } from '../review';
import { useSession } from '../state';
import type { Person, Task } from '../types';
import { BrandMark, Btn, Empty, fill, Panel } from '../ui';
import { workOf } from '../work';
import { TaskRow } from './Tasks';

const OTHER = 'Other work';
const VIEWS: [By, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month']];
const local = (s: string, o: Intl.DateTimeFormatOptions) => new Date(`${s}T12:00`).toLocaleDateString('en-IN', o);
const some = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const range = (s: Span) => s.from === s.to ? dayText(s.from) : s.from.slice(0, 7) === s.to.slice(0, 7) ? `${+s.from.slice(8)} to ${dayText(s.to)}` : `${dayText(s.from)} to ${dayText(s.to)}`;
const inWords = (x: Count) => x.done ? `${x.done} finished, ${x.onTime} on time, ${x.late} late` : 'Nothing finished';
function nameOf(by: By, s: Span) {
  if (by === 'month') return monthName(s.from.slice(0, 7));
  const now = spanOf(by, today()).from, last = move(by, today(), -1);
  if (by === 'week') return s.from === now ? 'This week' : s.from === last ? 'Last week' : range(s);
  return s.from === now ? 'Today' : s.from === last ? 'Yesterday' : local(s.from, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** One person's own numbers: what they finished, whether it was on time, and where the work went. */
export function Dashboard({ p, tasks, canOpen }: { p: Person; tasks: Task[]; canOpen: Set<string> }) {
  const { me } = useSession(); const [sp, setSp] = useSearchParams();
  const by = VIEWS.find(([k]) => k === sp.get('by'))?.[0] ?? 'month', asked = sp.get('on') ?? '', on = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(asked) && asked < today() ? asked : today();
  const go = (b: By, d: string) => { const n = new URLSearchParams(sp); n.set('by', b); if (d >= today()) n.delete('on'); else n.set('on', d); setSp(n, { replace: true }); };
  const mine = p.id === me.id, first = p.name.split(' ')[0]; const s = spanOf(by, on), running = today() >= s.from && today() <= s.to, name = nameOf(by, s);
  const x = count(tasks, s), done = finishedIn(tasks, s), brands = groups(done, brandOf), kinds = groups(done, (t) => workOf(t.kind)?.label ?? OTHER);
  // Only compare when there was already some work to compare with. A day that is still going has no fair match.
  const was = tasks.some((t) => finishedOn(t) && finishedOn(t) < s.from) && !(by === 'day' && running) ? count(tasks, before(by, on)) : null;
  const than = by === 'day' ? 'the day before' : running ? `by this point last ${by}` : by === 'week' ? 'the week before' : monthName(move('month', on, -1).slice(0, 7));
  const change = !was ? '' : was.done === x.done ? `Same as ${than}` : `${Math.abs(x.done - was.done)} ${x.done > was.done ? 'more' : 'fewer'} than ${than}`;
  const left = x.due - x.dueDone, parts = pieces(by, on);
  const bars = parts.map((c): Bar => ({ span: c, x: count(tasks, c), top: by === 'month' ? `${+c.from.slice(8)}${c.to === c.from ? '' : `-${+c.to.slice(8)}`}` : local(c.from, { weekday: 'short' }), full: by === 'month' ? range(c) : local(c.from, { weekday: 'long', day: 'numeric', month: 'long' }), on: by === 'day' && c.from === on }));
  return <><div className="dash-bar"><Slide className="tabs views" role="group" aria-label="Show numbers by">{VIEWS.map(([k, t]) => <button key={k} type="button" aria-pressed={by === k} onClick={() => go(k, on)}>{t}</button>)}</Slide>
      <div className="month-name"><button type="button" className="icon-btn" aria-label={`Previous ${by}`} onClick={() => go(by, move(by, on, -1))}><ChevronLeft size={20} /></button><h2 aria-live="polite">{name}</h2><button type="button" className="icon-btn" aria-label={`Next ${by}`} disabled={s.to >= today()} onClick={() => go(by, move(by, on, 1))}><ChevronRight size={20} /></button></div>
      {!running && <Btn small onClick={() => go(by, today())}>{by === 'day' ? 'Today' : `This ${by}`}</Btn>}</div>
    <ul className="tiles">
      <Tile label="Tasks finished" value={x.done} note={change || (running ? 'So far' : '')} />
      <Tile label="Finished on time" value={x.done ? `${Math.round(100 * x.onTime / x.done)}%` : '-'} note={x.done ? `${x.onTime} of ${x.done}, by the due date` : running ? 'Nothing finished yet' : 'Nothing was finished'} />
      <Tile label={by === 'day' ? 'Due this day' : `Due this ${by}`} value={x.due ? <>{x.dueDone}<small> of {x.due}</small></> : 0} note={!x.due ? 'Nothing was due' : left ? `${left} still to finish` : 'All finished'} />
      <Tile label="Brands worked on" value={brands.filter(([b]) => done.some((t) => t.projectId && brandOf(t) === b)).length} note={done.some((t) => !t.projectId) ? done.some((t) => t.projectId) ? 'Plus agency work' : 'Only agency work' : brands.length ? brands.slice(0, 2).map(([b]) => b).join(', ') + (brands.length > 2 ? ` and ${brands.length - 2} more` : '') : running ? 'None yet' : 'None'} />
    </ul>
    {by === 'month' && <Review {...{ tasks, on, x, done, change, kinds, brands, bars, left, running }} who={mine ? 'You' : first} pick={(d) => go('month', d)} />}
    <div className={by === 'day' ? '' : 'cols dash'}><Panel title={by === 'month' ? 'Week by week' : by === 'week' ? 'Day by day' : `The week of ${range(spanOf('week', on))}`} side={<Key />}><Columns key={`${by}${parts[0].from}`} bars={bars} head={by === 'month' ? 'Week' : 'Day'} pick={(d) => go(by === 'month' ? 'week' : 'day', d)} /></Panel>
      {by !== 'day' && <div><Split title="Type of work" rows={kinds} none={running} /><Split title="Brands" rows={brands} mark none={running} /></div>}</div>
    {by === 'day' && <><Panel title={running ? 'Finished today' : 'Finished this day'} side={<span className="soft">{done.length}</span>}>{done.length ? <ul className="tasks">{done.map((t) => <TaskRow key={(t.projectId ?? '') + t.id} t={t} canStatus={false} linked={canOpen.has(t.projectId ?? '')} />)}</ul> : <Empty>{running ? 'Nothing finished yet today.' : 'Nothing was finished on this day.'}</Empty>}</Panel>
      {left > 0 && <Panel title={running ? 'Still to finish today' : 'Was due, still open'} side={<span className="soft">{left}</span>}><ul className="tasks">{tasks.filter((t) => t.dueDate === on && t.status !== 'done').map((t) => <TaskRow key={(t.projectId ?? '') + t.id} t={t} canStatus={mine} linked={canOpen.has(t.projectId ?? '')} />)}</ul></Panel>}</>}
  </>;
}
const Tile = ({ label, value, note }: { label: string; value: ReactNode; note: string }) => <li className="panel tile"><span className="tile-name">{label}</span><strong>{value}</strong><span className="soft">{note}</span></li>;
const Key = () => <span className="legend keys" aria-hidden="true"><i className="k-done" />On time<i className="k-late" />Late</span>;

interface Bar { span: Span; x: Count; top: string; full: string; on?: boolean }
/** Columns that open the period they stand for. The same numbers are in the table below them. */
function Columns({ bars, pick, head }: { bars: Bar[]; pick: (day: string) => void; head: string }) {
  const max = Math.max(1, ...bars.map((b) => b.x.done));
  return <><ul className="columns">{bars.map((b) => <li key={b.span.from}><button type="button" className={b.on ? 'on' : ''} aria-current={b.on ? 'date' : undefined} disabled={b.span.from > today()} aria-label={`${b.full}: ${inWords(b.x)}`} onClick={() => pick(b.span.from)}>
      <span className="col-tip" aria-hidden="true"><b>{b.full}</b>{inWords(b.x)}</span>
      <span className="col-area" aria-hidden="true"><b>{b.x.done || ''}</b><span className="col-stack" style={{ '--h': b.x.done / max } as CSSProperties}>{b.x.late > 0 && <i className="k-late" style={{ flexGrow: b.x.late }} />}{b.x.onTime > 0 && <i className="k-done" style={{ flexGrow: b.x.onTime }} />}</span></span><span className="col-name" aria-hidden="true">{b.top}</span></button></li>)}</ul>
    <details className="numbers"><summary>See the numbers</summary><table><thead><tr>{[head, 'Finished', 'On time', 'Late', 'Due'].map((t) => <th key={t} scope="col">{t}</th>)}</tr></thead><tbody>{bars.map((b) => <tr key={b.span.from}><th scope="row">{b.full}</th><td>{b.x.done}</td><td>{b.x.onTime}</td><td>{b.x.late}</td><td>{b.x.due}</td></tr>)}</tbody></table></details></>;
}
function Split({ title, rows, mark, none }: { title: string; rows: [string, number][]; mark?: boolean; none: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r[1])), top = rows.length > 6 ? rows.slice(0, 5) : rows, rest = rows.slice(top.length);
  const line = (k: string, n: number, m?: boolean) => <li key={k}>{m && <BrandMark name={k} size="s" />}<span className="lead"><span className="split-name"><span>{k}</span><b>{n}</b></span><span className="bar" aria-hidden="true"><i style={fill(n / max)} /></span></span></li>;
  return <Panel title={title}>{rows.length ? <ul className="split">{top.map(([k, n]) => line(k, n, mark))}{rest.length > 0 && line(`${rest.length} others`, rest.reduce((n, r) => n + r[1], 0))}</ul> : <Empty>{none ? 'Nothing finished yet.' : 'Nothing was finished.'}</Empty>}</Panel>;
}
/** The month in a few plain sentences, beside the months before it. */
function Review({ tasks, on, x, done, change, kinds, brands, bars, left, running, who, pick }: { tasks: Task[]; on: string; x: Count; done: Task[]; change: string; kinds: [string, number][]; brands: [string, number][]; bars: Bar[]; left: number; running: boolean; who: string; pick: (day: string) => void }) {
  const month = monthName(on.slice(0, 7)), best = [...bars].sort((a, b) => b.x.done - a.x.done)[0], late = done.filter((t) => !onTime(t)), you = who === 'You', top = kinds.find(([k]) => k !== OTHER)?.[0], forWhom = brands[0]?.[0] === AGENCY ? 'the agency itself' : brands[0]?.[0];
  const days = late.length ? Math.round(late.reduce((n, t) => n + Math.max(1, daysLate(t)), 0) / late.length) : 0;
  const say: [LucideIcon, string, string][] = !x.done ? [[TrendingUp, `Nothing finished in ${month}${running ? ' yet' : ''}.`, left ? `${some(left, 'task')} due in ${month} ${left === 1 ? 'is' : 'are'} still open.` : '']] : [
    [TrendingUp, `${who} finished ${some(x.done, 'task')}.`, change && `${change}.`],
    [CircleCheckBig, late.length ? `${x.onTime} of ${x.done} were on time.` : x.done === 1 ? 'It was on time.' : 'Everything was on time.', late.length ? `Late work was finished about ${some(days, 'day')} after its due date.` : ''],
    [Star, top ? `Top type of work: ${top}.` : 'No type was set on this work.', brands.length === 1 ? `All of it was for ${forWhom}.` : brands[0][1] * 2 > x.done ? `Most of it was for ${forWhom}.` : `Shared across ${brands.length} brands.`],
    // Two weeks can tie, and then neither was the best.
    ...(bars.filter((b) => b.x.done === best.x.done).length === 1 ? [[CalendarCheck, `The best week was ${range(best.span)}.`, `${some(best.x.done, 'task')} finished.`] as [LucideIcon, string, string]] : []),
    ...(left ? [[Clock, `${some(left, 'task')} due in ${month} ${left === 1 ? 'is' : 'are'} still open.`, running ? `The month ends on ${dayText(spanOf('month', on).to)}.` : `${you ? 'Finish' : 'They should be finished'} or ${you ? 'move them' : 'moved'} to a new date.`] as [LucideIcon, string, string]] : [])];
  const months = monthsTo(on).map((c): Bar => ({ span: c, x: count(tasks, c), top: local(c.from, { month: 'short' }), full: monthName(c.from.slice(0, 7)), on: c.from.slice(0, 7) === on.slice(0, 7) }));
  return <section className="panel review" aria-label="Monthly review"><div><header><h2>Monthly review</h2></header><ul className="says">{say.map(([I, a, b]) => <li key={a}><I size={20} aria-hidden="true" /><p><b>{a}</b>{b && <span className="soft"> {b}</span>}</p></li>)}</ul></div>
    <div><header><h2>Last six months</h2><Key /></header><Columns bars={months} head="Month" pick={pick} /></div></section>;
}
const daysLate = (t: Task) => { let n = 0; const d = finishedOn(t); while (n < 400 && shift(t.dueDate, n) < d) n++; return n; };
