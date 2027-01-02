import { ChevronDown, Copy, ListPlus, Pencil, Plus, X } from 'lucide-react';
import { collection, limit, orderBy, query } from 'firebase/firestore';
import { useState, type FormEvent } from 'react';
import { deleteMeeting, saveMeeting, stepToTask } from '../data';
import { db } from '../firebase';
import { ago, dayText, goodDay, today, COMPANY } from '../lib';
import { useAct, useLive, useSession } from '../state';
import type { Meeting, MeetingFields, NextStep, Project, Task } from '../types';
import { Avatar, Btn, CancelBtn, Confirm, Dialog, Empty, Field, FormEnd, MustNote, Problem, Skeleton } from '../ui';
import { StatusTag, TaskLink } from './Tasks';

const longDay = (s: string) => new Date(`${s}T12:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const newStep = (): NextStep => ({ id: crypto.randomUUID().slice(0, 8), t: '', a: '', d: '', task: '' });

/** What was said and agreed with the client, newest first. */
export function MeetingsTab({ p, tasks, canWrite }: { p: Project; tasks: Task[]; canWrite: boolean }) {
  const { me, find } = useSession(); const { act, busy } = useAct(); const [edit, setEdit] = useState<Meeting | 'new' | null>(null); const [make, setMake] = useState<{ m: Meeting; s: NextStep } | null>(null);
  const r = useLive<Meeting>(`meet:${p.id}`, () => query(collection(db, 'projects', p.id, 'meetings'), orderBy('day', 'desc'), limit(60)));
  const name = (id: string) => find(id)?.name ?? p.members[id]?.name ?? 'Someone who left';
  const copy = (m: Meeting) => act(() => navigator.clipboard.writeText([`Meeting notes: ${p.name}`, longDay(m.day), [m.team.length ? `${COMPANY}: ${m.team.map(name).join(', ')}` : '', m.client ? `${p.name}: ${m.client}` : ''].filter(Boolean).join('\n'), `What we discussed\n${m.notes}`, m.decided && `What we decided\n${m.decided}`,
    m.steps.length && `Next steps\n${m.steps.map((s, i) => `${i + 1}. ${s.t}${s.a ? ` (${name(s.a)}${s.d ? `, by ${dayText(s.d)}` : ''})` : ''}`).join('\n')}`].filter(Boolean).join('\n\n')), 'Copied. Paste it into an email or WhatsApp.');
  return <section aria-label="Meeting notes"><header className="tab-head"><div><h2>Meeting notes</h2><p className="soft">What was discussed and agreed after each client meeting.</p></div>{canWrite && <Btn look="main" onClick={() => setEdit('new')}><Plus size={18} aria-hidden="true" />Add meeting notes</Btn>}</header>
    {r.error ? <Problem>{r.error}</Problem> : r.loading ? <Skeleton n={2} /> : !r.data.length ? <div className="panel"><Empty>No meeting notes yet.{canWrite ? ' Add them after the next client meeting, so everyone knows what was agreed.' : ''}</Empty></div>
      : r.data.map((m, i) => <details key={m.id} className="panel tg meeting" open={i === 0}><summary><ChevronDown size={19} aria-hidden="true" /><h3>{longDay(m.day)}</h3>{m.steps.length > 0 && <span className="soft">{m.steps.length} next {m.steps.length === 1 ? 'step' : 'steps'}</span>}</summary>
        <div className="meeting-body"><p className="there">{m.team.map((id) => <span key={id} className="who"><Avatar id={id} name={name(id)} dept={find(id)?.departmentId} size="s" />{name(id)}</span>)}{m.client && <span className="soft">With {m.client}</span>}</p>
          <div><h4>Discussed</h4><p className="words">{m.notes}</p></div>{m.decided && <div><h4>Decided</h4><p className="words">{m.decided}</p></div>}
          {m.steps.length > 0 && <div><h4>Next steps</h4><ol className="next-steps">{m.steps.map((s) => { const t = tasks.find((x) => x.id === s.task); return <li key={s.id}><span className="lead">{t ? <TaskLink t={t}>{s.t}</TaskLink> : <span>{s.t}</span>}{s.a && <span className="soft">{name(s.a)}{s.d && `, by ${dayText(t?.dueDate ?? s.d)}`}</span>}</span>
            {t ? <StatusTag s={t.status} /> : s.task ? <span className="soft">Task deleted</span> : canWrite && <Btn small aria-label={`Make a task: ${s.t}`} onClick={() => setMake({ m, s })}><ListPlus size={16} aria-hidden="true" />Make a task</Btn>}</li>; })}</ol></div>}
          <footer><span className="soft">Written by {m.authorId === me.id ? 'you' : name(m.authorId)}, {ago(m.createdAt)}</span><div className="btns"><Btn small disabled={busy} onClick={() => copy(m)}><Copy size={15} aria-hidden="true" />Copy to send</Btn>{canWrite && <Btn small look="quiet" aria-label={`Edit the notes of ${dayText(m.day)}`} onClick={() => setEdit(m)}><Pencil size={15} aria-hidden="true" />Edit</Btn>}</div></footer></div></details>)}
    {edit && <MeetingDialog p={p} old={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}{make && <StepDialog p={p} {...make} onClose={() => setMake(null)} />}</section>;
}
function MeetingDialog({ p, old, onClose }: { p: Project; old: Meeting | null; onClose: () => void }) {
  const { me, find } = useSession(); const { act, busy } = useAct(); const [tried, setTried] = useState(false); const [sure, setSure] = useState(false);
  const [f, set] = useState<MeetingFields>(() => old ? { day: old.day, team: old.team, client: old.client, notes: old.notes, decided: old.decided, steps: old.steps } : { day: today(), team: p.memberIds.includes(me.id) ? [me.id] : [], client: '', notes: '', decided: '', steps: [newStep()] });
  const staff = p.memberIds.filter((i) => find(i)?.active), steps = f.steps.filter((s) => s.t.trim() || s.a || s.d);
  const change = (id: string, v: Partial<NextStep>) => set((x) => ({ ...x, steps: x.steps.map((s) => s.id === id ? { ...s, ...v } : s) }));
  const wrong = (s: NextStep) => s.task || !(s.t.trim() || s.a || s.d) ? '' : s.t.trim().length < 2 ? 'Say what needs doing.' : !!s.a !== !!s.d ? 'Choose both a person and a date, or leave both empty.' : s.d && !goodDay(s.d) ? 'Choose a date.' : '';
  const bad = { day: !goodDay(f.day) ? 'Choose a date.' : f.day > today() ? 'Choose today or an earlier day.' : '', notes: f.notes.trim().length < 2 ? 'Write what you talked about.' : '' };
  const makes = steps.filter((s) => !s.task && s.a && s.d);
  const [began] = useState(() => JSON.stringify(f));
  const save = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); if (bad.day || bad.notes || steps.some(wrong)) return;
    const v = { ...f, client: f.client.trim(), notes: f.notes.trim(), decided: f.decided.trim(), steps: steps.map((s) => ({ ...s, t: s.t.trim() })) };
    // The notes are saved first. If a task then fails, its step stays and can be turned into a task later.
    let saved = false; const r = await act(async () => { let m = await saveMeeting(db, me, p, old, v); saved = true; for (const s of makes) m = await stepToTask(db, me, p, m, s.id, find(s.a)!, s.d); }, makes.length ? `Notes saved, ${makes.length} ${makes.length === 1 ? 'task' : 'tasks'} added` : 'Notes saved');
    if (r.ok || saved) onClose();
  };
  if (sure && old) return <Confirm title="Delete these notes?" text="They will be removed for everyone. Tasks made from them stay. This cannot be undone." action="Delete notes" danger busy={busy} onClose={() => setSure(false)} onYes={async () => { if ((await act(() => deleteMeeting(db, me, p, old), 'Notes deleted')).ok) onClose(); }} />;
  return <Dialog title={old ? 'Edit meeting notes' : 'Add meeting notes'} wide exact dirty={JSON.stringify(f) !== began} onClose={onClose}><form onSubmit={save} noValidate><div className="body"><MustNote />
    <div className="pair"><Field must label="Date" error={tried ? bad.day : ''}>{(a) => <input {...a} type="date" max={today()} value={f.day} onChange={(e) => set({ ...f, day: e.target.value })} />}</Field><Field label="Who came from the client" optional>{(a) => <input {...a} maxLength={300} value={f.client} onChange={(e) => set({ ...f, client: e.target.value })} />}</Field></div>
    <fieldset className="field"><legend>Who was there from the team</legend><div className="chips">{staff.map((i) => <label key={i} className={`chip${f.team.includes(i) ? ' on' : ''}`}><input type="checkbox" checked={f.team.includes(i)} onChange={() => set({ ...f, team: f.team.includes(i) ? f.team.filter((x) => x !== i) : [...f.team, i] })} />{find(i)?.name}</label>)}</div></fieldset>
    <Field must label="What did you discuss?" error={tried ? bad.notes : ''}>{(a) => <textarea {...a} data-autofocus rows={4} maxLength={5000} value={f.notes} onChange={(e) => set({ ...f, notes: e.target.value })} />}</Field>
    <Field label="What was decided?" optional>{(a) => <textarea {...a} rows={2} maxLength={3000} value={f.decided} onChange={(e) => set({ ...f, decided: e.target.value })} />}</Field>
    <fieldset className="field step-rows"><legend>Next steps</legend><p className="hint">With a person and a date, a step becomes their task.</p>{f.steps.map((s, i) => <div key={s.id} className="step-row"><input aria-label={`Step ${i + 1}`} placeholder="What needs doing" maxLength={160} aria-invalid={tried && !!wrong(s) ? true : undefined} value={s.t} onChange={(e) => change(s.id, { t: e.target.value })} />
      <select aria-label={`Who does step ${i + 1}`} disabled={!!s.task} value={s.a} onChange={(e) => change(s.id, { a: e.target.value })}><option value="">Nobody yet</option>{[...new Set([...staff, ...(s.a ? [s.a] : [])])].map((x) => <option key={x} value={x}>{find(x)?.name ?? p.members[x]?.name}</option>)}</select><input type="date" aria-label={`Date for step ${i + 1}`} disabled={!!s.task} max="2099-12-31" value={s.d} onChange={(e) => change(s.id, { d: e.target.value })} />
      <button type="button" className="icon-btn" aria-label={`Remove step ${i + 1}`} title="Remove" onClick={() => set({ ...f, steps: f.steps.filter((x) => x.id !== s.id) })}><X size={18} /></button>{tried && wrong(s) && <p className="hint error">{wrong(s)}</p>}</div>)}
      {f.steps.length < 20 && <Btn small look="quiet" className="add-step" onClick={() => set({ ...f, steps: [...f.steps, newStep()] })}><Plus size={16} aria-hidden="true" />Add a step</Btn>}</fieldset></div>
    <footer>{old && (me.role === 'management' || p.ownerIds.includes(me.id) || old.authorId === me.id) && <Btn look="quiet" className="push danger-text" onClick={() => setSure(true)}>Delete</Btn>}<CancelBtn onClose={onClose} /><Btn type="submit" look="main" disabled={busy}>{busy ? 'Saving' : 'Save notes'}</Btn></footer></form></Dialog>;
}
function StepDialog({ p, m, s, onClose }: { p: Project; m: Meeting; s: NextStep; onClose: () => void }) {
  const { me, find } = useSession(); const { act, busy } = useAct(); const [who, setWho] = useState(s.a); const [due, setDue] = useState(s.d); const [tried, setTried] = useState(false);
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); const x = find(who); if (!x || !goodDay(due)) return; if ((await act(() => stepToTask(db, me, p, m, s.id, x, due), x.id === me.id ? 'Task added' : `Task given to ${x.name}`)).ok) onClose(); };
  return <Dialog title="Make a task" onClose={onClose}><form onSubmit={save} noValidate><div className="body"><MustNote /><p><b>{s.t}</b></p><div className="pair"><Field must label="Who" error={tried && !who ? 'Choose a person.' : ''}>{(a) => <select {...a} data-autofocus value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose a person</option>{p.memberIds.filter((i) => find(i)?.active).map((i) => <option key={i} value={i}>{find(i)?.name}{i === me.id ? ' (you)' : ''}</option>)}</select>}</Field>
    <Field must label="Due date" error={tried && !goodDay(due) ? 'Choose a date.' : ''}>{(a) => <input {...a} type="date" max="2099-12-31" value={due} onChange={(e) => setDue(e.target.value)} />}</Field></div></div><FormEnd onClose={onClose} off={busy}>Add task</FormEnd></form></Dialog>;
}
