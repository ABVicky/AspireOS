import type { Timestamp } from 'firebase/firestore';
export type Role = 'management' | 'manager' | 'employee';
export type Stage = 'active' | 'completed';
export type Kind = 'owner' | 'employee' | 'helper';
export type Status = 'todo' | 'doing' | 'changes' | 'review' | 'done';
export type Priority = 'urgent' | 'high' | 'normal' | 'low';
/** One line of a task's checklist. */
export interface Step { id: string; t: string; d: boolean }
/** `alsoManages`: other departments a manager heads, besides their own. Only saved when there are any. It gives no access: that comes from who reports to them. */
export interface PersonFields { name: string; email: string; role: Role; departmentId: string | null; managerIds: string[]; jobTitle: string; active: boolean; alsoManages?: string[] }
/** People used to have one manager, saved as `managerId`. */
export interface Older { managerId?: string | null }
export interface Person extends PersonFields, Older { id: string; photo?: string }
export interface Department { id: string; name: string; order: number }
export interface Member { name: string; departmentId: string; kind: Kind; joinedAt: Timestamp | null }
/** A brand the agency works for. The code calls it a project. */
export interface Project {
  id: string; name: string; brief: string; briefLink: string; services: string[]; platforms: string[];
  /** A small square picture. Empty when there is none. */
  logo?: string;
  /** The brand's own pages, by platform (see PLATFORMS in work.ts). Only filled ones are kept. */
  links?: Record<string, string>;
  /** How many of each output (see OUTPUTS in work.ts) the brand gets every month. Ones typed in for the brand start with "own:". */
  monthly: Record<string, number>;
  stage: Stage; addedBy: string; addedByName: string;
  ownerIds: string[]; memberIds: string[]; members: Record<string, Member>;
  /** One line for each task: status, due date, person, type of work, and the day it was posted. */
  tasks: Record<string, { s: Status; d: string; a: string; k: string; p: string }>;
  createdAt: Timestamp | null; updatedAt: Timestamp | null; completedAt: Timestamp | null;
}
export interface ClientInfo { contactName: string; phone: string; email: string }
export interface JoinRequest {
  id: string; projectId: string; projectName: string; fromId: string; fromName: string; toId: string; toName: string;
  toManagerIds: string[]; toDepartmentId: string; kind: 'own' | 'employee' | 'helper'; message: string;
  /** "assigned": given by their manager or management, so there is nothing to accept. */
  status: 'assigned' | 'pending' | 'accepted' | 'declined' | 'cancelled' | 'removed'; declineReason: string; seen: boolean; createdAt: Timestamp | null; respondedAt: Timestamp | null;
}
export interface Task {
  id: string; projectId: string | null; projectName: string; title: string; details: string; assigneeId: string; assigneeName: string; assigneeManagerIds: string[];
  priority: Priority; steps: Step[]; comments: number;
  /** Type of work and platform, from work.ts. Either can be empty. */
  kind: string; platform: string;
  createdBy: string; createdByName: string; status: Status; dueDate: string; createdAt: Timestamp | null; completedAt: Timestamp | null;
  /** When it was last sent for review. Being on time counts from here, not from the approval. */
  sentAt: Timestamp | null;
  /** The day it went live, or empty, and the link to the live post. */
  postedOn: string; liveLink: string;
  // For reward points. Older tasks have none of these.
  size?: Size;
  /** The due date a manager gave or agreed to. Moving your own date does not change it. */
  agreedDue?: string;
  /** When this person got it, when they first sent it, and how often it came back for changes that count. */
  givenAt?: Timestamp | null; firstSent?: Timestamp | null; returns?: number;
  /** Made by someone for themselves, so only they can see it. Not saved: it comes from where the task is kept. */
  own?: true;
  /** For yourself, but part of a brand's month plan or meeting notes, so the team sees it. */
  shared?: true;
}
export interface Update { id: string; projectId: string; projectName: string; authorId: string; authorName: string; text: string; link: string; createdAt: Timestamp | null }
export interface Activity { id: string; projectId: string | null; projectName: string; actorId: string; actorName: string; text: string; createdAt: Timestamp | null }
export interface BrandFields { name: string; brief: string; briefLink: string; services: string[]; platforms: string[]; monthly: Record<string, number>; logo: string; links: Record<string, string> }
/** The dates of a private task, for counting points. Never its title or brand. */
export interface Dates { id: string; personId: string; dueDate: string; agreedDue: string; givenAt: Timestamp | null; status: Status; completedAt: Timestamp | null }
export interface TaskFields { title: string; details: string; assigneeId: string; dueDate: string; priority: Priority; kind: string; platform: string; size?: Size }
/** `about` marks a comment that came with a review step: sent, changes asked for, or approved. */
export interface TaskComment { id: string; authorId: string; authorName: string; text: string; createdAt: Timestamp | null; about?: 'review' | 'changes' | 'done' }
/** One next step from a meeting. It becomes a task when it has a person and a date. */
export interface NextStep { id: string; t: string; a: string; d: string; task: string }
export interface MeetingFields { day: string; team: string[]; client: string; notes: string; decided: string; steps: NextStep[] }
export interface Meeting extends MeetingFields { id: string; authorId: string; authorName: string; createdAt: Timestamp | null; updatedAt: Timestamp | null }
/** What people type into a brand's monthly report. The id is the month. The rest comes from the tasks. */
export interface ReportFields { summary: string; next: string; results: Record<string, number> }
export interface Report extends ReportFields { id: string; updatedBy: string; updatedByName: string; updatedAt: Timestamp | null }

// ---------- reward points (see score.ts) ----------
export type Size = 'small' | 'medium' | 'large';
export type PointKind = 'onTime' | 'early' | 'first' | 'daily' | 'week' | 'missed' | 'noUpdate';
export type AwardId = 'performance' | 'consistency' | 'accountability';
/** The one set of rules, changed only by management. Days before `deductFrom` never lose points; empty means the pilot is still on. */
export interface RewardRules {
  start: string; checksFrom: string; deductFrom: string; points: Record<PointKind, number>;
  weights: { time: number; quality: number; daily: number }; review: { score: number; manager: number; management: number };
  /** 0 is Sunday. */
  workdays: number[]; holidays: string[];
  /** The fewest finished tasks to be a champion. */
  least: number;
  /** People outside management who look after rewards, such as HR. */
  team: string[];
}
/** One person's daily updates in one month, by day. */
export interface Checks { id: string; personId: string; managerIds: string[]; month: string; days: Record<string, { at: Timestamp | null; n: number; notes: string[] }> }
export interface Leave { id: string; personId: string; managerIds: string[]; from: string; to: string; byId: string; byName: string; createdAt: Timestamp | null }
/** Someone asking for more time. */
export interface Ask {
  id: string; type: 'time'; personId: string; personName: string; managerIds: string[]; to: string[];
  projectId: string | null; projectName: string; taskId: string; taskKey: string; title: string; due: string; want: string; why: string;
  status: 'open' | 'yes' | 'no' | 'gone'; answer: string; answeredBy: string; createdAt: Timestamp | null; answeredAt: Timestamp | null;
}
export interface RewardEvent { id: string; kind: PointKind; day: string; n: number; title?: string; task?: string; off?: 'pilot' | 'asked' }
export interface Result { time: number | null; quality: number | null; daily: number | null; score: number | null; points: number; done: number; missed: number; events: RewardEvent[] }
/** A saved month for one person, written each Monday. */
export interface SavedResult extends Result { id: string; month: string; personId: string; managerIds: string[] }
/** The part of a month everyone may see. The id is the month, `week` the Monday it was worked out, and `final` means it will not change again. */
export interface Board { id: string; places: Record<string, { p: number; of: number }>; top: Record<string, { id: string; s: number }[]>; winners: Partial<Record<AwardId, string>>; week: string; final: boolean; updatedAt: Timestamp | null }
export interface Rating { n: number; note: string; byName: string }
export interface QuarterReview { id: string; quarter: string; personId: string; managerIds: string[]; /** One from each manager, by their id. */ managers?: Record<string, Rating>; management?: Rating | null }
