import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { collection, collectionGroup, doc, getDoc, onSnapshot, query, where, type Query } from 'firebase/firestore';
import { CircleCheckBig, TriangleAlert } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { claimInvite } from './data';
import { alive, auth, db, reconnect } from './firebase';
import { deptsOf, errorText, managersOf } from './lib';
import type { Department, JoinRequest, Person, PersonFields } from './types';

export interface Live<T> { data: T[]; loading: boolean; error: string }
interface Entry { state: Live<unknown>; users: Set<() => void>; stop: () => void; timer?: ReturnType<typeof setTimeout> }
const IDLE: Live<never> = { data: [], loading: false, error: '' }, LOADING: Live<never> = { data: [], loading: true, error: '' };
const lists = new Map<string, Entry>();
/** How long a list stays open after the last page using it closes. Going back to a page then shows it at once, without paying to read it again. */
const KEEP = 5 * 60_000;
function drop(key: string, e: Entry) { clearTimeout(e.timer); e.stop(); if (lists.get(key) === e) lists.delete(key); }
/** On sign in and sign out, so nobody sees lists from the person before. */
const dropAll = () => lists.forEach((e, key) => drop(key, e));
function follow(key: string, make: () => Query, tell: () => void) {
  let e = lists.get(key);
  if (!e) {
    const x: Entry = e = { state: LOADING, users: new Set(), stop: () => {} }; lists.set(key, x);
    const set = (state: Live<unknown>) => { x.state = state; x.users.forEach((f) => f()); };
    // The browser may already hold part of a list from another page. Half a list gives wrong numbers, so wait for all of it, but not for ever on a bad line.
    let wait = 0; const stop = onSnapshot(make(), { includeMetadataChanges: true }, (s) => {
      if (!s.metadata.fromCache && !s.metadata.hasPendingWrites) alive();
      if (!x.state.loading && !s.docChanges().length) return;
      const show = () => set({ data: s.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })), loading: false, error: '' });
      clearTimeout(wait); if (x.state.loading && s.metadata.fromCache && navigator.onLine) wait = window.setTimeout(show, 5000); else show();
    }, (err) => { clearTimeout(wait); if (!x.users.size) { drop(key, x); return; } console.error(key, err); set({ data: [], loading: false, error: errorText(err) }); });
    x.stop = () => { clearTimeout(wait); stop(); };
  }
  const mine = e; clearTimeout(mine.timer); mine.users.add(tell);
  return () => { mine.users.delete(tell); if (mine.users.size || lists.get(key) !== mine) return; if (mine.state.error) drop(key, mine); else mine.timer = setTimeout(() => drop(key, mine), KEEP); };
}
/** Live list from Firestore. Everything on screen that asks for the same `key` shares one connection; null means "not needed". */
export function useLive<T>(key: string | null, make: () => Query): Live<T> {
  const maker = useRef(make); maker.current = make;
  const join = useCallback((tell: () => void) => key === null ? () => {} : follow(key, () => maker.current(), tell), [key]);
  return useSyncExternalStore(join, () => (key === null ? IDLE : lists.get(key)?.state ?? LOADING) as Live<T>);
}

type Phase = 'loading' | 'signed-out' | 'verify' | 'no-access' | 'offline' | 'ready';
interface Session { phase: Phase; switchedOff: boolean; user: User | null; me: Person; people: Person[]; departments: Department[]; incoming: JoinRequest[]; answered: JoinRequest[]; given: JoinRequest[]; recheck: () => Promise<void>; again: () => void; leave: () => Promise<void>; deptName: (id: string | null) => string; /** All of someone's departments, in words. */ deptsName: (p: Pick<Person, 'departmentId' | 'alsoManages'>) => string; find: (id: string) => Person | undefined }
const Ctx = createContext<Session>(null!);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [me, setMe] = useState<Person | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => onAuthStateChanged(auth, (u) => { dropAll(); setUser(u); setMe(null); setPhase(!u ? 'signed-out' : u.emailVerified ? 'loading' : 'verify'); setTick((t) => t + 1); }), []);
  useEffect(() => {
    if (!user?.emailVerified) return;
    let stop = () => {}, gone = false;
    (async () => {
      try {
        if (!navigator.onLine) { setPhase('offline'); return; }
        // Right after confirming an email, the saved sign-in can still say "not confirmed". Refresh it.
        if (!(await user.getIdTokenResult()).claims.email_verified) await user.getIdToken(true);
        const mine = await getDoc(doc(db, 'users', user.uid));
        if (!mine.exists()) {
          const invite = await getDoc(doc(db, 'invites', user.email!.toLowerCase()));
          if (!invite.exists()) { if (!gone) setPhase('no-access'); return; }
          await claimInvite(db, user.uid, invite.data() as PersonFields);
        }
        if (gone) return;
        stop = onSnapshot(doc(db, 'users', user.uid), (s) => {
          const d = { ...s.data(), id: s.id } as Person, p = { ...d, managerIds: managersOf(d) };
          setMe(p); setPhase(p.active ? 'ready' : 'no-access');
        }, () => setPhase('no-access'));
      } catch (e) {
        // No answer is not the same as no access.
        if (['unavailable', 'auth/network-request-failed'].includes((e as { code?: string }).code ?? '')) { if (!gone) setPhase('offline'); return; }
        console.error(e); if (!gone) setPhase('no-access');
      }
    })();
    return () => { gone = true; stop(); };
  }, [user, tick]);

  const again = useCallback(() => { setPhase('loading'); setTick((t) => t + 1); }, []);
  // Wifi can be on without internet, and then the device never says it is back. So this also asks the site itself, every few seconds.
  useEffect(() => {
    if (phase !== 'offline') return; const ask = setInterval(() => { if (!document.hidden) fetch('/index.html', { cache: 'no-store' }).then((r) => { if (r.ok) again(); }, () => {}); }, 4000);
    addEventListener('online', again); return () => { clearInterval(ask); removeEventListener('online', again); };
  }, [phase, again]);
  const on = phase === 'ready' && me ? me.id : null;
  const people = useLive<Person>(on && `people:${on}`, () => collection(db, 'users'));
  const departments = useLive<Department>(on && `departments:${on}`, () => collection(db, 'departments'));
  const incoming = useLive<JoinRequest>(on && `in:${on}`, () => query(collectionGroup(db, 'requests'), where('toId', '==', on)));
  const sent = useLive<JoinRequest>(on && `out:${on}`, () => query(collectionGroup(db, 'requests'), where('fromId', '==', on)));

  const recheck = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload(); await auth.currentUser.getIdToken(true);
    setPhase(auth.currentUser.emailVerified ? 'loading' : 'verify'); setTick((t) => t + 1);
  }, []);
  const value = useMemo<Session>(() => {
    const byName = people.data.map((p) => ({ ...p, managerIds: managersOf(p) })).sort((a, b) => a.name.localeCompare(b.name)), byId = new Map(byName.map((p) => [p.id, p])), depts = new Map(departments.data.map((d) => [d.id, d.name]));
    return {
      phase: phase === 'ready' && (people.loading || departments.loading) ? 'loading' : phase,
      switchedOff: me?.active === false, user, me: me!, people: byName, departments: [...departments.data].sort((a, b) => a.order - b.order),
      incoming: incoming.data.filter((r) => r.status === 'pending').sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)),
      // Brands this person was put on, until they have seen it.
      given: incoming.data.filter((r) => r.status === 'assigned' && !r.seen),
      answered: sent.data.filter((r) => ['accepted', 'declined'].includes(r.status) && !r.seen),
      recheck, again, leave: () => signOut(auth),
      deptName: (id) => depts.get(id ?? '') ?? 'Management',
      deptsName: (p) => { const l = deptsOf(p).map((id) => depts.get(id)).filter(Boolean); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? 'Management'; },
      find: (id) => byId.get(id),
    };
  }, [phase, user, me, people, departments, incoming, sent, recheck, again]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// ---------- short messages after an action ----------
interface Note { id: number; text: string; bad: boolean; undo?: () => Promise<unknown> }
const Notes = createContext<(text: string, bad?: boolean, undo?: () => Promise<unknown>) => void>(() => {});
const Problems = createContext<Note[]>([]);
/** Errors on screen now. A dialog covers the page, so it shows them itself. */
export const useProblems = () => useContext(Problems);
export function NotesProvider({ children }: { children: ReactNode }) {
  const [list, set] = useState<Note[]>([]);
  const add = useCallback((text: string, bad = false, undo?: () => Promise<unknown>) => {
    const id = Date.now() + Math.random();
    set((l) => [...l.slice(-2), { id, text, bad, undo }]);
    setTimeout(() => set((l) => l.filter((n) => n.id !== id)), bad || undo ? 8000 : 3500);
  }, []);
  const bad = useMemo(() => list.filter((n) => n.bad), [list]);
  return <Notes.Provider value={add}><Problems.Provider value={bad}>{children}</Problems.Provider>
    <div className="notes" role="status" aria-live="polite">{list.map((n) => <div key={n.id} className={n.bad ? 'note bad' : 'note'}>{n.bad ? <TriangleAlert size={19} aria-hidden="true" /> : <CircleCheckBig size={19} aria-hidden="true" />}<span>{n.text}</span>
      {n.undo && <button type="button" onClick={async () => { set((l) => l.filter((x) => x.id !== n.id)); try { await n.undo!(); add('Undone'); } catch (e) { add(errorText(e), true); } }}>Undo</button>}</div>)}</div>
  </Notes.Provider>;
}
/** While a change is saving, how often to check that the connection still works, and when to give its button back while it goes on saving. */
const CHECK = 2000, LATE = 14_000;
/** Changes still on their way after that. Closing the page would lose them, so the browser asks first. */
let waiting = 0; const hold = (e: BeforeUnloadEvent) => e.preventDefault();
const wait = (n: number) => { waiting += n; if (waiting) addEventListener('beforeunload', hold); else removeEventListener('beforeunload', hold); };
/** `late`: still saving, so there is no value yet. It is already on screen and must not be sent again. */
type Done<T> = { ok: true; late?: false; value: T } | { ok: true; late: true; value?: undefined } | { ok: false };
/** Runs a change, blocks double clicks, and says what happened. The button never stays blocked for longer than LATE. */
export function useAct() {
  const say = useContext(Notes);
  const [busy, setBusy] = useState(false);
  const act = useCallback(async <T,>(fn: () => Promise<T>, done?: string, undo?: () => Promise<unknown>): Promise<Done<T>> => {
    if (!navigator.onLine) { say('No connection. Check your internet and try again.', true); return { ok: false }; }
    setBusy(true); let late = false, giveUp = 0; const began = Date.now(), stuck = window.setInterval(() => { if (Date.now() - began > 7000) reconnect(); }, CHECK);
    const job = fn().then((value): Done<T> => { alive(); if (done) say(done, false, undo); return { ok: true, value }; }, (e): Done<T> => { say(errorText(e), true); return { ok: false }; })
      .finally(() => { clearInterval(stuck); clearTimeout(giveUp); if (late) wait(-1); });
    const limit = new Promise<Done<T>>((ok) => { giveUp = window.setTimeout(() => { late = true; wait(1); say('Still saving, the connection is slow. Keep Orbit open until it is done.'); ok({ ok: true, late: true }); }, LATE); });
    try { return await Promise.race([job, limit]); } finally { setBusy(false); }
  }, [say]);
  return { act, busy, say };
}
