import { CalendarDays, CalendarX, ChevronLeft, ChevronRight, Package, Camera, CircleCheckBig, CircleDashed, CirclePlay, ClockAlert, Clapperboard, Globe, Image, Megaphone, Palette, SearchCheck, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { createContext, Fragment, useContext, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
import { Link } from 'react-router-dom';
import { askDiscard, useDraft } from './draft';
import { Glide } from './motion';
import { BRAND, brandHealth, dueText, daysUntil, healthText, monthName, monthOf, names, ownerNames, progress, roleText, sumMade, thisMonth, toggle, type Health } from './lib';
import { useProjects } from './queries';
import { isOwn } from './work';
import { PhotoDialog } from './photo';
import { useProblems, useSession } from './state';
import type { Person, Project } from './types';

const HUES: Record<string, string> = { hr: 'a', design: 'c', social: 'd', web: 'e', performance: 'f', seo: 'g' };
/** A face that opens its picture when pressed. `over` lies on top of a face that is inside a link, where a button cannot be. */
export function Face({ id, name, over, children }: { id: string; name: string; over?: boolean; children?: ReactNode }) {
  const { find } = useSession(), [open, setOpen] = useState(false), small = find(id)?.photo; if (!small) return children;
  return <><button type="button" className={over ? 'face over' : 'face'} aria-label={`See ${name}'s picture`} title="See the picture" onClick={() => setOpen(true)}>{children}</button>{open && <PhotoDialog id={id} name={name} small={small} onClose={() => setOpen(false)} />}</>;
}
/** The letters shown when someone has no picture. */
export const initials = (name: string) => { const w = name.split(/\s+/); return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); };
/** With `open`, pressing it shows the picture large. Leave it out inside a link or a button. */
/** The colour class of a department, also used behind its people's cards. */
export const deptHue = (dept?: string | null) => `hue-${HUES[dept ?? ''] ?? 'z'}`;
export function Avatar({ id, name, dept, size = 'm', open }: { id?: string; name: string; dept?: string | null; size?: 's' | 'm' | 'l' | 'xl'; open?: boolean }) {
  const { find } = useSession(); const photo = id && find(id)?.photo;
  if (photo) { const pic = <img className={`avatar ${size}`} src={photo} alt="" draggable={false} />; return open ? <Face id={id} name={name}>{pic}</Face> : pic; }
  return <span className={`avatar ${size} ${deptHue(dept)}`} aria-hidden="true">{initials(name)}</span>;
}
/** A brand's own mark: its logo, or its first letters. Finds the logo by `id`, or by name. With `v`, a line around it shows how much of the work is done. */
export function BrandMark({ name, id, logo, v, size = 'm' }: { name: string; id?: string | null; logo?: string; v?: number; size?: 's' | 'm' | 'l' }) {
  const { list } = useProjects(), pic = logo ?? list.find((p) => id ? p.id === id : p.name === name)?.logo;
  const w = name.trim().split(/\s+/); const hue = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % 8;
  return <span className={`mark ${size} ${pic ? 'pic' : `mark-${hue}`}${v === undefined ? '' : ' ringed'}`} aria-hidden="true">{pic ? <img src={pic} alt="" draggable={false} /> : <b>{((w[0]?.[0] ?? '') + (w[1]?.[0] ?? '')).toUpperCase()}</b>}
    {v !== undefined && <svg viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="20" pathLength="100" /><rect className="run" x="2" y="2" width="60" height="60" rx="20" pathLength="100" style={{ strokeDashoffset: 100 - v * 100, opacity: v ? 1 : 0 }} /></svg>}</span>;
}
/** How much of this month's work is done, from 0 to 1. */
export const part = (p: Project) => { const x = sumMade(monthOf(p)), { total, done } = progress(p); return x.size ? x.done / x.size : total ? done / total : 0; };
/** A bright colour for a picture that is always beside its name. Set with `data-c`; style.css has the values. */
export type Hue = 'pink' | 'blue' | 'aqua' | 'violet' | 'amber' | 'orange' | 'green' | 'slate';
const OUT_HUE: Record<string, Hue> = { stories: 'pink', reels: 'violet', posts: 'blue', designs: 'aqua', campaigns: 'orange', seo: 'green', website: 'slate', shoots: 'amber' };
/** The colour of a type of deliverable. Its bar uses the same one. */
export const outHue = (id: string): Hue => OUT_HUE[id] ?? 'violet';
const OUT_ICON: Record<string, LucideIcon> = { stories: CircleDashed, reels: Clapperboard, posts: Image, designs: Palette, campaigns: Megaphone, seo: SearchCheck, website: Globe, shoots: Camera };
/** The sign for something a brand gets every month. Always beside its name. */
export function OutputMark({ id }: { id: string }) { const I = isOwn(id) || id === 'other' ? Package : OUT_ICON[id]; return I ? <I size={18} strokeWidth={2.1} data-c={outHue(id)} aria-hidden="true" /> : null; }
/** Done in the full colour, then planned in a light one, then what still has to be planned. Takes the colour of the `data-c` around it. The words beside it say the same. */
export const TwoBar = ({ size, planned, done }: { size: number; planned: number; done: number }) => <span className="two" aria-hidden="true"><i className="k-plan" style={{ '--v': size ? planned / size : 0 } as CSSProperties} /><i className="k-done" style={{ '--v': size ? done / size : 0 } as CSSProperties} /></span>;
const GLYPH: Record<string, [string, ReactNode]> = {
  Instagram: ['#c13584', <g key="i" fill="none" stroke="#fff" strokeWidth="2"><rect x="5" y="5" width="14" height="14" rx="4.5" /><circle cx="12" cy="12" r="3.2" /><path d="M16 8h.01" strokeLinecap="round" /></g>],
  Facebook: ['#1668d8', <path key="f" fill="#fff" d="M13.4 20v-7h2.5l.4-2.9h-2.9V8.4c0-.9.3-1.4 1.5-1.4h1.5V4.5c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.7v2H8v2.9h2.5v7z" />],
  YouTube: ['#d01c1c', <path key="y" fill="#fff" d="M9.5 7.8v8.4l7-4.2z" />],
  LinkedIn: ['#0a5fb4', <path key="l" fill="#fff" d="M6 10h2.6v8H6zM7.3 6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM10.4 10h2.5v1.1c.4-.7 1.3-1.3 2.5-1.3 2.4 0 2.9 1.6 2.9 3.6V18h-2.6v-4.1c0-1 0-2-1.3-2s-1.4 1-1.4 2V18h-2.6z" />],
  Google: ['#23804a', <path key="g" fill="none" stroke="#fff" strokeWidth="2.6" d="M16.6 8.2A5.8 5.8 0 1 0 17.8 12H12.4" />],
  Website: ['#4b5568', <g key="w" fill="none" stroke="#fff" strokeWidth="1.8"><circle cx="12" cy="12" r="7" /><path d="M5 12h14M12 5c2.6 2.4 2.6 11.6 0 14M12 5c-2.6 2.4-2.6 11.6 0 14" /></g>],
};
/** A platform's small sign. Decorative: always put the name beside it or in hidden text. */
export function PlatformMark({ name }: { name: string }) { const g = GLYPH[name]; return g ? <svg className="sign" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="7" fill={g[0]} />{g[1]}</svg> : null; }
export const PlatformMarks = ({ list = [] }: { list?: string[] }) => list.length ? <span className="ons" title={list.join(', ')}>{list.map((x) => <PlatformMark key={x} name={x} />)}<span className="sr">{list.join(', ')}</span></span> : null;
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: 'main' | 'plain' | 'quiet' | 'danger' | 'danger-line' | 'live' | 'good'; small?: boolean };
export const Btn = ({ look = 'plain', small, className = '', type = 'button', ...p }: BtnProps) => <button type={type} className={`btn ${look}${small ? ' small' : ''} ${className}`} {...p} />;

/** A titled part of a long form. */
export function Box({ title, must, invalid, children }: { title: string; must?: boolean; invalid?: boolean; children: ReactNode }) {
  const id = useId();
  return <div className="box" role="group" aria-labelledby={id} aria-invalid={invalid || undefined} tabIndex={invalid ? -1 : undefined}><h2 id={id} className={must ? 'must' : undefined}>{title}{must && <span className="sr"> (mandatory)</span>}</h2>{children}</div>;
}
/** Explains the asterisk. Goes at the top of a form that has mandatory fields. */
export const MustNote = () => <p className="hint must-note">Fields marked <b>*</b> must be filled in.</p>;
/** Tick one or more people. */
export function PeoplePick({ label, must, list, on, set, note, error, busy, most = Infinity }: { label: string; must?: boolean; list: Person[]; on: string[]; set: (ids: string[]) => void; note: (p: Person) => string; error?: string; busy?: boolean; most?: number }) {
  const id = useId();
  return <fieldset className="picker" aria-invalid={!!error || undefined} aria-describedby={error ? id : undefined} tabIndex={-1}><legend className={`label${must ? ' must' : ''}`}>{label}{must && <span className="sr"> (mandatory)</span>}</legend><div className="options">{list.map((x) => { const has = on.includes(x.id); return <label key={x.id} className={has ? 'on' : ''}><input type="checkbox" checked={has} disabled={busy || (!has && on.length >= most)} onChange={() => set(has ? on.filter((y) => y !== x.id) : [...on, x.id])} /><Avatar id={x.id} name={x.name} dept={x.departmentId} size="s" /><span className="lead"><b>{x.name}</b><span className="soft">{note(x)}</span></span></label>; })}</div>{error && <p id={id} className="hint error">{error}</p>}</fieldset>;
}
/** A label with its input. `must` marks a mandatory field with an asterisk. */
export function Field({ label, icon, hint, error, optional, must, children }: { label: string; icon?: ReactNode; hint?: string; error?: string; optional?: boolean; must?: boolean; children: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean; 'aria-required'?: boolean }) => ReactNode }) {
  const id = useId(); const note = error || hint;
  return <div className="field"><label htmlFor={id} className={must ? 'must' : icon ? 'with-icon' : undefined}>{icon}{label}{optional && <span className="soft"> (optional)</span>}</label>
    {children({ id, 'aria-describedby': note ? `${id}n` : undefined, 'aria-invalid': error ? true : undefined, 'aria-required': must || undefined })}
    {note && <p id={`${id}n`} className={error ? 'hint error' : 'hint'}>{note}</p>}</div>;
}
/** Closes the window around it, asking first if something was typed. For Cancel buttons. */
const Leave = createContext<(() => void) | null>(null);
export const CancelBtn = ({ onClose, children = 'Cancel' }: { onClose: () => void; children?: ReactNode }) => { const leave = useContext(Leave); return <Btn onClick={leave ?? onClose}>{children}</Btn>; };
/** A window over the page. Changing any field in it counts as an edit, and closing then asks first. `dirty` adds edits made without a field.
 * `exact`: only `dirty` counts, for windows that save as you go or know better. */
export function Dialog({ title, onClose, children, wide, side, dirty = false, exact }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; side?: boolean; dirty?: boolean; exact?: boolean }) {
  const [touched, setTouched] = useState(false), edited = dirty || !exact && touched, drop = useDraft(edited, 'window');
  const leave = () => { if (edited) askDiscard((yes) => { if (yes) { drop(); onClose(); } }); else onClose(); };
  const ref = useRef<HTMLDialogElement>(null); const id = useId(); const problems = useProblems(); const since = useRef(Date.now());
  useEffect(() => {
    const d = ref.current!, opener = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => { d.close(); if (opener?.isConnected) opener.focus(); };
  }, []);
  // React passes "cancel" and "submit" up from a dialog opened inside this one, so check they are ours.
  const mine = (e: SyntheticEvent) => (e.target as HTMLElement).closest('dialog') === ref.current;
  const shown = problems.filter((p) => p.id >= since.current);
  return <dialog ref={ref} className={`dialog${wide ? ' wide' : ''}${side ? ' side-panel' : ''}`} aria-labelledby={id} onCancel={(e) => { if (!mine(e) || !e.cancelable) return; e.preventDefault(); leave(); }}
    // When Esc is pressed again and again, a browser closes the dialog whatever the page says. `onClose` then opens it again first and asks after, so the question is always on top.
    onClose={(e) => { if (!mine(e) || ref.current!.open) return; if (edited) ref.current!.showModal(); leave(); }}
    onChange={(e) => { const el = e.target as EventTarget as HTMLInputElement; if (!touched && mine(e) && el.type !== 'search') setTouched(true); }}
    onSubmit={(e) => { if (mine(e)) setTimeout(() => ref.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(), 30); }}>
    <header><h2 id={id}>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={leave}><X size={20} /></button></header>
    {shown.length > 0 && <p className="problem in-dialog" role="alert">{shown[shown.length - 1].text}</p>}<Leave value={leave}>{children}</Leave></dialog>;
}
export function Confirm({ title, text, action, danger, busy, only, no = 'Cancel', onYes, onClose }: { only?: boolean; no?: string; title: string; text: ReactNode; action: string; danger?: boolean; busy?: boolean; onYes: () => void; onClose: () => void }) {
  return <Dialog title={title} onClose={onClose}><div className="body"><p>{text}</p></div><footer>{!only && <Btn onClick={onClose}>{no}</Btn>}<Btn look={danger ? 'danger' : 'main'} disabled={busy} onClick={onYes}>{action}</Btn></footer></Dialog>;
}
/** The page heading. Also names the browser tab, so each page is announced. */
export function PageTitle({ children, name }: { children: string; name?: string }) {
  useEffect(() => { document.title = `${children} - ${BRAND}`; }, [children]);
  return <h1>{name ? <>{children.slice(0, -name.length).trim().split(' ').map((w, i) => <Fragment key={i}><span className="word">{w}</span> </Fragment>)}<span className="you word">{name}</span></> : children}</h1>;
}
export function Panel({ title, side, children, turn, id }: { title: string; side?: ReactNode; children: ReactNode; turn?: boolean; id?: string }) {
  return <section className={turn ? 'panel turn' : 'panel'} aria-label={title} id={id}><header><h2>{title}</h2>{side}</header>{children}</section>;
}
/** `title` is for a whole page with nothing on it: it becomes the page heading and the name of the browser tab. */
export const Empty = ({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) => <div className="empty">{title && <PageTitle>{title}</PageTitle>}<p>{children}</p>{action}</div>;
export const Loading = ({ label = 'Loading' }: { label?: string }) => <div className="loading" role="status"><span className="spin" aria-hidden="true" />{label}</div>;
/** Card shapes shown while projects load, so the page does not jump. */
export const Skeleton = ({ n = 3 }: { n?: number }) => <div role="status"><span className="sr">Loading</span><div className="cards" aria-hidden="true">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton"><i /><i /><i /><i /></div>)}</div></div>;
export const Problem = ({ children }: { children: ReactNode }) => <p className="problem" role="alert">{children}</p>;

export function Due({ date, done, short }: { date: string; done?: boolean; short?: boolean }) {
  const n = daysUntil(date);
  if (done) return short ? null : <span className="due">Finished</span>;
  if (short && daysUntil(date) > 1) return null;
  return <span className={n < 0 ? 'due late' : n <= 1 ? 'due soon' : 'due'}>{dueText(date)}</span>;
}
/** The due date on a small card: a calendar sign instead of the word "Due". */
export function DueChip({ date }: { date: string }) {
  const n = daysUntil(date), [, word, rest] = dueText(date).replace(n < 200 ? / 20\d\d$/ : '', '').match(/^(Due )?(.*)$/)!;
  return <span className={`due chip-due${n < 0 ? ' late' : n <= 1 ? ' soon' : ''}`}><CalendarDays size={14} strokeWidth={2.3} aria-hidden="true" /><span>{word && <span className="sr">{word}</span>}{rest[0].toUpperCase() + rest.slice(1)}</span></span>;
}
const HEALTH: Record<Health, [string, LucideIcon]> = { behind: ['behind', TriangleAlert], unplanned: ['unplanned', CalendarX], risk: ['risk', ClockAlert], ok: ['active', CirclePlay], idle: ['completed', CircleCheckBig] };
/** How a brand's month is going. `why` adds the reason beside it. */
/** Only the picture of a brand's status, for narrow lists. Nothing when it is on track. */
export function StageMark({ p }: { p: Project }) {
  const h = brandHealth(p), [c, I] = HEALTH[h.health]; if (h.health === 'ok' || h.health === 'idle') return null;
  return <span className={`stage-mark ${c}`}><I size={15} strokeWidth={2.4} aria-hidden="true" /><span className="sr">{healthText[h.health]}</span></span>;
}
export function StageTag({ p, why }: { p: Project; why?: boolean }) {
  const h = brandHealth(p), [c, I] = HEALTH[h.health];
  return <><span className={`tag ${c}`} title={h.why || undefined}><I size={15} strokeWidth={2.4} aria-hidden="true" />{healthText[h.health]}</span>{why && h.why && <span className="soft">{h.why}</span>}</>;
}
/** How full a bar is, from 0 to 1. */
export const fill = (part: number) => ({ '--v': Math.round(part * 100) }) as CSSProperties;
export function Progress({ total, done }: { total: number; done: number }) {
  return <span className="progress"><span className="bar" aria-hidden="true"><i style={fill(done / total)} /></span><span>{done} of {total}<span className="sr"> tasks done</span></span></span>;
}
/** This month in one line, for a brand's card. */
export function MonthLine({ p }: { p: Project }) {
  const x = sumMade(monthOf(p));
  return <span className="mini">{x.size > 0 && <TwoBar {...x} />}<span className="mini-line">{p.stage === 'completed' ? 'All work finished' : x.size ? `${x.done} of ${x.size} done in ${monthName(thisMonth())}` : 'No monthly plan yet'}<PlatformMarks list={p.platforms} /></span></span>;
}
/** Small overlapping faces for the people on a project. */
export function Faces({ p, max = 4 }: { p: Project; max?: number }) {
  const ids = [...p.ownerIds, ...p.memberIds.filter((i) => !p.ownerIds.includes(i))];
  if (!ids.length) return <span className="soft">Nobody on it yet</span>;
  return <span className="faces" role="img" aria-label={`On it: ${ids.map((i) => p.members[i]?.name).join(', ')}`}>{ids.slice(0, max).map((i) => <span key={i} title={p.members[i]?.name}><Avatar id={i} name={p.members[i]?.name ?? '?'} dept={p.members[i]?.departmentId} size="s" /></span>)}{ids.length > max && <span className="more">+{ids.length - max}</span>}</span>;
}
export function ProjectCards({ list }: { list: Project[] }) {
  return <Glide as="ul" className="cards">{list.map((p) => <li key={p.id} data-glide={p.id}><Link to={`/projects/${p.id}`} className="pcard">
    <span className="pcard-top"><BrandMark id={p.id} name={p.name} v={part(p)} /><span className="pcard-name"><b>{p.name}</b><span className="soft pcard-services" title={p.services.join(', ')}><span>{p.services.slice(0, 2).join(', ')}</span>{p.services.length > 2 && <span>+{p.services.length - 2}<span className="sr"> more</span></span>}</span></span></span>
    <span className="pcard-state"><StageTag p={p} /></span>
    <MonthLine p={p} /><span className="pcard-end"><span className="soft">{ownerNames(p)}</span><Faces p={p} /></span></Link></li>)}</Glide>;
}
/** A small field that opens a list with tick boxes, for choosing one or more people in a row of a table. `value` keeps the order they were picked in. */
export function WhoPick({ label, list, value, set, off, bad }: { label: string; list: Person[]; value: string[]; set: (ids: string[]) => void; off?: boolean; bad?: boolean }) {
  const { me } = useSession(), id = useId(), field = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null), [at, setAt] = useState<CSSProperties | null>(null);
  const first = (x: string) => list.find((p) => p.id === x)?.name.split(' ')[0] ?? 'Unknown', one = value.length === 1 ? list.find((p) => p.id === value[0]) : undefined;
  const says = one ? `${one.name}${one.id === me.id ? ' (you)' : ''}` : value.length ? names(value.map(first)) : 'Choose people';
  // The list floats above the window, so it is placed by hand: under the field, or over it when there is more room there.
  const place = () => { const r = field.current!.getBoundingClientRect(), wide = Math.min(Math.max(r.width, 264), innerWidth - 16), under = innerHeight - r.bottom - 12, over = r.top - 12, up = under < 240 && over > under; setAt({ width: wide, left: Math.max(8, Math.min(r.left, innerWidth - wide - 8)), maxHeight: Math.min(340, up ? over : under), ...(up ? { top: 'auto', bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4, bottom: 'auto' }) }); };
  useEffect(() => { if (!at) return; const shut = (e: Event) => { if (!(e.target instanceof Node && pop.current?.contains(e.target))) pop.current?.hidePopover(); }; addEventListener('scroll', shut, true); addEventListener('resize', shut); return () => { removeEventListener('scroll', shut, true); removeEventListener('resize', shut); }; }, [at]);
  return <><button ref={field} type="button" className={`who-field${value.length ? '' : ' none'}`} popoverTarget={id} disabled={off} aria-label={`${says}. ${label}`} title={value.length > 1 ? value.map((x) => list.find((p) => p.id === x)?.name).join(', ') : undefined} aria-invalid={bad || undefined}>{says}</button>
    <div ref={pop} id={id} popover="auto" role="group" aria-label={`People: ${label}`} className="who-list" style={at ?? undefined} onBeforeToggle={(e) => { if (e.newState === 'open') place(); }} onToggle={(e) => { if (e.newState === 'closed') setAt(null); }}
      // Enter closes the list. Otherwise it would send the form.
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); pop.current?.hidePopover(); } }}>{at && list.map((p) => <label key={p.id}><input type="checkbox" checked={value.includes(p.id)} onChange={() => set(toggle(value, p.id))} />{p.name}{p.id === me.id ? ' (you)' : ''}</label>)}</div></>;
}
/** Says that a deliverable given to several people still counts once. */
export const SharedNote = ({ what, first, n }: { what: string; first: string; n: number }) => <span className="hint shared-note">{n} people get this task. It counts as one {what.toLowerCase()}, with {first}.</span>;
/** Searchable staff list used wherever someone has to be chosen. */
/** Chooses one person. With a list as `value`, chooses several, and pressing someone again takes them off. */
export function PeoplePicker({ people, value, onChange, note, focus = true }: { focus?: boolean; people: Person[]; value: string | string[]; onChange: (id: string) => void; note?: (p: Person) => string }) {
  const { deptsName } = useSession(); const [q, setQ] = useState(''); const name = useId(); const many = Array.isArray(value), on = (id: string) => (many ? value.includes(id) : value === id);
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return people.filter((p) => !s || `${p.name} ${p.jobTitle} ${deptsName(p)}`.toLowerCase().includes(s)); }, [people, q, deptsName]);
  return <fieldset className="picker"><legend className={focus ? 'label must' : 'sr'}>{many ? 'Choose one or more people' : 'Choose a person'}</legend>
    <input type="search" data-autofocus={focus || undefined} aria-label="Search people" placeholder="Search by name, job or department" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="options">{list.map((p) => <label key={p.id} className={on(p.id) ? 'on' : ''}><input type={many ? 'checkbox' : 'radio'} name={name} checked={on(p.id)} onChange={() => onChange(p.id)} />
      <Avatar id={p.id} name={p.name} dept={p.departmentId} size="s" /><span className="lead"><b>{p.name}</b><span className="soft">{p.jobTitle || roleText[p.role]}, {deptsName(p)}</span></span>{note && <span className="soft end">{note(p)}</span>}</label>)}
      {!list.length && <p className="soft pad">{people.length ? 'Nobody matches that search.' : 'There is nobody left to ask.'}</p>}</div>{many && <p className="hint" role="status">{value.length ? `Chosen: ${value.map((id) => people.find((p) => p.id === id)?.name).filter(Boolean).join(', ')}` : 'Nobody chosen yet.'}</p>}</fieldset>;
}
/** The end of a form in a dialog. `children` says what saving does. */
export const FormEnd = ({ onClose, off, children }: { onClose: () => void; off?: boolean; children: ReactNode }) => <footer><CancelBtn onClose={onClose} /><Btn type="submit" look="main" disabled={off}>{children}</Btn></footer>;
/** The name of a month or day, with arrows to the one before and after. */
export const Stepper = ({ what, name, back, next, last }: { what: string; name: string; back: () => void; next: () => void; last?: boolean }) => <div className="month-name"><button type="button" className="icon-btn" aria-label={`Previous ${what}`} onClick={back}><ChevronLeft size={20} /></button><h2 aria-live="polite">{name}</h2><button type="button" className="icon-btn" aria-label={`Next ${what}`} disabled={last} onClick={next}><ChevronRight size={20} /></button></div>;
/** How much someone or something has open, and how much of it is late. */
export const Load = ({ n, late }: { n: ReactNode; late: number }) => <span className="load"><span>{n}</span>{late > 0 && <span className="late-text">{late} late</span>}</span>;
