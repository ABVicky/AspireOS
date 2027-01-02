import { doc, getDoc } from 'firebase/firestore';
import { Check, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addBrand, assign, editBrand } from '../data';
import { useDraft } from '../draft';
import { db } from '../firebase';
import { canOwn, errorText, names, toggle, managersFirst } from '../lib';
import { useProjects } from '../queries';
import { useAct, useSession } from '../state';
import type { BrandFields, ClientInfo, Project } from '../types';
import { Box, Btn, Empty, Field, MustNote, Loading, PageTitle, PeoplePicker, PlatformMark, Problem } from '../ui';
import { AmountFields, typedProblem, withTyped } from './Deliverables';
import { LinkFields, linksOk, LogoField, tidyLinks } from './BrandPages';
import { OUTPUTS, PLATFORMS, SERVICE_NOTE, SERVICES, USUAL } from '../work';

/** The most any chosen service usually needs of each output. */
const usual = (services: string[]) => Object.fromEntries(OUTPUTS.map((o) => [o.id, Math.max(0, ...services.map((s) => USUAL[s]?.[o.id] ?? 0))]));

const MOST = 10;
const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** A new brand is added in three steps. Each lists the fields it checks. */
const STEPS: [string, string[]][] = [['Brand and services', ['name', 'brief', 'briefLink', 'services']], ['Links and deliverables', ['links', 'amounts']], ['Managers and contact', ['manager']]];

/** Management adds a brand and chooses its managers, or corrects a brand's details. */
export function BrandPage() {
  const { id } = useParams(); const { me, people } = useSession(); const { list } = useProjects(); const { act, busy, say } = useAct(); const go = useNavigate();
  const [old, setOld] = useState<Project | null>(null); const [error, setError] = useState(''); const [ready, setReady] = useState(!id); const [tried, setTried] = useState(false); const [step, setStep] = useState(0), title = useRef<HTMLParagraphElement>(null);
  const [d, setD] = useState<BrandFields>({ name: '', brief: '', briefLink: '', services: [], platforms: [], monthly: usual([]), logo: '', links: {} }); const [managers, setManagers] = useState<string[]>([]);
  const [c, setC] = useState<ClientInfo>({ contactName: '', phone: '', email: '' }); const touched = useRef(!!id); const [typed, setTyped] = useState(''); const [extra, setExtra] = useState(''); const typeRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!id) return; (async () => {
    try {
      const [p, k] = await Promise.all([getDoc(doc(db, 'projects', id)), getDoc(doc(db, 'projects', id, 'private', 'client'))]);
      const v = { ...p.data(), id } as Project; setOld(v);
      setD({ name: v.name, brief: v.brief, briefLink: v.briefLink, services: v.services, platforms: v.platforms ?? [], monthly: { ...usual([]), ...v.monthly }, logo: v.logo ?? '', links: v.links ?? {} }); if (k.exists()) { const { contactName, phone, email } = k.data() as ClientInfo; setC({ contactName, phone, email }); }
    } catch (e) { setError(errorText(e)); } finally { setReady(true); }
  })(); }, [id]);
  // Compared with how the form looked when it opened.
  const now = JSON.stringify([d, c, managers, tidy(typed), tidy(extra)]), began = useRef(''); if (ready && !began.current) began.current = now;
  const drop = useDraft(ready && !error && now !== began.current);
  if (me.role !== 'management') return <Empty title="You cannot open this page" action={<Link className="btn plain" to="/projects">See your brands</Link>}>Only management can add or change a brand.</Empty>;
  if (!ready) return <Loading />; if (error) return <Problem>{error}</Problem>;
  // The usual services, then any that were typed in for this brand or another one.
  const offered = [...SERVICES, ...list.flatMap((p) => p.services), ...d.services].filter((s, i, l) => l.findIndex((x) => same(x, s)) === i);
  // Typing a service that is already there chooses it, so there are never two of the same.
  const withService = () => { const t = tidy(typed), s = offered.find((x) => same(x, t)) ?? t; return !t || d.services.includes(s) ? d.services : [...d.services, s]; };
  const setServices = (l: string[]) => setD({ ...d, services: l, ...(touched.current ? {} : { monthly: usual(l) }) });
  const all = withService(), short = tidy(typed).length === 1;
  const addTyped = () => { if (!tidy(typed) || short || all.length > MOST) return; setServices(all); setTyped(''); typeRef.current?.focus(); };
  const bad: Record<string, string> = {
    name: d.name.trim().length < 2 ? 'Enter the brand\'s name.' : '', brief: d.brief.trim().length < 10 ? 'Describe what the brand wants, in a sentence or two.' : '', services: all.length > MOST ? `Choose up to ${MOST} services.` : short ? 'Write the full name of the service.' : all.length ? '' : 'Choose at least one service, or type your own.',
    amounts: typedProblem(d.monthly, extra),
    briefLink: d.briefLink && !/^https:\/\/.+/.test(d.briefLink.trim()) ? 'Paste a full link that starts with https://' : '', links: linksOk(d.links) ? '' : 'Check the links.', manager: old || managers.length ? '' : 'Choose at least one person to manage this brand.',
  };
  const e = (k: string) => (tried ? bad[k] : '');
  // Everything typed stays when moving between steps, because it is kept here and not in the step.
  const open = (n: number) => { setStep(n); setTried(false); requestAnimationFrame(() => { scrollTo(0, 0); title.current?.focus({ preventScroll: true }); }); };
  const save = async (ev: FormEvent) => {
    ev.preventDefault(); setTried(true); const last = step === STEPS.length - 1;
    if (Object.entries(bad).some(([k, v]) => v && (!!old || STEPS[step][1].includes(k)))) { requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()); return; }
    if (!old && !last) { if (step === 0 && tidy(typed)) { setServices(all); setTyped(''); } open(step + 1); return; }
    const f = { ...d, services: all, monthly: withTyped(d.monthly, extra), name: d.name.trim(), brief: d.brief.trim(), briefLink: d.briefLink.trim(), links: tidyLinks(d.links) }, who = managers.map((x) => people.find((p) => p.id === x)!).filter(Boolean);
    // A new brand starts with its first manager. The others join one by one, and each is told in the same way.
    const missed: string[] = [];
    const r = await act(async () => {
      if (old) { await editBrand(db, me, old, f, c); return old.id; }
      const made = await addBrand(db, me, f, c, who[0]);
      for (const x of who.slice(1)) await assign(db, me, { id: made, name: f.name }, x, true).catch(() => missed.push(x.name));
      say(missed.length ? `${f.name} is added, but ${names(missed)} could not be. Try again with "Add a manager".` : `${f.name} is with ${names(who.map((x) => x.name))}`, missed.length > 0);
      return made;
    }, old ? 'Changes saved' : undefined);
    if (r.ok) { drop(); go(r.late && !old ? '/projects' : `/projects/${r.value ?? old!.id}`); }
  };
  const chips = (k: 'services' | 'platforms', label: string, all: string[]) => <fieldset className="field" aria-invalid={k === 'services' && !!e(k) || undefined} tabIndex={-1}><legend className={k === 'services' ? 'must' : undefined}>{label}{k === 'services' && <span className="sr"> (mandatory)</span>}{k === 'platforms' && <span className="soft"> (optional)</span>}</legend><div className="chips">{all.map((s) => <label key={s} className={d[k].includes(s) ? 'chip on' : 'chip'}><input type="checkbox" checked={d[k].includes(s)} onChange={() => {
    const l = d[k].includes(s) ? d[k].filter((x) => x !== s) : [...d[k], s];
    if (k === 'platforms') return setD({ ...d, platforms: l });
    // Start from the usual amounts, until someone types their own.
    setServices(l); if (!l.includes(s) && !SERVICES.includes(s) && !list.some((p) => p.services.includes(s))) typeRef.current?.focus();
  }} />{k === 'platforms' && <PlatformMark name={s} />}<span>{s}</span>{SERVICE_NOTE[s] && <span className="soft">{SERVICE_NOTE[s]}</span>}</label>)}</div>
    {k === 'services' && <Field label="Add another service" optional hint="Not in the list? Type it here. It will be offered for your other brands too.">{(a) => <span className="add-own"><input {...a} ref={typeRef} maxLength={50} value={typed} onChange={(x) => setTyped(x.target.value)} onKeyDown={(x) => { if (x.key === 'Enter') { x.preventDefault(); addTyped(); } }} /><Btn onClick={addTyped} disabled={tidy(typed).length < 2 || all.length > MOST}><Plus size={17} aria-hidden="true" />Add service</Btn></span>}</Field>}{k === 'services' && e(k) && <p className="hint error" role="alert">{e(k)}</p>}</fieldset>;
  const client = (k: keyof ClientInfo, label: string, max: number, type = 'text') => <Field label={label} optional>{(a) => <input {...a} type={type} maxLength={max} value={c[k]} onChange={(x) => setC({ ...c, [k]: x.target.value })} />}</Field>;
  const has = (x: string) => list.filter((p) => p.stage === 'active' && p.ownerIds.includes(x)).length;
  return <><header className="page"><PageTitle>{old ? `Change ${old.name}` : 'Add a new brand'}</PageTitle></header>
    <form className="deal" onSubmit={save} noValidate>
      {!old && <div className="steps-head"><ol className="form-steps">{STEPS.map(([t], i) => <li key={t} className={i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}><span aria-hidden="true">{i < step ? <Check size={15} strokeWidth={3} /> : i + 1}</span><span>{t}{i < step && <span className="sr"> (done)</span>}</span></li>)}</ol>
        <p ref={title} tabIndex={-1} className="soft">Step {step + 1} of {STEPS.length}<span className="sr">: {STEPS[step][0]}</span></p></div>}
      {(old || step !== 1) && <MustNote />}
      {(old || step === 0) && <Box title="The brand"><LogoField name={d.name} logo={d.logo} onChange={(logo) => setD((x) => ({ ...x, logo }))} /><Field must label="Brand name" error={e('name')}>{(a) => <input {...a} maxLength={120} value={d.name} onChange={(x) => setD({ ...d, name: x.target.value })} />}</Field>
        <Field must label="What does the brand want?" hint="Everyone who works on the brand will read this." error={e('brief')}>{(a) => <textarea {...a} rows={5} maxLength={5000} value={d.brief} onChange={(x) => setD({ ...d, brief: x.target.value })} />}</Field>
        <Field label="Link to files" optional hint="A Google Drive folder, for example." error={e('briefLink')}>{(a) => <input {...a} type="url" maxLength={500} value={d.briefLink} onChange={(x) => setD({ ...d, briefLink: x.target.value })} />}</Field>
        {chips('services', 'Services', offered)}{chips('platforms', 'Platforms we manage', PLATFORMS)}</Box>}
      {(old || step === 1) && <><Box title="Social pages and website"><p className="hint">Everyone on the brand can open these. Paste a link, or type @name.</p><LinkFields links={d.links} onChange={(links) => setD({ ...d, links })} tried={tried} /></Box>
      <Box title="Monthly deliverables"><p className="hint">How much the brand gets each month. The brand's managers can change these later.</p>
        <AmountFields monthly={d.monthly} onChange={(monthly) => { touched.current = true; setD({ ...d, monthly }); }} typed={extra} setTyped={setExtra} />{e('amounts') && <p className="hint error" role="alert">{e('amounts')}</p>}</Box></>}
      {!old && step === 2 && <Box title="Who manages it?" must invalid={!!e('manager')}><p className="hint">Choose one or more. They are given it immediately, and each adds their own people.</p>
        <PeoplePicker people={managersFirst(people.filter((x) => canOwn(x, people)))} value={managers} onChange={(x) => setManagers((l) => toggle(l, x))} note={(x) => { const n = has(x.id); return n ? `${n} ${n === 1 ? 'brand' : 'brands'} now` : 'No brands now'; }} focus={false} />{e('manager') && <p className="hint error" role="alert">{e('manager')}</p>}</Box>}
      {(old || step === 2) && <Box title="Client contact"><p className="hint">Only management and the brand's managers can see this.</p>
        <div className="pair">{client('contactName', 'Contact person', 120)}{client('phone', 'Phone', 40, 'tel')}</div><div className="pair">{client('email', 'Email', 120, 'email')}</div></Box>}
      <div className="btns"><Btn type="submit" look="main" disabled={busy}>{old ? 'Save changes' : step < STEPS.length - 1 ? 'Next' : 'Add brand'}</Btn>{!old && step > 0 && <Btn disabled={busy} onClick={() => open(step - 1)}>Back</Btn>}<Btn onClick={() => go(old ? `/projects/${old.id}` : '/projects')}>Cancel</Btn></div>
    </form></>;
}
