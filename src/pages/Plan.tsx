import { useState, type FormEvent } from 'react';
import { addTask } from '../data';
import { db } from '../firebase';
import { addMonths, canGiveTo, daysUntil, goodDay, iso, monthName, monthOf, thisMonth, today } from '../lib';
import { useAct, useSession } from '../state';
import type { Project } from '../types';
import { Btn, Dialog, Field, PlatformMark } from '../ui';
import { PLANS, workOf, type PlanTask } from '../work';

interface Row { key: string; task: PlanTask; on: boolean; who: string; due: string }
/** Days after the start, moved to Monday when it lands on a Sunday. */
const later = (start: string, n: number) => { const d = new Date(`${start}T12:00`); d.setDate(d.getDate() + n); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return iso(d); };

const lastDay = (m: string) => { const [y, n] = m.split('-').map(Number); return iso(new Date(y, n, 0, 12)); };
/** The work a brand should still get in a month, spread evenly over the days that are left. */
function missing(p: Project, m: string): { task: PlanTask; due: string }[] {
  const from = m === thisMonth() ? today() : `${m}-01`, days = Math.max(1, daysUntil(lastDay(m)) - daysUntil(from));
  return monthOf(p, m).flatMap(({ o, want, planned }) => { const left = Math.max(0, want - planned); return Array.from({ length: left }, (_, i) => { const on = !o.make[1] || !p.platforms?.length || p.platforms.includes(o.make[1]) ? o.make[1] : p.platforms[0]; return { task: [`${o.one} ${planned + i + 1}`, o.make[0], on, 0, o.make[2]] as PlanTask, due: later(from, Math.floor((i + 0.5) * days / left)) }; }); })
    .map((x) => ({ ...x, due: x.due > lastDay(m) ? lastDay(m) : x.due })).sort((a, b) => a.due.localeCompare(b.due));
}
/** Fills a brand's month up to its agreed amounts, or adds the usual work for one service. The manager checks who does what before saving. */
export function PlanDialog({ p, month, onClose }: { p: Project; month?: string; onClose: () => void }) {
  const { me, people } = useSession(); const { act, busy } = useAct(); const staff = canGiveTo(p, me, people);
  const names = Object.keys(PLANS).sort((a, b) => Number(p.services.includes(b)) - Number(p.services.includes(a)));
  const months = [...new Set([thisMonth(), addMonths(thisMonth(), 1), ...(month ? [month] : [])])].filter((m) => missing(p, m).length);
  // With only a few days left, start with next month unless this one was asked for.
  const opening = month && months.includes(month) ? month : months.find((m) => m !== thisMonth() || daysUntil(lastDay(m)) > 6) ?? months[0] ?? names[0];
  // Shares a department's tasks between its people.
  const pick = (dept: string, turn: Record<string, number>) => { const l = staff.filter((x) => x.departmentId === dept && x.role === 'employee'); turn[dept] = (turn[dept] ?? -1) + 1; return (l[turn[dept] % l.length] ?? staff.find((x) => x.departmentId === dept) ?? staff.find((x) => x.id === me.id) ?? staff.find((x) => p.ownerIds.includes(x.id)) ?? staff[0])?.id ?? ''; };
  const make = (name: string, start: string): Row[] => { const turn = {}; if (!PLANS[name]) return missing(p, name).map(({ task, due }, i) => ({ key: `${name}:${task[0]}:${i}`, task, on: true, who: pick(task[4], turn), due })); return PLANS[name].filter(([, , on]) => !on || !p.platforms?.length || p.platforms.includes(on) || ['Website', 'Google'].includes(on)).map((task) => ({ key: `${name}:${task[0]}`, task, on: true, who: pick(task[4], turn), due: later(start, task[3]) })); };
  const [name, setName] = useState(opening); const [start, setStart] = useState(today()); const [rows, setRows] = useState(() => make(opening, today())); const [saved, setSaved] = useState<string[]>([]);
  const change = (key: string, v: Partial<Row>) => setRows((l) => l.map((r) => r.key === key ? { ...r, ...v } : r));
  const chosen = rows.filter((r) => r.on && !saved.includes(r.key)), bad = chosen.some((r) => !r.who || !goodDay(r.due));
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!chosen.length || bad) return; const done: string[] = [];
    const r = await act(async () => {
      // One at a time: the brand's own list of tasks is checked with each one.
      try { for (const x of chosen) { const [title, kind, on] = x.task; await addTask(db, me, p, { title, details: '', assigneeId: x.who, dueDate: x.due, priority: 'normal', kind, platform: on }, staff.find((s) => s.id === x.who)!, workOf(kind)?.steps); done.push(x.key); } }
      finally { setSaved((s) => [...s, ...done]); }
    }, `${chosen.length} ${chosen.length === 1 ? 'task' : 'tasks'} added`);
    if (r.ok) onClose();
  };
  const chip = (n: string) => <label key={n} className={n === name ? 'chip on' : 'chip'}><input type="radio" name="plan" checked={n === name} disabled={busy} onChange={() => { setName(n); setRows(make(n, goodDay(start) ? start : today())); }} />{PLANS[n] ? n : monthName(n)}</label>;
  return <Dialog title="Plan the month" onClose={onClose} wide><form onSubmit={save} noValidate><div className="body">
    {months.length > 0 && <fieldset className="field"><legend>What is still due to {p.name}</legend><div className="chips">{months.map(chip)}</div></fieldset>}
    <fieldset className="field"><legend>{months.length ? 'Or the usual work for a service' : 'Usual work for a service'}</legend><div className="chips">{names.map(chip)}</div></fieldset>
    {!!PLANS[name] && <Field must label="Start date" hint="Dates below move with it. Each task comes with its checklist.">{(a) => <input {...a} type="date" max="2099-12-31" value={start} disabled={busy} onChange={(e) => { const v = e.target.value; setStart(v); if (goodDay(v)) setRows((l) => l.map((r) => ({ ...r, due: later(v, r.task[3]) }))); }} />}</Field>}
    <ul className="plan" aria-label="Tasks in this plan">{rows.map((r) => { const [title, kind, on] = r.task, done = saved.includes(r.key); return <li key={r.key} className={r.on ? '' : 'off'}><label className="plan-what"><input type="checkbox" checked={r.on} disabled={busy || done} onChange={() => change(r.key, { on: !r.on })} /><span className="lead"><b>{title}</b><span className="soft work-tag">{on && <PlatformMark name={on} />}{done ? 'Added' : [on, workOf(kind)?.label].filter(Boolean).join(', ')}</span></span></label>
      <select aria-label={`Who does "${title}"`} value={r.who} disabled={!r.on || busy || done} onChange={(e) => change(r.key, { who: e.target.value })}>{staff.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === me.id ? ' (you)' : ''}</option>)}</select>
      <input type="date" aria-label={`Due date for "${title}"`} max="2099-12-31" value={r.due} disabled={!r.on || busy || done} onChange={(e) => change(r.key, { due: e.target.value })} /></li>; })}</ul></div>
    <footer><Btn onClick={onClose}>Cancel</Btn><Btn type="submit" look="main" disabled={busy || !chosen.length || bad}>{busy ? 'Adding' : `Add ${chosen.length} ${chosen.length === 1 ? 'task' : 'tasks'}`}</Btn></footer></form></Dialog>;
}
