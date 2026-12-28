import { ChevronLeft, ChevronRight, Pencil, Printer } from 'lucide-react';
import { collection, query } from 'firebase/firestore';
import { useState, type FormEvent } from 'react';
import { saveReport } from '../data';
import { db } from '../firebase';
import { addMonths, BRAND, dayText, isPost, monthName, monthOf, statusText, thisMonth, today } from '../lib';
import { useAct, useLive, useSession } from '../state';
import type { Project, Report, ReportFields, Task } from '../types';
import { BrandMark, Btn, Dialog, Field, OutputMark, PlatformMark, Problem, Skeleton } from '../ui';
import { isOwn, OUTPUTS, outputsIn, RESULTS, resultKey, workOf } from '../work';

const num = (n: number) => n.toLocaleString('en-IN');
const full = (m: string) => new Date(`${m}-01T12:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
/** Where this brand's results come from. Anything already typed in stays, even if the platform was removed. */
const sourcesOf = (p: Project, had: Record<string, number>) => Object.entries(RESULTS).filter(([from, l]) => p.platforms.includes(from) || (from === 'Ads' && (p.services.includes('Performance marketing') || (p.monthly?.campaigns ?? 0) > 0)) || l.some((w) => resultKey(from, w) in had));

/** One month of a brand, ready to print or save as a PDF for the client. The work comes from the tasks. */
export function ReportTab({ p, tasks, loading, canWrite }: { p: Project; tasks: Task[]; loading: boolean; canWrite: boolean }) {
  // Reports are usually written in the first days of the next month.
  const [m, setM] = useState(() => today().slice(8) < '08' ? addMonths(thisMonth(), -1) : thisMonth()); const [edit, setEdit] = useState(false); const { find } = useSession();
  const r = useLive<Report>(`reports:${p.id}`, () => query(collection(db, 'projects', p.id, 'reports'))); if (r.error) return <Problem>{r.error}</Problem>; if (r.loading || loading) return <Skeleton n={2} />;
  const it = r.data.find((x) => x.id === m), old = r.data.find((x) => x.id === addMonths(m, -1)), res = it?.results ?? {};
  // Only work with a type is shown. The report task itself and untyped tasks are for the team, not the client.
  const due = tasks.filter((t) => t.dueDate.startsWith(m) && t.kind && t.kind !== 'report'), done = due.filter((t) => t.status === 'done').sort((a, b) => (a.postedOn || a.dueDate).localeCompare(b.postedOn || b.dueDate)), open = due.filter((t) => t.status !== 'done');
  const made = monthOf(p, m).filter((x) => x.done), groups = [...outputsIn(done.map((t) => t.kind)).map((o) => [o.label, o.id, done.filter((t) => o.kinds.includes(t.kind))] as const), ['Other work', '', done.filter((t) => !isOwn(t.kind) && !OUTPUTS.some((o) => o.kinds.includes(t.kind)))] as const].filter(([, , l]) => l.length);
  const sources = sourcesOf(p, res).map(([from, l]) => [from, l.filter((w) => resultKey(from, w) in res)] as const).filter(([, l]) => l.length); const notOut = done.filter((t) => isPost(t.kind) && !t.postedOn).length, noLink = done.filter((t) => t.postedOn && !t.liveLink).length;
  // The page title becomes the suggested file name.
  const print = () => { const was = document.title; document.title = `${p.name} report ${full(m)}`; addEventListener('afterprint', () => { document.title = was; }, { once: true }); window.print(); };
  return <section aria-label="Monthly report"><header className="tab-head no-print"><div className="month-name"><button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setM(addMonths(m, -1))}><ChevronLeft size={20} /></button><h2 aria-live="polite">{full(m)}</h2><button type="button" className="icon-btn" aria-label="Next month" disabled={m >= thisMonth()} onClick={() => setM(addMonths(m, 1))}><ChevronRight size={20} /></button></div>
      <div className="btns">{canWrite && <Btn onClick={() => setEdit(true)}><Pencil size={16} aria-hidden="true" />{it ? 'Edit report' : 'Write the report'}</Btn>}<Btn look="main" onClick={print}><Printer size={17} aria-hidden="true" />Print or save as PDF</Btn></div></header>
    {canWrite && (!it || open.length > 0 || notOut > 0 || noLink > 0) && <div className="callout no-print"><b>Before you send it</b><ul>{!it && <li>Add a short summary and the results from each platform.</li>}{open.length > 0 && <li>{open.length} {open.length === 1 ? 'piece' : 'pieces'} of work due this month {open.length === 1 ? 'is' : 'are'} not finished, so {open.length === 1 ? 'it is' : 'they are'} left out: {open.slice(0, 3).map((t) => `${t.title} (${statusText[t.status].toLowerCase()})`).join(', ')}{open.length > 3 && ` and ${open.length - 3} more`}.</li>}{notOut > 0 && <li>{notOut} finished {notOut === 1 ? 'piece is' : 'pieces are'} not marked as posted yet.</li>}{noLink > 0 && <li>{noLink} posted {noLink === 1 ? 'piece has' : 'pieces have'} no live link.</li>}</ul><p className="soft">The client does not see this box.</p></div>}
    <article className="paper"><header><img src="/logo.png" width={1002} height={337} alt={BRAND} /><div><p>Monthly report</p><h2>{p.name}</h2><p>{full(m)}</p></div></header>
      {it?.summary && <section><h3>The month in short</h3><p className="words">{it.summary}</p></section>}
      {sources.length > 0 && <section><h3>Results</h3><div className="results">{sources.map(([from, l]) => <div key={from} className="result"><h4><PlatformMark name={from} />{from}</h4><dl>{l.map((w) => { const k = resultKey(from, w), was = old?.results[k], d = was === undefined ? 0 : res[k] - was; return <div key={w}><dt>{w}</dt><dd><b>{num(res[k])}</b>{was !== undefined && <span className="soft">{d ? `${num(Math.abs(d))} ${d > 0 ? 'more' : 'fewer'} than ${monthName(addMonths(m, -1))}` : `Same as ${monthName(addMonths(m, -1))}`}</span>}</dd></div>; })}</dl></div>)}</div></section>}
      {made.length > 0 && <section><h3>What we made</h3><ul className="made">{made.map((x) => <li key={x.o.id}><OutputMark id={x.o.id} /><b>{x.done}</b><span>{x.o.label}</span></li>)}</ul></section>}
      {groups.length ? groups.map(([label, , l]) => <section key={label}><h3>{label}</h3><table><thead className="sr"><tr><th>Date</th><th>Work</th><th>Platform</th><th>Link</th></tr></thead><tbody>{l.map((t) => <tr key={t.id}><td>{dayText(t.postedOn || t.dueDate)}</td><td>{t.title}</td><td>{t.platform || workOf(t.kind)?.label}</td><td>{t.liveLink && <a href={t.liveLink} target="_blank" rel="noopener noreferrer">See it live<span className="sr">: {t.title}</span></a>}</td></tr>)}</tbody></table></section>) : <section><p className="soft">No finished work in {full(m)} yet.</p></section>}
      {it?.next && <section><h3>What is next</h3><p className="words">{it.next}</p></section>}
      <footer><BrandMark id={p.id} name={p.name} size="s" /><span>Prepared by {find(it?.updatedBy ?? p.ownerIds[0])?.name ?? it?.updatedByName ?? BRAND}, {BRAND}</span></footer></article>
    {edit && <ReportDialog p={p} m={m} it={it} onClose={() => setEdit(false)} />}</section>;
}
function ReportDialog({ p, m, it, onClose }: { p: Project; m: string; it?: Report; onClose: () => void }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [summary, setSummary] = useState(it?.summary ?? ''); const [next, setNext] = useState(it?.next ?? ''); const [tried, setTried] = useState(false);
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(it?.results ?? {}).map(([k, n]) => [k, String(n)]))); const clean = (s = '') => s.replace(/[,\s]/g, ''), wrong = (s = '') => !!clean(s) && (!/^\d{1,10}$/.test(clean(s)) || Number(clean(s)) > 2e9);
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (Object.values(v).some(wrong)) return; const f: ReportFields = { summary: summary.trim(), next: next.trim(), results: Object.fromEntries(Object.entries(v).filter(([, s]) => clean(s)).map(([k, s]) => [k, Number(clean(s))])) }; if ((await act(() => saveReport(db, me, p, m, f), 'Report saved')).ok) onClose(); };
  return <Dialog title={`${p.name}, ${full(m)}`} wide onClose={onClose}><form onSubmit={save} noValidate><div className="body">
    <Field label="The month in short" optional hint="What went well, and what the client should know.">{(a) => <textarea {...a} data-autofocus rows={4} maxLength={4000} value={summary} onChange={(e) => setSummary(e.target.value)} />}</Field>
    <fieldset className="field"><legend>Results</legend><p className="hint">Copy these from each platform. Leave out what you do not want to show.</p>{sourcesOf(p, it?.results ?? {}).map(([from, l]) => <div key={from} className="result-in"><span className="work-tag"><PlatformMark name={from} />{from}</span><div>{l.map((w) => { const k = resultKey(from, w); return <Field key={k} label={w} error={tried && wrong(v[k]) ? 'Use a whole number.' : ''}>{(a) => <input {...a} aria-label={`${from}, ${w}`} inputMode="numeric" maxLength={16} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>; })}</div></div>)}</fieldset>
    <Field label="What is next" optional hint="The plan for next month.">{(a) => <textarea {...a} rows={3} maxLength={4000} value={next} onChange={(e) => setNext(e.target.value)} />}</Field></div>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn type="submit" look="main" disabled={busy}>Save report</Btn></footer></form></Dialog>;
}
