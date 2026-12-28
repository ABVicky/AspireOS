import { Plus, X } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { setMonthly } from '../data';
import { db } from '../firebase';
import { useAct, useSession } from '../state';
import type { Project } from '../types';
import { Btn, Dialog, Field, OutputMark } from '../ui';
import { isOwn, OUTPUTS, OWN, ownOutput } from '../work';

type Monthly = Record<string, number>;
const MOST = 10;
const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');
const ownIn = (m: Monthly) => Object.keys(m).filter(isOwn).sort((a, b) => a.localeCompare(b));
/** The deliverable already in the list with this name, if there is one. */
const known = (m: Monthly, name: string) => [...OUTPUTS, ...ownIn(m).map(ownOutput)].find((o) => o.label.toLowerCase() === tidy(name).toLowerCase());
/** What is wrong with a typed name, or nothing. */
export const typedProblem = (m: Monthly, typed: string) => tidy(typed).length === 1 ? 'Write the full name.' : tidy(typed) && !known(m, typed) && ownIn(m).length >= MOST ? `You can add up to ${MOST} of your own.` : '';
/** The amounts with the typed name added. A name that is there already is never added twice. */
export const withTyped = (m: Monthly, typed: string): Monthly => { const t = tidy(typed); if (!t || typedProblem(m, typed)) return m; const id = known(m, t)?.id ?? OWN + t; return { ...m, [id]: m[id] || 1 }; };

/** How many of each thing the brand gets in a month. Any other deliverable can be typed in. */
export function AmountFields({ monthly, onChange, typed, setTyped }: { monthly: Monthly; onChange: (m: Monthly) => void; typed: string; setTyped: (s: string) => void }) {
  const box = useRef<HTMLInputElement>(null); const problem = typedProblem(monthly, typed);
  const add = () => { if (!tidy(typed) || problem) return; onChange(withTyped(monthly, typed)); setTyped(''); box.current?.focus(); };
  const drop = (id: string) => { const { [id]: _, ...rest } = monthly; onChange(rest); box.current?.focus(); };
  return <><div className="amounts">{[...OUTPUTS, ...ownIn(monthly).map(ownOutput)].map((o) => <div key={o.id} className="amount"><label><span><OutputMark id={o.id} />{o.label}</span><input type="number" inputMode="numeric" min={0} max={31} value={monthly[o.id] || ''} placeholder="0" onChange={(x) => onChange({ ...monthly, [o.id]: Math.min(31, Math.max(0, Math.round(Number(x.target.value) || 0))) })} /></label>
    {isOwn(o.id) && <button type="button" className="icon-btn" aria-label={`Remove ${o.label}`} title="Remove" onClick={() => drop(o.id)}><X size={17} aria-hidden="true" /></button>}</div>)}</div>
    <Field label="Add another deliverable" optional hint="Not in the list? Type it here, for example Podcast episodes." error={problem && tidy(typed).length > 1 ? problem : ''}>{(a) => <span className="add-own"><input {...a} ref={box} maxLength={40} value={typed} onChange={(x) => setTyped(x.target.value)} onKeyDown={(x) => { if (x.key === 'Enter') { x.preventDefault(); add(); } }} /><Btn onClick={add} disabled={!tidy(typed) || !!problem}><Plus size={17} aria-hidden="true" />Add</Btn></span>}</Field></>;
}
/** The brand's manager, or management, changes what the brand gets each month. */
export function DeliverablesDialog({ p, onClose }: { p: Project; onClose: () => void }) {
  const { me } = useSession(); const { act, busy, say } = useAct(); const [m, setM] = useState<Monthly>(p.monthly ?? {}); const [typed, setTyped] = useState('');
  const save = async (e: FormEvent) => { e.preventDefault(); const problem = typedProblem(m, typed); if (problem) return say(problem, true); if ((await act(() => setMonthly(db, me, p, withTyped(m, typed)), 'Deliverables saved')).ok) onClose(); };
  return <Dialog title="Monthly deliverables" onClose={onClose} wide><form onSubmit={save} noValidate><div className="body"><p className="hint">How much {p.name} gets each month. Tasks already made stay as they are.</p><AmountFields monthly={m} onChange={setM} typed={typed} setTyped={setTyped} /></div>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn type="submit" look="main" disabled={busy}>{busy ? 'Saving' : 'Save'}</Btn></footer></form></Dialog>;
}
