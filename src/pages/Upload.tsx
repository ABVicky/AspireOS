import { Download, FileUp, Sheet } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MOST, copies, copySheet, countsOnce, findSheet, readCalendar, template, type Line } from '../csv';
import { addTask, setTaskStatus } from '../data';
import { db } from '../firebase';
import { addMonths, canGiveTo, goodDay, monthName, thisMonth } from '../lib';
import { useAct, useSession } from '../state';
import type { Person, Project, Task } from '../types';
import { Btn, Dialog, FormEnd, PlatformMark, Problem, SharedNote, WhoPick } from '../ui';
import { workOf } from '../work';

type Row = Line & { on: boolean; saved?: boolean; first?: string };
/** How many tasks these lines make: one for each person. */
export const sumTasks = (l: { who: string[] }[]) => l.reduce((n, r) => n + Math.max(1, r.who.length), 0);
export const countTasks = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;
/** Adds many tasks to a brand, one at a time: the brand's own list of tasks is checked with each one. A line with several people makes a task for each.
 * Stops at the first that fails; `onAdded` tells who has theirs, and who was first on that line, so trying again adds only the rest. */
export function useAddAll(p: Project, staff: Person[]) {
  const { me } = useSession(), { act, say } = useAct(), [at, setAt] = useState(0), [total, setTotal] = useState(0), saving = at > 0;
  useEffect(() => { if (!saving) return; const hold = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', hold); return () => removeEventListener('beforeunload', hold); }, [saving]);
  const addAll = async <K,>(list: (Pick<Line, 'title' | 'details' | 'due' | 'kind' | 'platform' | 'who' | 'doing'> & { key: K; first?: string })[], onAdded: (key: K, who: string, first: string) => void) => {
    const all = list.flatMap((x) => copies(x, (id) => staff.find((s) => s.id === id)?.name ?? '').map((c) => ({ ...x, ...c, steps: workOf(x.kind)?.steps, first: x.first ?? x.who[0] }))); let n = 0; setTotal(all.length);
    for (const x of all) {
      setAt(n + 1); const to = staff.find((s) => s.id === x.who)!, f = { title: x.title, details: x.details, assigneeId: x.who, dueDate: x.due, priority: 'normal' as const, kind: x.kind, platform: x.platform };
      const r = await act(async () => { const id = await addTask(db, me, p, f, to, x.steps, undefined, true); if (x.doing) await setTaskStatus(db, me, { ...f, id, projectId: p.id, projectName: p.name, status: 'todo', postedOn: '' } as Task, 'doing'); });
      if (!r.ok) break; n++; onAdded(x.key, x.who, x.first);
    }
    setAt(0); if (n) say(`${countTasks(n)} added to ${p.name}`); return n === all.length;
  };
  return { at, total, saving, addAll };
}
/** Excel does not always save as UTF-8, so names with accents would break without the second try. */
const words = async (f: File) => { const b = await f.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); } };
/** Adds a content calendar from a CSV file to a brand. Everything is shown and can be corrected before it is saved. */
export function UploadDialog({ p, there, onClose }: { p: Project; there: Task[]; onClose: () => void }) {
  const { me, people } = useSession(), staff = canGiveTo(p, me, people), { at, total, saving, addAll } = useAddAll(p, staff), file = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]), [name, setName] = useState(''), [problem, setProblem] = useState('');
  const change = (key: string, v: Partial<Row>) => setRows((l) => l.map((r) => r.key === key ? { ...r, ...v } : r));
  const open = async (f?: File) => {
    if (!f) return; setName(f.name); setRows([]); setProblem('');
    if (/\.(xlsx?|numbers|ods|pdf)$/i.test(f.name)) return setProblem('This is not a CSV file. Open it, choose Save as or Download, pick CSV, and upload that file.');
    if (f.size > 1_000_000) return setProblem('This file is too large for a calendar. Check that it is the right one.');
    try { const r = readCalendar(await words(f), p, staff, me, there); setProblem(r.problem); setRows(r.lines.map((x) => ({ ...x, on: !x.skip }))); } catch (e) { console.error(e); setProblem('This file could not be read. Save it as CSV again and try once more.'); }
  };
  const give = () => { const next = addMonths(thisMonth(), 1), url = URL.createObjectURL(new Blob([template(staff.map((x) => x.name), next)], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = `${p.name} calendar - ${monthName(next)} ${next.slice(0, 4)}.csv`.replace(/[\\/:*?"<>|]/g, ''); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const chosen = rows.filter((r) => r.on && !r.saved), bad = chosen.filter((r) => !r.who.length || !goodDay(r.due)).length, count = sumTasks(chosen), over = count > MOST;
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!chosen.length || bad || over || saving) return;
    if (await addAll(chosen, (key, who, first) => setRows((l) => l.map((r) => { if (r.key !== key) return r; const rest = r.who.filter((x) => x !== who); return { ...r, first, ...(rest.length ? { who: rest } : { saved: true }) }; })))) onClose();
  };
  return <Dialog title="Upload a calendar" onClose={() => { if (!saving) onClose(); }} wide><form onSubmit={save} noValidate><div className="body">
    <div className="upload"><div className="lead"><b>{name || 'Choose your CSV file'}</b><span className="soft">{rows.length ? `${countTasks(rows.length)} found. Check them, then add.` : `Up to ${MOST} tasks. Each row needs a due date, a purpose and a person on this brand.`}</span></div>
      <div className="btns"><Btn small look={rows.length ? 'plain' : 'live'} disabled={saving} onClick={() => file.current?.click()}><FileUp size={16} aria-hidden="true" />{name ? 'Choose another' : 'Choose file'}</Btn></div>
      <input ref={file} type="file" accept=".csv,text/csv" hidden aria-label="CSV file" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} /></div>
    {!rows.length && <div className="get-sheet"><p><b>No file yet?</b> <span className="soft">Google Sheets saves your own copy in your Google Drive, with a tab for every month. Fill in a month, choose File, Download, Comma-separated values (.csv), and upload it here.</span></p>
      <div className="btns"><a className="btn plain small" href={copySheet(p.name)} target="_blank" rel="noopener noreferrer"><Sheet size={16} aria-hidden="true" />Open in Google Sheets</a><Btn small onClick={give}><Download size={16} aria-hidden="true" />Download template</Btn><a className="btn quiet small" href={findSheet(p.name)} target="_blank" rel="noopener noreferrer">Find my copy</a></div></div>}
    {problem && <Problem>{problem}</Problem>}
    {!rows.length && !problem && <p className="hint">People you can give tasks to here: {staff.map((x) => x.name).join(', ')}. To give a task to several people, put a comma between their names.</p>}
    {rows.length > 0 && <ul className="plan" aria-label="Tasks in this file">{rows.map((r) => { const kind = workOf(r.kind), off = !r.on || saving || !!r.saved; return <li key={r.key} className={r.on ? '' : 'off'}><label className="plan-what"><input type="checkbox" checked={r.on} disabled={saving || r.saved || r.dead} onChange={() => change(r.key, { on: !r.on })} /><span className="lead"><b>{r.title || 'No purpose'}</b><span className="soft work-tag">{r.platform && <PlatformMark name={r.platform} />}{r.saved ? 'Added' : [r.platform, kind?.label, r.doing && 'In progress'].filter(Boolean).join(', ') || 'No post type'}</span>{!r.saved && [r.skip, ...r.notes].filter(Boolean).map((x) => <span key={x} className="row-note">{x}</span>)}</span></label>
      <WhoPick label={`Who does "${r.title}"`} list={staff} value={r.who} set={(who) => change(r.key, { who })} off={off} bad={!off && !r.who.length} />
      <input type="date" aria-label={`Due date for "${r.title}"`} aria-invalid={!off && !goodDay(r.due) || undefined} max="2099-12-31" value={r.due} disabled={off} onChange={(e) => change(r.key, { due: e.target.value })} />{r.on && !r.saved && r.who.length > 1 && countsOnce(r.kind) && <SharedNote what={kind!.label} n={r.who.length} first={staff.find((x) => x.id === (r.first ?? r.who[0]))?.name ?? ''} />}</li>; })}</ul>}
    {bad > 0 && <p className="hint error" role="status">{bad === 1 ? '1 task needs' : `${bad} tasks need`} a person or a date. Choose it here, or untick the task.</p>}
    {over && <p className="hint error" role="status">This makes {count} tasks, one for each person. Up to {MOST} can be added at a time, so untick some first.</p>}</div>
    <FormEnd onClose={() => { if (!saving) onClose(); }} off={saving || !chosen.length || bad > 0 || over}>{saving ? `Adding ${at} of ${total}` : chosen.length ? `Add ${countTasks(count)}` : 'Add tasks'}</FormEnd></form></Dialog>;
}
