import { ExternalLink, ImageUp, Pencil, Plus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { setPages } from '../data';
import { db } from '../firebase';
import { shrinkLogo } from '../picture';
import { useAct, useSession } from '../state';
import type { Project } from '../types';
import { BrandMark, Btn, Dialog, Field, PlatformMark } from '../ui';
import { PAGES, pageLink, pageProblem, PLATFORMS } from '../work';

type Links = Record<string, string>;
/** The links as they will be saved: full addresses, and only the filled ones. */
export const tidyLinks = (l: Links): Links => Object.fromEntries(PLATFORMS.map((x) => [x, pageLink(x, l[x] ?? '')]).filter(([, v]) => v));
export const linksOk = (l: Links) => PLATFORMS.every((x) => !pageProblem(x, l[x] ?? ''));

/** Shows the brand's logo, with buttons to add, change or remove it. */
export function LogoField({ name, logo, onChange }: { name: string; logo: string; onChange: (logo: string) => void }) {
  const pick = useRef<HTMLInputElement>(null); const { say } = useAct();
  const choose = async (f: File | undefined) => { if (!f) return; try { onChange(await shrinkLogo(f)); } catch (e) { say((e as Error).message, true); } };
  return <div className="logo-field" role="group" aria-label="Brand logo">{logo || name.trim() ? <BrandMark name={name} logo={logo} size="l" /> : <span className="logo-none" aria-hidden="true"><ImageUp size={24} /></span>}
    <div><b>Brand logo <span className="soft">(optional)</span></b><p className="hint">JPG, PNG or SVG. A square logo looks best.</p>
      <div className="btns"><Btn small onClick={() => pick.current?.click()}><ImageUp size={17} aria-hidden="true" />{logo ? 'Change logo' : 'Add logo'}</Btn>{logo && <Btn small look="quiet" onClick={() => onChange('')}>Remove</Btn>}</div>
      <input ref={pick} type="file" accept="image/*" hidden aria-label="Choose a logo" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} /></div></div>;
}
/** One link for each social page, and the website. */
export function LinkFields({ links, onChange, tried }: { links: Links; onChange: (l: Links) => void; tried: boolean }) {
  const [left, setLeft] = useState<string[]>([]);
  return <div className="link-fields">{PLATFORMS.map((x) => { const v = links[x] ?? ''; return <Field key={x} label={PAGES[x].label} icon={<PlatformMark name={x} />} optional error={tried || left.includes(x) ? pageProblem(x, v) : ''}>{(a) =>
    <input {...a} type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={300} placeholder={PAGES[x].eg} value={v} onChange={(e) => onChange({ ...links, [x]: e.target.value })} onBlur={() => setLeft((l) => v && !l.includes(x) ? [...l, x] : l)} />}</Field>; })}</div>;
}
/** The brand's own pages, one press away. */
export function PageLinks({ p, onEdit }: { p: Project; onEdit?: () => void }) {
  const l = p.links ?? {}, there = PLATFORMS.filter((x) => l[x]), plain = p.platforms?.filter((x) => !l[x]) ?? [];
  if (!there.length && !plain.length && !onEdit) return null;
  return <div className="page-links">{there.map((x) => <a key={x} href={l[x]} target="_blank" rel="noopener noreferrer" title={l[x]}><PlatformMark name={x} /><span className="nm">{x}</span><ExternalLink size={14} aria-hidden="true" /><span className="sr"> (opens in a new tab)</span></a>)}
    {plain.map((x) => <span key={x} className="no-link" title={`${x}: no link yet`}><PlatformMark name={x} /><span className="nm">{x}</span></span>)}
    {onEdit && <Btn small look="quiet" onClick={onEdit}>{there.length ? <Pencil size={15} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}<span className={there.length ? 'nm' : undefined}>{there.length ? 'Edit logo and links' : 'Add logo and links'}</span></Btn>}</div>;
}
/** The brand's manager keeps the logo and links up to date, without opening the whole brand form. */
export function PagesDialog({ p, onClose }: { p: Project; onClose: () => void }) {
  const { me } = useSession(); const { act, busy } = useAct(); const [logo, setLogo] = useState(p.logo ?? ''); const [links, setLinks] = useState<Links>(p.links ?? {}); const [tried, setTried] = useState(false);
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (!linksOk(links)) return; if ((await act(() => setPages(db, me, p, { logo, links: tidyLinks(links) }), 'Logo and links saved')).ok) onClose(); };
  return <Dialog title="Logo and links" onClose={onClose} wide><form onSubmit={save} noValidate><div className="body"><LogoField name={p.name} logo={logo} onChange={setLogo} /><LinkFields links={links} onChange={setLinks} tried={tried} /></div>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn type="submit" look="main" disabled={busy}>{busy ? 'Saving' : 'Save'}</Btn></footer></form></Dialog>;
}
