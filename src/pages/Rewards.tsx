import { Award, CalendarOff, Download, Pencil, Trophy } from 'lucide-react';
import { collection, query, where } from 'firebase/firestore';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { addLeave, rate, removeLeave, saveRules } from '../data';
import { db } from '../firebase';
import { addMonths, dayText, goodDay, monthName, roleText, thisMonth, today, toggle } from '../lib';
import { Slide } from '../motion';
import { useBoards, useLeave, useLooksAfter, useMonth, useRules, useSaved, type Month, type Scope } from '../rewards';
import { AWARDS, blend, countedMonth, csv, groupOf, monthsIn, moveQuarter, nextMonday, pilotEnds, pilotLeft, pointName, POINTS, quarterName, quarterOf, ranked, sum, USUAL_RULES, type Row } from '../score';
import { useAct, useLive, useSession } from '../state';
import type { Board, Person, QuarterReview, RewardEvent, RewardRules } from '../types';
import { Avatar, Box, Btn, Dialog, Empty, Field, FormEnd, Loading, MustNote, PageTitle, Panel, Problem, Stepper } from '../ui';
import { AskPanel, DailyCheck } from './RewardBits';

type Tab = 'me' | 'team' | 'champions' | 'quarter' | 'rules';
const pc = (n: number | null) => n === null ? '-' : `${n}%`;
const signed = (n: number) => n > 0 ? `+${n}` : `${n}`.replace('-', '\u2212');
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const some = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const Tile = ({ label, value, note }: { label: string; value: ReactNode; note: ReactNode }) => <li className="panel tile"><span className="tile-name">{label}</span><strong>{value}</strong><span className="soft">{note}</span></li>;

export function RewardsPage() {
  const { me } = useSession(), { rules, loading, error } = useRules(), care = useLooksAfter(), boards = useBoards(!!rules), [sp, setSp] = useSearchParams(), boss = me.role === 'management'; const [edit, setEdit] = useState(false);
  if (loading) return <Loading />; if (error) return <Problem>{error}</Problem>;
  if (!rules) return <><header className="page"><PageTitle>Rewards</PageTitle></header>{boss ? <Panel title="Rewards are off"><div className="reward-start"><p>Orbit can turn on-time work, good quality and daily updates into points and a fair score. It reads the tasks people already do, so nothing about their work changes. Nobody approves or edits points. They are worked out again every Monday.</p>
    <p>It starts with a one-month pilot. Deductions are shown but not counted until you turn them on.</p><Btn look="main" onClick={() => setEdit(true)}>Set up the pilot</Btn></div></Panel> : <Empty>Rewards have not started yet.</Empty>}{edit && <RulesDialog onClose={() => setEdit(false)} />}</>;
  const tabs: [Tab, string][] = [...(boss ? [] : [['me', 'You'] as [Tab, string]]), ...(boss || care ? [['team', 'Everyone'] as [Tab, string]] : me.role === 'manager' ? [['team', 'Your team'] as [Tab, string]] : []), ['champions', 'Champions'], ...(boss || care || me.role === 'manager' ? [['quarter', 'Quarter'] as [Tab, string]] : []), ['rules', 'How it works']];
  const tab = tabs.find(([t]) => t === sp.get('tab'))?.[0] ?? tabs[0][0], scope: Scope = care ? 'all' : 'team', left = pilotLeft(rules), week = boards.data[0]?.week;
  const pilot = !rules.deductFrom ? ` Pilot: deductions are shown but not counted${left ? `, with ${some(left, 'day')} left` : ''}.` : today() < rules.deductFrom ? ` Pilot: deductions count from ${dayText(rules.deductFrom)}.` : '';
  return <><header className="page"><div><PageTitle>Rewards</PageTitle><p className="soft">{week ? `Updated Monday ${dayText(week)}. Next on Monday ${dayText(nextMonday())}.` : `The first points come on Monday ${dayText(nextMonday())}.`}{pilot}</p></div></header>
    <Slide swap className="tabs show reward-tabs" role="group" aria-label="Show">{tabs.map(([t, name]) => <button key={t} type="button" aria-pressed={t === tab} onClick={() => setSp(t === tabs[0][0] ? {} : { tab: t }, { replace: true })}>{name}</button>)}</Slide>
    {tab === 'me' ? <Mine rules={rules} /> : tab === 'team' ? <Group rules={rules} scope={scope} /> : tab === 'champions' ? <Champions rules={rules} /> : tab === 'quarter' ? <Quarter rules={rules} scope={scope} /> : <Rules rules={rules} />}</>;
}
/** The month in the address, never before the start or after today. */
function useMonthPick(rules: RewardRules, last = [countedMonth(), rules.start.slice(0, 7)].sort()[1]) {
  const [sp, setSp] = useSearchParams(), first = rules.start.slice(0, 7), asked = sp.get('m') ?? '', m = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) && asked >= first && asked <= last ? asked : last;
  const go = (n: number) => { const to = addMonths(m, n), s = new URLSearchParams(sp); if (to < first || to > last) return; if (to === last) s.delete('m'); else s.set('m', to); setSp(s, { replace: true }); };
  return { m, bar: <div className="dash-bar"><Stepper what="month" name={monthName(m)} back={() => go(-1)} next={() => go(1)} last={m >= last} /></div> };
}

// ---------- one person ----------
const FIRST = () => `Points for the first full days appear on Monday ${dayText(nextMonday())}.`;
function Mine({ rules }: { rules: RewardRules }) {
  const { m, bar } = useMonthPick(rules), data = useMonth(m, 'me'), row = data.rows[0], past = useSaved('me', monthsIn(quarterOf(m)));
  return <><DailyCheck />{bar}{data.loading ? <Loading /> : data.error ? <Problem>{data.error}</Problem> : row ? <PersonMonth row={row} data={data} quarter={sum(past.data.map((x) => x.points))} mine m={m} /> : <Empty>{data.board ? `Nothing was counted for you in ${monthName(m)}. ` : ''}{FIRST()}</Empty>}</>;
}
function PersonMonth({ row: { person: p, r }, data, quarter, mine, m }: { row: Row; data: Month; quarter?: number; mine: boolean; m: string }) {
  const { deptName, find } = useSession(), at = data.board?.places[p.id], held = r.events.filter((e) => e.off === 'pilot'), won = AWARDS.filter(([id]) => data.board?.winners[id] === p.id), group = p.role === 'manager' ? 'managers' : deptName(p.departmentId), top = data.board?.top[groupOf(p)] ?? [];
  return <>{won.length > 0 && <p className="won"><Trophy size={20} aria-hidden="true" /><b>{won.map(([, n]) => n).join(' and ')}</b> of {monthName(m)}{!data.board?.final && ' so far'}</p>}
    <ul className="tiles six"><Tile label="Points" value={r.points} note={quarter === undefined ? `in ${monthName(m)}` : `${quarter} this quarter`} />
      <Tile label="Score" value={r.score ?? '-'} note={r.score === null ? 'Not enough to go on yet' : 'out of 100'} />
      <Tile label={p.role === 'manager' ? 'Place among managers' : 'Place in department'} value={at ? <>{nth(at.p)}<small> of {at.of}</small></> : '-'} note={at ? group : 'Not ranked yet'} />
      <Tile label="On time" value={pc(r.time)} note={r.missed ? <span className="late-text">{some(r.missed, 'missed deadline')}</span> : 'No missed deadlines'} />
      <Tile label="Approved first time" value={pc(r.quality)} note={some(r.done, 'finished task')} />
      <Tile label="Daily updates" value={pc(r.daily)} note="of the days that needed one" /></ul>
    <div className="cols"><Points key={`${p.id}${m}`} r={r.events} />
      <div>{top.length > 0 && <Panel title={p.role === 'manager' ? 'Top managers' : `Top in ${group}`}><ol className="rows podium">{top.map((x) => <li key={x.id} className="flat"><span className="place">{1 + top.filter((y) => y.s > x.s).length}</span><Avatar id={x.id} name={find(x.id)?.name ?? '?'} dept={find(x.id)?.departmentId} size="s" /><span className="lead"><b>{x.id === p.id && mine ? 'You' : find(x.id)?.name ?? 'Someone'}</b></span><span>{x.s}</span></li>)}</ol></Panel>}
        <Achievements r={r.events} /><p className="hint pad">{held.length > 0 && `${signed(sum(held.map((e) => e.n)))} would count after the pilot. `}Points show how work is going. They are not money and do not change anyone's salary.</p></div></div></>;
}
function Achievements({ r }: { r: RewardEvent[] }) {
  const n = (k: string) => r.filter((e) => e.kind === k).length, l = ([['Finished early', n('early')], ['Approved first time', n('first')], ['Weeks with nothing late', n('week')]] as [string, number][]).filter(([, x]) => x);
  return l.length ? <Panel title="Achievements"><ul className="rows">{l.map(([t, x]) => <li key={t} className="flat"><Award size={18} aria-hidden="true" /><span className="lead">{t}</span><b>{x}</b></li>)}</ul></Panel> : null;
}
const OFF = { pilot: 'Not counted in the pilot', asked: 'Not counted while a request for more time is open' };
/** Every point with its reason. */
function Points({ r }: { r: RewardEvent[] }) {
  const [show, setShow] = useState<'all' | 'up' | 'down'>('all'); const [all, setAll] = useState(false), list = r.filter((e) => show === 'all' || (show === 'up') === e.n > 0), shown = all ? list : list.slice(0, 15), days = [...new Set(shown.map((e) => e.day))];
  return <Panel id="history" title="Points history" side={<Slide className="tabs views" role="group" aria-label="Which points">{([['all', 'All'], ['up', 'Earned'], ['down', 'Taken']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{t}</button>)}</Slide>}>
    {!list.length ? <Empty>{show === 'down' ? 'No deductions.' : 'No points yet. Finish a task on time, or give your daily update.'}</Empty> : <div className="points">{days.map((d) => <section key={d}><h3>{dayText(d)}</h3><ul>{shown.filter((e) => e.day === d).map((e) => <li key={e.id} className={e.off ? 'off' : ''}><span className="lead"><b>{pointName(e.kind)}</b>{e.title && <span className="soft">{e.title}</span>}{e.off && <span className="soft">{OFF[e.off]}</span>}</span><span className={`pts ${e.n > 0 ? 'up' : 'down'}`}>{signed(e.n)}</span></li>)}</ul></section>)}{list.length > 15 && <p className="pad"><Btn small look="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</Btn></p>}</div>}</Panel>;
}

// ---------- a team, or everyone ----------
const folk = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
function Group({ rules, scope }: { rules: RewardRules; scope: Scope }) {
  const { departments, deptName } = useSession(), { m, bar } = useMonthPick(rules), data = useMonth(m, scope), [sp, setSp] = useSearchParams();
  const d = sp.get('department') ?? '', q = (sp.get('q') ?? '').toLowerCase(), who = data.rows.find((x) => x.person.id === sp.get('who')), set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  if (who) return <><div className="dash-bar"><Btn small onClick={() => set('who', '')}>Back to {scope === 'all' ? 'everyone' : 'your team'}</Btn></div>{bar}<PersonHead p={who.person} /><PersonMonth row={who} data={data} mine={false} m={m} /></>;
  const rows = ranked(data.rows.filter((x) => (!d || x.person.departmentId === d) && (!q || x.person.name.toLowerCase().includes(q)))), have = rows.filter((x) => x.r.daily !== null), missed = sum(rows.map((x) => x.r.missed));
  return <><AskPanel />{bar}{scope === 'all' && <div className="filters"><select aria-label="Department" value={d} onChange={(e) => set('department', e.target.value)}><option value="">All departments</option>{departments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><input type="search" aria-label="Search people" placeholder="Find a person" value={sp.get('q') ?? ''} onChange={(e) => set('q', e.target.value)} /></div>}
    {data.loading ? <Loading /> : data.error ? <Problem>{data.error}</Problem> : !data.rows.length ? <Empty>{FIRST()}</Empty> : <>
      <ul className="tiles"><Tile label="Average score" value={blend(rows.map((x) => [x.r.score, 1])) ?? '-'} note={`${folk(rows.filter((x) => x.r.score !== null).length)} with a score`} /><Tile label="Finished tasks" value={sum(rows.map((x) => x.r.done))} note={`in ${monthName(m)}`} />
        <Tile label="Missed deadlines" value={missed} note={missed ? `by ${folk(rows.filter((x) => x.r.missed).length)}` : 'None'} /><Tile label="Daily updates" value={pc(blend(have.map((x) => [x.r.daily, 1])))} note="of the days that needed one" /></ul>
      <Panel title={`Leaderboard, ${monthName(m)}${data.board?.final ? '' : ' so far'}`}><div className="sheet"><table><thead><tr><th scope="col">Place</th><th scope="col" className="name">Person</th><th scope="col">Score</th><th scope="col">Points</th><th scope="col" className="opt">On time</th><th scope="col" className="opt">First time</th><th scope="col" className="opt">Daily</th><th scope="col" className="opt">Missed</th></tr></thead>
        <tbody>{rows.map(({ person: p, r, place }) => <tr key={p.id}><td>{place ?? '-'}</td><th scope="row"><button type="button" onClick={() => { set('who', p.id); scrollTo(0, 0); }}><Avatar id={p.id} name={p.name} dept={p.departmentId} size="s" /><span><b>{p.name}</b><span className="soft">{p.role === 'manager' ? 'Manager, ' : ''}{deptName(p.departmentId)}</span></span></button></th><td><b>{r.score ?? <span className="soft">Not enough yet</span>}</b></td><td>{r.points}</td><td className="opt">{pc(r.time)}</td><td className="opt">{pc(r.quality)}</td><td className="opt">{pc(r.daily)}</td><td className="opt">{r.missed ? <span className="late-text">{r.missed}</span> : 0}</td></tr>)}</tbody></table></div></Panel></>}</>;
}
function PersonHead({ p }: { p: Person }) {
  const { me } = useSession(), care = useLooksAfter(), lead = me.role === 'management' || p.managerId === me.id, leave = useLeave(care ? 'all' : 'team'), { act, busy } = useAct(); const [open, setOpen] = useState(false), soon = leave.data.filter((l) => l.personId === p.id && l.to >= addMonths(thisMonth(), -1)).sort((a, b) => a.from.localeCompare(b.from));
  return <Panel title={p.name} side={p.id !== me.id && <Btn small onClick={() => setOpen(true)}><CalendarOff size={15} aria-hidden="true" />Add leave</Btn>}>
    <p className="pad soft">{p.jobTitle || roleText[p.role]}{lead && <>. <Link to={`/people/${p.id}`}>See their dashboard</Link></>}</p>
    {soon.length > 0 && <ul className="rows">{soon.map((l) => <li key={l.id} className="flat"><CalendarOff size={18} aria-hidden="true" /><span className="lead">On leave {l.from === l.to ? dayText(l.from) : `${dayText(l.from)} to ${dayText(l.to)}`}<span className="soft">Added by {l.byName}</span></span>{p.id !== me.id && <Btn small look="quiet" disabled={busy} aria-label={`Remove leave from ${dayText(l.from)}`} onClick={() => act(() => removeLeave(db, l), 'Leave removed')}>Remove</Btn>}</li>)}</ul>}
    {open && <LeaveDialog p={p} onClose={() => setOpen(false)} />}</Panel>;
}
function LeaveDialog({ p, onClose }: { p: Person; onClose: () => void }) {
  const { me } = useSession(), { act, busy } = useAct(); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [tried, setTried] = useState(false), bad = !goodDay(from) ? 'Choose the first day.' : '', bad2 = to && (!goodDay(to) || to < from) ? 'Choose a day after the first one.' : '';
  return <Dialog title={`Leave for ${p.name}`} onClose={onClose}><form noValidate onSubmit={async (e) => { e.preventDefault(); setTried(true); if (!bad && !bad2 && (await act(() => addLeave(db, me, p, from, to || from), 'Leave added')).ok) onClose(); }}><div className="body"><MustNote /><p className="soft">No daily update is needed on these days, and nothing due on them counts as missed.</p>
    <div className="pair"><Field must label="First day" error={tried ? bad : ''}>{(a) => <input {...a} data-autofocus type="date" max="2099-12-31" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field><Field label="Last day" optional error={tried ? bad2 : ''}>{(a) => <input {...a} type="date" max="2099-12-31" value={to} onChange={(e) => setTo(e.target.value)} />}</Field></div></div><FormEnd onClose={onClose} off={busy}>Add leave</FormEnd></form></Dialog>;
}

// ---------- champions ----------
function Champions({ rules }: { rules: RewardRules }) {
  const boards = useBoards(), won = boards.data.filter((b) => Object.keys(b.winners).length), now = boards.data[0];
  return <>{boards.loading ? <Loading /> : boards.error ? <Problem>{boards.error}</Problem> : <>{!now ? <Empty>The first champions are chosen on Monday {dayText(nextMonday())}.</Empty> : !Object.keys(now.winners).length && <Empty>Nobody has finished {some(rules.least, 'task')} in {monthName(now.id)} yet. Orbit looks again on Monday {dayText(nextMonday())}.</Empty>}{won.map((b) => <Winners key={b.id} b={b} />)}</>}
    <Panel title="How champions are chosen"><p className="hint pad">Orbit chooses them from the numbers, every Monday. A month is settled on the first Monday after it ends.</p><ul className="rows">{AWARDS.map(([id, name, about]) => <li key={id} className="flat"><Trophy size={19} aria-hidden="true" /><span className="lead"><b>{name}</b><span className="soft">{about}. At least {some(rules.least, 'finished task')}.</span></span></li>)}</ul></Panel></>;
}
function Winners({ b }: { b: Board }) {
  const { find } = useSession();
  return <Panel title={`${monthName(b.id)}${b.final ? '' : ' so far'}`}><ul className="winners">{AWARDS.filter(([id]) => b.winners[id]).map(([id, name]) => { const p = find(b.winners[id]!); return <li key={id}><Avatar id={p?.id} name={p?.name ?? '?'} dept={p?.departmentId} size="l" /><b>{p?.name ?? 'Someone'}</b><span className="tag award"><Trophy size={14} aria-hidden="true" />{name}</span></li>; })}</ul></Panel>;
}

// ---------- quarterly review ----------
function Quarter({ rules, scope }: { rules: RewardRules; scope: Scope }) {
  const { me, people, deptName } = useSession(), [q, setQ] = useState(quarterOf(thisMonth())), months = monthsIn(q), saved = useSaved(scope, months), [at, setAt] = useState<Person | null>(null), boss = me.role === 'management';
  const reviews = useLive<QuarterReview>(`reviews:${scope}:${me.id}:${q}`, () => query(collection(db, 'reviews'), ...(scope === 'all' ? [] : [where('managerId', '==', me.id)]), where('quarter', '==', q))), W = rules.review;
  const rows = people.filter((p) => p.role !== 'management' && p.id !== (boss ? '' : me.id) && (scope === 'all' || p.managerId === me.id)).map((p) => { const l = saved.data.filter((r) => r.personId === p.id), v = reviews.data.find((r) => r.personId === p.id), score = blend(l.map((r) => [r.score, 1])), a = v?.manager?.n ?? null, b = v?.management?.n ?? null; return { p, l, v, score, a, b, points: sum(l.map((r) => r.points)), final: score === null || a === null || b === null ? null : blend([[score, W.score], [a, W.manager], [b, W.management]]) }; }).filter((x) => x.p.active || x.l.length).sort((x, y) => (y.final ?? -1) - (x.final ?? -1) || (y.score ?? -1) - (x.score ?? -1) || x.p.name.localeCompare(y.p.name));
  const save = () => { const url = URL.createObjectURL(new Blob([csv([['Name', 'Department', 'Role', ...months.map((m) => `${monthName(m)} score`), ...months.map((m) => `${monthName(m)} points`), 'Quarter points', `Orbit score (${W.score}%)`, `Manager (${W.manager}%)`, `Management (${W.management}%)`, 'Final'], ...rows.map((x) => [x.p.name, deptName(x.p.departmentId), roleText[x.p.role], ...months.map((m) => x.l.find((r) => r.month === m)?.score ?? null), ...months.map((m) => x.l.find((r) => r.month === m)?.points ?? null), x.points, x.score, x.a, x.b, x.final])])], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = `orbit-review-${q}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); };
  const loading = saved.loading || reviews.loading, error = saved.error || reviews.error;
  return <><div className="dash-bar"><Stepper what="quarter" name={quarterName(q)} back={() => { if (q > quarterOf(rules.start.slice(0, 7))) setQ(moveQuarter(q, -1)); }} next={() => setQ(moveQuarter(q, 1))} last={q >= quarterOf(thisMonth())} /><Btn small disabled={loading || !rows.length} onClick={save}><Download size={15} aria-hidden="true" />Download report</Btn></div>
    {loading ? <Loading /> : error ? <Problem>{error}</Problem> : <Panel title="Quarterly review"><p className="hint pad">Final is {W.score}% Orbit score, {W.manager}% manager and {W.management}% management. It appears once all three are in. {!rules.deductFrom && 'Do not use it for appraisals during the pilot. '}Existing quarterly awards stay as they are.</p><div className="sheet"><table><thead><tr><th scope="col" className="name">Person</th><th scope="col">Orbit score</th><th scope="col" className="opt">Points</th><th scope="col" className="opt">Manager</th><th scope="col" className="opt">Management</th><th scope="col">Final</th><th scope="col"><span className="sr">Rate</span></th></tr></thead>
      <tbody>{rows.map(({ p, score, points, a, b, final }) => <tr key={p.id}><th scope="row"><span className="who"><Avatar id={p.id} name={p.name} dept={p.departmentId} size="s" /><span><b>{p.name}</b><span className="soft">{deptName(p.departmentId)}</span></span></span></th><td>{score ?? '-'}</td><td className="opt">{points}</td><td className="opt">{a ?? '-'}</td><td className="opt">{b ?? '-'}</td><td><b>{final ?? '-'}</b></td><td>{(boss || p.managerId === me.id) && <Btn small aria-label={`Rate ${p.name}`} onClick={() => setAt(p)}>Rate</Btn>}</td></tr>)}</tbody></table></div></Panel>}
    {at && <RateDialog p={at} q={q} old={reviews.data.find((r) => r.personId === at.id)} onClose={() => setAt(null)} />}</>;
}
function RateDialog({ p, q, old, onClose }: { p: Person; q: string; old?: QuarterReview; onClose: () => void }) {
  const { me, find } = useSession(), { act, busy } = useAct(), boss = me.role === 'management', parts: ('manager' | 'management')[] = !boss ? ['manager'] : p.managerId ? ['management'] : ['manager', 'management']; const [f, set] = useState(() => Object.fromEntries(parts.map((k) => [k, { n: old?.[k] ? `${old[k].n}` : '', note: old?.[k]?.note ?? '' }]))); const [tried, setTried] = useState(false);
  const bad = (s: string) => !/^\d{1,3}$/.test(s) || +s > 100 ? 'Enter a number from 0 to 100.' : '';
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (parts.some((k) => bad(f[k].n))) return; if ((await act(async () => { for (const k of parts) await rate(db, me, q, p, k, { n: +f[k].n, note: f[k].note.trim() }); }, `Rating saved for ${p.name}`)).ok) onClose(); };
  return <Dialog title={`Rate ${p.name}`} onClose={onClose}><form onSubmit={save} noValidate><div className="body"><MustNote /><p className="soft">{quarterName(q)}. {p.managerId && boss ? `${find(p.managerId)?.name} gives the manager's rating.` : `${p.name.split(' ')[0]} does not see this in Orbit.`}</p>
    {parts.map((k, i) => <div key={k} className="rate-part"><Field must label={k === 'manager' ? 'Manager\'s rating' : 'Management\'s rating'} hint="From 0 to 100." error={tried ? bad(f[k].n) : ''}>{(a) => <input {...a} data-autofocus={!i || undefined} type="number" min={0} max={100} value={f[k].n} onChange={(e) => set({ ...f, [k]: { ...f[k], n: e.target.value } })} />}</Field><Field label="Note" optional>{(a) => <textarea {...a} rows={2} maxLength={1000} value={f[k].note} onChange={(e) => set({ ...f, [k]: { ...f[k], note: e.target.value } })} />}</Field></div>)}</div><FormEnd onClose={onClose} off={busy}>Save rating</FormEnd></form></Dialog>;
}

// ---------- the rules ----------
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function Rules({ rules }: { rules: RewardRules }) {
  const { me, find } = useSession(), boss = me.role === 'management'; const [edit, setEdit] = useState(false), W = rules.weights;
  const table = (up: boolean) => <ul className="rows">{POINTS.filter((x) => (USUAL_RULES.points[x.id] > 0) === up && rules.points[x.id]).map((x) => <li key={x.id} className="flat"><span className="lead"><b>{x.name}</b><span className="soft">{x.about}.</span></span><span className={`pts ${up ? 'up' : 'down'}`}>{signed(rules.points[x.id])}</span></li>)}</ul>;
  return <><div className="cols"><div><Panel title="What earns points" side={boss ? <Btn small onClick={() => setEdit(true)}><Pencil size={15} aria-hidden="true" />Change the rules</Btn> : undefined}>{table(true)}</Panel><Panel title="What takes points away" side={!rules.deductFrom ? <span className="soft">Not counted in the pilot</span> : undefined}>{table(false)}</Panel></div>
    <div><Panel title="The score"><div className="pad says-plain"><p>The score is out of 100: {W.time}% on time, {W.quality}% approved first time and {W.daily}% daily updates.</p><p>Larger tasks weigh more, so many small ones do not beat one big one. A part with nothing to measure is left out.</p><p>Points alone never decide a place.</p></div></Panel>
      <Panel title="What keeps it fair"><ul className="pad says-plain"><li>Orbit counts everything itself. Nobody can add, approve or change points.</li><li>Finished tasks count on the next Monday. A slow review never makes you late.</li><li>An agreed new date replaces the old one.</li><li>If the brief or the client changed, it is not held against you.</li><li>No update is needed on leave, holidays or days with no open tasks.</li><li>Only you, your manager, management and the people below see your deductions.</li></ul></Panel>
      <Panel title="Days and people"><dl className="about"><div><dt>Working days</dt><dd>{rules.workdays.map((d) => DAYS[d].slice(0, 3)).join(', ')}</dd></div><div><dt>Holidays</dt><dd>{rules.holidays.filter((d) => d >= today()).map(dayText).join(', ') || 'None added'}</dd></div><div><dt>Looks after rewards</dt><dd>{['Management', ...rules.team.map((i) => find(i)?.name).filter(Boolean)].join(', ')}</dd></div><div><dt>Counting since</dt><dd>{dayText(rules.start)}</dd></div></dl></Panel></div></div>{edit && <RulesDialog old={rules} onClose={() => setEdit(false)} />}</>;
}
function RulesDialog({ old, onClose }: { old?: RewardRules; onClose: () => void }) {
  const { me, people } = useSession(), { act, busy } = useAct(); const [f, set] = useState<RewardRules>(() => { const { start, checksFrom, deductFrom, points, weights, review, workdays, holidays, least, team } = old ?? { ...USUAL_RULES, start: today(), checksFrom: today() }; return { start, checksFrom, deductFrom, weights, review, workdays, holidays, least, team, points: Object.fromEntries(POINTS.map((x) => [x.id, points[x.id]])) as RewardRules['points'] }; }); const [day, setDay] = useState(''); const [tried, setTried] = useState(false), min = pilotEnds(f), hr = people.filter((p) => p.active && p.role !== 'management' && (p.departmentId === 'hr' || f.team.includes(p.id)));
  const whole = (n: number, a: number, b: number) => Number.isInteger(n) && n >= a && n <= b, hundred = (o: Record<string, number>) => Object.values(o).every((n) => whole(n, 0, 100)) && sum(Object.values(o)) === 100;
  const bad = { start: !goodDay(f.start) || f.start > f.checksFrom || f.start < `${addMonths(thisMonth(), -1)}-01` && !old ? 'Choose a day from the start of last month to today.' : '', deduct: f.deductFrom && f.deductFrom !== old?.deductFrom && (!goodDay(f.deductFrom) || f.deductFrom < min) ? `The pilot runs until ${dayText(min)}. Choose that day or a later one.` : '', points: POINTS.some((x) => USUAL_RULES.points[x.id] > 0 ? !whole(f.points[x.id], 0, 100) : !whole(f.points[x.id], -100, 0)) ? 'Use whole numbers up to 100.' : '',
    weights: !hundred(f.weights) ? 'These must add up to 100.' : '', review: !hundred(f.review) ? 'These must add up to 100.' : '', days: !f.workdays.length ? 'Choose at least one day.' : '', least: !whole(f.least, 1, 50) ? 'Enter a number from 1 to 50.' : '' };
  const save = async (e: FormEvent) => { e.preventDefault(); setTried(true); if (Object.values(bad).some(Boolean)) return; if ((await act(() => saveRules(db, me, f), old ? 'Rules saved' : 'The pilot has started')).ok) onClose(); };
  const num = <K extends 'points' | 'weights' | 'review'>(k: K, id: string, label: string, minus = false) => { const v = (f[k] as Record<string, number>)[id]; return <Field key={id} label={label}>{(a) => <input {...a} type="number" min={0} inputMode="numeric" value={Number.isNaN(v) ? '' : Math.abs(v)} onChange={(e) => { const n = e.target.value === '' ? NaN : Math.abs(+e.target.value); set({ ...f, [k]: { ...f[k], [id]: minus && n ? -n : n } }); }} />}</Field>; };
  const err = (t: string) => tried && t ? <p className="hint error" role="alert">{t}</p> : null;
  return <Dialog title={old ? 'Change the rules' : 'Set up the pilot'} wide onClose={onClose}><form onSubmit={save} noValidate><div className="body reward-form">{old ? <p className="callout">Changes count from next Monday, for the months that are not settled yet.</p> : <p>These are the numbers from the reward document. You can change them now or later.</p>}
    {old ? <Box title="Pilot"><Field label="Deductions count from" optional hint={f.deductFrom ? 'Clear the date to go back to the pilot.' : `Leave empty to stay in the pilot. The earliest day is ${dayText(min)}.`} error={tried ? bad.deduct : ''}>{(a) => <input {...a} type="date" min={min} max="2099-12-31" value={f.deductFrom} onChange={(e) => set({ ...f, deductFrom: e.target.value })} />}</Field></Box>
      : <Field must label="Count finished work from" hint="Daily updates start today. This day cannot be changed later." error={tried ? bad.start : ''}>{(a) => <input {...a} data-autofocus type="date" min={`${addMonths(thisMonth(), -1)}-01`} max={today()} value={f.start} onChange={(e) => set({ ...f, start: e.target.value })} />}</Field>}
    <Box title="Points earned"><div className="nums">{POINTS.filter((x) => USUAL_RULES.points[x.id] > 0).map((x) => num('points', x.id, x.name))}</div></Box><Box title="Points taken away"><div className="nums">{POINTS.filter((x) => USUAL_RULES.points[x.id] < 0).map((x) => num('points', x.id, x.name, true))}</div>{err(bad.points)}</Box>
    <Box title="Score, out of 100"><div className="nums">{num('weights', 'time', 'On time')}{num('weights', 'quality', 'Approved first time')}{num('weights', 'daily', 'Daily updates')}</div>{err(bad.weights)}</Box>
    <Box title="Quarterly review, out of 100"><div className="nums">{num('review', 'score', 'Orbit score')}{num('review', 'manager', 'Manager')}{num('review', 'management', 'Management')}</div>{err(bad.review)}</Box>
    <Box title="Champions"><Field label="Finished tasks needed to be a champion">{(a) => <input {...a} type="number" min={1} max={50} value={Number.isNaN(f.least) ? '' : f.least} onChange={(e) => set({ ...f, least: e.target.value === '' ? NaN : +e.target.value })} />}</Field>{err(bad.least)}</Box>
    <Box title="Working days"><div className="day-picks">{[1, 2, 3, 4, 5, 6, 0].map((d) => <label key={d}><input type="checkbox" checked={f.workdays.includes(d)} onChange={() => set({ ...f, workdays: toggle(f.workdays, d).sort() })} />{DAYS[d]}</label>)}</div>{err(bad.days)}
      <Field label="Add a holiday" optional>{(a) => <span className="one-line"><input {...a} type="date" max="2099-12-31" value={day} onChange={(e) => setDay(e.target.value)} /><Btn disabled={!goodDay(day) || f.holidays.includes(day) || f.holidays.length > 59} onClick={() => { set({ ...f, holidays: [...f.holidays, day].sort() }); setDay(''); }}>Add</Btn></span>}</Field>{f.holidays.length > 0 && <div className="btns">{f.holidays.map((d) => <Btn key={d} small aria-label={`Remove holiday ${dayText(d)}`} onClick={() => set({ ...f, holidays: f.holidays.filter((x) => x !== d) })}>{dayText(d)} ×</Btn>)}</div>}</Box>
    {hr.length > 0 && <Box title="HR people who look after rewards"><p className="hint">They see everyone's points and add leave.</p><div className="day-picks">{hr.map((p) => <label key={p.id}><input type="checkbox" checked={f.team.includes(p.id)} onChange={() => set({ ...f, team: toggle(f.team, p.id) })} />{p.name}</label>)}</div></Box>}</div>
    <FormEnd onClose={onClose} off={busy}>{old ? 'Save rules' : 'Start the pilot'}</FormEnd></form></Dialog>;
}
