// NEW YEAR THEME, temporary. It switches itself off on 5 January 2027.
// To delete it: remove this file and newyear.css, and the pieces marked "New Year" in pages/Home.tsx.
import './newyear.css';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { today } from './lib';
import { X } from 'lucide-react';
import { calm } from './motion';

const FROM = '2026-12-26', OFF = '2027-01-05', DAY = '2027-01-01';
/** The words for today, or nothing when the theme is off. */
export function newYear() {
  const now = today(); if (now < FROM || now >= OFF) return null;
  const left = Math.round((Date.parse(DAY) - Date.parse(now)) / 864e5);
  return { hello: left > 0 ? '' : 'Happy New Year', wish: left > 0 ? 'Happy New Year in advance' : 'Happy New Year', note: left > 0 ? `${left} ${left === 1 ? 'day' : 'days'} to 2027` : 'Welcome to 2027' };
}
const rays = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => { const t = (2 * Math.PI * i) / n, far = i % 2 ? b * .74 : b, x = Math.cos(t), y = Math.sin(t); return { d: `M${(x * a).toFixed(1)} ${(y * a).toFixed(1)}L${(x * far).toFixed(1)} ${(y * far).toFixed(1)}`, x: x * (far + 9), y: y * (far + 9) }; });
const BURST = rays(16, 26, 82);
const YEAR = ['M10 52C10 22 34 4 62 4 92 4 114 24 114 52 114 82 94 100 66 128L10 196H118', 'M218 147C246 143 270 119 270 92V36C270 16 254 4 234 4 187 4 145 47 145 102 145 154 180 196 225 196 278 196 321 153 321 93V8', 'M355 52C355 22 379 4 407 4 437 4 459 24 459 52 459 82 439 100 411 128L355 196H463', 'M488 4H596L528 196'];
/** 2027 in the logo's line, its 0 being the Orbit O. With `draw` it draws itself once; after that a light runs through it now and then. */
export function NewYearSky({ draw }: { draw: boolean }) {
  const still = calm(), shine = useRef<SVGGElement>(null);
  useEffect(() => {
    if (still) return;
    const l = [...shine.current!.children].map((x, i) => x.animate([{ strokeDashoffset: .16, opacity: 0 }, { opacity: 1, offset: .03 }, { opacity: 1, offset: .15 }, { strokeDashoffset: -1, opacity: 0, offset: .18 }, { strokeDashoffset: -1, opacity: 0 }], { duration: 6000, delay: 2000 + i * 380, iterations: Infinity, easing: 'linear', fill: 'backwards' }));
    return () => l.forEach((a) => a.cancel());
  }, [still]);
  return <><svg className={`curves year${draw ? ' draw' : ''}`} viewBox="-14 -14 630 228" aria-hidden="true">{YEAR.map((d, i) => <path key={d} pathLength={1} d={d} className={i === 1 ? 'o' : ''} />)}{!still && <g ref={shine} className="shine">{YEAR.map((d) => <path key={d} pathLength={1} d={d} />)}</g>}</svg>
    {still ? ['b-a', 'b-b', 'b-c'].map((k) => <svg key={k} className={`burst ${k}`} viewBox="-100 -100 200 200" aria-hidden="true">{BURST.map((r, i) => <g key={i}><path d={r.d} /><circle cx={r.x} cy={r.y} r={2.6} /></g>)}</svg>) : <Fireworks />}</>;
}
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; c: string; w: number };
type Rocket = { x: number; y: number; to: number; vy: number; c: string; size: number };
const COLOURS = ['#ffd98a', '#ff7dbd', '#ffffff', '#ffb35c', '#c9a2ff'];
/** Fireworks that go off by themselves, on the emptier right side. A press on an empty part of the panel sends one there. They stop while the panel is out of sight. */
function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!, g = el.getContext('2d'), stage = el.parentElement!; if (!g) return;
    let w = 0, h = 0, frame = 0, last = 0, wait = .5, shot = 0; let rockets: Rocket[] = [], sparks: Spark[] = [];
    const any = (a: number, b: number) => a + Math.random() * (b - a), pick = () => COLOURS[Math.floor(Math.random() * COLOURS.length)];
    const fit = () => { const r = Math.min(devicePixelRatio, 2); w = stage.clientWidth; h = stage.clientHeight; el.width = w * r; el.height = h * r; g.setTransform(r, 0, 0, r, 0, 0); g.lineCap = 'round'; };
    const send = (x: number, to: number, size: number) => { if (rockets.length < 5) rockets.push({ x, y: h + 4, to, vy: -Math.sqrt(2 * 300 * Math.max(40, h - to)), c: pick(), size }); };
    const burst = (r: Rocket) => {
      const n = Math.round(26 + r.size * 18), second = pick(), ring = Math.random() < .3, turn = any(0, 6.3);
      for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2, v = (ring ? 230 : i % 2 ? any(120, 165) : any(220, 265)) * r.size; sparks.push({ x: r.x, y: r.to, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: any(1.1, 1.7), c: i % 2 ? second : r.c, w: i % 2 ? 1.4 : 2 }); }
    };
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw); const t = Math.min(.05, (now - last) / 1000); if (t < .015) return; last = now;
      if ((wait -= t) <= 0) { const small = w < 700; send(w * (small ? any(.35, .97) : any(.5, .97)), h * any(.12, .45), any(.65, 1.05) * (small ? .65 : 1)); shot++; wait = shot < 4 ? .45 : shot % 5 === 0 ? .3 : any(1.3, 2.6); }
      g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
      const line = (x: number, y: number, x2: number, y2: number, c: string, wide: number, see: number) => { g.globalAlpha = see; g.strokeStyle = c; g.lineWidth = wide; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); };
      rockets = rockets.filter((r) => { r.y += r.vy * t; r.vy += 300 * t; if (r.vy > -30 || r.y <= r.to) { r.to = r.y; burst(r); return false; } line(r.x, r.y, r.x, r.y + Math.min(26, -r.vy * .07), r.c, 2, .7); return true; });
      const slow = Math.exp(-2.1 * t);
      sparks = sparks.filter((s) => { s.age += t; if (s.age > s.life) return false; s.vx *= slow; s.vy = s.vy * slow + 46 * t; s.x += s.vx * t; s.y += s.vy * t; const left = 1 - s.age / s.life; line(s.x, s.y, s.x - s.vx * .15, s.y - s.vy * .15, s.c, s.w, .8 * Math.min(1, left * 1.6)); return true; });
      g.globalAlpha = 1;
    };
    const press = (e: PointerEvent) => { if ((e.target as Element).closest('a, button')) return; const b = stage.getBoundingClientRect(); send(e.clientX - b.left, Math.max(20, e.clientY - b.top), .9); };
    const size = new ResizeObserver(fit), seen = new IntersectionObserver(([x]) => { cancelAnimationFrame(frame); if (x.isIntersecting) { last = performance.now(); frame = requestAnimationFrame(draw); } });
    fit(); size.observe(stage); seen.observe(stage); stage.addEventListener('pointerdown', press);
    return () => { cancelAnimationFrame(frame); size.disconnect(); seen.disconnect(); stage.removeEventListener('pointerdown', press); };
  }, []);
  return <canvas ref={ref} className="fireworks" aria-hidden="true" />;
}

const INK = '#1d1518', SKIN = '#e8ad80', HAIR = '#17131a';
/** The founder as a classic hand-drawn cartoon: bold outlines, flat colours and big round eyes, with his own swept hair, thick brows, beard, grey suit and navy tie. The classes are the joints that move. */
const Boy = () => <svg viewBox="0 0 240 440" fill="none" aria-hidden="true">
  <ellipse cx="120" cy="431" rx="70" ry="6" fill="#1c0812" opacity=".16" />
  <g className="legs"><g className="leg-b" style={{ transformOrigin: '138px 316px' }}><path d="M138 316V364" stroke={INK} strokeWidth="29" strokeLinecap="round" /><path d="M138 316V364" stroke="#5f667c" strokeWidth="23" strokeLinecap="round" /><g className="shin" style={{ transformOrigin: '138px 364px' }}><path d="M138 364V402" stroke={INK} strokeWidth="27" strokeLinecap="round" /><path d="M138 364V402" stroke="#5f667c" strokeWidth="21" strokeLinecap="round" /><circle cx="138" cy="364" r="10.5" fill="#5f667c" /><path d="M138 354V364" stroke="#5f667c" strokeWidth="19" /><g className="shoe" style={{ transformOrigin: '138px 418px' }}><path d="M126 406H151C158 412 158 426 152 431H106C94 430 96 414 110 412 118 411 123 410 126 406Z" fill="#7a4528" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" /><path d="M101 425H155" stroke={INK} strokeWidth="2.5" /></g></g></g><g className="leg-a" style={{ transformOrigin: '103px 316px' }}><path d="M103 316V364" stroke={INK} strokeWidth="29" strokeLinecap="round" /><path d="M103 316V364" stroke="#5f667c" strokeWidth="23" strokeLinecap="round" /><g className="shin" style={{ transformOrigin: '103px 364px' }}><path d="M103 364V402" stroke={INK} strokeWidth="27" strokeLinecap="round" /><path d="M103 364V402" stroke="#5f667c" strokeWidth="21" strokeLinecap="round" /><circle cx="103" cy="364" r="10.5" fill="#5f667c" /><path d="M103 354V364" stroke="#5f667c" strokeWidth="19" /><g className="shoe" style={{ transformOrigin: '103px 418px' }}><path d="M91 406H116C123 412 123 426 117 431H71C59 430 61 414 75 412 83 411 88 410 91 406Z" fill="#7a4528" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" /><path d="M66 425H120" stroke={INK} strokeWidth="2.5" /></g></g></g></g>
  <g className="top"><g className="arm-a" style={{ transformOrigin: '66px 222px' }}><path d="M66 222V256" stroke={INK} strokeWidth="27" strokeLinecap="round" /><path d="M66 222V256" stroke="#8f96ab" strokeWidth="21" strokeLinecap="round" /><g className="fore" style={{ transformOrigin: '66px 256px' }}><path d="M60 304 57 319M67 306V323M74 303 78 317M75 296 85 303" stroke={INK} strokeWidth="13" strokeLinecap="round" /><circle cx="66" cy="297" r="13" fill={SKIN} stroke={INK} strokeWidth="3.5" /><path d="M60 304 57 319M67 306V323M74 303 78 317M75 296 85 303" stroke={SKIN} strokeWidth="7" strokeLinecap="round" /><path d="M66 256V274" stroke={INK} strokeWidth="26" strokeLinecap="round" /><path d="M66 256V274" stroke="#8f96ab" strokeWidth="20" strokeLinecap="round" /><circle cx="66" cy="256" r="10" fill="#8f96ab" /><path d="M66 247V256" stroke="#8f96ab" strokeWidth="18" /><rect x="54" y="280" width="24" height="8" rx="3" fill="#fff" stroke={INK} strokeWidth="3" /></g></g>
    <path d="M88 200C70 204 60 216 60 238L66 316C68 325 172 325 174 316L180 238C180 216 170 204 152 200Z" fill="#8f96ab" stroke={INK} strokeWidth="3.5" /><path d="M160 206C172 212 177 222 177 238L171 314C168 319 158 320 146 321 158 290 164 250 160 206Z" fill="#767d93" />
    <path d="M92 198 120 288 148 198Z" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" /><path d="M113 218H127L130 229 126 235 131 268 120 286 109 268 114 235 110 229Z" fill="#2b3f8c" stroke={INK} strokeWidth="3" strokeLinejoin="round" /><path d="M112 235H128" stroke={INK} strokeWidth="2.5" />
    <path d="M88 200 74 224 84 234 76 242 120 290V322M152 200 166 224 156 234 164 242 120 290" fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" /><circle cx="127" cy="304" r="3" fill={INK} /><path d="M78 292H98M142 292H162" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    <path d="M94 196 120 220 105 232 86 206ZM146 196 120 220 135 232 154 206Z" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    <path d="M98 176H142V206L120 224 98 206Z" fill="#cf9166" stroke={INK} strokeWidth="3" />
    <g className="head"><g transform="matrix(.26 0 0 .26 -18.3 -30.3)" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round">
      <path d="M326 522C300 496 280 512 285 560 288 600 292 640 302 666 310 684 326 682 334 672ZM730 522C756 496 784 510 780 560 776 604 772 646 758 672 750 686 736 684 724 674Z" fill={SKIN} stroke={INK} /><path d="M302 548C312 556 314 590 308 618M763 548C753 556 751 590 757 618" stroke={INK} strokeWidth="9" />
      <path d="M326 440C324 540 326 610 332 680 338 744 354 792 398 840 436 882 482 906 528 906 576 906 620 882 658 840 702 792 718 744 724 680 730 610 732 540 726 440 716 340 640 300 526 300 414 300 336 340 326 440Z" fill={SKIN} stroke={INK} />
      <path d="M690 370C704 470 706 580 684 700 716 650 726 560 720 440Z" fill="#cf9166" /><ellipse cx="392" cy="646" rx="34" ry="20" fill="#ee8671" opacity=".45" /><ellipse cx="662" cy="646" rx="34" ry="20" fill="#ee8671" opacity=".45" />
      <path d="M322 540C322 600 326 640 332 684 338 744 354 792 398 840 436 882 482 906 528 906 576 906 620 882 658 840 702 792 718 744 724 684 730 640 734 600 734 540L724 566C722 620 718 670 706 716 690 768 654 812 612 832 584 842 560 822 527 818 494 822 470 842 442 832 402 812 366 768 350 716 338 670 334 620 332 566Z" fill="#2b2125" /><path d="M490 782C512 775 542 775 564 782 556 800 548 812 550 830H504C506 812 498 800 490 782Z" fill="#2b2125" />
      <g className="mouth"><path d="M448 712C500 726 554 726 606 712 598 754 570 772 527 772 484 772 456 754 448 712Z" fill="#8e1f2c" stroke={INK} strokeWidth="10" /><path d="M460 721C504 731 550 731 594 721L588 737C548 746 506 746 466 737Z" fill="#fff" /><path d="M494 762C510 750 544 750 560 762 540 769 514 769 494 762Z" fill="#ec7f78" /></g>
      <path d="M527 688C500 668 446 680 428 712 422 722 418 732 414 744 438 724 474 712 527 716 580 712 616 724 640 744 636 732 632 722 626 712 608 680 554 668 527 688Z" fill="#2b2125" />
      <ellipse cx="430" cy="548" rx="56" ry="45" fill="#fff" stroke={INK} strokeWidth="9" /><ellipse cx="625" cy="548" rx="56" ry="45" fill="#fff" stroke={INK} strokeWidth="9" /><circle cx="436" cy="548" r="28" fill="#4a2c1f" /><circle cx="619" cy="548" r="28" fill="#4a2c1f" /><circle cx="436" cy="548" r="14" fill={INK} /><circle cx="619" cy="548" r="14" fill={INK} /><circle cx="447" cy="537" r="9" fill="#fff" /><circle cx="630" cy="537" r="9" fill="#fff" />
      <path d="M368 548C380 496 474 488 490 546M565 546C580 488 676 496 688 548" stroke={INK} strokeWidth="15" />
      <g className="lids"><ellipse cx="430" cy="548" rx="60" ry="49" fill={SKIN} /><ellipse cx="625" cy="548" rx="60" ry="49" fill={SKIN} /><path d="M372 552C396 580 464 580 488 552M567 552C592 580 660 580 684 552" stroke={INK} strokeWidth="14" /></g>
      <path d="M508 574C506 606 474 620 480 644 486 662 508 652 527 662 546 652 570 662 576 644 580 630 572 620 564 612" stroke={INK} strokeWidth="10" />
      <path d="M352 486C372 450 432 442 492 468 498 480 492 490 478 488 436 478 392 474 352 486ZM704 486C684 450 624 442 564 468 558 480 564 490 578 488 620 478 664 474 704 486Z" fill={HAIR} stroke={HAIR} strokeWidth="5" />
      <path d="M330 590C318 540 298 500 290 440 282 390 298 350 316 312 336 254 400 208 470 190 540 170 620 176 690 206 740 222 772 262 778 300 790 312 790 336 776 348 768 354 760 354 756 352 772 390 774 450 764 496 756 530 740 556 730 590 726 540 726 480 718 420 712 372 690 342 652 328 606 314 566 324 536 336 508 344 484 340 462 330 430 322 404 330 382 348 352 376 338 420 332 470Z" fill={HAIR} stroke={INK} />
      <path d="M352 306C410 226 520 200 622 218M412 306C480 244 580 230 690 268M520 312C580 270 660 268 730 322M318 400C316 370 324 350 334 336" stroke="#5b5468" strokeWidth="12" /></g></g>
    <g className="arm-b" style={{ transformOrigin: '174px 222px' }}><path d="M174 222V256" stroke={INK} strokeWidth="27" strokeLinecap="round" /><path d="M174 222V256" stroke="#8f96ab" strokeWidth="21" strokeLinecap="round" /><g className="fore" style={{ transformOrigin: '174px 256px' }}><path d="M168 304 165 319M175 306V323M182 303 186 317M165 296 155 303" stroke={INK} strokeWidth="13" strokeLinecap="round" /><circle cx="174" cy="297" r="13" fill={SKIN} stroke={INK} strokeWidth="3.5" /><path d="M168 304 165 319M175 306V323M182 303 186 317M165 296 155 303" stroke={SKIN} strokeWidth="7" strokeLinecap="round" /><path d="M174 256V274" stroke={INK} strokeWidth="26" strokeLinecap="round" /><path d="M174 256V274" stroke="#8f96ab" strokeWidth="20" strokeLinecap="round" /><circle cx="174" cy="256" r="10" fill="#8f96ab" /><path d="M174 247V256" stroke="#8f96ab" strokeWidth="18" /><rect x="162" y="280" width="24" height="8" rx="3" fill="#fff" stroke={INK} strokeWidth="3" /></g></g></g>
</svg>;
/** The small note beside the date. The boy comes up once when Orbit opens on Home; pressing the note calls him back. */
export function NewYearNote({ first, name }: { first: boolean; name: string }) {
  const [come, setCome] = useState(0), ny = newYear();
  useEffect(() => { if (!first) return; const t = setTimeout(() => setCome((n) => n || 1), 1300); return () => clearTimeout(t); }, [first]);
  if (!ny) return null;
  return <><button type="button" className="ny-note" title="See the New Year wish" onClick={() => setCome((n) => n + 1)}>{ny.note}</button>{come > 0 && createPortal(<Wisher key={come} words={ny.wish} name={name} onGone={() => setCome(0)} />, document.body)}</>;
}
const STEP = 370;
/** He walks in from the bottom right, stops, waves, and walks back out. */
function Wisher({ words, name, onGone }: { words: string; name: string; onGone: () => void }) {
  const box = useRef<HTMLDivElement>(null), gone = useRef(onGone), leave = useRef(() => {}); gone.current = onGone;
  useEffect(() => {
    const el = box.current!, still = calm(), one = (c: string) => el.querySelector(c)!, boy = el.lastElementChild!, say = one('.ny-say'); let left = false; const all: Animation[] = [];
    const play = (x: Element, k: Keyframe[], o: KeyframeAnimationOptions) => { const a = x.animate(k, { fill: 'both', ...o }); all.push(a); return a; };
    const turn = (...l: [number, number][]) => l.map(([offset, r]) => ({ offset, transform: `rotate(${r}deg)` })), to = (c: string, r: number, delay: number, duration = 260) => play(one(c), [{ transform: `rotate(${r}deg)` }], { fill: 'forwards', delay, duration, easing: 'ease-in-out' });
    const at = boy.getBoundingClientRect(), far = innerWidth - at.left + 12, steps = Math.max(3, Math.round(far / (at.width * .31))), walkFor = steps * STEP;
    // Each leg swings back while it carries him, then bends and comes forward. The legs are half a turn apart, and the arms go against them.
    const walk = (easing: string, from: string, till: string) => {
      const o = { duration: STEP * 2, iterations: steps / 2, fill: 'forwards' as const }, thigh = turn([0, 21], [.5, -21], [.75, 10], [1, 21]), knee = turn([0, 0], [.4, -4], [.7, -50], [1, 0]);
      play(one('.leg-a'), thigh, o); play(one('.leg-a .shin'), knee, o); play(one('.leg-b'), thigh, { ...o, iterationStart: .5 }); play(one('.leg-b .shin'), knee, { ...o, iterationStart: .5 });
      play(one('.arm-a'), turn([0, -20], [.5, 24], [1, -20]), { ...o, easing: 'linear' }); play(one('.arm-b'), turn([0, 20], [.5, -24], [1, 20]), o);
      play(one('.top'), [{ transform: 'translateY(3px) rotate(-1.2deg)' }, { transform: 'translateY(-4px)', offset: .5 }, { transform: 'translateY(3px) rotate(1.2deg)' }], { duration: STEP, iterations: steps, direction: 'alternate', easing: 'ease-in-out' });
      return play(boy, [{ transform: from }, { transform: till }], { duration: walkFor, easing });
    };
    const off = `translateX(${far}px)`, seen = [{ visibility: 'hidden', opacity: 0 }, { visibility: 'visible', opacity: 1 }]; let stay = 7000;
    if (still) { play(el, seen, { duration: 200 }); to('.arm-b', -52, 0, 0); to('.arm-b .fore', -112, 0, 0); play(one('.leg-b .shoe'), [{ transform: 'scaleX(-1)' }], { duration: 0 }); } else {
      walk('linear', off, 'none'); stay += walkFor;
      for (const c of ['.leg-a', '.leg-b', '.leg-a .shin', '.leg-b .shin', '.arm-a']) to(c, 0, walkFor); play(one('.top'), [{ transform: 'none' }], { fill: 'forwards', delay: walkFor, duration: 260 });
      play(one('.leg-b .shoe'), [{ transform: 'scaleX(-1)' }], { fill: 'forwards', delay: walkFor, duration: 260 });
      to('.arm-b', -52, walkFor + 60, 380); to('.arm-b .fore', -98, walkFor + 60, 380);
      play(one('.arm-b .fore'), turn([0, -98], [1, -132]), { fill: 'forwards', delay: walkFor + 440, duration: 300, iterations: 14, direction: 'alternate', easing: 'ease-in-out' });
      play(one('.head'), turn([0, 0], [1, 3.5]), { fill: 'forwards', delay: walkFor + 300, duration: 900, iterations: 6, direction: 'alternate', easing: 'ease-in-out' });
      play(say, [{ visibility: 'hidden', opacity: 0, transform: 'scale(.6) translateY(14px)' }, { visibility: 'visible', opacity: 1, transform: 'none' }], { duration: 380, delay: walkFor + 200, easing: 'cubic-bezier(.34, 1.4, .64, 1)' });
      play(one('.mouth'), [{ transform: 'scaleY(.45)' }, { transform: 'none' }], { fill: 'none', delay: walkFor + 300, duration: 150, iterations: 14, direction: 'alternate', easing: 'ease-in-out' });
      play(one('.lids'), [{ opacity: 0 }, { opacity: 0, offset: .93 }, { opacity: 1, offset: .95 }, { opacity: 1, offset: .98 }, { opacity: 0 }], { duration: 2300, iterations: Infinity });
    }
    leave.current = () => {
      if (left) return; left = true; if (still) { play(el, [...seen].reverse(), { duration: 160 }).onfinish = () => gone.current(); return; }
      const now = getComputedStyle(boy).transform; all.forEach((a) => a.cancel()); play(say, [...seen].reverse(), { duration: 160 }); play(one('.legs'), [{ transform: 'scaleX(-1)' }], { duration: 0 });
      walk('linear', now, off).onfinish = () => gone.current();
    };
    const t = setTimeout(() => leave.current(), stay); return () => { clearTimeout(t); all.forEach((a) => a.cancel()); };
  }, []);
  return <div ref={box} className="ny-boy"><div className="ny-say"><p role="status">{words}, <b>{name}!</b></p><button type="button" aria-label="Close the New Year wish" onClick={() => leave.current()}><X size={16} aria-hidden="true" /></button></div><Boy /></div>;
}
