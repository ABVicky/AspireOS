import { Plus, StickyNote, X } from 'lucide-react';
import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import { MOST, countsOnce, placeFor, readPasted, sameTask } from '../csv';
import { canGiveTo, goodDay } from '../lib';
import { useSession } from '../state';
import type { Project, Task } from '../types';
import { Btn, Dialog, FormEnd, SharedNote, WhoPick } from '../ui';
import { ownKinds, WORK, workOf } from '../work';
import { KindOptions } from './Tasks';
import { countTasks, sumTasks, useAddAll } from './Upload';

interface Row { key: number; due: string; title: string; kind: string; who: string[]; details: string; first?: string; doing?: boolean; open?: boolean; notes: string[] }
/** A brand's calendar as a small table: type a line for each task, or paste lines copied from a sheet. */
export function FillDialog({ p, there, onFile, onClose }: { p: Project; there: Task[]; onFile: () => void; onClose: () => void }) {
  const { me, people } = useSession(), staff = canGiveTo(p, me, people), { at, total, saving, addAll } = useAddAll(p, staff), next = useRef(0), table = useRef<HTMLUListElement>(null);
  const blank = (v: Partial<Row> = {}): Row => ({ key: next.current++, due: '', title: '', kind: '', who: staff.some((x) => x.id === me.id) ? [me.id] : [], details: '', notes: [], ...v });
  const [rows, setRows] = useState<Row[]>(() => [blank(), blank(), blank()]), [tried, setTried] = useState(false), [told, setTold] = useState('');
  const used = (r: Row) => !!(r.title.trim() || r.due || r.details.trim() || r.kind), filled = rows.filter(used);
  // There is always an empty line to type in next.
  const grow = (l: Row[]) => l.length < MOST && (!l.length || used(l[l.length - 1])) ? [...l, blank()] : l;
  const change = (key: number, v: Partial<Row>) => setRows((l) => grow(l.map((r) => r.key === key ? { ...r, notes: [], ...v } : r)));
  const known = new Set(there.map((t) => sameTask(t.title, t.dueDate, t.kind))), seen = new Set<string>();
  const twice = new Set(filled.filter((r) => { if (r.first) return false; const k = sameTask(r.title.trim(), r.due, r.kind), again = !!r.title.trim() && !!r.due && (known.has(k) || seen.has(k)); seen.add(k); return again; }).map((r) => r.key));
  const ready = filled.filter((r) => !twice.has(r.key)), wrong = (r: Row) => r.title.trim().length < 2 || !goodDay(r.due) || !r.who.length, bad = ready.filter(wrong).length, count = sumTasks(ready), over = count > MOST;
  const close = () => { if (!saving) onClose(); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); if (saving || !ready.length || bad || over) return;
    const all = await addAll(ready.map((r) => ({ title: r.title.trim(), details: r.details.trim(), due: r.due, kind: r.kind, platform: placeFor(r.kind, p), who: r.who, first: r.first, doing: !!r.doing, key: r.key })), (key, who, first) => setRows((l) => grow(l.flatMap((r) => { if (r.key !== key) return [r]; const rest = r.who.filter((x) => x !== who); return rest.length ? [{ ...r, who: rest, first }] : []; }))));
    if (all) onClose();
  };
  const paste = (e: ClipboardEvent) => {
    const text = e.clipboardData.getData('text/plain'), el = e.target as HTMLElement; if (saving || el.tagName === 'TEXTAREA' || !/\t|\n./.test(text.trim())) return;
    e.preventDefault(); const r = readPasted(text, p, staff, me, there); if (r.problem) return setTold(r.problem);
    const room = MOST - filled.length, good = r.lines.filter((x) => !x.skip || x.dead), out = r.lines.length - good.length, over = Math.max(0, good.length - room);
    setRows((l) => grow([...l.filter(used), ...good.slice(0, room).map((x) => blank({ due: x.due, title: x.title, kind: x.kind, details: x.details, doing: x.doing, notes: x.notes, ...(x.who.length || x.notes.length ? { who: x.who } : {}) }))]));
    setTold([`${countTasks(good.length - over)} pasted.`, out && `${out} left out: already on this brand, or finished.`, over && `${over} did not fit. Add these first.`].filter(Boolean).join(' '));
  };
  // Enter goes to the next line, as in a sheet, instead of saving half a calendar.
  const enter = (e: KeyboardEvent, i: number) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; e.preventDefault(); table.current?.querySelectorAll<HTMLInputElement>('.fill-what')[i + 1]?.focus(); };
  return <Dialog title="Fill calendar" exact dirty={filled.length > 0} onClose={close} wide><form onSubmit={save} onPaste={paste} noValidate><div className="body">
    <p className="soft">One line for each task. Everyone on {p.name} will see them.</p>
    <div className="fill"><div className="fill-head" aria-hidden="true"><span className="must">Date</span><span className="must">What</span><span>Type</span><span className="must">Who</span></div>
      <ul ref={table} aria-label="Tasks to add">{rows.map((r, i) => { const on = used(r), n = i + 1, miss = tried && on && !twice.has(r.key), name = r.title.trim() || `line ${n}`; return <li key={r.key}>
        <input type="date" max="2099-12-31" aria-label={`Date, line ${n}`} aria-invalid={miss && !goodDay(r.due) || undefined} value={r.due} disabled={saving} onChange={(e) => change(r.key, { due: e.target.value })} />
        <input className="fill-what" data-autofocus={i ? undefined : true} maxLength={160} placeholder="What needs doing" aria-label={`What, line ${n}`} aria-invalid={miss && r.title.trim().length < 2 || undefined} value={r.title} disabled={saving} onKeyDown={(e) => enter(e, i)} onChange={(e) => change(r.key, { title: e.target.value })} />
        <select aria-label={`Type, line ${n}`} value={r.kind} disabled={saving} onChange={(e) => change(r.key, { kind: e.target.value })}><option value="">Any type</option><KindOptions kinds={[...ownKinds(p).map((x) => workOf(x)!), ...WORK]} /></select>
        <WhoPick label={`Who, line ${n}`} list={staff} value={r.who} set={(who) => change(r.key, { who })} off={saving} bad={on && !r.who.length && (tried || r.notes.length > 0)} />
        <span className="fill-more"><button type="button" className={`icon-btn${r.details ? ' has' : ''}`} aria-expanded={!!r.open} aria-label={`Link or notes for ${name}`} title="Link or notes" disabled={saving} onClick={() => change(r.key, { open: !r.open, notes: r.notes })}><StickyNote size={18} /></button>
          <button type="button" className="icon-btn" aria-label={`Remove ${name}`} title="Remove" disabled={saving || !on} onClick={() => setRows((l) => grow(l.filter((x) => x.key !== r.key)))}><X size={18} /></button></span>
        {r.open && <textarea rows={2} maxLength={3000} placeholder="A link, or anything they should know" aria-label={`Link or notes for ${name}`} value={r.details} disabled={saving} onChange={(e) => change(r.key, { details: e.target.value })} />}
        {[twice.has(r.key) && 'Already in the calendar, so it will not be added again', ...r.notes].filter(Boolean).map((x) => <span key={String(x)} className="row-note">{x}</span>)}
        {on && !twice.has(r.key) && r.who.length > 1 && countsOnce(r.kind) && <SharedNote what={workOf(r.kind)!.label} n={r.who.length} first={staff.find((x) => x.id === (r.first ?? r.who[0]))?.name ?? ''} />}</li>; })}</ul></div>
    <div className="fill-foot"><Btn small look="quiet" disabled={saving || rows.length >= MOST} onClick={() => setRows((l) => [...l, blank()])}><Plus size={16} aria-hidden="true" />Add a line</Btn>
      <span className="hint">Have a sheet? Copy its rows and paste them here{filled.length ? '.' : <>, or <button type="button" className="link" onClick={onFile}>upload a CSV file</button>.</>}</span></div>
    {told && <p className="hint" role="status">{told}</p>}
    {tried && bad > 0 && <p className="hint error" role="alert">{bad === 1 ? '1 line needs' : `${bad} lines need`} a date, what to do and a person.</p>}
    {over && <p className="hint error" role="status">This makes {count} tasks, one for each person. Up to {MOST} can be added at a time.</p>}</div>
    <FormEnd onClose={close} off={saving || !ready.length || over}>{saving ? `Adding ${at} of ${total}` : ready.length ? `Add ${countTasks(count)}` : 'Add to calendar'}</FormEnd></form></Dialog>;
}
