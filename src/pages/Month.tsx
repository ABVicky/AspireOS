import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { addMonths, health, monthName, monthOf, ownerNames, sumMade, thisMonth, type Made } from '../lib';
import type { Project } from '../types';
import { BrandMark, Btn, OutputMark, part, StageTag, TwoBar } from '../ui';
import { isOwn, OUTPUTS, type Output } from '../work';

const inWords = (x: { size: number; planned: number; done: number; left: number }) => `${x.done} done, ${x.planned - x.done} planned, ${x.left} still to plan`;
/** Steps through months. The arrows keep their place, so they can be pressed again and again. */
function MonthHead({ m, set, say, children }: { m: string; set: (m: string) => void; say: string; children?: ReactNode }) {
  return <header><div className="month-name"><button type="button" className="icon-btn" aria-label="Previous month" onClick={() => set(addMonths(m, -1))}><ChevronLeft size={20} /></button><h2 aria-live="polite">{monthName(m)}</h2><button type="button" className="icon-btn" aria-label="Next month" onClick={() => set(addMonths(m, 1))}><ChevronRight size={20} /></button></div>
    <p className="month-say">{say}</p><span className="legend" aria-hidden="true"><i className="k-done" />Done<i className="k-plan" />Planned<i />Still to plan</span>{children}</header>;
}
const Count = ({ x }: { x: ReturnType<typeof sumMade> }) => x.size ? <><span aria-hidden="true"><b key={x.done} className="roll">{x.done}</b> of {x.size}</span><span className="sr">{inWords(x)}</span><TwoBar {...x} /></> : <span className="none" aria-label="None">-</span>;

/** Deliverables that only one brand has share a column, so the table stays readable. */
const OTHER: Output = { id: 'other', label: 'Other', one: '', kinds: [], make: ['', '', ''] };
const folded = (l: Made[]): Made[] => { const own = sumMade(l.filter((x) => isOwn(x.o.id))); return [...l.filter((x) => !isOwn(x.o.id)), { o: OTHER, want: own.size, planned: own.planned, done: own.done }]; };

/** Every brand against what it should get this month: the agency's production at a glance. */
export function MonthBoard({ list, title }: { list: Project[]; title: string }) {
  const [m, set] = useState(thisMonth());
  const rows = list.map((p) => ({ p, made: folded(monthOf(p, m).map((x) => p.stage === 'active' ? x : { ...x, want: 0 })) })).filter(({ p, made }) => p.stage === 'active' || made.some((x) => x.planned)).sort((a, b) => rank(a.p) - rank(b.p) || sumMade(b.made).left - sumMade(a.made).left || a.p.name.localeCompare(b.p.name));
  const cols = [...OUTPUTS, OTHER].map((o, i) => ({ o, x: sumMade(rows.map((r) => r.made[i])) })).filter((c) => c.x.size); const all = sumMade(cols.flatMap((c) => rows.map((r) => r.made.find((y) => y.o.id === c.o.id)!)));
  return <section className="panel month" aria-label={title}><MonthHead m={m} set={set} say={all.size ? `${all.done} of ${all.size} done for ${rows.length} ${rows.length === 1 ? 'brand' : 'brands'}` : 'Nothing is planned'} />
    {rows.length > 0 && cols.length > 0 ? <table><thead><tr><th scope="col" className="b">{title}</th>{cols.map(({ o, x }) => <th key={o.id} scope="col"><span className="out"><OutputMark id={o.id} />{o.label}</span><span className="cell"><Count x={x} /></span></th>)}</tr></thead>
      <tbody>{rows.map(({ p, made }) => <tr key={p.id}><th scope="row" className="b"><Link to={`/projects/${p.id}`}><BrandMark id={p.id} name={p.name} v={part(p)} /><span className="lead"><b>{p.name}</b><span className="soft">{ownerNames(p)}</span>{health(p) !== 'ok' && <StageTag p={p} />}</span><span className="cell brand-total" aria-hidden="true"><Count x={sumMade(made)} /></span></Link></th>{cols.map(({ o }) => { const x = sumMade([made.find((y) => y.o.id === o.id)!]); return <td key={o.id} className={x.size ? '' : 'nil'}><span className="out" aria-hidden="true"><OutputMark id={o.id} />{o.label}</span><span className="cell"><Count x={x} /></span></td>; })}</tr>)}</tbody></table>
      : <p className="free">{rows.length ? 'No monthly deliverables are set for these brands yet.' : 'No brands in this month.'}</p>}</section>;
}
const rank = (p: Project) => ['risk', 'ok', 'idle'].indexOf(health(p));

/** One brand's month, on the brand's own page. */
export function MonthPanel({ p, onPlan, onChange }: { p: Project; onPlan?: (m: string) => void; onChange?: () => void }) {
  const [m, set] = useState(thisMonth()); const made = monthOf(p, m).filter((x) => x.want || x.planned), all = sumMade(made);
  return <section className="panel month one" aria-label="Monthly plan"><MonthHead m={m} set={set} say={all.size ? `${all.done} of ${all.size} done` : ''}><div className="btns">{onChange && <Btn small onClick={onChange}>Change deliverables</Btn>}{onPlan && m >= thisMonth() && <Btn small look={all.left ? 'main' : 'plain'} onClick={() => onPlan(all.left ? m : '')}><CalendarRange size={16} aria-hidden="true" />{all.left ? `Plan ${all.left} more` : 'Plan more work'}</Btn>}</div></MonthHead>
    {made.length ? <Outputs made={made} /> : <p className="free">No monthly deliverables are set for this brand.</p>}</section>;
}
export const Outputs = ({ made }: { made: Made[] }) => <ul className="outputs">{made.map((x) => <li key={x.o.id}><span className="out"><OutputMark id={x.o.id} />{x.o.label}</span><span className="cell"><Count x={sumMade([x])} /></span></li>)}</ul>;
