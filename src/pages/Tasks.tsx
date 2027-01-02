import { Check, ChevronDown, CircleCheckBig, CirclePlay, Eye, Flag, ListChecks, ListTodo, LockKeyhole, MessageSquare, Pencil, PencilLine, Play, Plus, RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Timestamp } from 'firebase/firestore';
import { addTask, deleteTask, editTask, setTaskStatus, shareTask } from '../data';
import { db } from '../firebase';
import { AGENCY, brandOf, canGiveTo, canGo, goodDay, judges, mustSend, PRIORITIES, priorityText, STATUSES, statusText, stepsOf, taskAt, taskRights, today, taskKey } from '../lib';
import { calm, Slide, useGlide, usePhone } from '../motion';
import { useProjects, useRights } from '../queries';
import { useRules } from '../rewards';
import { SIZES } from '../score';
import { useAct, useSession } from '../state';
import type { Priority, Project, Size, Status, Task } from '../types';
import { initials, Avatar, BrandMark, Btn, CancelBtn, Confirm, Dialog, Due, DueChip, Field, MustNote, PlatformMark } from '../ui';
import { isOwn, needsCheck, ownKinds, PLATFORMS, WORK, workOf } from '../work';
import { finishWord, MoveDialog } from './Review';

/** What this person just moved, so only other people's changes are pointed out. */
const myMoves = new Map<string, Status>();
/** Tasks in different brands can share an id, so the brand is part of the key. */
const keyOf = (t: Task) => taskKey(t);
const said = (t: Task, s: Status) => `${s === 'done' ? t.status === 'review' ? 'Approved' : 'Done' : s === 'review' ? 'Sent for review' : s === 'changes' ? 'Changes asked for' : s === 'doing' ? t.status === 'todo' ? 'Started' : 'Back in progress' : 'Moved back'}: ${t.title}`;
/** Moves tasks along the board. Sending for review and asking for changes first ask for a few words, so put `box` on the page.
 * `quick` is for the board itself: cards there always move at once, with nothing in the way. */
export function useMove(quick = false) {
  const { me } = useSession(); const { act, busy } = useAct(); const rights = useRights(); const [ask, setAsk] = useState<{ t: Task; to: 'review' | 'changes' } | null>(null);
  const put = (t: Task, s: Status, words = '', fair = true) => {
    myMoves.set(keyOf(t), s);
    // A review step leaves a comment, and a comment stays. Reopened work may need approval again. So neither offers Undo.
    // Only a manager can put work back in changes.
    const undo = words || t.status === 'changes' && !rights(t).check || t.status === 'done' && mustSend(t, rights(t).check) ? undefined : () => { myMoves.set(keyOf(t), t.status); return setTaskStatus(db, me, { ...t, status: s, ...(s === 'review' && !t.firstSent ? { firstSent: Timestamp.now() } : {}), ...(s === 'changes' ? { returns: (t.returns ?? 0) + 1 } : {}) }, t.status, '', { undo: true }); };
    return act(() => setTaskStatus(db, me, t, s, words, { fair }), said(t, s), undo);
  };
  const move = (t: Task, s: Status) => {
    const to = s === 'done' && mustSend(t, rights(t).check) ? 'review' : s;
    if (!quick && (to === 'review' || to === 'changes')) setAsk({ t, to }); else void put(t, to, to === 'done' && t.status === 'review' ? 'Approved.' : '');
  };
  return { busy, move, box: ask && <MoveDialog t={ask.t} to={ask.to} busy={busy} onClose={() => setAsk(null)} save={async (words, fair) => (await put(ask.t, ask.to, words, fair)).ok} /> };
}
/** The circle in front of a task: press to finish it or send it for review, press again to reopen. Half full means in progress. */
export function TaskCheck({ t, can, quick }: { t: Task; can: boolean; quick?: boolean }) {
  const { move, busy, box } = useMove(quick); const check = useRights()(t).check, done = t.status === 'done', word = done ? 'Reopen' : finishWord(t, check)[1];
  const art = <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path className="half" d="M12 6a6 6 0 0 1 0 12z" /><path className="dots" d="M8 12h.01M12 12h.01M16 12h.01" /><path className="tick" pathLength="1" d="m7.5 12.4 3 3 6-6.6" /></svg>;
  // Under review, the answer has its own buttons.
  if (!can || t.status === 'review') return <span className={`check s-${t.status} fixed`}>{art}<span className="sr">{statusText[t.status]}</span></span>;
  return <><button type="button" className={`check s-${t.status}`} disabled={busy} title={word} aria-label={`${word}: ${t.title}`} onClick={() => move(t, done ? 'doing' : 'done')}>{art}</button>{box}</>;
}
/** The next step for a task. Finishing work that needs no review is the circle's job. */
export function TaskButtons({ t, card }: { t: Task; card?: boolean }) {
  const { move, busy, box } = useMove(card); const check = useRights()(t).check;
  // A card shows only the next step. It can be moved back by dragging it, or from the open task.
  if (t.status === 'done' || card && t.status === 'doing' && !mustSend(t, check)) return null;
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
  // On a phone the stages do not fit on one line, so they become a list to choose from.
  if (usePhone()) return <><select className="stage-pick" aria-label="Status" value={t.status} disabled={busy} onChange={(e) => move(t, e.target.value as Status)}>{canGo(t, check).map((s) => <option key={s} value={s}>{statusText[s]}</option>)}</select>{box}</>;
  return <><div className="picker-row" role="group" aria-label="Status">{canGo(t, check).map((s) => { const I = STATUS_ICON[s]; return <button type="button" key={s} className={`s-${s}`} aria-pressed={t.status === s} disabled={busy} onClick={() => { if (t.status !== s) move(t, s); }}>{t.status === s && <I size={16} strokeWidth={2.4} aria-hidden="true" />}{statusText[s]}</button>; })}</div>{box}</>;
}
/** Opens a task's details over the current page. */
export function TaskLink({ t, children, look = 'task-name' }: { t: Task; children: ReactNode; look?: string }) {
  const { search } = useLocation(); const n = new URLSearchParams(search); n.set('task', taskAt(t));
  return <Link to={{ search: n.toString() }} draggable={false} className={look}>{children}</Link>;
}
/** What kind of work this is, and where it goes: a small sign, then "Reel" or "Blog article". */
export function WorkTag({ t, full }: { t: Task; full?: boolean }) {
  const w = workOf(t.kind); if (!w && !t.platform) return null;
  return <span className="work-tag" title={[w?.label, t.platform].filter(Boolean).join(', ')}>{t.platform && <PlatformMark name={t.platform} />}{w ? <span>{w.label}{t.platform && <span className={full ? '' : 'sr'}>{full ? ` for ${t.platform}` : `, ${t.platform}`}</span>}</span> : t.platform}</span>;
}
/** Marks a private task. */
const Lock = ({ t }: { t: Task }) => t.own ? <span className="extra" title="Only you can see this"><LockKeyhole size={15} aria-hidden="true" /><span className="sr">Only you can see this</span></span> : null;
function Extras({ t }: { t: Task }) {
  const steps = stepsOf(t), done = steps.filter((x) => x.d).length;
  return <><Lock t={t} />{steps.length > 0 && <span className="extra" title="Checklist"><ListChecks size={16} aria-hidden="true" /><span className="sr">Checklist </span>{done}/{steps.length}</span>}{t.comments > 0 && <span className="extra" title="Comments"><MessageSquare size={15} aria-hidden="true" />{t.comments}<span className="sr"> comments</span></span>}</>;
}
/** One line per task, for lists that mix brands. */
/** With `pick`, the whole row is a checkbox, and nothing else in it can be pressed. `pick.can` is false for a task this person cannot change. */
export function TaskRow({ t, canStatus, linked = true, who, pick }: { t: Task; canStatus: boolean; linked?: boolean; who?: boolean; pick?: { on: boolean; can: boolean; full: boolean; set: () => void } }) {
  const { find } = useSession(); const x = find(t.assigneeId);
  if (pick) return <li data-glide={keyOf(t)} className={`task-row picking ${t.status}${pick.on ? ' on' : ''}${pick.can ? '' : ' fixed'}`}><label><input type="checkbox" aria-label={`Select: ${t.title}`} checked={pick.on} disabled={!pick.can || pick.full && !pick.on} onChange={pick.set} />
    <span className="lead"><span className="task-name">{t.title}</span><span className="under"><span className="soft">{brandOf(t)}</span>{who && <span className="soft">{x?.name ?? t.assigneeName}</span>}{!pick.can && <span className="soft">{t.status === 'done' ? 'Finished' : 'You cannot change this task'}</span>}</span></span>{t.priority !== 'normal' && <PriorityTag p={t.priority} />}<Due date={t.dueDate} done={t.status === 'done'} /></label></li>;
  return <li data-glide={keyOf(t)} className={`task-row ${t.status}`}><TaskCheck t={t} can={canStatus} />
    <span className="lead"><TaskLink t={t}>{t.title}</TaskLink><span className="under">{t.projectId && <BrandMark id={t.projectId} name={brandOf(t)} size="s" />}{linked && t.projectId ? <Link to={`/projects/${t.projectId}`} className="soft">{brandOf(t)}</Link> : <span className="soft">{brandOf(t)}</span>}<WorkTag t={t} /><Extras t={t} />{who && <span className="who"><Avatar id={t.assigneeId} name={x?.name ?? t.assigneeName} dept={x?.departmentId} size="s" />{x?.name ?? t.assigneeName}</span>}</span></span>
    {t.status !== 'todo' && t.status !== 'done' && <StatusTag s={t.status} />}{t.priority !== 'normal' && <PriorityTag p={t.priority} />}<Due date={t.dueDate} done={t.status === 'done'} />{canStatus && <TaskButtons t={t} />}</li>;
}

/** Ids of tasks someone else has just moved or added. Each one is pointed out for a few seconds. */
function useFresh(tasks: Task[]) {
  const { me } = useSession(); const was = useRef<Map<string, Status> | null>(null); const [fresh, set] = useState<Record<string, number>>({});
  useEffect(() => {
    const before = was.current; was.current = new Map(tasks.map((t) => [keyOf(t), t.status])); if (!before) return;
    const news = tasks.filter((t) => before.has(keyOf(t)) ? before.get(keyOf(t)) !== t.status && myMoves.get(keyOf(t)) !== t.status : t.createdBy !== me.id && Date.now() - (t.createdAt?.toMillis() ?? 0) < 120000).map(keyOf); // A board can open with a few tasks and load the rest, so only truly new ones count.
    tasks.forEach((t) => { if (before.get(keyOf(t)) !== t.status) myMoves.delete(keyOf(t)); });
    if (news.length) set((f) => ({ ...f, ...Object.fromEntries(news.map((id) => [id, Date.now()])) }));
  }, [tasks, me.id]);
  useEffect(() => { if (!Object.keys(fresh).length) return; const timer = setTimeout(() => set((f) => Object.fromEntries(Object.entries(f).filter(([, at]) => Date.now() - at < 8000))), 8100); return () => clearTimeout(timer); }, [fresh]);
  return fresh;
}

/** How much of a task's checklist is done. */
function Steps({ t }: { t: Task }) {
  const steps = stepsOf(t), done = steps.filter((x) => x.d).length; if (!steps.length) return null;
  return <span className="ticks" title={`Checklist: ${done} of ${steps.length} done`}><span className="two" aria-hidden="true"><i className="k-done" style={{ '--v': done / steps.length } as CSSProperties} /></span><span className="sr">Checklist </span>{done}/{steps.length}</span>;
}
/** Tasks in five columns, one for each stage. Cards can be dragged, or moved with their buttons. Every stage is always open; on a narrower screen they wrap into rows. */
export function TaskBoard({ tasks: every, canMove, canEdit, onEdit, onAdd, brands, doneDays, doneWait }: { brands?: boolean; doneDays?: number; doneWait?: boolean; tasks: Task[]; canMove: (t: Task) => boolean; canEdit: (t: Task) => boolean; onEdit: (t: Task) => void; onAdd?: () => void }) {
  const { find, me } = useSession(); const { move, busy } = useMove(true); const rights = useRights(); const [drag, setDrag] = useState<Task | null>(null); const [over, setOver] = useState<Status | null>(null); const [all, setAll] = useState(false); const board = useGlide<HTMLDivElement>(); const fresh = useFresh(every);
  // Pressing a face shows only that person's tasks.
  const [picked, setOnly] = useState(''); const faces = [...new Map(every.map((t) => [t.assigneeId, find(t.assigneeId)?.name ?? t.assigneeName]))].sort((a, b) => Number(b[0] === me.id) - Number(a[0] === me.id) || a[1].localeCompare(b[1])); const only = faces.some(([id]) => id === picked) ? picked : ''; const tasks = only ? every.filter((t) => t.assigneeId === only) : every;
  const drop = { todo: 'Drop to move back', doing: drag?.status === 'done' ? 'Drop to reopen' : drag?.status === 'todo' ? 'Drop to start' : 'Drop to carry on', changes: 'Drop to ask for changes', review: 'Drop to send for review', done: drag?.status === 'review' ? 'Drop to approve' : 'Drop to finish' };
  const empty = { todo: 'Nothing waiting to start.', doing: 'Nothing in progress.', changes: 'No changes asked for.', review: 'Nothing to review.', done: doneWait ? 'Loading finished tasks.' : doneDays ? `Nothing finished in the last ${doneDays} days.` : 'Finished tasks land here.' };
  const fits = (s: Status) => !!drag && drag.status !== s && canGo(drag, rights(drag).check).includes(s);
  // On a phone one stage shows at a time. Press a stage, or swipe, to see the next one.
  const phone = usePhone(); const [stage, setStage] = useState<Status | null>(null); const bar = useRef<HTMLDivElement>(null); const from = useRef<{ x: number; y: number } | null>(null);
  const at = stage ?? STATUSES.find((s) => s !== 'done' && tasks.some((t) => t.status === s)) ?? 'todo';
  const goTo = (s: Status) => { setStage(s); requestAnimationFrame(() => { const el = bar.current?.querySelector<HTMLElement>('[aria-pressed=true]'), row = el?.parentElement; if (el && row) row.scrollTo({ left: el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' }); }); };
  const swipe = phone ? { onTouchStart: (e: React.TouchEvent) => { from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }, onTouchEnd: (e: React.TouchEvent) => { const a = from.current, b = e.changedTouches[0]; from.current = null; if (!a) return; const x = b.clientX - a.x, y = b.clientY - a.y, to = STATUSES[STATUSES.indexOf(at) + (x < 0 ? 1 : -1)]; if (Math.abs(x) > 70 && Math.abs(y) < 45 && a.x > 24 && a.x < innerWidth - 24 && to) goTo(to); } } : {};
  return <>{faces.length > 1 && faces.length < 13 && <div className="only-who" role="group" aria-label="Show one person's tasks"><button type="button" className="all" aria-pressed={!only} onClick={() => setOnly('')}>Everyone</button>{faces.map(([id, name]) => <button type="button" key={id} aria-pressed={only === id} aria-label={`Only ${id === me.id ? 'my tasks' : name}${find(id)?.photo ? '' : `, ${initials(name)}`}`} title={id === me.id ? 'You' : name} onClick={() => setOnly(only === id ? '' : id)}><Avatar id={id} name={name} dept={find(id)?.departmentId} size="s" /></button>)}{only && <span className="soft" role="status">{only === me.id ? 'Only you' : `Only ${find(only)?.name ?? 'this person'}`}</span>}</div>}{phone && <div ref={bar}><Slide swap className="tabs show stage-tabs" role="group" aria-label="Stage">{STATUSES.map((s) => { const n = tasks.filter((t) => t.status === s).length; return <button type="button" key={s} aria-pressed={s === at} onClick={() => goTo(s)}>{statusText[s]} <span>{n}</span></button>; })}</Slide></div>}<div className={drag ? 'board moving' : 'board'} ref={board} {...swipe}>{(phone ? [at] : STATUSES).map((s) => {
    const I = STATUS_ICON[s]; const list = tasks.filter((t) => t.status === s).sort((a, b) => s === 'done' ? (b.completedAt?.toMillis() ?? 0) - (a.completedAt?.toMillis() ?? 0) : a.dueDate.localeCompare(b.dueDate)); const shown = s === 'done' && !all ? list.slice(0, 5) : list;
    return <section key={s} aria-label={`${statusText[s]}, ${list.length}`} className={`column s-${s}${list.length ? '' : ' bare'}${drag?.status === s ? ' home' : ''}${fits(s) ? over === s ? ' can-drop over' : ' can-drop' : ''}`}
      onDragOver={(e) => { if (fits(s)) { e.preventDefault(); setOver(s); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={(e) => { e.preventDefault(); if (drag && fits(s) && !busy) move(drag, s); setDrag(null); setOver(null); }}>
      <header><h3 className={`tag s-${s}`}><I size={16} strokeWidth={2.4} aria-hidden="true" />{statusText[s]}</h3><span className="n pop" key={list.length}>{list.length}</span></header>
      {s === 'done' && !!doneDays && list.length > 0 && <p className="soft lately">Last {doneDays} days</p>}{fits(s) && <p className="drop-hint">{drop[s]}</p>}
      <ul>{shown.map((t) => { const who = find(t.assigneeId), can = canMove(t), name = who?.name ?? t.assigneeName, [first, ...rest] = name.split(' '), typed = !!(workOf(t.kind) || t.platform), done = s === 'done', top = !done && (brands ? !!t.projectId : typed), urgent = !done && t.priority !== 'normal'; return <li key={keyOf(t)} data-glide={keyOf(t)} className={`task ${t.status}${top ? '' : ' no-top'}${fresh[keyOf(t)] ? ' fresh' : ''}${!brands && t.assigneeId === me.id ? ' mine' : ''}${!!drag && keyOf(drag) === keyOf(t) ? ' dragging' : ''}`} draggable={can && !phone} onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.title); e.dataTransfer.effectAllowed = 'move'; const el = e.currentTarget; el.classList.add('lift'); requestAnimationFrame(() => el.classList.remove('lift')); setDrag(t); }} onDragEnd={() => { setDrag(null); setOver(null); }}>
        {fresh[keyOf(t)] && <span className="tag just">Just changed</span>}
        {(top || urgent) && <span className="card-top">{top && (brands ? <><BrandMark id={t.projectId} name={brandOf(t)} size="s" /><span className="soft">{brandOf(t)}</span></> : <WorkTag t={t} />)}{urgent && <PriorityTag p={t.priority} />}</span>}
        {canEdit(t) && <button type="button" className="icon-btn" aria-label={`Edit ${t.title}`} title="Edit" onClick={() => onEdit(t)}><Pencil size={16} /></button>}
        <span className="card-title"><TaskCheck t={t} can={can} quick /><TaskLink t={t}>{t.title}</TaskLink></span>
        {!done && brands && typed && <span className="under"><WorkTag t={t} /></span>}{!done && <Steps t={t} />}
        <span className="task-info"><span className="who" title={name}><Avatar id={t.assigneeId} name={name} dept={who?.departmentId} size="s" /><span>{t.assigneeId === me.id ? 'You' : <>{first}{rest.length > 0 && <span className="sr"> {rest.join(' ')}</span>}</>}</span></span><Lock t={t} />{t.comments > 0 && !done && <span className="extra" title="Comments"><MessageSquare size={15} aria-hidden="true" />{t.comments}<span className="sr"> comments</span></span>}{!done && <DueChip date={t.dueDate} />}</span>
        {who?.active === false && s !== 'done' && <span className="late-text">{first} has left. Give this to someone else.</span>}
        {can && !done && <TaskButtons t={t} card />}</li>; })}</ul>
      {!fits(s) && !list.length && <p className="column-empty">{empty[s]}</p>}{s === 'done' && list.length > 5 && <Btn small look="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</Btn>}
      {s === 'todo' && onAdd && <button type="button" className="add-card" onClick={onAdd}><Plus size={18} aria-hidden="true" />Add task</button>}</section>; })}</div></>;
}
/** Agency work in the brand list, which is a choice like any other. */
const OWN_WORK = 'agency';
/** Types of work inside a select, in their groups. */
export const KindOptions = ({ kinds }: { kinds: { id: string; label: string; group: string }[] }) => <>{[...new Set(kinds.map((w) => w.group))].map((g) => <optgroup key={g} label={g}>{kinds.filter((w) => w.group === g).map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}</optgroup>)}</>;
/** Adds or edits a task. With `pick`, the person also chooses the brand, or agency work. It starts on `p` or `brand`, or on nothing, so agency work is never chosen by accident. */
export function TaskDialog({ p: fixed, task, pick, brand = '', forId, onClose }: { p: Project | null; task?: Task; pick?: boolean; brand?: string; forId?: string; onClose: () => void }) {
  const { me, people, find } = useSession(); const { act, busy } = useAct(); const { list } = useProjects();
  const [pid, setPid] = useState(fixed?.id ?? (brand === OWN_WORK || list.some((x) => x.id === brand && x.stage === 'active') ? brand : '')), [first] = useState(pid); const p = pick ? list.find((x) => x.id === pid) ?? null : fixed;
  const brands = list.filter((x) => x.stage === 'active' && (me.role === 'management' || x.memberIds.includes(me.id))); const choice = (x: Project | null) => canGiveTo(x, me, people);
  const start = p && !choice(p).some((x) => x.id === (forId ?? me.id)) ? '' : forId ?? me.id;
  const [f, set] = useState({ title: task?.title ?? '', details: task?.details ?? '', assigneeId: task?.assigneeId ?? start, dueDate: task?.dueDate ?? '', priority: task?.priority ?? 'normal' as Priority, kind: task?.kind ?? '', platform: task?.platform ?? '', size: task?.size ?? 'medium' as Size }); const [began] = useState(() => JSON.stringify(f)); const { rules } = useRules();
  const [tried, setTried] = useState(false); const [sure, setSure] = useState(false); const staff = choice(p);
  // A brand with chosen platforms offers only those.
  const placesOf = (x: Project | null) => x?.platforms?.length ? PLATFORMS.filter((y) => x.platforms.includes(y)) : PLATFORMS; const places = [...new Set([...placesOf(p), ...(f.platform ? [f.platform] : [])])], work = workOf(f.kind);
  const [withSteps, setWithSteps] = useState(true);
  // Someone who cannot approve creative work cannot turn it into another type either.
  const kept = !!task?.projectId && needsCheck(task.kind) && !taskRights(p ?? undefined, me, task).check, kinds = [...ownKinds(p).concat(isOwn(f.kind) ? f.kind : []).filter((x, i, l) => l.indexOf(x) === i).map((x) => workOf(x)!), ...WORK].filter((w) => !kept || needsCheck(w.id)), alone = f.assigneeId === me.id && (!task || !!task.own), look = !alone && !!p && needsCheck(f.kind) && !!f.assigneeId && !p.ownerIds.includes(f.assigneeId) && find(f.assigneeId)?.role !== 'management';
  // How big the work is counts towards the score, so only a manager of the work sets it.
  const judge = task && !task.own ? judges(p ?? undefined, me, task) : !alone && me.role === 'management' || !!f.assigneeId && f.assigneeId !== me.id;
  const gone = task && !staff.some((x) => x.id === task.assigneeId); // Still theirs until someone picks a new person.
  const bad = { title: f.title.trim().length < 2 ? 'Say what needs doing.' : '', dueDate: !goodDay(f.dueDate) ? 'Choose a date.' : '', who: !f.assigneeId ? 'Choose a person.' : '', brand: pick && !pid ? `Choose a brand, or ${AGENCY.toLowerCase()}.` : '' };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setTried(true); if (Object.values(bad).some(Boolean)) return;
    const v = { ...f, size: judge ? f.size : 'medium' as Size, title: f.title.trim(), details: f.details.trim() }, who = find(f.assigneeId) ?? { name: task?.assigneeName ?? '', managerIds: [] };
    if ((await act<unknown>(() => task?.own && !alone ? shareTask(db, me, p, task, v, find(f.assigneeId)!) : task ? editTask(db, me, task, v, who, judge) : addTask(db, me, p, v, find(f.assigneeId)!, withSteps ? work?.steps : []), alone ? task ? 'Task saved' : 'Task added. Only you can see it' : task && !task.own ? 'Task saved' : `Task given to ${who.name}`)).ok) onClose();
  };
  if (sure && task) return <Confirm title="Delete this task?" text={<>"{task.title}" will be removed{task.own ? '' : ' for everyone'}. This cannot be undone.</>} action="Delete task" danger busy={busy} onClose={() => setSure(false)} onYes={async () => { if ((await act(() => deleteTask(db, me, task), 'Task deleted')).ok) onClose(); }} />;
  return <Dialog title={task ? 'Edit task' : 'Add a task'} exact dirty={JSON.stringify(f) !== began || !!pick && pid !== first || !withSteps} onClose={onClose}><form onSubmit={save} noValidate><div className="body"><MustNote />
    <Field must label="Task" error={tried ? bad.title : ''}>{(a) => <input {...a} data-autofocus maxLength={160} value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} />}</Field>
    {pick && <Field must label="Brand" error={tried ? bad.brand : ''} hint={p ? 'Only people already on this brand can be chosen.' : undefined}>{(a) => <select {...a} value={pid} onChange={(e) => { const x = list.find((y) => y.id === e.target.value) ?? null; setPid(e.target.value); set({ ...f, assigneeId: choice(x).some((y) => y.id === f.assigneeId) ? f.assigneeId : '', platform: placesOf(x).includes(f.platform) ? f.platform : '', kind: isOwn(f.kind) && !ownKinds(x).includes(f.kind) ? '' : f.kind }); }}>{!pid && <option value="">Choose a brand</option>}<option value={OWN_WORK}>{AGENCY} (no brand)</option>{brands.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>}
    <div className="pair"><Field must label="Who" error={tried ? bad.who : ''} hint={alone ? 'Only you will see this task.' : task?.own ? 'It stops being private once you give it to someone.' : look ? 'The brand\'s manager approves this before it is completed.' : undefined}>{(a) => <select {...a} value={f.assigneeId} onChange={(e) => set({ ...f, assigneeId: e.target.value })}>{!f.assigneeId && <option value="">Choose a person</option>}{gone && <option value={task.assigneeId}>{find(task.assigneeId)?.name ?? task.assigneeName}{find(task.assigneeId)?.active && (!p || p.memberIds.includes(task.assigneeId)) ? '' : ' (no longer available)'}</option>}{staff.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === me.id ? ' (you)' : ''}</option>)}</select>}</Field>
      <Field must label="Due date" error={tried ? bad.dueDate : ''} hint={f.dueDate && f.dueDate < today() ? 'This date has passed.' : undefined}>{(a) => <input {...a} type="date" max="2099-12-31" value={f.dueDate} onChange={(e) => set({ ...f, dueDate: e.target.value })} />}</Field></div>
    <details className="more-options" open={!!task}><summary><ChevronDown size={18} aria-hidden="true" />More options<span className="soft">Type of work, platform, priority, details</span></summary><div>
    <div className="pair"><Field label="Type of work" optional>{(a) => <select {...a} value={f.kind} onChange={(e) => { const w = workOf(e.target.value); set({ ...f, kind: e.target.value, platform: f.platform || (w?.on && placesOf(p).includes(w.on) ? w.on : '') }); }}>{!kept && <option value="">Something else</option>}<KindOptions kinds={kinds} /></select>}</Field>
      <Field label="Platform" optional>{(a) => <select {...a} value={f.platform} onChange={(e) => set({ ...f, platform: e.target.value })}><option value="">Not for one platform</option>{places.map((x) => <option key={x}>{x}</option>)}</select>}</Field></div>
    {!task && !!work?.steps.length && <label className="with-steps"><input type="checkbox" checked={withSteps} onChange={() => setWithSteps(!withSteps)} /><span><b>Add the usual checklist</b><span className="soft">{work.steps.join(', ')}</span></span></label>}
    <fieldset className="field prios"><legend>Priority</legend><div>{PRIORITIES.map((x) => <label key={x} className={`p-${x}${f.priority === x ? ' on' : ''}`}><input type="radio" name="priority" checked={f.priority === x} onChange={() => set({ ...f, priority: x })} /><Flag size={16} strokeWidth={2.4} aria-hidden="true" />{priorityText[x]}</label>)}</div></fieldset>
    {rules && judge && <Field label="Size of the work" hint="Larger work weighs more in the reward score.">{(a) => <select {...a} value={f.size} onChange={(e) => set({ ...f, size: e.target.value as Size })}>{SIZES.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select>}</Field>}
    <Field label="Details" optional>{(a) => <textarea {...a} rows={4} maxLength={3000} value={f.details} onChange={(e) => set({ ...f, details: e.target.value })} />}</Field></div></details></div>
    <footer>{task && <Btn look="quiet" className="push danger-text" onClick={() => setSure(true)}>Delete</Btn>}<CancelBtn onClose={onClose} /><Btn type="submit" look="main" disabled={busy}>{task ? 'Save task' : 'Add task'}</Btn></footer></form></Dialog>;
}
