// Every change the app can make. Each one is a single batch, so it saves completely or not at all.
import { arrayUnion, collection, collectionGroup, deleteDoc, deleteField, doc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type DocumentReference, type Firestore, type WriteBatch } from 'firebase/firestore';
import { POSTS } from './work';
import type { BrandFields, ClientInfo, JoinRequest, Meeting, MeetingFields, Person, PersonFields, Project, ReportFields, Status, Step, Task, TaskFields } from './types';

const now = serverTimestamp;
const projectRef = (db: Firestore, id: string) => doc(db, 'projects', id);
const requestRef = (db: Firestore, pid: string, toId: string) => doc(db, 'projects', pid, 'requests', toId);

function log(b: WriteBatch, db: Firestore, me: Person, p: { id: string | null; name: string }, text: string) {
  b.set(doc(p.id ? collection(db, 'projects', p.id, 'activity') : collection(db, 'activity')), {
    projectId: p.id, projectName: p.name, actorId: me.id, actorName: me.name, actorManagerId: me.managerId, text: text.slice(0, 300), createdAt: now(),
  });
}

// ---------- brands: management adds one with its manager, and the manager adds the team ----------
const memberLine = (x: Person, kind: 'owner' | 'employee' | 'helper') => ({ name: x.name, departmentId: x.departmentId, kind, joinedAt: now() });
/** Tells someone they were put on a brand. There is nothing to accept. */
function give(b: WriteBatch, db: Firestore, me: Person, p: { id: string; name: string }, to: Person, own: boolean) {
  b.set(requestRef(db, p.id, to.id), {
    projectId: p.id, projectName: p.name, fromId: me.id, fromName: me.name, fromManagerId: me.managerId,
    toId: to.id, toName: to.name, toManagerId: to.managerId, toDepartmentId: to.departmentId,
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
    projectId: p.id, projectName: p.name, fromId: me.id, fromName: me.name, fromManagerId: me.managerId,
    toId: to.id, toName: to.name, toManagerId: to.managerId, toDepartmentId: to.departmentId,
    kind: to.departmentId === me.departmentId ? 'employee' : 'helper',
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
export const taskRef = (db: Firestore, t: { projectId: string | null; id: string }) => t.projectId ? doc(db, 'projects', t.projectId, 'tasks', t.id) : doc(db, 'tasks', t.id);
const place = (t: Task) => ({ id: t.projectId, name: t.projectName });

/** `p` is null for agency work. `also` adds to the same save, so both happen or neither does. */
export async function addTask(db: Firestore, me: Person, p: Project | null, t: TaskFields, assignee: Person, checklist: string[] = [], also?: (b: WriteBatch, id: string) => void) {
  const ref = doc(p ? collection(db, 'projects', p.id, 'tasks') : collection(db, 'tasks'));
  const b = writeBatch(db);
  b.set(ref, {
    ...t, projectId: p?.id ?? null, projectName: p?.name ?? '', steps: checklist.map((x, i) => ({ id: `s${i}`, t: x, d: false })), comments: 0, assigneeName: assignee.name, assigneeManagerId: assignee.managerId,
    createdBy: me.id, createdByName: me.name, status: 'todo', createdAt: now(), completedAt: null, sentAt: null, postedOn: '', liveLink: '',
  });
  also?.(b, ref.id);
  if (p) b.update(projectRef(db, p.id), index(ref.id, 'todo', t.dueDate, t.assigneeId, t.kind));
  log(b, db, me, p ?? { id: null, name: '' }, assignee.id === me.id ? `added a task: ${t.title}` : `gave ${assignee.name} a task: ${t.title}`);
  await b.commit();
  return ref.id;
}
export async function editTask(db: Firestore, me: Person, t: Task, f: TaskFields, assignee: { name: string; managerId: string | null }) {
  const b = writeBatch(db), on = POSTS.includes(f.kind) ? t.postedOn : ''; // Only posts go live.
  b.update(taskRef(db, t), { ...f, postedOn: on, ...(f.assigneeId === t.assigneeId ? {} : { assigneeName: assignee.name, assigneeManagerId: assignee.managerId }) });
  if (t.projectId) b.update(projectRef(db, t.projectId), index(t.id, t.status, f.dueDate, f.assigneeId, f.kind, on));
  log(b, db, me, place(t), f.assigneeId === t.assigneeId ? `edited the task "${f.title}"` : `gave the task "${f.title}" to ${assignee.name}`);
  await b.commit();
}
const did = (from: Status, to: Status) => to === 'done' ? from === 'review' ? 'approved' : 'finished' : to === 'review' ? 'sent for review' : to === 'changes' ? 'asked for changes' : to === 'doing' ? from === 'review' ? 'took back from review' : 'started' : 'moved back to "To do"';
/** Moves a task along the board. `words` go into its comments, marked as part of the review. */
export async function setTaskStatus(db: Firestore, me: Person, t: Task, status: Status, words = '') {
  const b = writeBatch(db), ref = taskRef(db, t), done = status === 'done';
  b.update(ref, {
    status, completedAt: done ? now() : null, ...(status === 'review' ? { sentAt: now() } : done ? {} : { sentAt: null }),
    // Work that is open again is no longer live.
    ...(done ? {} : { postedOn: '' }), ...(words ? { comments: increment(1) } : {}),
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
  if (t.projectId) b.update(projectRef(db, t.projectId), { [`tasks.${t.id}`]: deleteField(), lastTaskId: t.id, updatedAt: now() });
  log(b, db, me, place(t), `deleted the task "${t.title}"`);
  await b.commit();
}
export async function postUpdate(db: Firestore, me: Person, p: Project, text: string, link: string) {
  const b = writeBatch(db);
  b.set(doc(collection(db, 'projects', p.id, 'updates')), {
    projectId: p.id, projectName: p.name, authorId: me.id, authorName: me.name, authorManagerId: me.managerId, text, link, createdAt: now(),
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
  });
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
export const invitePerson = (db: Firestore, f: PersonFields) => setDoc(doc(db, 'invites', f.email), { ...f, createdAt: now() });
export const cancelInvite = (db: Firestore, email: string) => deleteDoc(doc(db, 'invites', email));

/** Turns an invitation into an account the first time someone signs in. */
export async function claimInvite(db: Firestore, uid: string, i: PersonFields) {
  const b = writeBatch(db);
  b.set(doc(db, 'users', uid), { name: i.name, email: i.email, role: i.role, departmentId: i.departmentId, managerId: i.managerId, jobTitle: i.jobTitle, active: true, createdAt: now() });
  b.delete(doc(db, 'invites', i.email));
  await b.commit();
}
/** A person's own picture, already shrunk to a small square. Empty removes it. */
export const setPhoto = (db: Firestore, id: string, photo: string) => updateDoc(doc(db, 'users', id), { photo });
export async function updatePerson(db: Firestore, before: Person, f: PersonFields) {
  await updateDoc(doc(db, 'users', before.id), { ...f });
  if (before.active && !f.active) {
    // Nobody should be left waiting for an answer from someone who has gone.
    const asked = await getDocs(query(collectionGroup(db, 'requests'), where('toId', '==', before.id)));
    await Promise.all(asked.docs.filter((d) => d.data().status === 'pending').map((d) => updateDoc(d.ref, { status: 'cancelled' })));
  }
  if (before.managerId === f.managerId) return;
  // Their tasks, updates and requests carry the manager's id so the manager can see them. Move them across.
  const sets = [['tasks', 'assigneeId', 'assigneeManagerId'], ['updates', 'authorId', 'authorManagerId'], ['requests', 'toId', 'toManagerId']] as const;
  const work: Change[] = [];
  for (const [group, who, field] of sets) {
    const snap = await getDocs(query(collectionGroup(db, group), where(who, '==', before.id)));
    snap.forEach((d) => work.push([d.ref, { [field]: f.managerId }]));
  }
  await inParts(db, work);
}
type Change = [DocumentReference, Record<string, unknown>];
/** Small batches: each write is checked by the rules, which have a lookup limit per batch. */
async function inParts(db: Firestore, work: Change[]) {
  for (let i = 0; i < work.length; i += 15) {
    const b = writeBatch(db);
    work.slice(i, i + 15).forEach(([ref, data]) => b.update(ref, data));
    await b.commit();
  }
}
