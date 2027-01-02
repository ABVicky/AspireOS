import { collectionGroup, query, where } from 'firebase/firestore';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { acceptRequest, cancelRequest, declineRequest, markSeen } from '../data';
import { db } from '../firebase';
import { ago } from '../lib';
import { useAct, useLive, useSession } from '../state';
import type { JoinRequest } from '../types';
import { Avatar, BrandMark, Btn, CancelBtn, Dialog, Empty, Field, Loading, Panel, PageTitle } from '../ui';

const ask = (r: JoinRequest) => r.kind === 'employee' ? 'wants you on this brand' : 'is asking for your help';
export function AnswerButtons({ r, onDone, later }: { r: JoinRequest; onDone?: () => void; later?: () => void }) {
  const { me } = useSession(); const { act, busy } = useAct(); const go = useNavigate(); const [no, setNo] = useState(false); const [why, setWhy] = useState('');
  return <><div className="btns"><Btn look="main" disabled={busy} onClick={async () => { if ((await act(() => acceptRequest(db, me, r), `You are on ${r.projectName}`)).ok) { onDone?.(); go(`/projects/${r.projectId}`); } }}>Accept</Btn><Btn disabled={busy} onClick={() => setNo(true)}>Decline</Btn>{later && <Btn look="quiet" onClick={later}>Decide later</Btn>}</div>
    {no && <Dialog title={`Decline ${r.projectName}?`} onClose={() => setNo(false)}><div className="body"><Field label={`Tell ${r.fromName} why`} optional hint="A short reason helps them ask the right person next.">{(a) => <textarea {...a} rows={3} maxLength={500} data-autofocus value={why} onChange={(e) => setWhy(e.target.value)} />}</Field></div>
      <footer><CancelBtn onClose={() => setNo(false)} /><Btn look="main" disabled={busy} onClick={async () => { if ((await act(() => declineRequest(db, me, r, why.trim()), 'Request declined')).ok) { setNo(false); onDone?.(); } }}>Decline request</Btn></footer></Dialog>}</>;
}
export function RequestCard({ r }: { r: JoinRequest }) {
  const { find } = useSession();
  return <li className="request"><Avatar id={r.fromId} name={r.fromName} dept={find(r.fromId)?.departmentId} open /><div className="lead"><p><b>{r.fromName}</b> {ask(r)}: <b>{r.projectName}</b></p><p className="soft meta"><span>Asked {ago(r.createdAt)}</span></p>{r.message && <blockquote>{r.message}</blockquote>}</div><AnswerButtons r={r} /></li>;
}
/** Tells a manager about a new brand, or an employee about a brand their manager put them on. */
function GivenPopup({ list }: { list: JoinRequest[] }) {
  const { find } = useSession(); const { act, busy } = useAct(); const go = useNavigate(); const r = list[0]; const own = r.kind === 'own';
  const seen = (then?: () => void) => act(() => markSeen(db, r)).then((x) => { if (x.ok) then?.(); });
  return <Dialog title={own ? 'A new brand for you' : 'You are on a new brand'} onClose={() => void seen()}><div className="body popup"><p className="from"><Avatar id={r.fromId} name={r.fromName} dept={find(r.fromId)?.departmentId} open /><span><b>{r.fromName}</b> {own ? 'made you the manager of' : 'added you to the team for'}</span></p>
    <div className="given"><BrandMark id={r.projectId} name={r.projectName} /><h3>{r.projectName}</h3></div><p className="soft">{own ? 'Choose your team, then plan the month.' : 'Your tasks for this brand will show in My tasks.'}</p></div><footer className="left"><Btn look="main" disabled={busy} onClick={() => void seen(() => go(`/projects/${r.projectId}`))}>Open brand</Btn><Btn look="quiet" disabled={busy} onClick={() => void seen()}>Later</Btn></footer></Dialog>;
}
/** Opens by itself when someone asks for you, or puts you on a brand. */
export function RequestPopup() {
  const { incoming, given, find } = useSession();
  const [later, setLater] = useState<string[]>(() => JSON.parse(sessionStorage.getItem('later') ?? '[]'));
  const key = (r: JoinRequest) => `${r.projectId}:${r.createdAt?.toMillis()}`;
  const r = incoming.find((x) => !later.includes(key(x))); if (!r) return given.length ? <GivenPopup key={given[0].projectId} list={given} /> : null;
  const wait = () => { const l = [...later, key(r)]; setLater(l); sessionStorage.setItem('later', JSON.stringify(l)); };
  return <Dialog key={key(r)} title="Someone needs you" onClose={wait}><div className="body popup"><p className="from"><Avatar id={r.fromId} name={r.fromName} dept={find(r.fromId)?.departmentId} open /><span><b>{r.fromName}</b> {ask(r)}</span></p>
    <h3>{r.projectName}</h3>{r.message && <blockquote>{r.message}</blockquote>}</div><footer className="left"><AnswerButtons r={r} later={wait} /></footer></Dialog>;
}
export function AnsweredRows({ list }: { list: JoinRequest[] }) {
  const { act, busy } = useAct();
  return <ul className="rows">{list.map((r) => <li key={r.projectId + r.toId} className="flat"><span className="lead"><span><b>{r.toName}</b> {r.status === 'accepted' ? 'joined' : 'declined'} <Link to={`/projects/${r.projectId}`}>{r.projectName}</Link></span>{r.declineReason && <span className="soft">"{r.declineReason}"</span>}</span><span className="soft">{ago(r.respondedAt)}</span><Btn small disabled={busy} onClick={() => act(() => markSeen(db, r))}>Dismiss</Btn></li>)}</ul>;
}
const word = { assigned: 'Added', pending: 'Waiting', accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled', removed: 'Removed' };
export function RequestsPage() {
  const { me, incoming } = useSession(); const { act, busy } = useAct();
  const sent = useLive<JoinRequest>(`out:${me.id}`, () => query(collectionGroup(db, 'requests'), where('fromId', '==', me.id)));
  const got = useLive<JoinRequest>(`in:${me.id}`, () => query(collectionGroup(db, 'requests'), where('toId', '==', me.id)));
  const by = (l: JoinRequest[]) => [...l].sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  const past = by(got.data.filter((r) => r.status !== 'pending')); const out = by(sent.data);
  return <><header className="page"><PageTitle>Requests</PageTitle></header>
    <Panel title="Waiting for your answer" turn={incoming.length > 0}>{incoming.length ? <ul className="requests">{incoming.map((r) => <RequestCard key={r.projectId} r={r} />)}</ul> : <Empty>Nothing to answer. When someone asks for your help, it shows up here and as a pop-up.</Empty>}</Panel>
    <Panel title="Sent by you">{sent.loading ? <Loading /> : out.length ? <ul className="rows">{out.map((r) => <li key={r.projectId + r.toId} className="flat"><span className="lead"><span><b>{r.toName}</b> for <Link to={`/projects/${r.projectId}`}>{r.projectName}</Link></span>{r.declineReason && <span className="soft">"{r.declineReason}"</span>}</span><span className="soft">{ago(r.createdAt)}</span><span className={`tag ${r.status}`}>{word[r.status]}</span>{r.status === 'pending' && <Btn small disabled={busy} onClick={() => act(() => cancelRequest(db, r), 'Request cancelled')}>Cancel request</Btn>}</li>)}</ul> : <Empty>You have not asked anyone yet. Open a brand to ask someone from another team to help.</Empty>}</Panel>
    {past.length > 0 && <Panel title="Answered before"><ul className="rows">{past.map((r) => <li key={r.projectId} className="flat"><span className="lead"><b>{r.projectName}</b><span className="soft">From {r.fromName}</span></span><span className="soft">{ago(r.respondedAt ?? r.createdAt)}</span><span className={`tag ${r.status}`}>{word[r.status]}</span></li>)}</ul></Panel>}</>;
}
