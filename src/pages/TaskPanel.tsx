import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { CalendarDays, Flag, FolderKanban, Link2, LockKeyhole, Megaphone, Pencil, Plus, Send, UserRound, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { addComment, setSteps, taskRef } from '../data';
import { db } from '../firebase';
import { ago, brandOf, dayText, stepsOf, taskRights } from '../lib';
import { Glide } from '../motion';
import { useProjects } from '../queries';
import { useAct, useLive, useSession } from '../state';
import type { Step, Task, TaskComment } from '../types';
import { Avatar, Btn, Dialog, Due, Empty, fill, Loading, Problem } from '../ui';
import { PostBox, ReviewBox, Words } from './Review';
import { MoreTime } from './RewardBits';
import { PriorityTag, StatusPicker, StatusTag, TaskDialog, WorkTag } from './Tasks';

const ABOUT = { review: 'Sent for review', changes: 'Asked for changes', done: 'Approved' } as const;

/** Opens over any page when the address has ?task=. The same address can be shared with a colleague. */
export function TaskPanel() {
  const [sp, setSp] = useSearchParams(); const key = sp.get('task');
  if (!key) return null;
  return <Details key={key} at={key} onClose={() => setSp((s) => { const n = new URLSearchParams(s); n.delete('task'); return n; }, { replace: true })} />;
}
function Details({ at, onClose }: { at: string; onClose: () => void }) {
  const [pid, tid] = at.includes('~') ? at.split('~') : ['', at]; const { me, find } = useSession(); const { act, busy } = useAct(); const { list } = useProjects(); const own = pid === 'own', at_ = own ? { projectId: null, id: tid, own: true as const, assigneeId: me.id } : { projectId: pid || null, id: tid };
  const [t, setT] = useState<Task | null>(null); const [gone, setGone] = useState(false); const [edit, setEdit] = useState(false); const [line, setLine] = useState(''); const [words, setWords] = useState('');
  useEffect(() => tid ? onSnapshot(taskRef(db, at_), (s) => { setGone(!s.exists()); setT(s.exists() ? { ...s.data({ serverTimestamps: 'estimate' }), id: s.id, ...(own ? { own: true } : {}) } as Task : null); }, () => { setGone(true); setT(null); }) : setGone(true), [pid, tid, me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const talk = useLive<TaskComment>(t && !own ? `talk:${at}` : null, () => query(collection(taskRef(db, at_), 'comments'), orderBy('createdAt'), limit(200)));
  if (gone) return <Dialog title="Task not available" side onClose={onClose}><Empty>It may have been deleted or given to someone else.</Empty></Dialog>;
  if (!t) return <Dialog title="Task" side onClose={onClose}><Loading /></Dialog>;
  const p = list.find((x) => x.id === t.projectId), can = taskRights(p, me, t), who = find(t.assigneeId), steps = stepsOf(t), done = steps.filter((s) => s.d).length;
  const save = (next: Step[]) => act(() => setSteps(db, t, next));
  const addLine = async (e: FormEvent) => { e.preventDefault(); const text = line.trim(); if (!text || steps.length >= 30) return; setLine(''); if (!(await save([...steps, { id: crypto.randomUUID().slice(0, 8), t: text, d: false }])).ok) setLine(text); };
  const send = async (e: FormEvent) => { e.preventDefault(); const text = words.trim(); if (text && (await act(() => addComment(db, me, t, text))).ok) setWords(''); };
  return <Dialog title={t.title} side exact dirty={!!(words.trim() || line.trim())} onClose={onClose}><div className="body detail">
    <div className="detail-top">{can.move ? <StatusPicker t={t} /> : <StatusTag s={t.status} />}{can.edit && <Btn small onClick={() => setEdit(true)}><Pencil size={16} aria-hidden="true" />Edit task</Btn>}</div>
    <ReviewBox t={t} talk={talk.data} /><PostBox t={t} />
    <dl className="fields">
      <div><dt><FolderKanban size={17} aria-hidden="true" />Brand</dt><dd>{p ? <Link to={`/projects/${p.id}`}>{brandOf(t)}</Link> : brandOf(t)}</dd></div>
      {(t.kind || t.platform) && <div><dt><Megaphone size={17} aria-hidden="true" />Work</dt><dd><WorkTag t={t} full /></dd></div>}
      <div><dt><UserRound size={17} aria-hidden="true" />Assigned to</dt><dd className="who"><Avatar id={t.assigneeId} name={who?.name ?? t.assigneeName} dept={who?.departmentId} size="s" />{t.assigneeId === me.id ? 'You' : who?.name ?? t.assigneeName}</dd></div>
      <div><dt><CalendarDays size={17} aria-hidden="true" />Due date</dt><dd>{dayText(t.dueDate)} <Due date={t.dueDate} done={t.status === 'done'} short /> <MoreTime t={t} /></dd></div>
      <div><dt><Flag size={17} aria-hidden="true" />Priority</dt><dd><PriorityTag p={t.priority} /></dd></div>
      <div><dt><Link2 size={17} aria-hidden="true" />Given by</dt><dd>{t.createdBy === me.id ? 'You' : find(t.createdBy)?.name ?? t.createdByName}, {ago(t.createdAt)}</dd></div>
      {own && <div><dt><LockKeyhole size={17} aria-hidden="true" />Seen by</dt><dd>Only you</dd></div>}
    </dl>
    {t.details && <section><h3>Details</h3><p className="words">{t.details.split(/(https:\/\/[^\s<>"]+)/).map((x, i) => i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer">{x}</a> : x)}</p></section>}
    <section aria-label="Checklist"><h3>Checklist{steps.length > 0 && <span className="soft"> {done} of {steps.length} done</span>}</h3>
      {steps.length > 0 && <span className="bar" aria-hidden="true"><i style={fill(done / steps.length)} /></span>}
      <Glide as="ul" className="steps">{steps.map((s) => <li key={s.id} data-glide={s.id}><label className={s.d ? 'done' : ''}><input type="checkbox" checked={s.d} disabled={!can.move} onChange={() => save(steps.map((x) => x.id === s.id ? { ...x, d: !x.d } : x))} /><span>{s.t}</span></label>{can.move && <button type="button" className="icon-btn" aria-label={`Remove ${s.t}`} title="Remove" onClick={() => save(steps.filter((x) => x.id !== s.id))}><X size={16} /></button>}</li>)}</Glide>
      {can.move ? steps.length < 30 && <form className="one-line" onSubmit={addLine}><input aria-label="New checklist item" placeholder="Add a step" maxLength={200} value={line} onChange={(e) => setLine(e.target.value)} /><Btn type="submit" disabled={!line.trim()}><Plus size={17} aria-hidden="true" />Add</Btn></form> : !steps.length && <p className="soft">No steps yet.</p>}</section>
    {!own && <section aria-label="Comments"><h3>Comments</h3>{talk.error ? <Problem>{talk.error}</Problem> : talk.loading ? <Loading /> : !talk.data.length ? <p className="soft">{can.talk ? 'No comments yet. Ask a question or share a file link here.' : 'No comments yet.'}</p>
      : <Glide as="ul" className="talk">{talk.data.map((c) => <li key={c.id} data-glide={c.id}><Avatar id={c.authorId} name={find(c.authorId)?.name ?? c.authorName} dept={find(c.authorId)?.departmentId} size="s" open /><div><p><b>{find(c.authorId)?.name ?? c.authorName}</b> <span className="soft">{ago(c.createdAt)}</span>{c.about && <span className={`tag s-${c.about}`}>{ABOUT[c.about]}</span>}</p><p className="words"><Words text={c.text} /></p></div></li>)}</Glide>}
      {can.talk && <form className="one-line" onSubmit={send}><textarea aria-label="Write a comment" placeholder="Write a comment" rows={2} maxLength={2000} value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e); }} /><Btn type="submit" look="main" disabled={busy || !words.trim()}><Send size={16} aria-hidden="true" />Send</Btn></form>}</section>}
  </div>{edit && <TaskDialog task={t} p={p ?? null} onClose={() => setEdit(false)} />}</Dialog>;
}
