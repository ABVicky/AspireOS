// Every change the app can make. Each one is a single batch, so it saves completely or not at all.
import { arrayUnion, collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type DocumentReference, type Firestore, type Query, type WriteBatch, getDocFromServer } from 'firebase/firestore';
import { inDept, managersOf } from './lib';
import { POSTS } from './work';
import type { Ask, Board, BrandFields, ClientInfo, Leave, Rating, Result, RewardRules, JoinRequest, Meeting, MeetingFields, Older, Person, PersonFields, Project, ReportFields, Status, Step, Task, TaskFields } from './types';

const now = serverTimestamp;
const projectRef = (db: Firestore, id: string) => doc(db, 'projects', id);
const requestRef = (db: Firestore, pid: string, toId: string) => doc(db, 'projects', pid, 'requests', toId);

function log(b: WriteBatch, db: Firestore, me: Person, p: { id: string | null; name: string }, text: string) {
  b.set(doc(p.id ? collection(db, 'projects', p.id, 'activity') : collection(db, 'activity')), {
    projectId: p.id, projectName: p.name, actorId: me.id, actorName: me.name, actorManagerIds: me.managerIds, text: text.slice(0, 300), createdAt: now(),
  });
}

// ---------- brands: management adds one with its manager, and the manager adds the team ----------
const memberLine = (x: Person, kind: 'owner' | 'employee' | 'helper') => ({ name: x.name, departmentId: x.departmentId, kind, joinedAt: now() });
const between = (p: { id: string; name: string }, me: Person, to: Person) => ({
  projectId: p.id, projectName: p.name, fromId: me.id, fromName: me.name,
  toId: to.id, toName: to.name, toManagerIds: to.managerIds, toDepartmentId: to.departmentId,
});
/** Tells someone they were put on a brand. There is nothing to accept. */
function give(b: WriteBatch, db: Firestore, me: Person, p: { id: string; name: string }, to: Person, own: boolean) {
  b.set(requestRef(db, p.id, to.id), {
    ...between(p, me, to),
    kind: own ? 'own' : 'employee', message: '', status: 'assigned', declineReason: '', seen: false, createdAt: now(), respondedAt: now(),
  });
}
export async function addBrand(db: Firestore, me: Person, f: BrandFields, client: ClientInfo, manager: Person) {
  const ref = doc(collection(db, 'projects')), b = writeBatch(db);
  b.set(ref, {
    ...f, stage: 'active', addedBy: me.id, addedByName: me.name, ownerIds: [manager.id], memberIds: [manager.id], members: { [manager.id]: memberLine(manager, 'owner') },
    tasks: {}, lastTaskId: null, createdAt: now(), updatedAt: now(), completedAt: null,
  });
  b.set(doc(ref, 'private', 'client'), client);
  give(b, db, me, { id: ref.id, ...f }, manager, true);
  log(b, db, me, { id: ref.id, name: f.name }, `added the brand and made ${manager.name} its manager`);
  await b.commit();
  return ref.id;
}
export async function editBrand(db: Firestore, me: Person, p: Project, f: BrandFields, client: ClientInfo) {
  const b = writeBatch(db);
  b.update(projectRef(db, p.id), { ...f, updatedAt: now() });
  b.set(doc(db, 'projects', p.id, 'private', 'client'), client);
  log(b, db, me, { id: p.id, name: f.name }, 'changed the brand details');
  await b.commit();
  if (f.name === p.name) return;
  // Tasks and requests carry the brand's name, so give them the new one.
  const snaps = await Promise.all(['tasks', 'requests'].map((x) => getDocs(collection(db, 'projects', p.id, x))));
  await inParts(db, snaps.flatMap((s) => s.docs.map((d): Change => [d.ref, { projectName: f.name }])));
}
/** The brand's manager and management keep its logo and page links up to date. */
export async function setPages(db: Firestore, me: Person, p: Project, f: Pick<BrandFields, 'logo' | 'links'>) {
  const b = writeBatch(db); b.update(projectRef(db, p.id), { ...f, updatedAt: now() });
  log(b, db, me, { id: p.id, name: p.name }, 'changed the logo or page links'); await b.commit();
}
/** The brand's manager and management decide what it gets each month. */
export async function setMonthly(db: Firestore, me: Person, p: Project, monthly: BrandFields['monthly']) {
  const b = writeBatch(db); b.update(projectRef(db, p.id), { monthly, updatedAt: now() });
  log(b, db, me, { id: p.id, name: p.name }, 'changed the monthly deliverables'); await b.commit();
}
/** Puts someone on a brand straight away: management adds a manager, a manager adds their own people. */
export async function assign(db: Firestore, me: Person, p: Pick<Project, 'id' | 'name'>, to: Person, own: boolean) {
  const b = writeBatch(db);
  b.update(projectRef(db, p.id), { memberIds: arrayUnion(to.id), [`members.${to.id}`]: memberLine(to, own ? 'owner' : 'employee'), ...(own ? { ownerIds: arrayUnion(to.id) } : {}), updatedAt: now() });
  give(b, db, me, p, to, own);
  log(b, db, me, p, own ? `made ${to.name} a manager of the brand` : `put ${to.name} on the team`);
  await b.commit();
}

// ---------- requests ----------
export async function sendRequest(db: Firestore, me: Person, p: Project, to: Person, message: string) {
  const b = writeBatch(db);
  b.set(requestRef(db, p.id, to.id), {
    ...between(p, me, to),
    kind: inDept(me, to.departmentId) ? 'employee' : 'helper',
    message, status: 'pending', declineReason: '', seen: false, createdAt: now(), respondedAt: null,
  });
  log(b, db, me, p, `asked ${to.name} to join`);
  await b.commit();
}
export async function acceptRequest(db: Firestore, me: Person, r: JoinRequest) {
  const b = writeBatch(db);
  b.update(requestRef(db, r.projectId, me.id), { status: 'accepted', respondedAt: now() });
  b.update(projectRef(db, r.projectId), {
    memberIds: arrayUnion(me.id),
    [`members.${me.id}`]: memberLine(me, r.kind === 'helper' ? 'helper' : 'employee'),
    updatedAt: now(),
  });
  log(b, db, me, { id: r.projectId, name: r.projectName }, 'joined the brand');
  await b.commit();
}
export async function declineRequest(db: Firestore, me: Person, r: JoinRequest, reason: string) {
  const b = writeBatch(db);
  b.update(requestRef(db, r.projectId, me.id), { status: 'declined', declineReason: reason, respondedAt: now() });
  log(b, db, me, { id: r.projectId, name: r.projectName }, 'declined the request');
  await b.commit();
}
export const cancelRequest = (db: Firestore, r: JoinRequest) => updateDoc(requestRef(db, r.projectId, r.toId), { status: 'cancelled' });
export const markSeen = (db: Firestore, r: JoinRequest) => updateDoc(requestRef(db, r.projectId, r.toId), { seen: true });

export async function removeMember(db: Firestore, me: Person, p: Project, personId: string) {
  const b = writeBatch(db);
  b.update(projectRef(db, p.id), {
    memberIds: p.memberIds.filter((i) => i !== personId), [`members.${personId}`]: deleteField(), updatedAt: now(),
    ...(p.ownerIds.includes(personId) ? { ownerIds: p.ownerIds.filter((i) => i !== personId) } : {}),
  });
  b.update(requestRef(db, p.id, personId), { status: 'removed' });
  log(b, db, me, p, `removed ${p.members[personId].name} from the brand`);
  await b.commit();
}
export async function setCompleted(db: Firestore, me: Person, p: Project, done: boolean, unanswered: JoinRequest[] = []) {
  const b = writeBatch(db);
  unanswered.forEach((r) => b.update(requestRef(db, p.id, r.toId), { status: 'cancelled' }));
  b.update(projectRef(db, p.id), { stage: done ? 'completed' : 'active', completedAt: done ? now() : null, updatedAt: now() });
  log(b, db, me, p, done ? 'marked the brand complete' : 'reopened the brand');
  await b.commit();
}

// ---------- tasks and updates ----------
const index = (tid: string, s: Status, d: string, a: string, k: string, p = '') => ({ [`tasks.${tid}`]: { s, d, a, k, p }, lastTaskId: tid, updatedAt: now() });

/** Where a task lives: under its brand's project, or in agency work when it has no brand. */
export const taskRef = (db: Firestore, t: { projectId: string | null; id: string; own?: true; assigneeId?: string }) => t.own ? doc(db, 'users', t.assigneeId!, 'own', t.id) : t.projectId ? doc(db, 'projects', t.projectId, 'tasks', t.id) : doc(db, 'tasks', t.id);
const place = (t: Task) => ({ id: t.projectId, name: t.projectName });

// A private task's dates are kept a second time without its title, so points can be counted without anyone seeing what it was.
const datesRef = (db: Firestore, id: string) => doc(db, 'dates', id);
/** Saves something new. On a shaky connection the same save can arrive twice, and the second one is refused. If it is there, it was saved. */
async function savedNew(b: WriteBatch, ref: DocumentReference) {
  try { await b.commit(); } catch (e) { if ((e as { code?: string }).code !== 'permission-denied' || !(await getDocFromServer(ref).catch(() => null))?.exists()) throw e; }
}
/** `p` is null for agency work. `also` adds to the same save, so both happen or neither does.
 * A task for yourself is private. `team` is for work from a brand's plan or meeting, which the team sees whoever does it. */
export async function addTask(db: Firestore, me: Person, p: Project | null, t: TaskFields, assignee: Person, checklist: (string | Step)[] = [], also?: (b: WriteBatch, id: string) => void, team = false) {
  const mine = assignee.id === me.id, own = mine && !team, ref = doc(own ? collection(db, 'users', me.id, 'own') : p ? collection(db, 'projects', p.id, 'tasks') : collection(db, 'tasks'));
  const b = writeBatch(db);
  b.set(ref, {
    ...t, projectId: p?.id ?? null, projectName: p?.name ?? '', steps: checklist.map((x, i) => typeof x === 'string' ? { id: `s${i}`, t: x, d: false } : x), comments: 0, assigneeName: assignee.name, assigneeManagerIds: own ? [] : assignee.managerIds,
    createdBy: me.id, createdByName: me.name, status: 'todo', createdAt: now(), completedAt: null, sentAt: null, postedOn: '', liveLink: '',
    size: own ? 'medium' : t.size ?? 'medium', agreedDue: t.dueDate, givenAt: now(), firstSent: null, returns: 0, ...(mine && team ? { shared: true } : {}),
  });
  also?.(b, ref.id);
  if (own) { b.set(datesRef(db, ref.id), { personId: me.id, dueDate: t.dueDate, agreedDue: t.dueDate, givenAt: now(), status: 'todo', completedAt: null }); await savedNew(b, ref); return ref.id; }
  if (p) b.update(projectRef(db, p.id), index(ref.id, 'todo', t.dueDate, t.assigneeId, t.kind));
  log(b, db, me, p ?? { id: null, name: '' }, assignee.id === me.id ? `added a task: ${t.title}` : `gave ${assignee.name} a task: ${t.title}`);
  await savedNew(b, ref);
  return ref.id;
}
/** Gives a private task to someone else. It becomes a normal task from then on. */
export const shareTask = (db: Firestore, me: Person, p: Project | null, t: Task, f: TaskFields, to: Person) => addTask(db, me, p, f, to, t.steps, (b) => { b.delete(taskRef(db, t)); b.delete(datesRef(db, t.id)); });
export async function editTask(db: Firestore, me: Person, t: Task, f: TaskFields, assignee: { name: string; managerIds: string[] }, judge = false) {
  const b = writeBatch(db), on = POSTS.includes(f.kind) ? t.postedOn : ''; // Only posts go live.
  if (t.own) {
    const { size: _, assigneeId: __, ...rest } = f, dates = { dueDate: f.dueDate, agreedDue: t.agreedDue ?? t.dueDate };
    b.update(taskRef(db, t), { ...rest, ...dates }); b.update(datesRef(db, t.id), dates); return b.commit();
  }
  // A manager's new date is an agreed one. Someone moving their own date keeps the old one for points, and the change is logged.
  const due = judge ? f.dueDate : t.agreedDue ?? t.dueDate, { size, ...rest } = f, moved = f.dueDate !== t.dueDate;
  b.update(taskRef(db, t), { ...rest, ...(size && judge ? { size } : {}), ...(moved ? { agreedDue: due } : {}), postedOn: on,
    ...(f.assigneeId === t.assigneeId ? {} : { assigneeName: assignee.name, assigneeManagerIds: assignee.managerIds, givenAt: now(), firstSent: null, returns: 0 }) });
  if (t.projectId) b.update(projectRef(db, t.projectId), index(t.id, t.status, f.dueDate, f.assigneeId, f.kind, on));
  log(b, db, me, place(t), f.assigneeId === t.assigneeId ? moved ? `moved the due date of "${f.title}" from ${t.dueDate} to ${f.dueDate}` : `edited the task "${f.title}"` : `gave the task "${f.title}" to ${assignee.name}`);
  await b.commit();
}
const did = (from: Status, to: Status) => to === 'done' ? from === 'review' ? 'approved' : 'finished' : to === 'review' ? 'sent for review' : to === 'changes' ? 'asked for changes' : to === 'doing' ? from === 'review' ? 'took back from review' : 'started' : 'moved back to "To do"';
/** Moves a task along the board. `words` go into its comments, marked as part of the review.
 * For points: `fair` says changes were asked for because of the work, not because the brief changed. */
export async function setTaskStatus(db: Firestore, me: Person, t: Task, status: Status, words = '', { fair = true, undo = false } = {}) {
  const b = writeBatch(db), ref = taskRef(db, t), done = status === 'done';
  if (t.own) { const x = { status, completedAt: done ? now() : null }; b.update(ref, x); b.update(datesRef(db, t.id), x); return b.commit(); }
  b.update(ref, {
    status, completedAt: done ? now() : null, ...(status === 'review' ? { sentAt: now() } : done ? {} : { sentAt: null }),
    // Work that is open again is no longer live.
    ...(done ? {} : { postedOn: '' }),
    ...(status === 'review' && !t.firstSent ? { firstSent: now() } : {}), ...(status === 'changes' && t.status !== 'changes' && fair ? { returns: (t.returns ?? 0) + 1 } : undo && t.status === 'changes' && t.returns && t.assigneeId !== me.id ? { returns: t.returns - 1 } : {}), ...(words ? { comments: increment(1) } : {}),
  });
  if (words) b.set(doc(collection(ref, 'comments')), { authorId: me.id, authorName: me.name, text: words, createdAt: now(), about: status });
  if (t.projectId) b.update(projectRef(db, t.projectId), index(t.id, status, t.dueDate, t.assigneeId, t.kind, done ? t.postedOn : ''));
  log(b, db, me, place(t), `${did(t.status, status)}: ${t.title}`);
  await b.commit();
}
/** Records that approved work went live, with the link if there is one. An empty day takes it back. */
export async function setPosted(db: Firestore, me: Person, t: Task, on: string, link: string) {
  const b = writeBatch(db);
  b.update(taskRef(db, t), { postedOn: on, liveLink: link });
  b.update(projectRef(db, t.projectId!), index(t.id, t.status, t.dueDate, t.assigneeId, t.kind, on));
  if (on !== t.postedOn) log(b, db, me, place(t), `${on ? 'posted' : 'marked as not posted'}: ${t.title}`);
  await b.commit();
}
export const setSteps = (db: Firestore, t: Task, steps: Step[]) => updateDoc(taskRef(db, t), { steps });
export async function addComment(db: Firestore, me: Person, t: Task, text: string) {
  const ref = taskRef(db, t), b = writeBatch(db);
  b.set(doc(collection(ref, 'comments')), { authorId: me.id, authorName: me.name, text, createdAt: now() });
  b.update(ref, { comments: increment(1) });
  await b.commit();
}
export async function deleteTask(db: Firestore, me: Person, t: Task) {
  const b = writeBatch(db);
  b.delete(taskRef(db, t));
  if (t.own) { b.delete(datesRef(db, t.id)); return b.commit(); }
  if (t.projectId) b.update(projectRef(db, t.projectId), { [`tasks.${t.id}`]: deleteField(), lastTaskId: t.id, updatedAt: now() });
  log(b, db, me, place(t), `deleted the task "${t.title}"`);
  await b.commit();
}
/** An older task someone made for themselves, before those were private. Work a manager has already seen, or that is part of a brand's plan, stays where it is. */
export function madeForSelf(t: Task, p: Project | undefined) {
  return t.createdBy === t.assigneeId && !t.shared && !t.comments && !t.sentAt && !t.firstSent && !t.returns && ['todo', 'doing', 'done'].includes(t.status) && (!t.givenAt || t.givenAt.isEqual(t.createdAt!)) && !t.details.startsWith('From the client meeting of ')
    && (!t.projectId || !!p && p.stage === 'active' && t.status !== 'done' && !(p.ownerIds.includes(t.createdBy) && t.kind && !t.details));
}
/** Moves this person's own older tasks to where only they can see them. */
export async function hideOwn(db: Firestore, me: Person, projects: Project[]) {
  const all = (await getDocs(query(collectionGroup(db, 'tasks'), where('createdBy', '==', me.id)))).docs;
  for (const d of all) {
    const t = { ...d.data(), id: d.id } as Task; if (!madeForSelf(t, projects.find((p) => p.id === t.projectId))) continue;
    const b = writeBatch(db), { assigneeManagerId: _, ...x } = d.data(), ref = taskRef(db, { ...t, own: true });
    b.set(ref, { ...x, assigneeManagerIds: [] }); b.delete(d.ref);
    b.set(datesRef(db, t.id), { personId: me.id, dueDate: t.dueDate, agreedDue: t.agreedDue ?? t.dueDate, givenAt: t.givenAt ?? t.createdAt, status: t.status, completedAt: t.completedAt });
    if (t.projectId) b.update(projectRef(db, t.projectId), { [`tasks.${t.id}`]: deleteField(), lastTaskId: t.id, updatedAt: now() });
    await savedNew(b, ref); // Another device of the same person may have moved it just before.
  }
}
export async function postUpdate(db: Firestore, me: Person, p: Project, text: string, link: string) {
  const b = writeBatch(db);
  b.set(doc(collection(db, 'projects', p.id, 'updates')), {
    projectId: p.id, projectName: p.name, authorId: me.id, authorName: me.name, authorManagerIds: me.managerIds, text, link, createdAt: now(),
  });
  log(b, db, me, p, 'posted an update');
  await b.commit();
}

// ---------- meeting notes and monthly reports ----------
const meetingRef = (db: Firestore, pid: string, id: string) => doc(db, 'projects', pid, 'meetings', id);
export async function saveMeeting(db: Firestore, me: Person, p: Project, old: Meeting | null, f: MeetingFields): Promise<Meeting> {
  const ref = old ? meetingRef(db, p.id, old.id) : doc(collection(db, 'projects', p.id, 'meetings')), b = writeBatch(db);
  if (old) b.update(ref, { ...f, updatedAt: now() }); else b.set(ref, { ...f, authorId: me.id, authorName: me.name, createdAt: now(), updatedAt: now() });
  log(b, db, me, p, `${old ? 'changed' : 'added'} the meeting notes of ${f.day}`);
  await b.commit();
  return { authorId: me.id, authorName: me.name, createdAt: null, updatedAt: null, ...old, ...f, id: ref.id };
}
/** Turns a next step into a task and links the two in one save. Returns the meeting as it is now. */
export async function stepToTask(db: Firestore, me: Person, p: Project, m: Meeting, stepId: string, to: Person, due: string): Promise<Meeting> {
  const s = m.steps.find((x) => x.id === stepId)!; let steps = m.steps;
  await addTask(db, me, p, { title: s.t, details: `From the client meeting of ${m.day}.`, assigneeId: to.id, dueDate: due, priority: 'normal', kind: '', platform: '' }, to, [], (b, task) => {
    steps = m.steps.map((x) => x.id === stepId ? { ...x, a: to.id, d: due, task } : x); b.update(meetingRef(db, p.id, m.id), { steps, updatedAt: now() });
  }, true);
  return { ...m, steps };
}
export async function deleteMeeting(db: Firestore, me: Person, p: Project, m: Meeting) {
  const b = writeBatch(db); b.delete(meetingRef(db, p.id, m.id)); log(b, db, me, p, `deleted the meeting notes of ${m.day}`); await b.commit();
}
export async function saveReport(db: Firestore, me: Person, p: Project, month: string, f: ReportFields) {
  const b = writeBatch(db);
  b.set(doc(db, 'projects', p.id, 'reports', month), { ...f, updatedBy: me.id, updatedByName: me.name, updatedAt: now() });
  log(b, db, me, p, `wrote the monthly report for ${month}`);
  await b.commit();
}

// ---------- people ----------
/** Only a manager can head more departments, and an empty list is not saved. */
const also = (f: PersonFields) => f.role === 'manager' && f.alsoManages?.length ? { alsoManages: f.alsoManages } : null;
export const invitePerson = (db: Firestore, { alsoManages, ...f }: PersonFields) => setDoc(doc(db, 'invites', f.email), { ...f, ...also({ ...f, alsoManages }), createdAt: now() });
export const cancelInvite = (db: Firestore, email: string) => deleteDoc(doc(db, 'invites', email));

/** Turns an invitation into an account the first time someone signs in. */
export async function claimInvite(db: Firestore, uid: string, i: PersonFields & Older) {
  const b = writeBatch(db);
  b.set(doc(db, 'users', uid), { name: i.name, email: i.email, role: i.role, departmentId: i.departmentId, managerIds: managersOf(i), jobTitle: i.jobTitle, active: true, ...(i.alsoManages ? { alsoManages: i.alsoManages } : {}), createdAt: now() });
  b.delete(doc(db, 'invites', i.email));
  await b.commit();
}
/** A person's own picture, as a small square for lists and a large one to look at. Empty removes both. */
export async function setPhoto(db: Firestore, id: string, small: string, large = '') {
  const b = writeBatch(db), ref = doc(db, 'photos', id); b.update(doc(db, 'users', id), { photo: small });
  if (small && large) b.set(ref, { small, large }); else b.delete(ref);
  await b.commit();
}
export async function updatePerson(db: Firestore, before: Person, f: PersonFields) {
  await updateDoc(doc(db, 'users', before.id), { ...f, alsoManages: also(f)?.alsoManages ?? deleteField(), ...gone(before) });
  if (before.active && !f.active) {
    // Nobody should be left waiting for an answer from someone who has gone.
    const asked = await getDocs(query(collectionGroup(db, 'requests'), where('toId', '==', before.id)));
    await Promise.all(asked.docs.filter((d) => d.data().status === 'pending').map((d) => updateDoc(d.ref, { status: 'cancelled' })));
  }
  if ('managerId' in before || `${before.managerIds}` !== `${f.managerIds}`) await moveWork(db, before, f.managerIds);
}
/** Changes who someone reports to, and nothing else about them. */
export async function setManagers(db: Firestore, p: Person, managerIds: string[]) { await updateDoc(doc(db, 'users', p.id), { managerIds, ...gone(p) }); await moveWork(db, p, managerIds); }
const gone = (p: Person) => 'managerId' in p ? { managerId: deleteField() } : {};
/** Their tasks, updates and requests carry their managers' ids so those managers can see them. This moves them across, and turns older records with one manager into the new form. */
async function moveWork(db: Firestore, p: Person, ids: string[]) {
  const all = (q: Query, was: string, log = false) => getDocs(q).then((s) => s.docs.flatMap((d): Change[] => {
    const x = d.data(), old = was in x; if (!old && (log || `${x[`${was}s`]}` === `${ids}`)) return [];
    // Ratings were one for the manager. Now each manager has their own.
    return [[d.ref, { [`${was}s`]: ids, ...(old ? { [was]: deleteField() } : {}), ...('manager' in x ? { manager: deleteField(), managers: x.manager ? { [x.managerId ?? 'management']: x.manager } : {} } : {}) }]];
  }));
  const mine = (group: string, who: string) => query(collectionGroup(db, group), where(who, '==', p.id));
  await inParts(db, (await Promise.all([
    all(mine('tasks', 'assigneeId'), 'assigneeManagerId'), all(mine('updates', 'authorId'), 'authorManagerId'), all(mine('requests', 'toId'), 'toManagerId'),
    ...('managerId' in p ? [all(mine('activity', 'actorId'), 'actorManagerId', true)] : []),
    ...['checks', 'leave', 'asks', 'results', 'reviews'].map((c) => all(query(collection(db, c), where('personId', '==', p.id)), 'managerId')),
  ])).flat());
}
/** Management's app turns the older one manager into a list, once. The person goes last, so it carries on if it was cut short. */
export async function moveManagers(db: Firestore, people: Person[]) {
  for (const d of (await getDocs(collection(db, 'invites'))).docs) if ('managerId' in d.data()) await updateDoc(d.ref, { managerIds: managersOf(d.data()), managerId: deleteField() });
  for (const { id } of people.filter((x) => 'managerId' in x)) {
    // Read again, in case someone edited this person in the meantime.
    const ref = doc(db, 'users', id), p = { ...(await getDoc(ref)).data(), id } as Person; if (!('managerId' in p)) continue;
    const ids = managersOf(p).filter((i) => people.some((x) => x.id === i && x.role === 'manager'));
    await moveWork(db, p, ids); await updateDoc(ref, { managerIds: ids, ...gone(p) });
  }
}
type Change = [DocumentReference, Record<string, unknown>];
/** Small batches: each write is checked by the rules, which have a lookup limit per batch. */
async function inParts(db: Firestore, work: Change[]) {
  const parts: Promise<void>[] = [];
  for (let i = 0; i < work.length; i += 15) {
    const b = writeBatch(db);
    work.slice(i, i + 15).forEach(([ref, data]) => b.update(ref, data));
    parts.push(b.commit());
  }
  await Promise.all(parts);
}

// ---------- reward points ----------
const rulesRef = (db: Firestore) => doc(db, 'rewards', 'rules');
export const saveRules = (db: Firestore, me: Person, r: RewardRules) => setDoc(rulesRef(db), { ...r, updatedByName: me.name, updatedAt: now() });
/** "My tasks are up to date", once a day. `notes` says what is holding up late work. */
export const checkIn = (db: Firestore, me: Person, day: string, n: number, notes: string[]) =>
  setDoc(doc(db, 'checks', `${me.id}_${day.slice(0, 7)}`), { personId: me.id, managerIds: me.managerIds, month: day.slice(0, 7), days: { [day]: { at: now(), n, notes } } }, { merge: true });
export const addLeave = (db: Firestore, me: Person, to: Person, from: string, until: string) => setDoc(doc(collection(db, 'leave')), { personId: to.id, managerIds: to.managerIds, from, to: until, byId: me.id, byName: me.name, createdAt: now() });
export const removeLeave = (db: Firestore, l: Leave) => deleteDoc(doc(db, 'leave', l.id));
const ask = (me: Person, a: Partial<Ask>) => ({ personId: me.id, personName: me.name, managerIds: me.managerIds, projectId: null, projectName: '', taskId: '', taskKey: '', title: '', due: '', want: '', status: 'open', answer: '', answeredBy: '', createdAt: now(), answeredAt: null, ...a });
/** Asks the brand's managers, or the person's own manager, for a later date. */
export const askTime = (db: Firestore, me: Person, p: Project | undefined, t: Task, want: string, why: string) => setDoc(doc(collection(db, 'asks')), ask(me, { type: 'time', to: p ? p.ownerIds.filter((i) => i !== me.id) : me.managerIds, projectId: t.projectId, projectName: t.projectName, taskId: t.id, taskKey: (t.projectId ?? '') + t.id, title: t.title, due: t.dueDate, want, why }));
export const dropAsk = (db: Firestore, a: Ask) => updateDoc(doc(db, 'asks', a.id), { status: 'gone' });
/** Answers in one save: a yes also moves the due date. `t` is the task as it is now. */
export async function answerAsk(db: Firestore, me: Person, a: Ask, yes: boolean, words: string, t: Task | null) {
  const b = writeBatch(db);
  b.update(doc(db, 'asks', a.id), { status: yes ? 'yes' : 'no', answer: words, answeredBy: me.name, answeredAt: now() });
  if (yes && t) {
    b.update(taskRef(db, t), { dueDate: a.want, agreedDue: a.want });
    if (t.projectId) b.update(projectRef(db, t.projectId), index(t.id, t.status, a.want, t.assigneeId, t.kind, t.postedOn));
    log(b, db, me, place(t), `agreed to move the due date of "${t.title}" from ${t.dueDate} to ${a.want}`);
  }
  await b.commit();
}
/** Saves a month as worked out on a Monday: each person's own result first, then what everyone may see. */
export async function publish(db: Firestore, month: string, board: Omit<Board, 'id' | 'updatedAt'>, rows: { person: Person; r: Result }[]) {
  for (let i = 0; i < rows.length; i += 15) { const b = writeBatch(db); rows.slice(i, i + 15).forEach(({ person: p, r }) => b.set(doc(db, 'results', `${month}_${p.id}`), { ...r, month, personId: p.id, managerIds: p.managerIds })); await b.commit(); }
  await setDoc(doc(db, 'boards', month), { ...board, updatedAt: now() });
}
export const rate = (db: Firestore, me: Person, quarter: string, to: Person, by: 'manager' | 'management', r: Omit<Rating, 'byName'>) =>
  setDoc(doc(db, 'reviews', `${quarter}_${to.id}`), { quarter, personId: to.id, managerIds: to.managerIds, ...(by === 'manager' ? { managers: { [me.id]: { ...r, byName: me.name } } } : { management: { ...r, byName: me.name } }) }, { merge: true });
