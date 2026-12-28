import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addBrand, editBrand } from '../data';
import { db } from '../firebase';
import { canOwn, errorText, goodDay, today } from '../lib';
import { useProjects } from '../queries';
import { useAct, useSession } from '../state';
import type { BrandFields, ClientInfo, Project } from '../types';
import { Btn, Empty, Field, Loading, OutputMark, PageTitle, PeoplePicker, PlatformMark, Problem } from '../ui';
import { OUTPUTS, PLATFORMS, SERVICES, USUAL } from '../work';

/** The most any chosen service usually needs of each output. */
const usual = (services: string[]) => Object.fromEntries(OUTPUTS.map((o) => [o.id, Math.max(0, ...services.map((s) => USUAL[s]?.[o.id] ?? 0))]));

/** Management adds a brand and chooses its manager, or corrects a brand's details. */
export function BrandPage() {
  const { id } = useParams(); const { me, people } = useSession(); const { list } = useProjects(); const { act, busy } = useAct(); const go = useNavigate();
  const [old, setOld] = useState<Project | null>(null); const [error, setError] = useState(''); const [ready, setReady] = useState(!id); const [tried, setTried] = useState(false);
  const [d, setD] = useState<BrandFields>({ name: '', brief: '', briefLink: '', services: [], platforms: [], monthly: usual([]), dueDate: '' }); const [manager, setManager] = useState('');
  const [c, setC] = useState<ClientInfo>({ contactName: '', phone: '', email: '' }); const touched = useRef(!!id);
  useEffect(() => { if (!id) return; (async () => {
    try {
      const [p, k] = await Promise.all([getDoc(doc(db, 'projects', id)), getDoc(doc(db, 'projects', id, 'private', 'client'))]);
      const v = { ...p.data(), id } as Project; setOld(v);
      setD({ name: v.name, brief: v.brief, briefLink: v.briefLink, services: v.services, platforms: v.platforms ?? [], monthly: { ...usual([]), ...v.monthly }, dueDate: v.dueDate }); if (k.exists()) { const { contactName, phone, email } = k.data() as ClientInfo; setC({ contactName, phone, email }); }
    } catch (e) { setError(errorText(e)); } finally { setReady(true); }
  })(); }, [id]);
  if (me.role !== 'management') return <Empty action={<Link className="btn plain" to="/projects">See your brands</Link>}>Only management can add or change a brand.</Empty>;
  if (!ready) return <Loading />; if (error) return <Problem>{error}</Problem>;
  const bad: Record<string, string> = {
    name: d.name.trim().length < 2 ? 'Enter the brand\'s name.' : '', brief: d.brief.trim().length < 10 ? 'Describe what the brand wants, in a sentence or two.' : '', services: d.services.length ? '' : 'Choose at least one service.',
    dueDate: !goodDay(d.dueDate) ? 'Choose a date.' : d.dueDate < today() && d.dueDate !== old?.dueDate ? 'Choose a date that has not passed.' : '',
    briefLink: d.briefLink && !/^https:\/\/.+/.test(d.briefLink.trim()) ? 'Paste a full link that starts with https://' : '', manager: old || manager ? '' : 'Choose who manages this brand.',
  };
  const e = (k: string) => (tried ? bad[k] : '');
  const save = async (ev: FormEvent) => {
    ev.preventDefault(); setTried(true);
    if (Object.values(bad).some(Boolean)) { requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()); return; }
    const f = { ...d, name: d.name.trim(), brief: d.brief.trim(), briefLink: d.briefLink.trim() }, who = people.find((p) => p.id === manager);
    const r = await act(async () => { if (!old) return addBrand(db, me, f, c, who!); await editBrand(db, me, old, f, c); return old.id; }, old ? 'Changes saved' : `${f.name} is with ${who?.name}`);
    if (r.ok) go(`/projects/${r.value}`);
  };
  const chips = (k: 'services' | 'platforms', label: string, all: string[]) => <fieldset className="field" aria-invalid={k === 'services' && !!e(k) || undefined} tabIndex={-1}><legend>{label}{k === 'platforms' && <span className="soft"> (optional)</span>}</legend><div className="chips">{all.map((s) => <label key={s} className={d[k].includes(s) ? 'chip on' : 'chip'}><input type="checkbox" checked={d[k].includes(s)} onChange={() => {
    const l = d[k].includes(s) ? d[k].filter((x) => x !== s) : [...d[k], s];
    // Start from the usual amounts, until someone types their own.
    setD({ ...d, [k]: l, ...(k === 'services' && !touched.current ? { monthly: usual(l) } : {}) });
  }} />{k === 'platforms' && <PlatformMark name={s} />}{s}</label>)}</div>{k === 'services' && e(k) && <p className="hint error" role="alert">{e(k)}</p>}</fieldset>;
  const client = (k: keyof ClientInfo, label: string, max: number, type = 'text') => <Field label={label} optional>{(a) => <input {...a} type={type} maxLength={max} value={c[k]} onChange={(x) => setC({ ...c, [k]: x.target.value })} />}</Field>;
  const has = (x: string) => list.filter((p) => p.stage === 'active' && p.ownerIds.includes(x)).length;
  return <><header className="page"><PageTitle>{old ? `Change ${old.name}` : 'Add a new brand'}</PageTitle></header>
    <form className="deal" onSubmit={save} noValidate>
      <fieldset><legend>The brand</legend><Field label="Brand name" error={e('name')}>{(a) => <input {...a} maxLength={120} value={d.name} onChange={(x) => setD({ ...d, name: x.target.value })} />}</Field>
        <Field label="What does the brand want?" hint="Everyone who works on the brand will read this." error={e('brief')}>{(a) => <textarea {...a} rows={5} maxLength={5000} value={d.brief} onChange={(x) => setD({ ...d, brief: x.target.value })} />}</Field>
        {chips('services', 'Services', SERVICES)}{chips('platforms', 'Platforms we manage', PLATFORMS)}</fieldset>
      <fieldset><legend>Every month</legend><p className="hint">How much the brand gets each month. Everyone sees how far along it is.</p>
        <div className="amounts">{OUTPUTS.map((o) => <label key={o.id}><span><OutputMark id={o.id} />{o.label}</span><input type="number" inputMode="numeric" min={0} max={31} value={d.monthly[o.id] || ''} placeholder="0" onChange={(x) => { touched.current = true; setD({ ...d, monthly: { ...d.monthly, [o.id]: Math.min(31, Math.max(0, Math.round(Number(x.target.value) || 0))) } }); }} /></label>)}</div>
        <div className="pair"><Field label="Plan ends on" hint="You can move this date when the brand carries on." error={e('dueDate')}>{(a) => <input {...a} type="date" min={today()} max="2099-12-31" value={d.dueDate} onChange={(x) => setD({ ...d, dueDate: x.target.value })} />}</Field>
          <Field label="Link to files" optional hint="A Google Drive folder, for example." error={e('briefLink')}>{(a) => <input {...a} type="url" maxLength={500} value={d.briefLink} onChange={(x) => setD({ ...d, briefLink: x.target.value })} />}</Field></div></fieldset>
      {!old && <fieldset aria-invalid={!!e('manager') || undefined} tabIndex={-1}><legend>Who manages it?</legend><p className="hint">They get it straight away, and put their own people on it.</p>
        <PeoplePicker people={people.filter((x) => canOwn(x, people)).sort((a, b) => Number(b.role === 'manager') - Number(a.role === 'manager'))} value={manager} onChange={setManager} note={(x) => { const n = has(x.id); return n ? `${n} ${n === 1 ? 'brand' : 'brands'} now` : 'No brands now'; }} focus={false} />{e('manager') && <p className="hint error" role="alert">{e('manager')}</p>}</fieldset>}
      <fieldset><legend>Client contact</legend><p className="hint">Only management and the brand's manager can see this.</p>
        <div className="pair">{client('contactName', 'Contact person', 120)}{client('phone', 'Phone', 40, 'tel')}</div><div className="pair">{client('email', 'Email', 120, 'email')}</div></fieldset>
      <div className="btns"><Btn type="submit" look="main" disabled={busy}>{old ? 'Save changes' : 'Add brand'}</Btn><Btn onClick={() => go(old ? `/projects/${old.id}` : '/projects')}>Cancel</Btn></div>
    </form></>;
}
