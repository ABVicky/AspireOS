import { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Download, Eye, EyeOff, LockKeyhole, Mail, MailCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Logo } from '../App';
import { auth, configured } from '../firebase';
import { Flow, flow, sweep } from '../flow';
import { errorText, hello, lastHere } from '../lib';
import { calm } from '../motion';
import { HOW, install, useInstall } from '../pwa';
import { useAct, useSession } from '../state';
import { Avatar, Btn, Field, Problem } from '../ui';

type Mode = 'in' | 'new' | 'reset';
const WORDS: Record<Mode, { title: string; say: string; go: string; wait: string }> = {
  in: { title: 'Welcome back', say: 'Sign in to see what is on your plate today.', go: 'Sign in', wait: 'Signing in' },
  new: { title: 'Create your account', say: 'Use the work email that management added for you.', go: 'Create account', wait: 'Creating your account' },
  reset: { title: 'Reset your password', say: 'We will email you a link to choose a new one.', go: 'Send reset link', wait: 'Sending' },
};
const LEAST = 10, isEmail = (x: string) => /^\S+@\S+\.\S{2,}$/.test(x.trim());
export function SignIn() {
  const [mode, setMode] = useState<Mode>('in'); const [last, setLast] = useState(lastHere.get); const [email, setEmail] = useState(last?.email ?? ''); const form = useRef<HTMLFormElement>(null); const [password, setPassword] = useState('');
  const [show, setShow] = useState(false); const [caps, setCaps] = useState(false); const [wrong, setWrong] = useState(''); const [sent, setSent] = useState(''); const [busy, setBusy] = useState(false); const w = WORDS[mode];
  const turn = (m: Mode) => { setMode(m); setWrong(''); setSent(''); setShow(false); };
  const known = mode === 'in' && last?.email === email.trim().toLowerCase() ? last : null, good = isEmail(email), left = LEAST - password.length, ready = good && (mode === 'reset' || (mode === 'new' ? left <= 0 : !!password));
  // Ready to type straight away. Not on phones, where it would push the keyboard up.
  useEffect(() => { if (matchMedia('(pointer: fine)').matches) [...form.current!.querySelectorAll('input')].find((x) => !x.value)?.focus({ preventScroll: true }); }, [mode]);
  const go = async (e: FormEvent) => {
    e.preventDefault(); const m = email.trim().toLowerCase(); setWrong(''); setSent('');
    if (!navigator.onLine) return setWrong('No connection. Check your internet and try again.');
    setBusy(true); flow.busy = true;
    try {
      if (mode === 'in') { const open = sweep(); await signInWithEmailAndPassword(auth, m, password); open(); }
      if (mode === 'new') { const c = await createUserWithEmailAndPassword(auth, m, password); await sendEmailVerification(c.user); }
      if (mode === 'reset') { await sendPasswordResetEmail(auth, m); turn('in'); setSent('If that email has an account, a reset link is on its way.'); }
    } catch (x) {
      setWrong(errorText(x)); if (!calm()) form.current?.animate({ transform: ['none', 'translateX(-7px)', 'translateX(6px)', 'translateX(-4px)', 'translateX(2px)', 'none'] }, { duration: 340, easing: 'ease-out' });
      if (mode === 'in') form.current?.querySelector<HTMLInputElement>('input[autocomplete=current-password]')?.select();
    } finally { setBusy(false); flow.busy = false; }
  };
  const lock = (e: KeyboardEvent) => setCaps(e.getModifierState?.('CapsLock') ?? false);
  return <div className="gate"><header className="gate-side"><Flow /><Logo /><p><span>Every brand,</span> <span>all in one place.</span></p></header>
    <main className="gate-main"><section className="gate-card" aria-label={w.title}><form ref={form} onSubmit={go} onInput={flow.beat} key={mode}><header><h1>{known ? `${hello()}, ${known.name}` : w.title}</h1><p className="soft">{known ? <>Enter your password to continue. <button type="button" className="text-btn" onClick={() => { lastHere.forget(); setLast(null); setEmail(''); setPassword(''); setWrong(''); form.current?.querySelector('input')?.focus(); }}>Use another account</button></> : w.say}</p></header>
      {!configured && <Problem>Firebase is not connected yet. See README.md.</Problem>}
      {sent && <p className="gate-note good" role="status"><MailCheck size={19} aria-hidden="true" />{sent}</p>}
      <Field must label="Work email">{(p) => <span className="with-sign">{good ? <Check key="ok" className="ok" size={19} aria-hidden="true" /> : <Mail size={19} aria-hidden="true" />}<input {...p} type="email" autoComplete="username" placeholder="you@company.com" required value={email} onChange={(e) => setEmail(e.target.value)} /></span>}</Field>
      {mode !== 'reset' && <Field must label="Password" hint={caps ? 'Caps Lock is on.' : mode === 'new' ? left <= 0 ? 'Long enough.' : password ? `${left} more ${left === 1 ? 'character' : 'characters'}.` : `At least ${LEAST} characters.` : undefined}>{(p) => <span className="with-sign"><LockKeyhole size={19} aria-hidden="true" /><input {...p} type={show ? 'text' : 'password'} autoComplete={mode === 'new' ? 'new-password' : 'current-password'} minLength={mode === 'new' ? LEAST : undefined} required value={password} onKeyUp={lock} onKeyDown={lock} onBlur={() => setCaps(false)} onChange={(e) => setPassword(e.target.value)} />
        <button type="button" className="icon-btn" aria-pressed={show} aria-label="Show password" title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</button>{mode === 'new' && <i className={left <= 0 ? 'fills full-up' : 'fills'} style={{ scale: `${Math.min(1, password.length / LEAST)} 1` }} aria-hidden="true" />}</span>}</Field>}
      {wrong && <p className="gate-note bad" role="alert"><CircleAlert size={19} aria-hidden="true" />{wrong}</p>}
      <div className="gate-go"><Btn type="submit" look="main" className={ready ? 'ready' : ''} disabled={busy || !configured}>{busy ? <><span className="spin" aria-hidden="true" />{w.wait}</> : <>{w.go}<ArrowRight size={18} aria-hidden="true" /></>}</Btn>{mode === 'in' && <button type="button" className="text-btn" onClick={() => turn('reset')}>Forgot password?</button>}</div>
    </form><footer>{mode === 'in' ? <>First time here? <button type="button" className="text-btn" onClick={() => turn('new')}>Create your account</button></> : <button type="button" className="text-btn" onClick={() => turn('in')}><ArrowLeft size={17} aria-hidden="true" />Back to sign in</button>}</footer>{mode === 'in' && <GetApp />}</section>
    {import.meta.env.VITE_DEMO === '1' && <DemoPeople />}</main></div>;
}
/** Installs Orbit, or says how where only the browser can do it. Gone once it is installed. */
function GetApp() {
  const way = useInstall(), [how, setHow] = useState(false); if (way === 'installed') return null;
  return <div className="get-app"><Btn small aria-expanded={way === 'ask' ? undefined : how} onClick={() => way === 'ask' ? void install() : setHow(!how)}><Download size={17} aria-hidden="true" />Install Orbit</Btn><p className="soft" role="status">{way !== 'ask' && how ? HOW[way] : 'Keep it on your phone or computer, one press away.'}</p></div>;
}
type Demo = { password: string; people: (string | null)[][] };
function DemoPeople() {
  const [d, set] = useState<Demo | null>(null); const { act, busy } = useAct();
  // Loaded only in the local demo, so sample logins never reach the real site.
  useEffect(() => { if (import.meta.env.VITE_DEMO === '1') import('../demo-people.json').then((m) => set(m.default as Demo)); }, []);
  const show = ['meera', 'sameer', 'divya', 'priya', 'zoya', 'vivek', 'kabir'];
  return <section className="demo" aria-label="Sample people"><h2>Try it as a sample person</h2><div>{show.map((id) => { const p = d?.people.find((x) => x[0] === id); return p && <button type="button" key={id} disabled={busy} onClick={() => { const open = sweep(); void act(() => signInWithEmailAndPassword(auth, `${id}@example.com`, d!.password)).then((r) => { if (r.ok) open(); }); }}><Avatar name={p[1]!} dept={p[3]} size="s" /><span><b>{p[1]}</b><span>{p[5]}</span></span></button>; })}</div></section>;
}
export function Verify() {
  const { user, recheck, leave } = useSession(); const { act, busy, say } = useAct();
  return <div className="full"><div className="card"><Logo /><h1>Check your email</h1><p>We sent a link to <b>{user?.email}</b>. Open it to confirm the address is yours, then come back here.</p>
    <div className="btns"><Btn look="main" disabled={busy} onClick={() => act(async () => { await recheck(); if (!auth.currentUser?.emailVerified) say('Not confirmed yet. Open the link in the email first.', true); })}>I've confirmed it</Btn><Btn disabled={busy} onClick={() => act(() => sendEmailVerification(user!), 'Sent again. Check your spam folder too.')}>Send it again</Btn><Btn look="quiet" onClick={leave}>Sign out</Btn></div></div></div>;
}
/** Orbit was opened without internet. It carries on by itself when the connection is back. */
export function Offline() {
  const { again } = useSession();
  return <div className="full"><div className="card"><Logo /><h1>You are offline</h1><p>Orbit needs the internet to show your work. It opens by itself when you are connected again.</p><div className="btns"><Btn look="main" onClick={again}>Try again</Btn></div></div></div>;
}
export function NoAccess() {
  const { user, recheck, leave, switchedOff } = useSession(); const { act, busy } = useAct();
  if (switchedOff) return <div className="full"><div className="card"><Logo /><h1>Your access is switched off</h1><p>Management turned off the account for <b>{user?.email}</b>. Speak to them if this is a mistake.</p><div className="btns"><Btn onClick={leave}>Sign out</Btn></div></div></div>;
  return <div className="full"><div className="card"><Logo /><h1>You do not have access yet</h1><p>Management needs to add <b>{user?.email}</b> before you can use this. If they already have, try again.</p><div className="btns"><Btn look="main" disabled={busy} onClick={() => act(recheck)}>Try again</Btn><Btn look="quiet" onClick={leave}>Sign out</Btn></div></div></div>;
}
