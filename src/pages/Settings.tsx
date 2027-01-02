import { sendPasswordResetEmail } from 'firebase/auth';
import { CircleHelp, Download, ImageUp, LogOut, Mail } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { setPhoto } from '../data';
import { auth, db } from '../firebase';
import { deptsOf, names, roleText } from '../lib';
import { HOW, install, useInstall } from '../pwa';
import { CutDialog } from '../photo';
import { openPhoto, type Opened } from '../picture';
import { useAct, useSession } from '../state';
import { Avatar, Btn, PageTitle } from '../ui';
import { GuideDialog } from './Guide';

const Row = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => <li><span className="lead"><b>{title}</b><span className="soft">{text}</span></span>{children}</li>;

export function SettingsPage() {
  const app = useInstall();
  const { me, deptsName, find, leave } = useSession(); const { act, busy, say } = useAct(); const go = useNavigate(); const pick = useRef<HTMLInputElement>(null); const [guide, setGuide] = useState(false);
  const boss = names(me.managerIds.map((i) => find(i)?.name ?? 'Unknown'));
  const [pic, setPic] = useState<Opened | null>(null); useEffect(() => () => { if (pic) URL.revokeObjectURL(pic.url); }, [pic]);
  const choose = async (f: File | undefined) => { if (!f) return; try { setPic(await openPhoto(f)); } catch (e) { say((e as Error).message, true); } };
  return <><header className="page"><div><PageTitle>Settings</PageTitle><p className="soft">Your profile, password and help.</p></div></header>
    <div className="settings">
      <section className="panel" aria-label="Profile"><header><h2>Profile</h2><Link to={`/people/${me.id}`}>See your dashboard</Link></header>
        <div className="me-card"><Avatar id={me.id} name={me.name} dept={me.departmentId} size="xl" open /><div><b className="me-name">{me.name}</b><p className="soft">{me.jobTitle || roleText[me.role]}</p>
          <div className="btns"><Btn small disabled={busy} onClick={() => pick.current?.click()}><ImageUp size={17} aria-hidden="true" />{me.photo ? 'Change picture' : 'Add a picture'}</Btn>{me.photo && <Btn small look="quiet" disabled={busy} onClick={() => act(() => setPhoto(db, me.id, ''), 'Profile picture removed')}>Remove</Btn>}</div>
          <input ref={pick} type="file" accept="image/*" hidden aria-label="Choose a profile picture" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} /></div></div>
        <dl className="about"><div><dt>Email</dt><dd>{me.email}</dd></div><div><dt>{deptsOf(me).length > 1 ? 'Departments' : 'Department'}</dt><dd>{deptsName(me)}</dd></div><div><dt>Access</dt><dd>{roleText[me.role]}</dd></div>{boss && <div><dt>Reports to</dt><dd>{boss}</dd></div>}</dl>
        {me.role !== 'management' && <p className="hint pad">Ask management to change your name, job or department.</p>}</section>
      <section className="panel" aria-label="Account and help"><header><h2>Account and help</h2></header><ul className="choices">
        <Row title="Password" text="We email you a link to choose a new one."><Btn disabled={busy} onClick={() => act(() => sendPasswordResetEmail(auth, me.email), `Reset link sent to ${me.email}`)}><Mail size={18} aria-hidden="true" />Send reset link</Btn></Row>
        <Row title="Orbit app" text={HOW[app]}>{app === 'ask' && <Btn onClick={() => void install()}><Download size={18} aria-hidden="true" />Install</Btn>}</Row>
        <Row title="How it works" text="The four steps of your job in this app."><Btn onClick={() => setGuide(true)}><CircleHelp size={18} aria-hidden="true" />Open guide</Btn></Row>
        <Row title="Log out" text="You will need your email and password to come back."><Btn look="danger-line" onClick={async () => { await leave(); go('/', { replace: true }); }}><LogOut size={18} aria-hidden="true" />Log out</Btn></Row></ul></section>
    </div>{pic && <CutDialog pic={pic} onClose={() => setPic(null)} />}{guide && <GuideDialog onClose={() => setGuide(false)} />}</>;
}
