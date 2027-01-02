import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode, type RefObject } from 'react';

/** True when the person has asked their device for less movement. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** True on a phone-sized screen. The same width as the phone styles in style.css. */
const small = matchMedia('(max-width: 760px)');
export const usePhone = () => useSyncExternalStore((f) => { small.addEventListener('change', f); return () => small.removeEventListener('change', f); }, () => small.matches);
const narrow = matchMedia('(max-width: 1099.9px)');
/** Whether the side bar is slim, and a way to switch it. It starts slim on a narrow screen and wide on a large one. Each size remembers its own choice on this device. */
export function useSlim(): [boolean, (slim: boolean) => void] {
  const small = useSyncExternalStore((f) => { narrow.addEventListener('change', f); return () => narrow.removeEventListener('change', f); }, () => narrow.matches), key = small ? 'side:narrow' : 'side:wide';
  const [, again] = useState(0); let kept: string | null = null; try { kept = localStorage.getItem(key); } catch { /* Storage is off: use the starting size. */ }
  const slim = kept ? kept === 'slim' : small;
  return [slim, (to) => { try { localStorage.setItem(key, to ? 'slim' : 'full'); } catch { /* Nothing to remember. */ } again((n) => n + 1); }];
}
/** Narrower than this while being dragged, the side bar turns slim. */
const SLIM = 92, TURN = 152;
/** Dragging the edge of the side bar. It follows the pointer, and settles as slim or wide when let go. `slim` is how it looks right now. */
export function useSideDrag(shell: RefObject<HTMLElement | null>, kept: boolean, keep: (slim: boolean) => void) {
  const [live, setLive] = useState<boolean | null>(null), from = useRef<{ x: number; w: number; most: number; now: number } | null>(null);
  const end = (save: boolean) => { const f = from.current; if (!f) return; from.current = null; shell.current?.style.removeProperty('--side'); shell.current?.removeAttribute('data-drag'); setLive(null); if (save && f.now !== f.w) keep(f.now < TURN); };
  return { slim: live ?? kept, edge: {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); const w = e.currentTarget.parentElement!.offsetWidth; from.current = { x: e.clientX, w, now: w, most: Math.min(252, Math.max(212, innerWidth * .17)) }; shell.current?.setAttribute('data-drag', ''); },
    // The width is set on the page directly, so the whole app is not drawn again with every movement.
    onPointerMove: (e: PointerEvent<HTMLElement>) => { const f = from.current; if (!f) return; f.now = Math.max(SLIM, Math.min(f.most, f.w + e.clientX - f.x)); shell.current?.style.setProperty('--side', `${f.now}px`); setLive(f.now < TURN); },
    onPointerUp: () => end(true), onPointerCancel: () => end(false), onLostPointerCapture: () => end(false),
  } };
}
const MOVE = 'cubic-bezier(0.25, 1, 0.5, 1)', ENTER = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** When a page or tab last started sliding in. */
let slid = -1e4;
/** Children marked data-glide slide to their new place when the list changes, and new ones appear softly. */
export function useGlide<T extends HTMLElement>() {
  const root = useRef<T>(null); const last = useRef<{ width: number; at: Map<string, { x: number; y: number }> } | null>(null); const running = useRef(new Map<string, { el: Element; a: Animation }>());
  useLayoutEffect(() => {
    const box = root.current; if (!box) return;
    const o = box.getBoundingClientRect(), before = last.current, at = new Map<string, { x: number; y: number }>();
    const items = [...box.querySelectorAll<HTMLElement>('[data-glide]')];
    const quiet = !before || before.width !== o.width || items.length > 80 || calm() || document.hidden;
    const starts = items.map((el) => { // Something still moving carries on from where it is now.
      const id = el.dataset.glide!, r = running.current.get(id);
      if (r?.el === el && r.a.playState === 'running') { const b = el.getBoundingClientRect(); r.a.cancel(); return { x: b.left - o.left + box.scrollLeft, y: b.top - o.top }; }
      return before?.at.get(id);
    });
    items.forEach((el) => { const b = el.getBoundingClientRect(); at.set(el.dataset.glide!, { x: b.left - o.left + box.scrollLeft, y: b.top - o.top }); });
    // A list that has just loaded arrives one after another. Not when its page is sliding in already.
    if (!before && !calm() && !document.hidden && items.length <= 80 && performance.now() - slid > 320) items.slice(0, 10).forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 26, easing: ENTER, fill: 'backwards' }));
    if (!quiet) items.forEach((el, i) => {
      const id = el.dataset.glide!, from = starts[i], to = at.get(id)!; let a: Animation | undefined;
      if (!from) a = el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: ENTER });
      else if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) > 2) a = el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 340, easing: MOVE });
      if (a) running.current.set(id, { el, a });
    });
    last.current = { width: o.width, at };
  });
  return root;
}
export function Glide({ as = 'div', className, children }: { as?: 'div' | 'ul'; className?: string; children: ReactNode }) {
  const ref = useGlide<HTMLDivElement & HTMLUListElement>();
  return as === 'ul' ? <ul ref={ref} className={className}>{children}</ul> : <div ref={ref} className={className}>{children}</div>;
}

/** Brings a page or tab in from the side it lives on: 1 from the right, -1 from the left, 0 from just below. */
export function comeIn(el: Element | null | undefined, dir: number) {
  if (!el || calm() || document.hidden) return;
  slid = performance.now();
  el.animate([{ opacity: 0, transform: dir ? `translateX(${dir * 22}px)` : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: ENTER });
}

/** A number that runs to its new value. `from0` also runs the first time it is shown. Words around the number stay. */
export function CountUp({ value, from0 }: { value: string | number; from0?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null), text = String(value), was = useRef(from0 ? text.replace(/\d+/, '0') : text);
  useLayoutEffect(() => {
    const node = ref.current!.firstChild as Text, a = parseInt(was.current), b = parseInt(text), old = was.current; was.current = text;
    if (old === text || isNaN(a) || isNaN(b) || a === b || calm() || document.hidden) return;
    const t0 = performance.now(), ms = Math.min(700, 260 + Math.abs(b - a) * 45); let id = 0;
    const step = () => { const x = Math.min(1, (performance.now() - t0) / ms); node.nodeValue = text.replace(/\d+/, String(Math.round(a + (b - a) * (1 - (1 - x) ** 3)))); if (x < 1) id = requestAnimationFrame(step); };
    step(); return () => { cancelAnimationFrame(id); node.nodeValue = text; };
  }, [text]);
  return <span ref={ref}>{text}</span>;
}
/** The side bar's button: the page glides over, and the side bar opens out, instead of jumping. */
export function slideSide(side: HTMLElement, page: HTMLElement | null, was: number) {
  const by = was - side.offsetWidth; if (!by || calm() || document.hidden) return; const how = { duration: 260, easing: MOVE };
  page?.animate([{ transform: `translateX(${by}px)` }, { transform: 'none' }], how); if (by < 0) side.animate([{ clipPath: `inset(0 ${-by}px 0 0)` }, { clipPath: 'inset(0)' }], how);
}

let greeted = false;
/** True the first time Home opens after the app loads, so the opening plays once and not on every visit. */
export function useIntro() {
  const [first] = useState(!greeted);
  useEffect(() => { const t = setTimeout(() => { greeted = true; }, 600); return () => { clearTimeout(t); greeted = true; }; }, []);
  return first;
}
/** The O from the Orbit logo. With `draw` it draws itself once, then a light runs along it. */
export function Curves({ draw }: { draw?: boolean }) {
  const d = 'M150 336C196 330 236 290 236 244V152C236 118 210 98 176 98 98 98 28 170 28 262 28 348 86 418 162 418 250 418 322 346 322 246V104';
  return <svg className={draw ? 'curves draw' : 'curves'} viewBox="-10 -20 360 460" aria-hidden="true"><path d={d} pathLength={1} />{draw && <path className="light" d={d} pathLength={1} />}</svg>;
}

/** A group with one highlight that slides to whichever item is chosen. With `swap`, what follows it slides in from the same side. */
export function Slide({ as: As = 'div', className = '', swap, children, ...rest }: { swap?: boolean; as?: 'div' | 'nav'; className?: string; children: ReactNode; role?: string; 'aria-label'?: string }) {
  const ref = useRef<HTMLDivElement>(null); const last = useRef(-1);
  const place = () => {
    const box = ref.current, on = box?.querySelector<HTMLElement>('[aria-pressed=true], [aria-current=page]'); if (!box) return;
    box.classList.toggle('none', !on); if (!on) return;
    for (const [k, v] of [['--x', on.offsetLeft], ['--y', on.offsetTop], ['--w', on.offsetWidth], ['--h', on.offsetHeight]] as const) box.style.setProperty(k, `${v}px`);
    const at = [...box.children].indexOf(on), was = last.current; last.current = at;
    if (swap && was >= 0 && was !== at) for (let el = (box.nextElementSibling ? box : box.parentElement!).nextElementSibling; el; el = el.nextElementSibling) comeIn(el, Math.sign(at - was));
    if (!box.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('ready')));
  };
  useLayoutEffect(place);
  useEffect(() => { const o = new ResizeObserver(place); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return <As ref={ref} className={`slide ${className}`} {...rest}>{children}</As>;
}
