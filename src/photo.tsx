// Profile pictures: looking at one up close, and choosing the square part of a new one.
import { doc, getDoc } from 'firebase/firestore';
import { Check, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { setPhoto } from './data';
import { db } from './firebase';
import { calm } from './motion';
import { cutPhoto, type Cut, type Opened } from './picture';
import { useAct, useSession } from './state';
import { Btn, Dialog } from './ui';

/** Where the square is: how close, and its middle in the picture's own pixels. */
interface View { z: number; x: number; y: number }
/** A square window on a picture. Drag to move; pinch, scroll, double press, the slider or the keyboard to zoom. It can never leave the picture. */
function Frame({ src, w, h, most, label, round, onView }: { src: string; w: number; h: number; most: number; label: string; round?: boolean; onView?: (c: Cut) => void }) {
  const side = Math.min(w, h), box = useRef<HTMLDivElement>(null), hands = useRef(new Map<number, { x: number; y: number }>());
  const [v, set] = useState<View>({ z: 1, x: w / 2, y: h / 2 }); const [soft, setSoft] = useState(false);
  const fit = useCallback(({ z, x, y }: View): View => { const k = Math.min(most, Math.max(1, z)), half = side / k / 2; return { z: k, x: Math.min(w - half, Math.max(half, x)), y: Math.min(h - half, Math.max(half, y)) }; }, [most, side, w, h]);
  /** Zooms while the spot under the pointer stays where it is. */
  const zoom = useCallback((to: (z: number) => number, at?: { clientX: number; clientY: number }, ease = false) => { setSoft(ease && !calm()); set((o) => {
    const b = box.current!.getBoundingClientRect(), z = Math.min(most, Math.max(1, to(o.z))), dx = at ? (at.clientX - b.left) / b.width - .5 : 0, dy = at ? (at.clientY - b.top) / b.height - .5 : 0, gain = side / o.z - side / z;
    return fit({ z, x: o.x + dx * gain, y: o.y + dy * gain });
  }); }, [fit, most, side]);
  const move = useCallback((dx: number, dy: number, ease = false) => { setSoft(ease && !calm()); set((o) => { const k = side / (o.z * box.current!.clientWidth); return fit({ z: o.z, x: o.x - dx * k, y: o.y - dy * k }); }); }, [fit, side]);
  useEffect(() => { onView?.({ x: v.x - side / v.z / 2, y: v.y - side / v.z / 2, side: side / v.z }); }, [v, side, onView]);
  // React cannot stop the page from scrolling along, so this one is added by hand.
  useEffect(() => { const el = box.current!, f = (e: WheelEvent) => { e.preventDefault(); zoom((z) => z * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? .012 : .005)), e); }; el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f); }, [zoom]);
  const down = (e: PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); hands.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const drag = (e: PointerEvent) => {
    const l = hands.current, was = l.get(e.pointerId); if (!was) return; const now = { x: e.clientX, y: e.clientY }, other = [...l].find(([id]) => id !== e.pointerId)?.[1]; l.set(e.pointerId, now);
    if (!other) { move(now.x - was.x, now.y - was.y); return; }
    // Two fingers: half of what one of them moved moves the picture, and the distance between them zooms it.
    const far = (a: { x: number; y: number }) => Math.hypot(a.x - other.x, a.y - other.y); move((now.x - was.x) / 2, (now.y - was.y) / 2); if (far(was) > 8) { const by = far(now) / far(was); zoom((z) => z * by, { clientX: (now.x + other.x) / 2, clientY: (now.y + other.y) / 2 }); }
  };
  const up = (e: PointerEvent) => { hands.current.delete(e.pointerId); };
  const keys = (e: KeyboardEvent) => { const s = 40, go: Record<string, () => void> = { ArrowLeft: () => move(s, 0, true), ArrowRight: () => move(-s, 0, true), ArrowUp: () => move(0, s, true), ArrowDown: () => move(0, -s, true), '+': () => zoom((z) => z * 1.25, undefined, true), '=': () => zoom((z) => z * 1.25, undefined, true), '-': () => zoom((z) => z / 1.25, undefined, true) }; if (e.metaKey || e.ctrlKey || !go[e.key]) return; e.preventDefault(); go[e.key](); };
  return <><div ref={box} className={`frame${v.z > 1 || w !== h ? ' moves-on' : ''}`} role="group" aria-label={`${label}. Arrow keys move it, plus and minus zoom.`} tabIndex={0} data-autofocus onKeyDown={keys} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onDoubleClick={(e) => zoom((z) => z > 1.05 ? 1 : Math.min(2.5, most), e, true)}>
      <img src={src} alt="" draggable={false} style={{ width: `${100 * w / side}%`, height: `${100 * h / side}%`, transition: soft ? 'transform .2s var(--out)' : 'none', transform: `translate(${100 * (side / 2 - v.x * v.z) / w}%, ${100 * (side / 2 - v.y * v.z) / h}%) scale(${v.z})` }} />{round && <span className="ring" aria-hidden="true" />}</div>
    <div className="zoomer"><button type="button" className="icon-btn" aria-label="Zoom out" disabled={v.z <= 1} onClick={() => zoom((z) => z / 1.35, undefined, true)}><ZoomOut size={20} /></button>
      <input type="range" aria-label="Zoom" aria-valuetext={`${Math.round(v.z * 100)}%`} min={1} max={most} step={.01} value={v.z} onChange={(e) => { const z = Number(e.target.value); zoom(() => z); }} />
      <button type="button" className="icon-btn" aria-label="Zoom in" disabled={v.z >= most} onClick={() => zoom((z) => z * 1.35, undefined, true)}><ZoomIn size={20} /></button></div></>;
}

/** Someone's picture, large. The sharp copy is read only now, so lists stay light. */
export function PhotoDialog({ id, name, small, onClose }: { id: string; name: string; small: string; onClose: () => void }) {
  const [large, setLarge] = useState('');
  // A copy made for an earlier picture does not count.
  useEffect(() => { let on = true; getDoc(doc(db, 'photos', id)).then((s) => { const d = s.data(); if (on && d?.small === small) setLarge(d.large); }, (e) => console.warn('Only the small picture could be shown:', e)); return () => { on = false; }; }, [id, small]);
  return createPortal(<Dialog title={name} onClose={onClose}><div className="body photo"><Frame src={large || small} w={640} h={640} most={4} label={`Picture of ${name}`} /></div></Dialog>, document.body);
}
/** After choosing a file: which square part of it to use. */
export function CutDialog({ pic, onClose }: { pic: Opened; onClose: () => void }) {
  const { me } = useSession(), { act, busy, say } = useAct(), cut = useRef<Cut | null>(null), keep = useCallback((c: Cut) => { cut.current = c; }, []);
  const save = async () => { let p: { small: string; large: string }; try { p = await cutPhoto(pic, cut.current!); } catch (e) { say((e as Error).message, true); return; } if ((await act(() => setPhoto(db, me.id, p.small, p.large), 'Profile picture updated')).ok) onClose(); };
  // Never so close that the picture turns to blocks.
  return <Dialog title="Choose the frame" onClose={onClose}><div className="body photo"><p className="soft">Drag the picture to move it, and zoom to get closer.</p><Frame src={pic.url} w={pic.w} h={pic.h} most={Math.min(6, Math.max(1.5, Math.min(pic.w, pic.h) / 200))} label="Your picture" round onView={keep} /><p className="hint">The circle is what people see in lists. Pressing your picture shows the whole square.</p></div>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn look="main" disabled={busy} onClick={() => void save()}><Check size={17} aria-hidden="true" />Use this picture</Btn></footer></Dialog>;
}
