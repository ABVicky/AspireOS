import { Check, Eye, ExternalLink, PencilLine, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { collection, query, where } from 'firebase/firestore';
import { setPosted } from '../data';
import { db } from '../firebase';
import { ago, dayText, inReview, isPost, mustSend, today } from '../lib';
import { useProjects, useRights } from '../queries';
import { useRules } from '../rewards';
import { useAct, useLive, useSession } from '../state';
import type { Project, Status, Task, TaskComment } from '../types';
import { Btn, CancelBtn, Dialog, Field, FormEnd, Panel } from '../ui';
import { TaskRow, useMove } from './Tasks';

export const badLink = (s: string) => s.trim() && !/^https:\/\/.+/.test(s.trim()) ? 'Paste a full link that starts with https://' : '';
/** Sending work for review, or asking for changes. Both leave a comment, so the reason is never lost. */
export function MoveDialog({ t, to, save, busy, onClose }: { t: Task; to: 'review' | 'changes'; busy: boolean; save: (words: string, fair: boolean) => Promise<boolean>; onClose: () => void }) {
  const { find } = useSession(); const { list } = useProjects(); const [link, setLink] = useState(''); const [words, setWords] = useState(''); const [tried, setTried] = useState(false); const [fair, setFair] = useState(true); const { rules } = useRules(); const send = to === 'review';
  const p = list.find((x) => x.id === t.projectId), who = p ? p.ownerIds.map((i) => p.members[i]?.name).filter(Boolean).join(' or ') : (t.assigneeManagerIds ?? []).map((i) => find(i)?.name).filter(Boolean).join(' or ');
  const go = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (send ? badLink(link) : words.trim().length < 2) return; if (await save([words.trim() || (send ? 'Ready for review.' : ''), link.trim()].filter(Boolean).join('\n'), fair)) onClose(); };
  return createPortal(<Dialog title={send ? 'Send for review' : 'Ask for changes'} onClose={onClose}><form onSubmit={go} noValidate><div className="body">
    <p><b>{t.title}</b><br /><span className="soft">{send ? `${who ?? 'A manager'} will check it, then approve it or ask for changes.` : `It goes back to ${find(t.assigneeId)?.name ?? t.assigneeName} with your note.`}</span></p>
    {send && <Field label="Link to the work" optional hint="A Google Drive or Canva link, for example." error={tried ? badLink(link) : ''}>{(a) => <input {...a} data-autofocus type="url" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}</Field>}
    <Field label={send ? 'Note' : 'What should change?'} optional={send} must={!send} error={!send && tried && words.trim().length < 2 ? 'Say what should change.' : ''}>{(a) => <textarea {...a} data-autofocus={send ? undefined : true} rows={send ? 2 : 4} maxLength={1400} value={words} onChange={(e) => setWords(e.target.value)} />}</Field>
    {!send && rules && <label className="with-steps"><input type="checkbox" checked={!fair} onChange={() => setFair(!fair)} /><span><b>The brief or the client changed</b><span className="soft">Then this does not lower their reward score.</span></span></label>}</div>
    <FormEnd onClose={onClose} off={busy}>{send ? <><Send size={16} aria-hidden="true" />Send for review</> : 'Ask for changes'}</FormEnd></form></Dialog>, document.body);
}
/** Makes web links in a comment clickable. */
export const Words = ({ text }: { text: string }) => <>{text.split(/(https:\/\/[^\s]+)/).map((x, i) => i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer">{x}</a> : x)}</>;

/** At the top of an open task: what is being waited for, what was said, and the button for it. */
export function ReviewBox({ t, talk }: { t: Task; talk: TaskComment[] }) {
  const { me, find } = useSession(); const can = useRights()(t); const { move, busy, box } = useMove(); if (t.status !== 'review' && t.status !== 'changes') return null;
  // A card moved on the board has no note, so a note from an earlier round is not shown as if it were for this one.
  const note = talk.filter((c) => c.about).at(-1), last = note?.about === t.status && (t.status !== 'review' || !t.sentAt || !note.createdAt || note.createdAt.toMillis() >= t.sentAt.toMillis()) ? note : undefined, by = last && (last.authorId === me.id ? 'You' : find(last.authorId)?.name ?? last.authorName), asked = t.status === 'changes';
  return <section className={`review-box s-${t.status}`} aria-label={asked ? 'Changes asked for' : 'Review'}>{asked ? <PencilLine size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}<div className="lead">
      <b>{asked ? 'Changes needed' : can.check ? 'Waiting for your review' : 'With the manager for review'}</b>{last && <><span className="soft">{by}, {ago(last.createdAt)}</span><p className="words"><Words text={last.text} /></p></>}
      {asked ? can.move && <div className="btns"><Btn small look="main" disabled={busy} onClick={() => move(t, 'review')}><Send size={15} aria-hidden="true" />Send for review</Btn></div>
        : can.check && <div className="btns"><Btn small look="main" disabled={busy} onClick={() => move(t, 'done')}><Check size={16} aria-hidden="true" />Approve</Btn><Btn small disabled={busy} onClick={() => move(t, 'changes')}>Ask for changes</Btn></div>}</div>{box}</section>;
}
/** Every piece of work waiting for this person, from all the brands they manage. */
export function ReviewPanel({ list }: { list: Project[] }) {
  const [all, setAll] = useState(false), busy = list.filter((p) => inReview(p).length), n = busy.reduce((s, p) => s + inReview(p).length, 0); if (!n) return null;
  // Whole brands, until at least five pieces are showing.
  let sum = 0; const few = busy.filter((p) => { const go = sum < 5; sum += inReview(p).length; return go; });
  return <Panel id="review" title="Waiting for your review" turn side={<span className="count">{n}</span>}><ul className="tasks">{(all ? busy : few).map((p) => <ReviewRows key={p.id} pid={p.id} />)}</ul>{busy.length > few.length && <p className="pad"><Btn small look="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${n}`}</Btn></p>}</Panel>;
}
function ReviewRows({ pid }: { pid: string }) {
  const r = useLive<Task>(`review:${pid}`, () => query(collection(db, 'projects', pid, 'tasks'), where('status', '==', 'review')));
  return <>{[...r.data].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((t) => <TaskRow key={t.id} t={t} canStatus who />)}</>;
}

// ---------- posting ----------
/** Says a finished piece is live, with the link to it. */
export function PostDialog({ t, onClose }: { t: Task; onClose: () => void }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [link, setLink] = useState(t.liveLink); const [tried, setTried] = useState(false);
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (badLink(link)) return; if ((await act(() => setPosted(db, me, t, t.postedOn || today(), link.trim()), t.postedOn ? 'Link saved' : `Posted: ${t.title}`)).ok) onClose(); };
  return createPortal(<Dialog title={t.postedOn ? 'Change the live link' : 'Mark as posted'} onClose={onClose}><form onSubmit={save} noValidate><div className="body"><p><b>{t.title}</b><br /><span className="soft">{t.projectName}{t.platform && `, ${t.platform}`}</span></p>
    <Field label="Link to the live post" optional hint="It appears in the brand's monthly report." error={tried ? badLink(link) : ''}>{(a) => <input {...a} data-autofocus type="url" maxLength={500} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}</Field></div>
    <footer>{t.postedOn && <Btn look="quiet" className="push danger-text" disabled={busy} onClick={async () => { if ((await act(() => setPosted(db, me, t, '', ''), 'Marked as not posted')).ok) onClose(); }}>Not posted</Btn>}<CancelBtn onClose={onClose} /><Btn type="submit" look="main" disabled={busy}>{t.postedOn ? 'Save link' : 'Mark posted'}</Btn></footer></form></Dialog>, document.body);
}
/** Posted or not, with the button for it. Shown only for finished work that goes live. */
export function Posted({ t }: { t: Task }) {
  const can = useRights()(t).post; const [open, setOpen] = useState(false);
  return <span className="posted">{t.postedOn ? <><span className="tag s-done"><Check size={15} strokeWidth={2.6} aria-hidden="true" />Posted</span>{t.liveLink && <a className="btn quiet small" href={t.liveLink} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true" />See post<span className="sr">: {t.title}</span></a>}{can && <button type="button" className="icon-btn" title={t.liveLink ? 'Change link' : 'Add the link'} aria-label={`${t.liveLink ? 'Change' : 'Add'} the link: ${t.title}`} onClick={() => setOpen(true)}><PencilLine size={17} /></button>}</>
    : can ? <Btn small look="main" aria-label={`Mark posted: ${t.title}`} onClick={() => setOpen(true)}>Mark posted</Btn> : <span className="tag s-todo">Ready to post</span>}{open && <PostDialog t={t} onClose={() => setOpen(false)} />}</span>;
}
export const PostBox = ({ t }: { t: Task }) => t.projectId && isPost(t.kind) && t.status === 'done' ? <section aria-label="Live post"><h3>Live post{t.postedOn && <span className="soft"> posted {dayText(t.postedOn)}</span>}</h3><Posted t={t} /></section> : null;
/** The word for finishing, which depends on who is asking. */
export const finishWord = (t: Task, check: boolean): [Status, string] => t.status === 'review' && check ? ['done', 'Approve'] : mustSend(t, check) ? ['review', 'Send for review'] : ['done', 'Mark done'];
