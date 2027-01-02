import type { Person, Project, Task } from './types';
import { isOwn, outputsIn, WORK, workOf } from './work';

/** The columns of a content calendar, in order. The same as the template people download. */
export const COLUMNS = ['Sl. No.', 'Due Date', 'Purpose', 'Post Type', 'Reference', 'Status', 'Assigned to', 'Details'];
/** The same template in Google Sheets, in the agency's account, with a tab for each month of 2027. Anyone with the link can view it, never change it.
 * This address saves a copy, named after the brand, in the person's own Google Drive, so nobody has to ask for access. */
export const copySheet = (brand: string) => `https://docs.google.com/spreadsheets/d/1A1PNQvhBKDOWoxIl-dSf_CAzmg-pdsPONxmQ6tyAaKE/copy?title=${encodeURIComponent(`${brand} calendar`)}`;
/** Finds that copy again in their own Drive. */
export const findSheet = (brand: string) => `https://drive.google.com/drive/search?q=${encodeURIComponent(`type:spreadsheet owner:me ${brand} calendar`)}`;
/** One upload. Each task is a separate save, and the free plan has a daily limit. */
export const MOST = 200;
type Col = 'no' | 'due' | 'title' | 'kind' | 'ref' | 'status' | 'who' | 'details';
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const HEADS: Record<Col, string[]> = { no: ['slno', 'srno', 'sno', 'no', 'number'], due: ['duedate', 'date', 'due'], title: ['purpose', 'task', 'title'], kind: ['posttype', 'type', 'typeofwork'], ref: ['reference', 'references', 'ref'], status: ['status'], who: ['assignedto', 'assigned', 'who', 'assignedtodetails'], details: ['details', 'detail', 'notes', 'description'] };
/** Other names people use for a type of work. */
const SAME: Record<string, string> = { static: 'post', staticpost: 'post', image: 'post', imagepost: 'post', singlepost: 'post', feedpost: 'post', poster: 'post', carousal: 'carousel', carouselpost: 'carousel', stories: 'story', storie: 'story', instagramstory: 'story', instagramreel: 'reel', blogpost: 'blog', blogarticle: 'blog', article: 'blog', ad: 'creative', adcreative: 'creative' };

/** Reads CSV text into rows. Takes commas, semicolons or tabs, and quotes with line breaks inside. */
export function readCsv(text: string, only?: string): string[][] {
  const t = text.replace(/^\uFEFF/, ''); let quoted = false; const seen: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  for (const c of t) if (c === '"') quoted = !quoted; else if (!quoted && c in seen) seen[c]++;
  const cut = only ?? Object.keys(seen).reduce((a, b) => seen[b] > seen[a] ? b : a), rows: string[][] = []; let row: string[] = [], cell = ''; quoted = false;
  const end = () => { row.push(cell.trim()); cell = ''; }, line = () => { end(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === cut) end(); else if (c === '\n' || c === '\r') line(); else cell += c; }
  line(); return rows;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const day = (y: number, m: number, d: number) => { const full = y < 100 ? 2000 + y : y, x = new Date(Date.UTC(full, m - 1, d)); return full >= 2000 && full < 2100 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''; };
/** Turns what was typed, or what Excel made of it, into a date. Empty when it is not one. Numbers are day first, unless `monthFirst`. */
export function readDay(s: string, monthFirst = false): string {
  const t = s.trim().replace(/^[a-z]+day,?\s+/i, ''); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t); if (m) return day(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(t); if (m) return monthFirst ? day(+m[3], +m[1], +m[2]) : day(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})(?:st|nd|rd|th)?[-\s/.]+([a-z]{3,9})\.?,?[-\s/.]+(\d{4}|\d{2})$/i.exec(t); if (m) return day(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  m = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(t); return m ? day(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]) : '';
}
/** One line of the file, ready to check. `skip` says why it starts switched off. `dead`: it cannot be added at all. */
export interface Line { key: string; title: string; due: string; kind: string; platform: string; who: string[]; details: string; doing: boolean; skip: string; notes: string[]; dead: boolean }
/** Two tasks with the same words, day and type are the same one. */
export const sameTask = (title: string, due: string, kind: string) => `${title.toLowerCase()}|${due}|${kind}`;
/** The same task for several people: each gets their own copy. The first one (`first`) holds the post, reel or other deliverable, so it counts once in the brand's month and goes live once. */
export function copies(x: Pick<Line, 'kind' | 'details' | 'who'> & { first?: string }, nameOf: (id: string) => string) {
  const first = x.first ?? x.who[0], once = countsOnce(x.kind);
  return x.who.map((who) => who === first || !once ? { who, kind: x.kind, details: x.details } : { who, kind: '', details: [`${workOf(x.kind)!.label}, shared with ${nameOf(first)}, who has the main task.`, x.details].filter(Boolean).join('\n\n').slice(0, 3000) });
}
/** Whether this type is one of the things a brand gets every month. */
export const countsOnce = (kind: string) => !!kind && outputsIn([kind]).some((o) => o.kinds.includes(kind));
/** Where this type of work usually goes, as long as the brand is there. */
export const placeFor = (kind: string, p: Pick<Project, 'platforms'>) => { const on = workOf(kind)?.on ?? ''; return on && p.platforms?.length && !p.platforms.includes(on) ? p.platforms[0] : on; };
/** Rows copied from a sheet, with or without its first row. One column of words is a list of what to do. */
export function readPasted(text: string, p: Pick<Project, 'platforms' | 'monthly'>, staff: Person[], me: Person, there: Task[]) {
  const rows = readCsv(text, '\t'), heads = (r: string[]) => HEADS.due.some((h) => r.some((c) => plain(c) === h)) && HEADS.title.some((h) => r.some((c) => plain(c) === h));
  if (rows.some(heads)) return readCalendar(rows, p, staff, me, there);
  if (rows.every((r) => r.length === 1)) return readCalendar([['Due Date', 'Purpose'], ...rows.map((r) => ['', r[0]])], p, staff, me, there);
  const at = [0, 1].find((i) => rows.some((r) => readDay(r[i] ?? '') || readDay(r[i] ?? '', true)));
  return at === undefined ? { lines: [], problem: 'These rows were not understood. Copy them from the Sl. No. or Due Date column up to the last column.' } : readCalendar([COLUMNS.slice(1 - at), ...rows], p, staff, me, there);
}
/** Understands a content calendar. Nothing is saved here. */
export function readCalendar(text: string | string[][], p: Pick<Project, 'platforms' | 'monthly'>, staff: Person[], me: Person, there: Task[]): { lines: Line[]; problem: string } {
  const rows = typeof text === 'string' ? readCsv(text) : text, find = (r: string[]) => Object.fromEntries((Object.keys(HEADS) as Col[]).map((k) => [k, r.findIndex((c) => HEADS[k].includes(plain(c)))])) as Record<Col, number>;
  const top = rows.slice(0, 15).findIndex((r) => { const f = find(r); return f.due >= 0 && f.title >= 0; }); if (top < 0) return { lines: [], problem: 'The columns "Due Date" and "Purpose" were not found. Use the template, and keep its first row.' };
  const at = find(rows[top]), body = rows.slice(top + 1).map((r) => (k: Col) => at[k] < 0 ? '' : r[at[k]] ?? '').filter((g) => !/^(example|eg)/.test(plain(g('no'))) && (['due', 'title', 'kind', 'ref', 'who', 'details'] as Col[]).some(g));
  if (!body.length) return { lines: [], problem: 'There are no tasks in this file yet. Rows marked "Example" are left out.' };
  if (body.length > MOST) return { lines: [], problem: `This file has ${body.length} tasks. Upload up to ${MOST} at a time.` };
  // 1/15/2027 can only be month first, so then the whole file is.
  const monthFirst = body.some((g) => { const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}$/.exec(g('due')); return !!m && +m[2] > 12 && +m[1] <= 12; });
  const kinds = [...WORK.map((w) => [w.id, w.label]), ...Object.keys(p.monthly ?? {}).filter(isOwn).map((id) => [id, workOf(id)!.label])];
  const kindOf = (s: string) => { const k = plain(s), one = k.replace(/s$/, ''); return SAME[k] ?? SAME[one] ?? kinds.find(([id, label]) => [k, one].some((x) => x === plain(label) || x === id))?.[0] ?? ''; };
  const whoIs = (s: string) => { const k = s.trim().toLowerCase().replace(/\s+/g, ' '); if (!k) return ''; if (k === 'me') return staff.some((x) => x.id === me.id) ? me.id : ''; const full = staff.filter((x) => x.name.toLowerCase() === k || x.email?.toLowerCase() === k), l = full.length ? full : staff.filter((x) => x.name.toLowerCase().split(' ')[0] === k); return l.length === 1 ? l[0].id : ''; };
  // "Zoya, Harsh Patel", "Zoya & Harsh" or "Zoya and Harsh": each name is looked up. A name that is not found is said, not dropped.
  const whoAre = (s: string) => { const all = whoIs(s), l = all || !s.trim() ? [s] : s.split(/\s*[,;/&+|\n]\s*|\s+and\s+/i).filter(Boolean); return { ids: [...new Set(l.map(whoIs).filter(Boolean))], lost: l.filter((x) => x.trim() && !whoIs(x)) }; };
  const known = new Set(there.map((t) => sameTask(t.title, t.dueDate, t.kind)));
  return { problem: '', lines: body.map((g, i) => {
    const full = g('title').replace(/\s+/g, ' '), title = full.slice(0, 160), due = readDay(g('due'), monthFirst), kind = kindOf(g('kind')), { ids: who, lost } = whoAre(g('who')), state = plain(g('status')), notes: string[] = [];
    if (g('due') && !due) notes.push(`"${g('due').slice(0, 30)}" is not a date`); for (const x of lost) notes.push(`"${x.slice(0, 40)}" is not on this brand, or the name fits more than one person`); if (g('kind') && !kind) notes.push(`Post type "${g('kind').slice(0, 30)}" is not known, so it is left empty`);
    const doing = /^(inprogress|doing|started|ongoing|wip)$/.test(state), done = /^(done|completed?|posted|published|live|approved|finished)$/.test(state);
    if (state && !doing && !done && !/^(todo|pending|notstarted|planned|new|open|scheduled)$/.test(state)) notes.push(`"${g('status').slice(0, 30)}" starts in To do`);
    const id = sameTask(title, due, kind), dead = title.length < 2, skip = dead ? 'No purpose written' : known.has(id) ? 'Already on this brand' : done ? 'Already finished. Tick it to add it as To do' : ''; if (!dead) known.add(id);
    return { key: `r${i}`, title, due, kind, platform: placeFor(kind, p), who, doing, skip, dead, notes, details: [full.length > 160 ? full : '', g('details'), g('ref') && `Reference: ${g('ref')}`].filter(Boolean).join('\n\n').slice(0, 3000) };
  }) };
}
const cell = (s: string) => { const x = /^[=+\-@]/.test(s) ? `'${s}` : s; return /[",\n;]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
/** An empty calendar with three examples, which an upload leaves out. Months are written as words, so Excel cannot swap the day and the month. */
export const template = (names: string[], m: string) => { const who = (i: number) => names[i % names.length] ?? 'Name as in Orbit', on = (d: number) => `${d}-${MONTHS[+m.slice(5) - 1].replace(/^./, (c) => c.toUpperCase())}-${m.slice(0, 4)}`;
  return '\uFEFF' + [COLUMNS, ['Example', on(5), 'New menu launch', 'Reel', 'https://www.instagram.com/', 'To do', who(0), 'Show the three new dishes. 20 seconds.'], ['Example', on(8), 'Weekend offer', 'Post', '', 'To do', who(1), 'Use the brand colours'], ['Example', on(12), 'Behind the scenes', 'Story', '', 'In progress', who(2), '']].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'; };
