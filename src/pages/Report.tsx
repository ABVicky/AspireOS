import { ArrowDownRight, ArrowUpRight, Check, Pencil, Printer } from 'lucide-react';
import { collection, query } from 'firebase/firestore';
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { saveReport } from '../data';
import { db } from '../firebase';
import { addMonths, COMPANY, isPost, monthName, monthOf, statusText, thisMonth, today } from '../lib';
import { useAct, useLive, useSession } from '../state';
import type { Project, Report, ReportFields, Task } from '../types';
import { BrandMark, Btn, Dialog, Field, FormEnd, OutputMark, outHue, PlatformMark, Problem, Skeleton, Stepper } from '../ui';
import { isOwn, OUTPUTS, outputsIn, RESULTS, resultKey, workOf } from '../work';
import { TaskLink } from './Tasks';

const num = (n: number) => n.toLocaleString('en-IN');
const full = (m: string) => new Date(`${m}-01T12:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
type Part = 'summary' | 'results' | 'next';
/** Where this brand's results come from. Anything already typed in stays, even if the platform was removed. */
const sourcesOf = (p: Project, had: Record<string, number>) => Object.entries(RESULTS).filter(([from, l]) => p.platforms.includes(from) || (from === 'Ads' && (p.services.includes('Performance marketing') || (p.monthly?.campaigns ?? 0) > 0)) || l.some((w) => resultKey(from, w) in had));

/** One month of a brand, ready to print or save as a PDF for the client. The work comes from the tasks. */
export function ReportTab({ p, tasks, loading, canWrite }: { p: Project; tasks: Task[]; loading: boolean; canWrite: boolean }) {
  // Reports are usually written in the first days of the next month.
  const [m, setM] = useState(() => today().slice(8) < '08' ? addMonths(thisMonth(), -1) : thisMonth()); const [edit, setEdit] = useState<Part | null>(null); const { find } = useSession();
  const r = useLive<Report>(`reports:${p.id}`, () => query(collection(db, 'projects', p.id, 'reports'))); if (r.error) return <Problem>{r.error}</Problem>; if (r.loading || loading) return <Skeleton n={2} />;
  const it = r.data.find((x) => x.id === m), old = r.data.find((x) => x.id === addMonths(m, -1)), res = it?.results ?? {};
  // Only work with a type is shown. The report task itself and untyped tasks are for the team, not the client.
  const due = tasks.filter((t) => t.dueDate.startsWith(m) && t.kind && t.kind !== 'report'), done = due.filter((t) => t.status === 'done').sort((a, b) => (a.postedOn || a.dueDate).localeCompare(b.postedOn || b.dueDate)), open = due.filter((t) => t.status !== 'done');
  const made = monthOf(p, m).filter((x) => x.done), groups = [...outputsIn(done.map((t) => t.kind)).map((o) => [o.label, o.id, done.filter((t) => o.kinds.includes(t.kind))] as const), ['Other work', '', done.filter((t) => !isOwn(t.kind) && !OUTPUTS.some((o) => o.kinds.includes(t.kind)))] as const].filter(([, , l]) => l.length);
  const asked = sourcesOf(p, res), sources = asked.map(([from, l]) => [from, l.filter((w) => resultKey(from, w) in res)] as const).filter(([, l]) => l.length); const notOut = done.filter((t) => isPost(t.kind) && !t.postedOn), noLink = done.filter((t) => t.postedOn && !t.liveLink), posted = done.filter((t) => t.postedOn).length;
  // Up to six months of one number, oldest first, for the small columns.
  const past = (k: string) => Array.from({ length: 6 }, (_, n) => addMonths(m, n - 5)).flatMap((x) => { const v = r.data.find((y) => y.id === x)?.results[k]; return v === undefined ? [] : [[x, v] as const]; });
  const before = full(addMonths(m, -1)).split(' ')[0];
  const ready: [string, boolean, ReactNode][] = [
    ['Month in short', !!it?.summary, <Btn small onClick={() => setEdit('summary')}>Write</Btn>],
    ...(asked.length ? [['Results from each platform', sources.length > 0, <Btn small onClick={() => setEdit('results')}>Add</Btn>] as [string, boolean, ReactNode]] : []),
    ['Plan for next month', !!it?.next, <Btn small onClick={() => setEdit('next')}>Write</Btn>],
    // A month with no work has nothing to check.
    ...(!due.length ? [] : [[open.length ? `${open.length} ${open.length === 1 ? 'piece' : 'pieces'} of work not finished, so left out` : 'All work due is finished', !open.length, <Some list={open} note={(t) => statusText[t.status]} />],
    [notOut.length ? `${notOut.length} finished ${notOut.length === 1 ? 'piece' : 'pieces'} not marked as posted` : 'Finished posts are marked as posted', !notOut.length, <Some list={notOut} />],
    [noLink.length ? `${noLink.length} posted ${noLink.length === 1 ? 'piece has' : 'pieces have'} no live link` : 'Posted work has live links', !noLink.length, <Some list={noLink} />]] as [string, boolean, ReactNode][])];
  const ok = ready.filter(([, y]) => y).length;
  // The page title becomes the suggested file name.
  const print = () => { const was = document.title; document.title = `${p.name} report ${full(m)}`; addEventListener('afterprint', () => { document.title = was; }, { once: true }); window.print(); };
  return <section aria-label="Monthly report"><header className="tab-head no-print"><Stepper what="month" name={full(m)} back={() => setM(addMonths(m, -1))} next={() => setM(addMonths(m, 1))} last={m >= thisMonth()} />
      <div className="btns">{canWrite && <Btn onClick={() => setEdit('summary')}><Pencil size={16} aria-hidden="true" />{it ? 'Edit report' : 'Write the report'}</Btn>}<Btn look="main" onClick={print}><Printer size={17} aria-hidden="true" /><span>Print<span className="more-words"> or save as PDF</span></span></Btn></div></header>
    <div className={canWrite ? 'report-cols' : undefined}>{canWrite && <aside className="panel ready-list no-print" aria-label="Ready to send"><header><h2>{ok === ready.length ? 'Ready to send' : 'Before you send it'}</h2><span className="soft">{ok} of {ready.length}</span></header><span className="bar" aria-hidden="true"><i style={{ '--v': ok / ready.length * 100 } as CSSProperties} /></span>
      <ul>{ready.map(([t, y, more]) => <li key={t} className={y ? 'ok' : ''}><span className="tick" aria-hidden="true">{y && <Check size={14} strokeWidth={3} />}</span><div><span>{t}<span className="sr">{y ? ', done' : ', to do'}</span></span>{!y && more}</div></li>)}</ul><p className="soft">The client does not see this list.</p></aside>}
    <article className="paper"><header><img src="/aspire.png" width={1002} height={337} alt={COMPANY} /><div><p>Monthly report</p><h2>{p.name}</h2><p>{full(m)}</p></div></header>
      {it?.summary && <section><h3>The month in short</h3><p className="words lead-words">{it.summary}</p></section>}
      {done.length > 0 && <section><h3>What we made</h3><ul className="made"><li className="all"><b>{done.length}</b><span>{done.length === 1 ? 'piece' : 'pieces'} finished{posted > 0 && `, ${posted} posted`}</span></li>{made.map((x) => <li key={x.o.id} data-c={outHue(x.o.id)}><b>{x.done}</b><span><OutputMark id={x.o.id} />{x.done === 1 && x.o.one ? x.o.one : x.o.label}</span></li>)}</ul></section>}
      {sources.length > 0 && <section><h3>Results</h3><div className="results">{sources.map(([from, l]) => <div key={from} className="result"><h4><PlatformMark name={from} />{from}</h4><dl>{l.map((w) => { const k = resultKey(from, w), was = old?.results[k], d = was === undefined ? 0 : res[k] - was, h = past(k), top = Math.max(1, ...h.map(([, v]) => v)); return <div key={w}><dt>{w}</dt><dd><b>{num(res[k])}</b>{was !== undefined && <span className={d > 0 ? 'rise' : 'soft'}>{d > 0 ? <ArrowUpRight size={15} aria-hidden="true" /> : d < 0 && <ArrowDownRight size={15} aria-hidden="true" />}{d ? `${num(Math.abs(d))} ${d > 0 ? 'more' : 'fewer'} than ${before}` : `Same as ${before}`}</span>}</dd>{h.length > 1 && <dd className="trend-at"><span className="trend" role="img" aria-label={h.map(([x, v]) => `${monthName(x)} ${num(v)}`).join(', ')}>{h.map(([x, v]) => <i key={x} className={x === m ? 'now' : ''} title={`${monthName(x)}: ${num(v)}`} style={{ height: `${Math.max(6, v / top * 100)}%` }} />)}</span></dd>}</div>; })}</dl></div>)}</div></section>}
      {groups.length ? <section><h3>The work</h3><table><thead className="sr"><tr><th>Date</th><th>Work</th><th>Platform</th><th>Link</th></tr></thead>{groups.map(([label, id, l]) => <tbody key={label} data-c={id ? outHue(id) : undefined}><tr className="kind"><th colSpan={4} scope="rowgroup">{id && <OutputMark id={id} />}{label} <span className="soft">{l.length}</span></th></tr>{l.map((t) => <tr key={t.id}><td>{day(t.postedOn || t.dueDate)}</td><td>{t.title}</td><td>{t.platform || workOf(t.kind)?.label}</td><td>{t.liveLink && <a href={t.liveLink} target="_blank" rel="noopener noreferrer">See it live<span className="sr">: {t.title}</span></a>}</td></tr>)}</tbody>)}</table></section> : <section><p className="soft">No finished work in {full(m)} yet.</p></section>}
      {it?.next && <section><h3>What is next</h3><p className="words">{it.next}</p></section>}
      <footer><BrandMark id={p.id} name={p.name} size="s" /><span>Prepared by {find(it?.updatedBy ?? p.ownerIds[0])?.name ?? it?.updatedByName ?? COMPANY}, {COMPANY}</span></footer></article></div>
    {edit && <ReportDialog p={p} m={m} it={it} old={old} part={edit} onClose={() => setEdit(null)} />}</section>;
}
/** The first three pieces of work, each opening its task. */
const Some = ({ list, note }: { list: Task[]; note?: (t: Task) => string }) => <ul className="some">{list.slice(0, 3).map((t) => <li key={t.id}><TaskLink t={t} look="">{t.title}</TaskLink>{note && <span className="soft"> {note(t)}</span>}</li>)}{list.length > 3 && <li className="soft">And {list.length - 3} more</li>}</ul>;
/** `part` is where the cursor starts. `old` is last month's report, shown beside each number to compare with. */
function ReportDialog({ p, m, it, old, part, onClose }: { p: Project; m: string; it?: Report; old?: Report; part: Part; onClose: () => void }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [summary, setSummary] = useState(it?.summary ?? ''); const [next, setNext] = useState(it?.next ?? ''); const [tried, setTried] = useState(false);
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(it?.results ?? {}).map(([k, n]) => [k, String(n)]))); const clean = (s = '') => s.replace(/[,\s]/g, ''), wrong = (s = '') => !!clean(s) && (!/^\d{1,10}$/.test(clean(s)) || Number(clean(s)) > 2e9);
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (Object.values(v).some(wrong)) return; const f: ReportFields = { summary: summary.trim(), next: next.trim(), results: Object.fromEntries(Object.entries(v).filter(([, s]) => clean(s)).map(([k, s]) => [k, Number(clean(s))])) }; if ((await act(() => saveReport(db, me, p, m, f), 'Report saved')).ok) onClose(); };
  return <Dialog title={`${p.name}, ${full(m)}`} wide onClose={onClose}><form onSubmit={save} noValidate><div className="body">
    <Field label="The month in short" optional hint="What went well, and what the client should know.">{(a) => <textarea {...a} data-autofocus={part === 'summary' || undefined} rows={4} maxLength={4000} value={summary} onChange={(e) => setSummary(e.target.value)} />}</Field>
    <fieldset className="field"><legend>Results</legend><p className="hint">Copy these from each platform. Leave out what you do not want to show.</p>{sourcesOf(p, it?.results ?? {}).map(([from, l], n) => <div key={from} className="result-in"><span className="work-tag"><PlatformMark name={from} />{from}</span><div>{l.map((w, i) => { const k = resultKey(from, w), was = old?.results[k]; return <Field key={k} label={w} hint={was === undefined ? undefined : `${monthName(addMonths(m, -1))}: ${num(was)}`} error={tried && wrong(v[k]) ? 'Use a whole number.' : ''}>{(a) => <input {...a} aria-label={`${from}, ${w}`} data-autofocus={(part === 'results' && !n && !i) || undefined} inputMode="numeric" maxLength={16} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>; })}</div></div>)}</fieldset>
    <Field label="What is next" optional hint="The plan for next month.">{(a) => <textarea {...a} data-autofocus={part === 'next' || undefined} rows={3} maxLength={4000} value={next} onChange={(e) => setNext(e.target.value)} />}</Field></div>
    <FormEnd onClose={onClose} off={busy}>Save report</FormEnd></form></Dialog>;
}
