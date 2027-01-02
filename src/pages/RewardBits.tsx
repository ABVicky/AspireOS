import { CalendarClock, Check, Trophy } from 'lucide-react';
import { getDoc } from 'firebase/firestore';
import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { answerAsk, askTime, checkIn, dropAsk, taskRef } from '../data';
import { useDraft } from '../draft';
import { db } from '../firebase';
import { ago, dayText, goodDay, monthName, taskKey, today, toFinish } from '../lib';
import { useProjects, useTasksOf } from '../queries';
import { doneToday, useAsksForMe, useBoards, useMyChecks, useLeave, useMyAsks, useRules } from '../rewards';
import { AWARDS, isWorkday } from '../score';
import { useAct, useSession } from '../state';
import type { Ask, Project, Task } from '../types';
import { Avatar, Btn, Dialog, Field, FormEnd, MustNote, Panel } from '../ui';

const some = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** Once each working day: "my tasks are up to date". Late work needs a word on what is holding it up. */
export function DailyCheck() {
  const { me } = useSession(), { rules } = useRules(), { act, busy } = useAct(), on = !!rules && me.role !== 'management' && today() >= rules.checksFrom, day = today();
  const checks = useMyChecks(on, day.slice(0, 7)), leave = useLeave(on ? 'me' : null), asks = useMyAsks(on), work = useTasksOf(on ? me.id : null); const [why, setWhy] = useState<Record<string, string>>({}); const [tried, setTried] = useState(false);
  useDraft(!doneToday(checks.data) && work.data.some((t) => toFinish(t) && !!why[taskKey(t)]?.trim()));
  if (!on || checks.loading || leave.loading || asks.loading || work.loading || !isWorkday(day, rules, leave.data) || doneToday(checks.data)) return null;
  const open = work.data.filter((t) => ['todo', 'doing', 'changes'].includes(t.status)); if (!open.length) return null;
  const late = open.filter((t) => !t.own && t.dueDate < day && !asks.data.some((a) => a.status === 'open' && a.taskKey === taskKey(t))), short = (t: Task) => (why[taskKey(t)] ?? '').trim().length < 3;
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (late.some(short)) return; await act(() => checkIn(db, me, day, open.length, late.slice(0, 30).map((t) => `${t.title}: ${why[taskKey(t)].trim()}`.slice(0, 300))), 'Daily update saved'); };
  return <Panel id="daily" title="Your daily update"><form className={`daily${late.length ? '' : ' plain'}`} onSubmit={save} noValidate>
    <p>{late.length ? `You have ${some(open.length, 'open task')}. Say what is holding up the late ${late.length === 1 ? 'one' : 'ones'}, or ask for a new date.` : `You have ${some(open.length, 'open task')}. ${open.length === 1 ? 'Is its stage right?' : 'Is the stage of each one right?'}`}</p>
    {late.length > 0 && <ul>{late.map((t) => <li key={taskKey(t)}><Field must label={t.title} error={tried && short(t) ? 'Say what is holding it up.' : ''}>{(a) => <input {...a} maxLength={200} placeholder="What is holding it up?" value={why[taskKey(t)] ?? ''} onChange={(e) => setWhy({ ...why, [taskKey(t)]: e.target.value })} />}</Field><MoreTime t={t} /></li>)}</ul>}
    <Btn type="submit" look="main" disabled={busy}><Check size={17} aria-hidden="true" />{late.length ? 'Save update' : 'Yes, all up to date'}</Btn></form></Panel>;
}
/** Asks for a later due date. While it waits for an answer, the deadline is not held against the person. */
export function MoreTime({ t }: { t: Task }) {
  const { me } = useSession(), { rules } = useRules(), { list } = useProjects(), { act, busy } = useAct(), [open, setOpen] = useState(false), can = !!rules && !t.own && t.assigneeId === me.id && me.role !== 'management' && t.status !== 'done' && t.status !== 'review', asks = useMyAsks(can); if (!can || asks.loading) return null;
  const p = list.find((x) => x.id === t.projectId), a = asks.data.find((x) => x.status === 'open' && x.taskKey === taskKey(t));
  if (a) return <span className="asked"><CalendarClock size={16} aria-hidden="true" />Asked for {dayText(a.want)}<button type="button" className="text-btn" disabled={busy} onClick={() => act(() => dropAsk(db, a), 'Request taken back')}>Take back</button></span>;
  return <><Btn small className="more-time" onClick={() => setOpen(true)}><CalendarClock size={15} aria-hidden="true" />Ask for more time</Btn>{open && createPortal(<TimeDialog t={t} p={p} onClose={() => setOpen(false)} />, document.body)}</>;
}
function TimeDialog({ t, p, onClose }: { t: Task; p?: Project; onClose: () => void }) {
  const { me, find } = useSession(), { act, busy } = useAct(); const [want, setWant] = useState(''); const [why, setWhy] = useState(''); const [tried, setTried] = useState(false);
  const badDay = !goodDay(want) ? 'Choose a date.' : want <= t.dueDate || want < today() ? 'Choose a later date.' : '', badWhy = why.trim().length < 3 ? 'Say why you need more time.' : '', who = p ? p.ownerIds.filter((i) => i !== me.id).map((i) => p.members[i]?.name).join(' or ') : me.managerIds.map((i) => find(i)?.name).filter(Boolean).join(' or ');
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (badDay || badWhy) return; if ((await act(() => askTime(db, me, p, t, want, why.trim()), 'Request sent')).ok) onClose(); };
  return <Dialog title="Ask for more time" onClose={onClose}><form onSubmit={save} noValidate><div className="body"><MustNote /><p><b>{t.title}</b><br /><span className="soft">Due {dayText(t.dueDate)}. {who || 'Management'} will answer.</span></p>
    <Field must label="New date" error={tried ? badDay : ''}>{(a) => <input {...a} data-autofocus type="date" max="2099-12-31" value={want} onChange={(e) => setWant(e.target.value)} />}</Field>
    <Field must label="Why?" error={tried ? badWhy : ''}>{(a) => <textarea {...a} rows={3} maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} />}</Field></div><FormEnd onClose={onClose} off={busy}>Send request</FormEnd></form></Dialog>;
}
/** Requests for more time, waiting for this person. */
export function AskPanel() {
  const { rules } = useRules(), { me, find } = useSession(), l = useAsksForMe(!!rules), { act, busy } = useAct(); const [no, setNo] = useState<Ask | null>(null);
  const answer = (a: Ask, yes: boolean, words = '') => act(async () => { const s = await getDoc(taskRef(db, { projectId: a.projectId, id: a.taskId })); await answerAsk(db, me, a, yes, words, s.exists() ? { ...s.data(), id: s.id } as Task : null); }, yes ? `New date agreed: ${a.title}` : 'Answer sent');
  if (!l.length) return null;
  return <Panel id="asks" title="Requests for more time" turn side={<span className="count">{l.length}</span>}><ul className="rows asks">{[...l].sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)).map((a) => <li key={a.id} className="flat"><Avatar id={a.personId} name={a.personName} dept={find(a.personId)?.departmentId} />
    <span className="lead"><b>{a.personName} needs until {dayText(a.want)}</b><span className="soft">{a.title}{a.projectName && `, ${a.projectName}`}. Due {dayText(a.due)}. Asked {ago(a.createdAt)}</span><span>{a.why}</span></span>
    <span className="btns"><Btn small look="main" disabled={busy} onClick={() => answer(a, true)}>Agree</Btn><Btn small disabled={busy} onClick={() => setNo(a)}>Say no</Btn></span></li>)}</ul>
    {no && <WordsDialog title="Say no" text={`${no.personName} will see your reason.`} label="Reason" action="Send answer" busy={busy} onClose={() => setNo(null)} save={async (w) => (await answer(no, false, w)).ok} />}</Panel>;
}
/** What this person is champion of now. */
export function WinnerBadge({ id }: { id: string }) {
  const { rules } = useRules(), b = useBoards(!!rules).data.find((x) => Object.keys(x.winners).length), won = AWARDS.filter(([a]) => b?.winners[a] === id);
  return <>{won.map(([a, name]) => <span key={a} className="tag award" title={b && monthName(b.id)}><Trophy size={14} aria-hidden="true" />{name}</span>)}</>;
}
/** One mandatory reason, then the action. */
function WordsDialog({ title, text, label, action, busy, save, onClose }: { title: string; text: string; label: string; action: string; busy: boolean; save: (words: string) => Promise<boolean>; onClose: () => void }) {
  const [w, setW] = useState(''); const [tried, setTried] = useState(false); const bad = w.trim().length < 3 ? 'Write a few words.' : '';
  return createPortal(<Dialog title={title} onClose={onClose}><form noValidate onSubmit={async (e) => { e.preventDefault(); setTried(true); if (!bad && await save(w.trim())) onClose(); }}><div className="body"><p>{text}</p><Field must label={label} error={tried ? bad : ''}>{(a) => <textarea {...a} data-autofocus rows={3} maxLength={450} value={w} onChange={(e) => setW(e.target.value)} />}</Field></div><FormEnd onClose={onClose} off={busy}>{action}</FormEnd></form></Dialog>, document.body);
}
