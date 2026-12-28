import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { collection, collectionGroup, doc, getDoc, onSnapshot, query, where, type Query } from 'firebase/firestore';
import { CircleCheckBig, TriangleAlert } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { claimInvite } from './data';
import { auth, db } from './firebase';
import { errorText } from './lib';
import type { Department, JoinRequest, Person, PersonFields } from './types';

/** Live list from Firestore. `key` says when to start a new subscription; null means "not needed". */
export function useLive<T>(key: string | null, make: () => Query) {
  const [state, set] = useState<{ key: string | null; data: T[]; loading: boolean; error: string }>({ key: null, data: [], loading: true, error: '' });
  const maker = useRef(make); maker.current = make;
  useEffect(() => {
    if (!key) return;
    return onSnapshot(maker.current(), (s) => set({ key, data: s.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }) as T), loading: false, error: '' }),
      (e) => { console.error(key, e); set({ key, data: [], loading: false, error: errorText(e) }); });
  }, [key]);
  return key === null ? { data: [] as T[], loading: false, error: '' } : state.key === key ? state : { data: [] as T[], loading: true, error: '' };
}

type Phase = 'loading' | 'signed-out' | 'verify' | 'no-access' | 'ready';
interface Session { phase: Phase; switchedOff: boolean; user: User | null; me: Person; people: Person[]; departments: Department[]; incoming: JoinRequest[]; answered: JoinRequest[]; given: JoinRequest[]; recheck: () => Promise<void>; leave: () => Promise<void>; deptName: (id: string | null) => string; find: (id: string) => Person | undefined }
const Ctx = createContext<Session>(null!);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [me, setMe] = useState<Person | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setMe(null); setPhase(!u ? 'signed-out' : u.emailVerified ? 'loading' : 'verify'); setTick((t) => t + 1); }), []);
  useEffect(() => {
    if (!user?.emailVerified) return;
    let stop = () => {}, gone = false;
    (async () => {
      try {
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
          const p = { ...s.data(), id: s.id } as Person;
          setMe(p); setPhase(p.active ? 'ready' : 'no-access');
        }, () => setPhase('no-access'));
      } catch (e) { console.error(e); if (!gone) setPhase('no-access'); }
    })();
    return () => { gone = true; stop(); };
  }, [user, tick]);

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
    const byName = [...people.data].sort((a, b) => a.name.localeCompare(b.name));
    return {
      phase: phase === 'ready' && (people.loading || departments.loading) ? 'loading' : phase,
      switchedOff: me?.active === false, user, me: me!, people: byName, departments: [...departments.data].sort((a, b) => a.order - b.order),
      incoming: incoming.data.filter((r) => r.status === 'pending').sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0)),
      // Brands this person was put on, until they have seen it.
      given: incoming.data.filter((r) => r.status === 'assigned' && !r.seen),
      answered: sent.data.filter((r) => ['accepted', 'declined'].includes(r.status) && !r.seen),
      recheck, leave: () => signOut(auth),
      deptName: (id) => departments.data.find((d) => d.id === id)?.name ?? 'Management',
      find: (id) => people.data.find((p) => p.id === id),
    };
  }, [phase, user, me, people, departments, incoming, sent, recheck]);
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
/** Runs a change, blocks double clicks, and says what happened. */
export function useAct() {
  const say = useContext(Notes);
  const [busy, setBusy] = useState(false);
  const act = useCallback(async <T,>(fn: () => Promise<T>, done?: string, undo?: () => Promise<unknown>): Promise<{ ok: true; value: T } | { ok: false }> => {
    if (!navigator.onLine) { say('No connection. Check your internet and try again.', true); return { ok: false }; }
    setBusy(true);
    try { const value = await fn(); if (done) say(done, false, undo); return { ok: true, value }; }
    catch (e) { say(errorText(e), true); return { ok: false }; }
    finally { setBusy(false); }
  }, [say]);
  return { act, busy, say };
}
