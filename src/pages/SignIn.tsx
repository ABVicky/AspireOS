import { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { useEffect, useState, type FormEvent } from 'react';
import { Logo } from '../App';
import { auth, configured } from '../firebase';
import { useAct, useSession } from '../state';
import { Btn, Field, Problem } from '../ui';

export function SignIn() {
  const [mode, setMode] = useState<'in' | 'new' | 'reset'>('in');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const { act, busy } = useAct();
  const go = async (e: FormEvent) => {
    e.preventDefault(); const m = email.trim().toLowerCase();
    if (mode === 'in') await act(() => signInWithEmailAndPassword(auth, m, password));
    if (mode === 'new') await act(async () => { const c = await createUserWithEmailAndPassword(auth, m, password); await sendEmailVerification(c.user); });
    if (mode === 'reset' && (await act(() => sendPasswordResetEmail(auth, m), 'If that email has an account, a reset link is on its way.')).ok) setMode('in');
  };
  const t = { in: ['Sign in', 'Sign in'], new: ['Create your account', 'Create account'], reset: ['Reset your password', 'Send reset link'] }[mode];
  return <div className="gate"><div className="gate-side"><Logo /><p>Every brand, every platform, and who is working on it right now.</p>
    <ol className="gate-trail" aria-hidden="true">{['Management adds a brand', 'A manager takes charge', 'The team plans the month', 'Stories, reels and campaigns go live'].map((s) => <li key={s}>{s}</li>)}</ol></div>
    <div className="gate-main"><form onSubmit={go}><h1>{t[0]}</h1>
      {!configured && <Problem>Firebase is not connected yet. See README.md.</Problem>}
      {mode === 'new' && <p className="soft">Use the work email that management added for you.</p>}
      <Field label="Work email">{(p) => <input {...p} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      {mode !== 'reset' && <Field label="Password" hint={mode === 'new' ? 'At least 10 characters.' : undefined}>{(p) => <input {...p} type="password" autoComplete={mode === 'new' ? 'new-password' : 'current-password'} minLength={mode === 'new' ? 10 : undefined} required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>}
      <Btn type="submit" look="main" disabled={busy || !configured}>{t[1]}</Btn>
      <div className="alt">{mode === 'in' ? <><button type="button" className="text-btn" onClick={() => setMode('new')}>First time here? Create your account</button><button type="button" className="text-btn" onClick={() => setMode('reset')}>Forgot password</button></> : <button type="button" className="text-btn" onClick={() => setMode('in')}>Back to sign in</button>}</div>
    </form>{import.meta.env.VITE_DEMO === '1' && <DemoPeople />}</div></div>;
}
type Demo = { password: string; people: (string | null)[][] };
function DemoPeople() {
  const [d, set] = useState<Demo | null>(null); const { act, busy } = useAct();
  // Loaded only in the local demo, so sample logins never reach the real site.
  useEffect(() => { if (import.meta.env.VITE_DEMO === '1') import('../demo-people.json').then((m) => set(m.default as Demo)); }, []);
  const show = ['meera', 'sameer', 'divya', 'priya', 'zoya', 'vivek', 'kabir'];
  return <section className="demo" aria-label="Sample people"><h2>Try it as a sample person</h2><div>{show.map((id) => { const p = d?.people.find((x) => x[0] === id); return p && <button type="button" key={id} disabled={busy} onClick={() => act(() => signInWithEmailAndPassword(auth, `${id}@example.com`, d!.password))}><b>{p[1]}</b><span>{p[5]}</span></button>; })}</div></section>;
}
export function Verify() {
  const { user, recheck, leave } = useSession(); const { act, busy, say } = useAct();
  return <div className="full"><div className="card"><Logo /><h1>Check your email</h1><p>We sent a link to <b>{user?.email}</b>. Open it to confirm the address is yours, then come back here.</p>
    <div className="btns"><Btn look="main" disabled={busy} onClick={() => act(async () => { await recheck(); if (!auth.currentUser?.emailVerified) say('Not confirmed yet. Open the link in the email first.', true); })}>I've confirmed it</Btn><Btn disabled={busy} onClick={() => act(() => sendEmailVerification(user!), 'Sent again. Check your spam folder too.')}>Send it again</Btn><Btn look="quiet" onClick={leave}>Sign out</Btn></div></div></div>;
}
export function NoAccess() {
  const { user, recheck, leave, switchedOff } = useSession(); const { act, busy } = useAct();
  if (switchedOff) return <div className="full"><div className="card"><Logo /><h1>Your access is switched off</h1><p>Management turned off the account for <b>{user?.email}</b>. Speak to them if this is a mistake.</p><div className="btns"><Btn onClick={leave}>Sign out</Btn></div></div></div>;
  return <div className="full"><div className="card"><Logo /><h1>You don't have access yet</h1><p>Management needs to add <b>{user?.email}</b> before you can use this. If they already have, try again.</p><div className="btns"><Btn look="main" disabled={busy} onClick={() => act(recheck)}>Try again</Btn><Btn look="quiet" onClick={leave}>Sign out</Btn></div></div></div>;
}
