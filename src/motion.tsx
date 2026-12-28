import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

/** True when the person has asked their device for less movement. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** True on a phone-sized screen. The same width as the phone styles in style.css. */
const small = matchMedia('(max-width: 760px)');
export const usePhone = () => useSyncExternalStore((f) => { small.addEventListener('change', f); return () => small.removeEventListener('change', f); }, () => small.matches);
const MOVE = 'cubic-bezier(0.25, 1, 0.5, 1)', ENTER = 'cubic-bezier(0.22, 1, 0.36, 1)';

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
  el.animate([{ opacity: 0, transform: dir ? `translateX(${dir * 22}px)` : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: ENTER });
}

let greeted = false;
/** True the first time Home opens after the app loads, so the opening plays once and not on every visit. */
export function useIntro() {
  const [first] = useState(!greeted);
  useEffect(() => { const t = setTimeout(() => { greeted = true; }, 600); return () => { clearTimeout(t); greeted = true; }; }, []);
  return first;
}
/** The curves from the Aspire logo. With `draw` they draw themselves once, then a light runs along them. */
export function Curves({ draw }: { draw?: boolean }) {
  const d = ['M160 300V130a45 45 0 0 0-90 0v165a90 90 0 0 0 180 0V20', 'M335 20v275a170 170 0 0 1-130 145'];
  return <svg className={draw ? 'curves draw' : 'curves'} viewBox="0 0 420 460" aria-hidden="true">{d.map((x) => <path key={x} d={x} pathLength={1} />)}{draw && d.map((x) => <path key={`${x} light`} className="light" d={x} pathLength={1} />)}</svg>;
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

const seen = new Map<string, number>();
/** Counts from the number this person last saw to the new one, so a change is noticed. */
export function CountUp({ id, n }: { id: string; n: number }) {
  const [shown, set] = useState(() => calm() ? n : seen.get(id) ?? 0); const now = useRef(shown); const el = useRef<HTMLElement>(null);
  useEffect(() => {
    const from = now.current, known = seen.has(id); seen.set(id, n);
    if (from === n) return;
    if (calm() || document.hidden) { now.current = n; set(n); return; }
    if (known) el.current?.closest('.flow button')?.animate([{ boxShadow: '0 0 0 0 #b7227480' }, { boxShadow: '0 0 0 12px #b7227400' }], { duration: 700, easing: 'ease-out' });
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 550)); now.current = Math.round(from + (n - from) * (1 - (1 - k) ** 3)); set(now.current); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [id, n]);
  return <strong ref={el}><span aria-hidden="true">{shown}</span><span className="sr">{n}</span></strong>;
}

/** A short burst of brand-coloured paper, for finishing something that matters. */
export function celebrate(from: Element | null | undefined, count = 44) {
  if (calm() || document.hidden) return;
  const b = from?.getBoundingClientRect(), x = b ? b.left + b.width / 2 : innerWidth / 2, y = Math.min(innerHeight * .7, Math.max(80, b ? b.top + b.height / 2 : innerHeight / 3));
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true'); document.body.append(box);
  const colours = ['#b72274', '#f0a92e', '#1d6b3c', '#1c5ab8', '#e58ab8'];
  const all = Array.from({ length: count }, (_, i) => {
    const p = document.createElement('i'), angle = -Math.PI / 2 + (Math.random() - .5) * 2.4, far = 110 + Math.random() * 210, dx = Math.cos(angle) * far, dy = Math.sin(angle) * far;
    p.style.cssText = `left:${x}px;top:${y}px;background:${colours[i % colours.length]}`; box.append(p);
    return p.animate([{ transform: 'rotate(0deg)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: .35, easing: 'ease-in' }, { transform: `translate(${dx * 1.25}px, ${dy + 260}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1200 + Math.random() * 500, easing: 'cubic-bezier(0.19, 1, 0.22, 1)', fill: 'forwards' }).finished;
  });
  void Promise.allSettled(all).then(() => box.remove());
}
