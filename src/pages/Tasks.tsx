import { Check, CircleCheckBig, CirclePlay, Eye, Flag, ListChecks, ListTodo, MessageSquare, Pencil, PencilLine, Play, Plus, RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { addTask, deleteTask, editTask, setTaskStatus } from '../data';
import { db } from '../firebase';
import { AGENCY, brandOf, canGiveTo, canGo, goodDay, mustSend, PRIORITIES, priorityText, STATUSES, statusText, stepsOf, taskRights, today } from '../lib';
import { useGlide } from '../motion';
import { useProjects, useRights } from '../queries';
import { useAct, useSession } from '../state';
import type { Priority, Project, Status, Task } from '../types';
import { Avatar, BrandMark, Btn, Confirm, Dialog, Due, Field, PlatformMark } from '../ui';
import { CHECKED, PLATFORMS, WORK, WORK_GROUPS, workOf } from '../work';
import { finishWord, MoveDialog } from './Review';

/** What this person just moved, so only other people's changes are pointed out. */
const myMoves = new Map<string, Status>();
const said = (t: Task, s: Status) => `${s === 'done' ? t.status === 'review' ? 'Approved' : 'Done' : s === 'review' ? 'Sent for review' : s === 'changes' ? 'Changes asked for' : s === 'doing' ? t.status === 'todo' ? 'Started' : 'Back in progress' : 'Moved back'}: ${t.title}`;
/** Moves tasks along the board. Sending for review and asking for changes first ask for a few words, so put `box` on the page. */
export function useMove() {
  const { me } = useSession(); const { act, busy } = useAct(); const rights = useRights(); const [ask, setAsk] = useState<{ t: Task; to: 'review' | 'changes' } | null>(null);
  const put = (t: Task, s: Status, words = '') => {
    myMoves.set(t.id, s);
    // A review step leaves a comment, and a comment stays. Reopened work may need approval again. So neither offers Undo.
    const undo = words || t.status === 'done' && mustSend(t, rights(t).check) ? undefined : () => { myMoves.set(t.id, t.status); return setTaskStatus(db, me, { ...t, status: s }, t.status); };
    return act(() => setTaskStatus(db, me, t, s, words), said(t, s), undo);
  };
  const move = (t: Task, s: Status) => {
    const to = s === 'done' && mustSend(t, rights(t).check) ? 'review' : s;
    if (to === 'review' || to === 'changes') setAsk({ t, to }); else void put(t, to, to === 'done' && t.status === 'review' ? 'Approved.' : '');
  };
  return { busy, move, box: ask && <MoveDialog t={ask.t} to={ask.to} busy={busy} onClose={() => setAsk(null)} save={async (words) => (await put(ask.t, ask.to, words)).ok} /> };
}
/** The circle in front of a task: press to finish it or send it for review, press again to reopen. Half full means in progress. */
export function TaskCheck({ t, can }: { t: Task; can: boolean }) {
  const { move, busy, box } = useMove(); const check = useRights()(t).check, done = t.status === 'done', word = done ? 'Reopen' : finishWord(t, check)[1];
  const art = <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path className="half" d="M12 6a6 6 0 0 1 0 12z" /><path className="dots" d="M8 12h.01M12 12h.01M16 12h.01" /><path className="tick" pathLength="1" d="m7.5 12.4 3 3 6-6.6" /></svg>;
  // Under review, the answer has its own buttons.
  if (!can || t.status === 'review') return <span className={`check s-${t.status} fixed`}>{art}<span className="sr">{statusText[t.status]}</span></span>;
  return <><button type="button" className={`check s-${t.status}`} disabled={busy} title={word} aria-label={`${word}: ${t.title}`} onClick={() => move(t, done ? 'doing' : 'done')}>{art}</button>{box}</>;
}
/** The next step for a task. Finishing work that needs no review is the circle's job. */
export function TaskButtons({ t }: { t: Task }) {
  const { move, busy, box } = useMove(); const check = useRights()(t).check;
  if (t.status === 'done') return null;
  return <span className={`moves${t.status === 'review' && check ? ' two-btns' : ''}`}>{t.status === 'todo' ? <Btn small look="live" disabled={busy} aria-label={`Start: ${t.title}`} onClick={() => move(t, 'doing')}><Play size={14} aria-hidden="true" />Start</Btn>
    : t.status === 'review' ? check ? <><Btn small look="good" disabled={busy} aria-label={`Approve: ${t.title}`} onClick={() => move(t, 'done')}><Check size={15} aria-hidden="true" />Approve</Btn><Btn small disabled={busy} aria-label={`Ask for changes: ${t.title}`} onClick={() => move(t, 'changes')}>Changes</Btn></>
      : <Btn small look="quiet" disabled={busy} aria-label={`Take back: ${t.title}`} onClick={() => move(t, 'doing')}><RotateCcw size={14} aria-hidden="true" />Take back</Btn>
    : t.status === 'changes' || mustSend(t, check) ? <Btn small look="live" disabled={busy} aria-label={`Send for review: ${t.title}`} onClick={() => move(t, 'review')}><Send size={14} aria-hidden="true" />Send for review</Btn>
    : <Btn small look="quiet" disabled={busy} aria-label={`Move back to To do: ${t.title}`} onClick={() => move(t, 'todo')}><RotateCcw size={14} aria-hidden="true" />Move back</Btn>}{box}</span>;
}
/** One large button for the very next thing to do. */
export function TaskNext({ t }: { t: Task }) {
  const { move, busy, box } = useMove(); const go = t.status === 'todo', [to, word] = t.status === 'changes' ? ['review' as Status, 'Send for review'] : finishWord(t, useRights()(t).check);
  return <><Btn look="main" disabled={busy} aria-label={`${go ? 'Start' : word}: ${t.title}`} onClick={() => move(t, go ? 'doing' : to)}>{go ? <Play size={17} aria-hidden="true" /> : to === 'review' ? <Send size={17} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}{go ? 'Start task' : word}</Btn>{box}</>;
}
const STATUS_ICON = { todo: ListTodo, doing: CirclePlay, changes: PencilLine, review: Eye, done: CircleCheckBig };
export function StatusTag({ s }: { s: Status }) { const I = STATUS_ICON[s]; return <span className={`tag s-${s}`}><I size={15} strokeWidth={2.4} aria-hidden="true" />{statusText[s]}</span>; }

export function PriorityTag({ p }: { p: Priority }) { return <span className={`prio p-${p}`}><Flag size={16} strokeWidth={2.4} aria-hidden="true" />{priorityText[p] ?? 'Normal'}</span>; }
/** The stages this person can use: press one to move the task there. */
export function StatusPicker({ t }: { t: Task }) {
  const { move, busy, box } = useMove(); const check = useRights()(t).check;
  return <><div className="picker-row" role="group" aria-label="Status">{canGo(t, check).map((s) => { const I = STATUS_ICON[s]; return <button type="button" key={s} className={`s-${s}`} aria-pressed={t.status === s} disabled={busy} onClick={() => { if (t.status !== s) move(t, s); }}><I size={16} strokeWidth={2.4} aria-hidden="true" />{statusText[s]}</button>; })}</div>{box}</>;
}
/** Opens a task's details over the current page. */
export function TaskLink({ t, children, look = 'task-name' }: { t: Task; children: ReactNode; look?: string }) {
  const { search } = useLocation(); const n = new URLSearchParams(search); n.set('task', t.projectId ? `${t.projectId}~${t.id}` : t.id);
  return <Link to={{ search: n.toString() }} draggable={false} className={look}>{children}</Link>;
}
/** What kind of work this is, and where it goes: a small sign, then "Reel" or "Blog article". */
export function WorkTag({ t, full }: { t: Task; full?: boolean }) {
  const w = workOf(t.kind); if (!w && !t.platform) return null;
  return <span className="work-tag" title={[w?.label, t.platform].filter(Boolean).join(', ')}>{t.platform && <PlatformMark name={t.platform} />}{w ? <span>{w.label}{t.platform && <span className={full ? '' : 'sr'}>{full ? ` for ${t.platform}` : `, ${t.platform}`}</span>}</span> : t.platform}</span>;
}
function Extras({ t }: { t: Task }) {
  const steps = stepsOf(t), done = steps.filter((x) => x.d).length;
  return <>{steps.length > 0 && <span className="extra" title="Checklist"><ListChecks size={16} aria-hidden="true" /><span className="sr">Checklist </span>{done}/{steps.length}</span>}{t.comments > 0 && <span className="extra" title="Comments"><MessageSquare size={15} aria-hidden="true" />{t.comments}<span className="sr"> comments</span></span>}</>;
}
/** One line per task, for lists that mix brands. */
export function TaskRow({ t, canStatus, linked = true, who }: { t: Task; canStatus: boolean; linked?: boolean; who?: boolean }) {
  const { find } = useSession(); const x = find(t.assigneeId);
  return <li data-glide={(t.projectId ?? '') + t.id} className={`task-row ${t.status}`}><TaskCheck t={t} can={canStatus} />
    <span className="lead"><TaskLink t={t}>{t.title}</TaskLink><span className="under">{t.projectId && <BrandMark name={brandOf(t)} size="s" />}{linked && t.projectId ? <Link to={`/projects/${t.projectId}`} className="soft">{brandOf(t)}</Link> : <span className="soft">{brandOf(t)}</span>}<WorkTag t={t} /><Extras t={t} />{who && <span className="who"><Avatar id={t.assigneeId} name={x?.name ?? t.assigneeName} dept={x?.departmentId} size="s" />{x?.name ?? t.assigneeName}</span>}</span></span>
    {t.status !== 'todo' && t.status !== 'done' && <StatusTag s={t.status} />}{t.priority !== 'normal' && <PriorityTag p={t.priority} />}<Due date={t.dueDate} done={t.status === 'done'} />{canStatus && <TaskButtons t={t} />}</li>;
}

/** Ids of tasks someone else has just moved or added. Each one is pointed out for a few seconds. */
function useFresh(tasks: Task[]) {
  const { me } = useSession(); const was = useRef<Map<string, Status> | null>(null); const [fresh, set] = useState<Record<string, number>>({});
  useEffect(() => {
    const before = was.current; was.current = new Map(tasks.map((t) => [t.id, t.status])); if (!before) return;
    const news = tasks.filter((t) => before.has(t.id) ? before.get(t.id) !== t.status && myMoves.get(t.id) !== t.status : t.createdBy !== me.id && Date.now() - (t.createdAt?.toMillis() ?? 0) < 120000).map((t) => t.id); // A board can open with a few tasks and load the rest, so only truly new ones count.
    tasks.forEach((t) => { if (before.get(t.id) !== t.status) myMoves.delete(t.id); });
    if (news.length) set((f) => ({ ...f, ...Object.fromEntries(news.map((id) => [id, Date.now()])) }));
  }, [tasks, me.id]);
  useEffect(() => { if (!Object.keys(fresh).length) return; const timer = setTimeout(() => set((f) => Object.fromEntries(Object.entries(f).filter(([, at]) => Date.now() - at < 8000))), 8100); return () => clearTimeout(timer); }, [fresh]);
  return fresh;
}

/** Tasks in five columns, one for each stage. Cards can be dragged, or moved with their buttons. */
export function TaskBoard({ tasks, canMove, canEdit, onEdit, onAdd, brands, doneNote }: { brands?: boolean; doneNote?: string; tasks: Task[]; canMove: (t: Task) => boolean; canEdit: (t: Task) => boolean; onEdit: (t: Task) => void; onAdd?: () => void }) {
  const { find, me } = useSession(); const { move, busy, box } = useMove(); const rights = useRights(); const [drag, setDrag] = useState<Task | null>(null); const [over, setOver] = useState<Status | null>(null); const [all, setAll] = useState(false); const board = useGlide<HTMLDivElement>(); const fresh = useFresh(tasks);
  const drop = { todo: 'Drop to move back', doing: drag?.status === 'done' ? 'Drop to reopen' : drag?.status === 'todo' ? 'Drop to start' : 'Drop to carry on', changes: 'Drop to ask for changes', review: 'Drop to send for review', done: drag?.status === 'review' ? 'Drop to approve' : 'Drop to finish' };
  const empty = { todo: 'Nothing waiting to start.', doing: 'Nothing in progress.', changes: 'No changes asked for.', review: 'Nothing to review.', done: doneNote ?? 'Finished tasks land here.' };
  const fits = (s: Status) => !!drag && drag.status !== s && canGo(drag, rights(drag).check).includes(s);
  // Empty stages stay narrow, so the ones with work have room.
  const wide = STATUSES.map((s) => tasks.some((t) => t.status === s) ? 'minmax(var(--col, 192px), 1fr)' : 'minmax(132px, .55fr)').join(' ');
  return <><div className="board" ref={board} style={{ '--cols': wide } as CSSProperties}>{STATUSES.map((s) => {
    const I = STATUS_ICON[s]; const list = tasks.filter((t) => t.status === s).sort((a, b) => s === 'done' ? (b.completedAt?.toMillis() ?? 0) - (a.completedAt?.toMillis() ?? 0) : a.dueDate.localeCompare(b.dueDate)); const shown = s === 'done' && !all ? list.slice(0, 5) : list;
    return <section key={s} aria-label={`${statusText[s]}, ${list.length}`} className={`column s-${s}${list.length ? '' : ' bare'}${fits(s) ? over === s ? ' can-drop over' : ' can-drop' : ''}`}
      onDragOver={(e) => { if (fits(s)) { e.preventDefault(); setOver(s); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={(e) => { e.preventDefault(); if (drag && fits(s) && !busy) move(drag, s); setDrag(null); setOver(null); }}>
      <header><I size={19} strokeWidth={2.3} aria-hidden="true" /><h3>{statusText[s]}</h3><span className="n pop" key={list.length}>{list.length}</span></header>
      <ul>{shown.map((t) => { const who = find(t.assigneeId), can = canMove(t); return <li key={t.id} data-glide={t.id} className={`task ${t.status}${fresh[t.id] ? ' fresh' : ''}${!brands && t.assigneeId === me.id ? ' mine' : ''}${drag?.id === t.id ? ' dragging' : ''}`} draggable={can} onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.title); e.dataTransfer.effectAllowed = 'move'; setDrag(t); }} onDragEnd={() => { setDrag(null); setOver(null); }}>
        <TaskCheck t={t} can={can} /><span className="lead">{fresh[t.id] && <span className="tag just">Just changed</span>}<TaskLink t={t}>{t.title}</TaskLink>{brands && <span className="under">{t.projectId && <BrandMark name={brandOf(t)} size="s" />}<span className="soft">{brandOf(t)}</span></span>}{(t.kind || t.platform || t.priority !== 'normal' || t.comments > 0 || stepsOf(t).length > 0) && <span className="under"><WorkTag t={t} />{t.priority !== 'normal' && <PriorityTag p={t.priority} />}<Extras t={t} /></span>}</span>{canEdit(t) && <button type="button" className="icon-btn" aria-label={`Edit ${t.title}`} title="Edit" onClick={() => onEdit(t)}><Pencil size={17} /></button>}
        <span className="task-info"><span className="who"><Avatar id={t.assigneeId} name={who?.name ?? t.assigneeName} dept={who?.departmentId} size="s" />{t.assigneeId === me.id ? 'You' : who?.name ?? t.assigneeName}{who?.active === false && s !== 'done' && <span className="late-text">has left, give this to someone else</span>}</span><Due date={t.dueDate} done={s === 'done'} /></span>
        {can && s !== 'done' && <TaskButtons t={t} />}</li>; })}</ul>
      {fits(s) ? <p className="drop-hint">{drop[s]}</p> : !list.length && <p className="column-empty">{empty[s]}</p>}{s === 'done' && list.length > 5 && <Btn small look="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</Btn>}
      {s === 'todo' && onAdd && <button type="button" className="add-card" onClick={onAdd}><Plus size={18} aria-hidden="true" />Add task</button>}</section>; })}</div>{box}</>;
}
/** Adds or edits a task. With `pick`, the person also chooses the brand, or agency work. */
export function TaskDialog({ p: fixed, task, pick, forId, onClose }: { p: Project | null; task?: Task; pick?: boolean; forId?: string; onClose: () => void }) {
  const { me, people, find } = useSession(); const { act, busy } = useAct(); const { list } = useProjects();
  const [pid, setPid] = useState(fixed?.id ?? ''); const p = pick ? list.find((x) => x.id === pid) ?? null : fixed;
  const brands = list.filter((x) => x.stage === 'active' && (me.role === 'management' || x.memberIds.includes(me.id))); const choice = (x: Project | null) => canGiveTo(x, me, people);
  const start = forId ?? (fixed && !fixed.memberIds.includes(me.id) ? '' : me.id);
  const [f, set] = useState({ title: task?.title ?? '', details: task?.details ?? '', assigneeId: task?.assigneeId ?? start, dueDate: task?.dueDate ?? '', priority: task?.priority ?? 'normal' as Priority, kind: task?.kind ?? '', platform: task?.platform ?? '' });
  const [tried, setTried] = useState(false); const [sure, setSure] = useState(false); const staff = choice(p);
  // A brand with chosen platforms offers only those.
  const placesOf = (x: Project | null) => x?.platforms?.length ? PLATFORMS.filter((y) => x.platforms.includes(y)) : PLATFORMS; const places = [...new Set([...placesOf(p), ...(f.platform ? [f.platform] : [])])], work = workOf(f.kind);
  const [withSteps, setWithSteps] = useState(true);
  // Someone who cannot approve creative work cannot turn it into another type either.
  const kept = !!task?.projectId && CHECKED.includes(task.kind) && !taskRights(p ?? undefined, me, task).check, kinds = WORK.filter((w) => !kept || CHECKED.includes(w.id)), look = !!p && CHECKED.includes(f.kind) && !!f.assigneeId && !p.ownerIds.includes(f.assigneeId) && find(f.assigneeId)?.role !== 'management';
  const gone = task && !staff.some((x) => x.id === task.assigneeId); // Still theirs until someone picks a new person.
  const bad = { title: f.title.trim().length < 2 ? 'Say what needs doing.' : '', dueDate: !goodDay(f.dueDate) ? 'Choose a date.' : '', who: !f.assigneeId ? 'Choose a person.' : '' };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); if (bad.title || bad.dueDate || bad.who) return;
    const v = { ...f, title: f.title.trim(), details: f.details.trim() }, who = find(f.assigneeId) ?? { name: task?.assigneeName ?? '', managerId: null };
    if ((await act<unknown>(() => task ? editTask(db, me, task, v, who) : addTask(db, me, p, v, find(f.assigneeId)!, withSteps ? work?.steps : []), task ? 'Task saved' : f.assigneeId === me.id ? 'Task added' : `Task given to ${who.name}`)).ok) onClose();
  };
  if (sure && task) return <Confirm title="Delete this task?" text={<>"{task.title}" will be removed for everyone. This cannot be undone.</>} action="Delete task" danger busy={busy} onClose={() => setSure(false)} onYes={async () => { if ((await act(() => deleteTask(db, me, task), 'Task deleted')).ok) onClose(); }} />;
  return <Dialog title={task ? 'Edit task' : 'Add a task'} onClose={onClose}><form onSubmit={save} noValidate><div className="body">
    <Field label="Task" error={tried ? bad.title : ''}>{(a) => <input {...a} data-autofocus maxLength={160} value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} />}</Field>
    {pick && <Field label="Brand" hint={pid ? 'Only people already on this brand can be chosen.' : 'Choose a brand, or keep it as agency work.'}>{(a) => <select {...a} value={pid} onChange={(e) => { const x = list.find((y) => y.id === e.target.value) ?? null; setPid(x?.id ?? ''); set({ ...f, assigneeId: choice(x).some((y) => y.id === f.assigneeId) ? f.assigneeId : '', platform: placesOf(x).includes(f.platform) ? f.platform : '' }); }}><option value="">{AGENCY} (no brand)</option>{brands.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>}
    <div className="pair"><Field label="Type of work" optional>{(a) => <select {...a} value={f.kind} onChange={(e) => { const w = workOf(e.target.value); set({ ...f, kind: e.target.value, platform: f.platform || (w?.on && placesOf(p).includes(w.on) ? w.on : '') }); }}>{!kept && <option value="">Something else</option>}{WORK_GROUPS.filter((g) => kinds.some((w) => w.group === g)).map((g) => <optgroup key={g} label={g}>{kinds.filter((w) => w.group === g).map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</optgroup>)}</select>}</Field>
      <Field label="Platform" optional>{(a) => <select {...a} value={f.platform} onChange={(e) => set({ ...f, platform: e.target.value })}><option value="">Not for one platform</option>{places.map((x) => <option key={x}>{x}</option>)}</select>}</Field></div>
    {!task && work && <label className="with-steps"><input type="checkbox" checked={withSteps} onChange={() => setWithSteps(!withSteps)} /><span><b>Add the usual checklist</b><span className="soft">{work.steps.join(', ')}</span></span></label>}
    <div className="pair"><Field label="Who" error={tried ? bad.who : ''} hint={look ? 'The brand\'s manager approves this before it is completed.' : undefined}>{(a) => <select {...a} value={f.assigneeId} onChange={(e) => set({ ...f, assigneeId: e.target.value })}>{!f.assigneeId && <option value="">Choose a person</option>}{gone && <option value={task.assigneeId}>{find(task.assigneeId)?.name ?? task.assigneeName}{find(task.assigneeId)?.active && (!p || p.memberIds.includes(task.assigneeId)) ? '' : ' (no longer available)'}</option>}{staff.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === me.id ? ' (you)' : ''}</option>)}</select>}</Field>
      <Field label="Due date" error={tried ? bad.dueDate : ''} hint={p && f.dueDate > p.dueDate ? 'This is after the brand\'s plan ends.' : f.dueDate && f.dueDate < today() ? 'This date has passed.' : undefined}>{(a) => <input {...a} type="date" max="2099-12-31" value={f.dueDate} onChange={(e) => set({ ...f, dueDate: e.target.value })} />}</Field></div>
    <fieldset className="field prios"><legend>Priority</legend><div>{PRIORITIES.map((x) => <label key={x} className={`p-${x}${f.priority === x ? ' on' : ''}`}><input type="radio" name="priority" checked={f.priority === x} onChange={() => set({ ...f, priority: x })} /><Flag size={16} strokeWidth={2.4} aria-hidden="true" />{priorityText[x]}</label>)}</div></fieldset>
    <Field label="Details" optional>{(a) => <textarea {...a} rows={4} maxLength={3000} value={f.details} onChange={(e) => set({ ...f, details: e.target.value })} />}</Field></div>
    <footer>{task && <Btn look="quiet" className="push danger-text" onClick={() => setSure(true)}>Delete</Btn>}<Btn onClick={onClose}>Cancel</Btn><Btn type="submit" look="main" disabled={busy}>{task ? 'Save task' : 'Add task'}</Btn></footer></form></Dialog>;
}
