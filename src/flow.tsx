import { useEffect, useRef } from 'react';
/** Folds of colour that drift like silk, drawn by the graphics chip. Always dark behind the logo and the words. */
const PAINT = `precision mediump float; uniform vec2 size, lean; uniform float t;
void main() {
  vec2 uv = gl_FragCoord.xy / size, p = (uv - .5) * vec2(size.x / size.y, 1.) * 2.1 + lean * .22;
  for (float i = 1.; i < 5.; i++) { p.x += .62 / i * sin(i * 1.55 * p.y + t + i * 1.3); p.y += .5 / i * cos(i * 1.35 * p.x + t * .8 + i * .7); }
  float fold = .5 + .5 * sin(p.x * 1.7 + p.y * 1.3), edge = pow(fold, 5.), warm = smoothstep(.35, 1., .5 + .5 * sin(p.y * 1.5 - p.x * .6 + t * .5));
  vec3 deep = vec3(.105, .04, .085), plum = vec3(.36, .06, .26), pink = vec3(.76, .13, .47), glow = mix(vec3(1., .47, .71), vec3(1., .68, .32), warm);
  vec3 c = mix(deep, plum, smoothstep(0., .5, fold)); c = mix(c, pink, smoothstep(.42, .88, fold)); c = mix(c, glow, edge * .82);
  float words = smoothstep(1.02, .22, length((uv - vec2(.12, .04)) * vec2(.78, 1.25)));
  float logo = smoothstep(1.05, .45, length((uv - vec2(.16, .93)) * vec2(1.5, 3.4)));
  if (size.x > size.y) { words = smoothstep(1.25, .45, uv.x); logo = 0.; }
  gl_FragColor = vec4(mix(c, deep, clamp(max(words * 1.05, logo * .93), 0., .94)), 1.);
}`;
/** Stops when the page is hidden, and stands still for people who turned motion off. Without a graphics chip, the plain gradient behind it shows. */
export function Flow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!, gl = el.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return;
    const make = (kind: number, code: string) => { const s = gl.createShader(kind)!; gl.shaderSource(s, code); gl.compileShader(s); return s; };
    const g = gl.createProgram()!; gl.attachShader(g, make(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }')); gl.attachShader(g, make(gl.FRAGMENT_SHADER, PAINT)); gl.linkProgram(g);
    if (!gl.getProgramParameter(g, gl.LINK_STATUS)) return; gl.useProgram(g);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(g, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(g, 'a'), 2, gl.FLOAT, false, 0, 0);
    const at = (n: string) => gl.getUniformLocation(g, n), size = at('size'), lean = at('lean'), time = at('t'), still = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, last = 0, clock = 4.6; const to = { x: 0, y: 0 }, now = { x: 0, y: 0 };
    const draw = () => { now.x += (to.x - now.x) * .04; now.y += (to.y - now.y) * .04; gl.uniform2f(size, el.width, el.height); gl.uniform2f(lean, now.x, now.y); gl.uniform1f(time, clock); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    // Thirty pictures a second is plenty for something this slow, and easy on the battery.
    const step = (ms: number) => { frame = requestAnimationFrame(step); if (ms - last < 32) return; clock += Math.min(ms - last, 60) * .00022; last = ms; draw(); };
    const run = () => { cancelAnimationFrame(frame); if (still.matches || document.hidden) draw(); else frame = requestAnimationFrame(step); };
    // Soft shapes do not need every pixel of a sharp screen.
    const fit = new ResizeObserver(() => { const k = Math.min(1, 900 / Math.max(el.clientWidth, el.clientHeight, 1)); el.width = Math.max(1, el.clientWidth * k); el.height = Math.max(1, el.clientHeight * k); gl.viewport(0, 0, el.width, el.height); draw(); }); fit.observe(el);
    const move = (e: PointerEvent) => { to.x = e.clientX / innerWidth * 2 - 1; to.y = 1 - e.clientY / innerHeight * 2; };
    addEventListener('pointermove', move, { passive: true }); document.addEventListener('visibilitychange', run); still.addEventListener('change', run); run();
    return () => { cancelAnimationFrame(frame); fit.disconnect(); removeEventListener('pointermove', move); document.removeEventListener('visibilitychange', run); still.removeEventListener('change', run); };
  }, []);
  return <canvas ref={ref} className="flow" aria-hidden="true" />;
}
