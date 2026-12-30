// Adds made-up reward history to the LOCAL demo: two finished months and this one. It adds to what is there and resets nothing. Running it again replaces only its own records.
import { pathToFileURL } from 'node:url';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { createServer } from 'vite';
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const time = (d, h = 11) => Timestamp.fromMillis(Math.min(+new Date(`${d}T${String(h).padStart(2, '0')}:00`), Date.now()));
/** The same number between 0 and 1 for the same words, so every run gives the same story. */
const luck = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
export async function seedRewards() {
  const vite = await createServer({ mode: 'demo', server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
  const { scoreOf, publicBoard, champions, countedMonth, thisMonday, settlesOn, quarterOf, POINTS, USUAL_RULES, isWorkday } = await vite.ssrLoadModule('/src/score.ts'), { taskKey, addMonths } = await vite.ssrLoadModule('/src/lib.ts'); await vite.close();
  const env = await initializeTestEnvironment({ projectId: process.env.SEED_PROJECT ?? 'demo-aspire', firestore: { host: '127.0.0.1', port: Number(process.env.DB_PORT ?? 8080) } });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore(), all = async (q) => (await getDocs(q)).docs, people = (await all(collection(db, 'users'))).map((d) => ({ ...d.data(), id: d.id })), P = Object.fromEntries(people.map((p) => [p.id, p])), boss = people.find((p) => p.role === 'management'), team = people.filter((p) => p.role !== 'management' && p.active);
    const monday = thisMonday(), months = [2, 1, 0].map((n) => addMonths(countedMonth(), -n)), start = `${months[0]}-01`, today = day(0), lead = (p) => P[p.managerIds[0]] ?? boss;
    // The rules: what is already chosen stays. Only the start moves back, so there is history to see.
    const old = (await getDoc(doc(db, 'rewards', 'rules'))).data() ?? {}, { awards: _a, budget: _b, ...kept } = old, hr = people.filter((p) => p.departmentId === 'hr' && p.role !== 'management').map((p) => p.id);
    const rules = { ...USUAL_RULES, ...kept, points: Object.fromEntries(POINTS.map((p) => [p.id, kept.points?.[p.id] ?? USUAL_RULES.points[p.id]])), start, checksFrom: start, team: kept.team?.length ? kept.team : hr, updatedByName: boss.name, updatedAt: Timestamp.now() }; await setDoc(doc(db, 'rewards', 'rules'), rules);
    // Left from when points were approved and added by hand.
    for (const d of await all(collection(db, 'points'))) await deleteDoc(d.ref); for (const d of await all(collection(db, 'asks'))) if (d.data().type === 'points') await deleteDoc(d.ref);
    // Finished work: some had a review, and some of that came back once.
    const tasks = (await all(collectionGroup(db, 'tasks'))).map((d) => ({ ...d.data(), id: d.id, ref: d.ref }));
    for (const t of tasks) {
      const who = P[t.assigneeId], done = t.completedAt && iso(t.completedAt.toDate()), f = {}, r = luck(t.id + t.title + t.assigneeId);
      if (who && who.role !== 'management' && t.status === 'done' && done >= start && !t.size) { const hour = t.completedAt.toDate().getHours(), sent = t.sentAt ?? (t.kind && hour > 10 ? time(done, Math.max(9, hour - 2)) : null); Object.assign(f, { agreedDue: t.agreedDue ?? t.dueDate, size: r < .2 ? 'large' : r > .75 ? 'small' : 'medium', sentAt: sent, firstSent: sent, returns: sent && luck(`${who.id}again${t.id}${t.title}`) < .22 ? 1 : 0 }); }
      const gone = 'okBy' in t || 'okAt' in t ? { okBy: deleteField(), okAt: deleteField() } : {}; if (Object.keys({ ...f, ...gone }).length) await updateDoc(t.ref, { ...f, ...gone }); Object.assign(t, f);
    }
    const leave = [], asks = [], checks = {};
    const put = async (list, name, id, f) => { await setDoc(doc(db, name, id), f); list.push({ ...f, id }); };
    const E = team.filter((p) => p.role === 'employee' && p.managerIds.length);
    for (const [i, [id, from, to]] of [[E[1]?.id, day(-16), day(-15)], [E[4]?.id, day(3), day(5)], [E[6]?.id, day(-40), day(-38)]].entries()) if (id) await put(leave, 'leave', `sample-${i}`, { personId: id, managerIds: P[id].managerIds, from, to, byId: boss.id, byName: boss.name, createdAt: time(day(-41)) });
    // Daily updates. Today is left open, so it can be tried.
    for (const p of team) { const care = .82 + luck(`${p.id}care`) * .18; for (const m of months) { const days = {}; for (let d = `${m}-01`; d < today && d.startsWith(m); d = iso(new Date(+new Date(`${d}T12:00`) + 864e5))) if (isWorkday(d, rules, leave.filter((l) => l.personId === p.id)) && luck(p.id + d) < care) days[d] = { at: time(d, 17), n: 2, notes: [] };
      const ref = doc(db, 'checks', `${p.id}_${m}`), was = (await getDoc(ref)).data()?.days ?? {}, f = { personId: p.id, managerIds: p.managerIds, month: m, days: { ...days, ...was } }; await setDoc(ref, f); checks[p.id + m] = Object.keys(f.days); } }
    const facts = (p, m) => ({ tasks: tasks.filter((t) => t.assigneeId === p.id), checked: checks[p.id + m], leave: leave.filter((l) => l.personId === p.id), asks: asks.filter((a) => a.personId === p.id && a.status === 'open') });
    // Two requests for more time, waiting for an answer.
    const ask = (p, f) => ({ type: 'time', personId: p.id, personName: p.name, managerIds: p.managerIds, projectId: null, projectName: '', taskId: '', taskKey: '', title: '', due: '', want: '', status: 'open', answer: '', answeredBy: '', createdAt: time(day(-1), 15), answeredAt: null, ...f });
    const owners = {}; for (const d of await all(collection(db, 'projects'))) owners[d.id] = d.data().ownerIds;
    const open = tasks.filter((t) => ['todo', 'doing', 'changes'].includes(t.status) && t.projectId && P[t.assigneeId]?.role === 'employee' && owners[t.projectId]?.some((i) => i !== t.assigneeId)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), asked = new Set();
    for (const [t, why] of [[open.find((t) => owners[t.projectId].includes('sameer')) ?? open[0], 'The client has not sent the photos yet'], [open.find((t) => !owners[t.projectId].includes('sameer')), 'Waiting for the final text from the client']]) if (t) { const later = t.dueDate > today ? t.dueDate : today; await put(asks, 'asks', `sample-time-${asked.size}`, ask(P[t.assigneeId], { to: owners[t.projectId].filter((i) => i !== t.assigneeId), projectId: t.projectId, projectName: t.projectName, taskId: t.id, taskKey: taskKey(t), title: t.title, due: t.dueDate, want: iso(new Date(+new Date(`${later}T12:00`) + 4 * 864e5)), why })); asked.add(t.assigneeId); }
    // The months as worked out last Monday.
    for (const m of months) {
      const rows = team.map((person) => ({ person, r: scoreOf(facts(person, m), rules, m, monday) })), winners = champions(rows, rules.least);
      for (const { person, r } of rows) await setDoc(doc(db, 'results', `${m}_${person.id}`), JSON.parse(JSON.stringify({ ...r, month: m, personId: person.id, managerIds: person.managerIds })));
      await setDoc(doc(db, 'boards', m), { ...publicBoard(rows), winners, week: monday, final: monday >= settlesOn(m), updatedAt: Timestamp.now() });
      console.log(m, rows.map((x) => `${x.person.id} ${x.r.score}/${x.r.points}`).join(', '), JSON.stringify(winners));
    }
    // Quarterly ratings for about two thirds of the people. The rest are left to try.
    for (const [i, p] of team.entries()) { if (i % 3 === 2) continue; const rate = (k, by, note) => ({ n: 68 + Math.round(luck(p.id + k) * 28), note, byName: by.name }); await setDoc(doc(db, 'reviews', `${quarterOf(months[2])}_${p.id}`), { quarter: quarterOf(months[2]), personId: p.id, managerIds: p.managerIds, managers: { [lead(p).id]: rate('m', lead(p), 'Dependable, and quick to ask when something is unclear.') }, management: rate('b', boss, '') }); }
  });
  await env.cleanup();
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { await seedRewards(); process.exit(0); }
