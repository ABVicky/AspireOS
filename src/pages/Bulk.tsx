import { ArrowRight, CalendarDays, Flag, UserRound } from 'lucide-react';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { after, canUndo, preview, takers, type Change, type Line } from '../bulk';
import { editTask } from '../data';
import { db } from '../firebase';
import { brandOf, errorText, goodDay, judges, PRIORITIES, priorityText, taskKey, today } from '../lib';
import { useAct, useSession } from '../state';
import type { Person, Priority, Project, Task } from '../types';
import { Btn, Dialog, Field, FormEnd } from '../ui';

export type Bulk = 'who' | 'due' | 'priority';
const TITLE = { who: 'Reassign', due: 'Change due date', priority: 'Change priority' };
/** Stays in view while tasks are being selected. */
export function BulkBar({ n, go, stop }: { n: number; go: (k: Bulk) => void; stop: () => void }) {
  const one = (k: Bulk, I: typeof Flag, short: string) => <Btn small disabled={!n} aria-label={TITLE[k]} title={TITLE[k]} onClick={() => go(k)}><I size={16} aria-hidden="true" /><span>{short}</span></Btn>;
  return <div className="bulk-bar" role="group" aria-label="Change the selected tasks"><b role="status">{n} selected</b><Btn small look="quiet" onClick={stop}>Cancel</Btn>{one('who', UserRound, 'Reassign')}{one('due', CalendarDays, 'Due date')}{one('priority', Flag, 'Priority')}</div>;
}
const fields = (t: Task) => ({ title: t.title, details: t.details, assigneeId: t.assigneeId, dueDate: t.dueDate, priority: t.priority, kind: t.kind, platform: t.platform });
/** Shows what will change before anything does, then saves one task after another. `latest` always holds the newest copy of each task, so nobody's newer edit is overwritten. */
export function BulkDialog({ kind, picked, latest, brands, onClose, onDone }: { kind: Bulk; picked: Task[]; latest: RefObject<Map<string, Task>>; brands: Map<string, Project>; onClose: () => void; onDone: () => void }) {
  const { me, people, find } = useSession(), { act, say } = useAct();
  const [who, setWho] = useState(''), [way, setWay] = useState<'day' | 'later' | 'earlier'>('day'), [day, setDay] = useState(''), [days, setDays] = useState('7'), [priority, setPriority] = useState<Priority | ''>('');
  const [tried, setTried] = useState(false), [at, setAt] = useState(0), [saved, setSaved] = useState<Map<string, Task>>(new Map()), [failed, setFailed] = useState<Map<string, string>>(new Map()), stop = useRef(false);
  const number = Number(days), goodDays = /^\d{1,3}$/.test(days) && number > 0;
  const change: Change | null = kind === 'who' ? who ? { kind, id: who } : null : kind === 'priority' ? priority ? { kind, to: priority } : null : way === 'day' ? goodDay(day) ? { kind, day } : null : goodDays ? { kind: 'move', days: way === 'later' ? number : -number } : null;
  const brand = (t: Task) => brands.get(t.projectId ?? ''), name = (id: string) => find(id)?.name ?? picked.find((t) => t.assigneeId === id)?.assigneeName ?? 'Unknown';
  const staff = takers(picked, brands, me, people), lines = picked.map((t): Line => {
    const now = latest.current.get(taskKey(t)); if (saved.has(taskKey(t))) return { t, from: '', to: '', skip: 'Saved.' };
    return !now ? { t, from: '', to: '', skip: 'This task has moved or was removed.' } : change ? preview(now, change, brand(now), me, name) : { t: now, from: '', to: '', skip: kind === 'who' && now.own ? 'Private task. Open it to give it to someone.' : '' };
  });
  const todo = lines.filter((l) => !l.skip), out = lines.filter((l) => l.skip), past = change && kind === 'due' ? todo.filter((l) => after(l.t, change).dueDate < today()).length : 0, saving = at > 0, noun = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;
  const put = (t: Task, c: Change, p: Project | undefined) => { const f = { ...fields(t), ...after(t, c) }; return editTask(db, me, t, f, (find(f.assigneeId) as Person | undefined) ?? { name: t.assigneeName, managerIds: t.assigneeManagerIds }, !t.own && judges(p, me, t)); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); if (!change || saving || !todo.length) return;
    const ok = new Map(saved), bad = new Map<string, string>(), c = change; let n = 0; stop.current = false;
    for (const { t: seen } of todo) {
      if (stop.current) break; setAt(++n); const key = taskKey(seen), t = latest.current.get(key);
      if (!t || preview(t, c, brand(t), me, name).skip) continue;
      // A failure is shown beside its task. One that comes after the wait is over has no place left, so it is said aloud.
      let late = false; const r = await act(async () => { try { await put(t, c, brand(t)); return ''; } catch (x) { if (late) say(errorText(x), true); return errorText(x); } });
      if (r.ok && !r.value) ok.set(key, t); else if (r.ok) bad.set(key, r.value!);
      if (r.ok && r.late) late = true; setSaved(new Map(ok)); setFailed(new Map(bad)); if (!r.ok || r.late) break;
    }
    setAt(0); const left = todo.filter((l) => !ok.has(taskKey(l.t))).length; if (left && !stop.current) return;
    if (!ok.size) return onClose();
    const undo = [...ok.values()].every((t) => canUndo(t, c, brand(t), me)) ? async () => {
      for (const [key, was] of ok) {
        const x = after(was, c), now = latest.current.get(key) ?? { ...was, ...x, agreedDue: !was.own && judges(brand(was), me, was) ? x.dueDate : was.agreedDue ?? was.dueDate };
        if (now.dueDate !== x.dueDate || now.priority !== x.priority) continue; // Someone has changed it since, so it is left alone.
        await put(now, c.kind === 'priority' ? { kind: 'priority', to: was.priority } : { kind: 'due', day: was.dueDate }, brand(now));
      }
    } : undefined;
    say(`${noun(ok.size)} ${kind === 'who' ? `given to ${name(who)}` : 'changed'}`, false, undo); onDone();
  };
  const row = (l: Line) => <li key={taskKey(l.t)}><span className="lead"><b>{l.t.title}</b><span className="soft">{brandOf(l.t)}</span></span>{l.skip ? <span className="soft">{l.skip}</span> : l.to && <span className="bulk-to"><span className="soft">{l.from}</span><ArrowRight size={15} aria-hidden="true" /><span className="sr">becomes</span> <b>{l.to}</b></span>}{!l.skip && failed.has(taskKey(l.t)) && <span className="late-text">{failed.get(taskKey(l.t))}</span>}</li>;
  const fixed = saving || saved.size > 0; // Once some are saved, the rest get the same change.
  return <Dialog title={TITLE[kind]} exact wide onClose={() => { if (saving) stop.current = true; else if (saved.size) onDone(); else onClose(); }}><form onSubmit={save} noValidate><div className="body">
    {kind === 'who' && (staff.length ? <Field must label="Who" error={tried && !who ? 'Choose a person.' : ''} hint="Reassigning restarts a task's history for reward points. It cannot be undone.">{(a) => <select {...a} data-autofocus value={who} disabled={fixed} onChange={(e) => setWho(e.target.value)}>{!who && <option value="">Choose a person</option>}{staff.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === me.id ? ' (you)' : ''}</option>)}</select>}</Field>
      : <p>{todo.length ? 'No one can take all of these tasks. Select tasks from one brand, or from brands with the same people.' : 'None of these tasks can be reassigned here.'}</p>)}
    {kind === 'due' && <div className="pair"><Field label="How">{(a) => <select {...a} data-autofocus value={way} disabled={fixed} onChange={(e) => setWay(e.target.value as typeof way)}><option value="day">Set one date</option><option value="later">Move later</option><option value="earlier">Move earlier</option></select>}</Field>
      {way === 'day' ? <Field must label="Due date" error={tried && !change ? 'Choose a date.' : ''}>{(a) => <input {...a} type="date" max="2099-12-31" value={day} disabled={fixed} onChange={(e) => setDay(e.target.value)} />}</Field> : <Field must label="Days" error={tried && !change ? 'Enter a number from 1 to 999.' : ''}>{(a) => <input {...a} inputMode="numeric" maxLength={3} value={days} disabled={fixed} onChange={(e) => setDays(e.target.value.trim())} />}</Field>}</div>}
    {kind === 'priority' && <Field must label="Priority" error={tried && !priority ? 'Choose a priority.' : ''}>{(a) => <select {...a} data-autofocus value={priority} disabled={fixed} onChange={(e) => setPriority(e.target.value as Priority)}>{!priority && <option value="">Choose a priority</option>}{PRIORITIES.map((x) => <option key={x} value={x}>{priorityText[x]}</option>)}</select>}</Field>}
    {past > 0 && <p className="late-text">{past === 1 ? '1 new date has' : `${past} new dates have`} already passed.</p>}
    {failed.size > 0 && !saving && <p className="problem" role="alert">{noun(todo.length)} not saved. {saved.size ? 'The others are saved. ' : ''}Try again, or close.</p>}
    {todo.length > 0 && <section aria-label="Tasks that will change"><h3>{change ? 'Will change' : 'Selected'} <span className="soft">{todo.length}</span></h3><ul className="bulk-list">{todo.map(row)}</ul></section>}
    {out.length > 0 && <section aria-label="Tasks that stay as they are"><h3>{saved.size ? 'Saved or unchanged' : 'Will not change'} <span className="soft">{out.length}</span></h3><ul className="bulk-list">{out.map(row)}</ul></section>}</div>
    <FormEnd onClose={() => { if (saving) stop.current = true; else if (saved.size) onDone(); else onClose(); }} off={saving || !todo.length || kind === 'who' && !staff.length}>{saving ? <span role="status">Saving {at} of {todo.length + saved.size}</span> : failed.size || saved.size ? `Try again (${todo.length})` : `${kind === 'who' ? 'Reassign' : 'Change'} ${noun(todo.length)}`}</FormEnd></form></Dialog>;
}
