import { sendPasswordResetEmail } from 'firebase/auth';
import { ChartNoAxesColumn, CircleHelp, Download, ImageUp, KeyRound, LogOut, Mail, MonitorSmartphone, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { setPhoto } from '../data';
import { auth, db } from '../firebase';
import { deptsOf, roleText } from '../lib';
import { HOW, install, useInstall } from '../pwa';
import { CutDialog } from '../photo';
import { openPhoto, type Opened } from '../picture';
import { useProjects } from '../queries';
import { useAct, useSession } from '../state';
import type { Role } from '../types';
import { Avatar, BrandMark, Btn, PageTitle, Panel, deptHue } from '../ui';
import { GuideDialog } from './Guide';

const Row = ({ title, text, icon: I, c, children }: { title: string; text: string; icon: LucideIcon; c: string; children: ReactNode }) => <li><span className="run-sign" data-c={c} aria-hidden="true"><I size={19} /></span><span className="lead"><b>{title}</b><span className="soft">{text}</span></span>{children}</li>;
const CAN: Record<Role, string> = { management: 'You can open every brand, every person and all activity.', manager: 'You manage your brands and your team, and review their work.', employee: 'You work on your own tasks and on the brands you are part of.' };

export function SettingsPage() {
  const app = useInstall(); const { list } = useProjects();
  const { me, deptsName, find, leave } = useSession(); const { act, busy, say } = useAct(); const go = useNavigate(); const pick = useRef<HTMLInputElement>(null); const [guide, setGuide] = useState(false);
  const mine = list.filter((p) => p.stage === 'active' && p.memberIds.includes(me.id));
  const [pic, setPic] = useState<Opened | null>(null); useEffect(() => () => { if (pic) URL.revokeObjectURL(pic.url); }, [pic]);
  const choose = async (f: File | undefined) => { if (!f) return; try { setPic(await openPhoto(f)); } catch (e) { say((e as Error).message, true); } };
  return <><header className="page"><div><PageTitle>Settings</PageTitle><p className="soft">Your profile, password and help.</p></div></header>
    <div className="settings">
      <section className="panel me-panel" aria-label="Profile"><span className={`me-band ${deptHue(me.departmentId)}`} aria-hidden="true" />
        <div className="me-card"><Avatar id={me.id} name={me.name} dept={me.departmentId} size="xl" open /><h2 className="me-name">{me.name}</h2><p className="soft">{me.jobTitle || roleText[me.role]}</p>
          <div className="btns"><Btn small disabled={busy} onClick={() => pick.current?.click()}><ImageUp size={17} aria-hidden="true" />{me.photo ? 'Change picture' : 'Add a picture'}</Btn>{me.photo && <Btn small look="quiet" disabled={busy} onClick={() => act(() => setPhoto(db, me.id, ''), 'Profile picture removed')}>Remove</Btn>}</div>
          <input ref={pick} type="file" accept="image/*" hidden aria-label="Choose a profile picture" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} /></div>
        <dl className="about"><div><dt>Email</dt><dd>{me.email}</dd></div><div><dt>{deptsOf(me).length > 1 ? 'Departments' : 'Department'}</dt><dd>{deptsName(me)}</dd></div>
          {me.managerIds.length > 0 && <div><dt>Reports to</dt>{me.managerIds.map((i) => <dd key={i} className="with-pic"><Avatar id={i} name={find(i)?.name ?? 'Unknown'} dept={find(i)?.departmentId} size="s" />{find(i)?.name ?? 'Unknown'}</dd>)}</div>}
          {mine.length > 0 && <div><dt>{mine.length === 1 ? 'Brand' : 'Brands'}</dt>{mine.slice(0, 4).map((p) => <dd key={p.id} className="with-pic"><BrandMark id={p.id} name={p.name} size="s" /><Link to={`/projects/${p.id}`}>{p.name}</Link></dd>)}{mine.length > 4 && <dd><Link to="/projects">See all {mine.length}</Link></dd>}</div>}
          <div><dt>Access</dt><dd>{roleText[me.role]}</dd><dd className="soft">{CAN[me.role]}</dd></div></dl>
        {me.role !== 'management' && <p className="hint pad">Ask management to change your name, job or department.</p>}</section>
      <div><Panel title="Account"><ul className="choices">
        <Row title="Password" text="We email you a link to choose a new one." icon={KeyRound} c="violet"><Btn small disabled={busy} onClick={() => act(() => sendPasswordResetEmail(auth, me.email), `Reset link sent to ${me.email}`)}><Mail size={17} aria-hidden="true" />Send reset link</Btn></Row>
        <Row title="Your dashboard" text="Your finished work, month by month." icon={ChartNoAxesColumn} c="blue"><Link className="btn plain small" to={`/people/${me.id}`}>Open dashboard</Link></Row></ul></Panel>
      <Panel title="App and help"><ul className="choices">
        <Row title="Orbit app" text={HOW[app]} icon={MonitorSmartphone} c="aqua">{app === 'ask' && <Btn small onClick={() => void install()}><Download size={17} aria-hidden="true" />Install</Btn>}</Row>
        <Row title="How it works" text="The main steps of your job in Orbit." icon={CircleHelp} c="amber"><Btn small onClick={() => setGuide(true)}>Open guide</Btn></Row></ul></Panel>
      <section className="panel" aria-label="Log out"><ul className="choices"><Row title="Log out" text="You will need your email and password to come back." icon={LogOut} c="orange"><Btn small look="danger-line" onClick={async () => { await leave(); go('/', { replace: true }); }}>Log out</Btn></Row></ul></section></div>
    </div>{pic && <CutDialog pic={pic} onClose={() => setPic(null)} />}{guide && <GuideDialog onClose={() => setGuide(false)} />}</>;
}
