# Phase 4 plans

Written 2 January 2027. **Bulk actions** and **managers with several departments** are built and wait for your review. Month planning and notifications are plans only. The only rule and data changes are the two you approved for departments.

**Recommended order:** bulk actions (done), departments (done), then month planning and notifications. Bulk actions need no data or rule changes. Notifications touch every task save, so they carry the most risk.

| | New data | Rule changes | Added cost | Size |
|---|---|---|---|---|
| Bulk actions | None | None | Same as doing it one by one | Small |
| Several departments per manager | One optional field | Two small changes | None | Small |
| Month planning | Templates only | One new block. Copying last month needs none | Very low | Medium |
| Notifications | Inbox and preferences | Two new blocks | Moderate | Large |

**How cost is counted.** The free plan allows 50,000 reads, 20,000 writes and 20,000 deletes a day. Saving one brand task today takes 3 writes: the task, the brand's own list of tasks, and the activity log. Each change to a brand is also sent to everyone who has Orbit open and can see that brand, at one read each. The rules add a few reads of their own per save. The figures below are estimates from the code, not measurements.

---

## 1. Notifications

### User flow
1. A bell with an unread count sits in the navbar. On phones it is in the Menu as well.
2. It opens a list, newest first: who did what, on which task, and when. Opening a line opens the task and marks it read. "Mark all as read" clears the count.
3. Lines are sent for:

| Event | Who is told |
|---|---|
| A task is given or moved to someone | The new person |
| Work is approved, or changes are requested | The person doing it |
| Work is sent for review | The brand's managers. For agency work, that person's managers |
| A comment | The person doing the task and the person who gave it |
| Late work | The person doing it. Their manager sees one line with a count |

4. Nobody is told about their own action. Several tasks given together make one line.
5. Settings has a switch for each of the four types: assignments, comments, approvals and late work.

### Data changes
- `users/{id}/inbox/{id}`: type, who did it, brand id, task id, task title, time, read or not. Saved together with the action itself, so one never exists without the other.
- `users/{id}/settings/notifications`: the four switches.
- Late work is **not saved**. Orbit works it out from tasks it has already loaded, so it costs nothing and is never out of date.
- Switches hide lines when they are shown. The sender's app cannot read another person's switches.
- Each person's own app removes their lines after 60 days.
- Private tasks never create a line for anyone.

### Security rules
- Only the owner can read their inbox or switches. Management cannot either.
- Anyone creating a line must be signed in, name themselves as the sender, and be making a matching change to that task in the same save. The recipient must be someone that event is meant for.
- The owner can only mark a line as read or delete it.
- **Main risk:** the task rules are already close to Firestore's limit on how much one save may check. I would test this first, before building any screens. If it does not fit, the line is saved just after the task instead, and could occasionally be missed.

### Firestore cost
- One more write per person told, one read when it arrives, and one write when it is read.
- At about 300 task actions a day, that is roughly 800 to 1,200 writes and 1,000 to 2,000 reads a day.
- Only unread lines load at the start, 50 at most. Older ones load when the list is opened. No new index should be needed.

### What it cannot do
Alerts while Orbit is closed, and emails, need a server and so the pay-as-you-go plan. This plan is for inside the app only.

### Effort: large
The inbox, the rules and their tests, and a change to every function that saves a task.

---

## 2. Bulk actions

### User flow
1. A "Select" button on the Tasks list adds a checkbox to each row, with "Select all shown". Filters and selection work together.
2. A bar at the bottom shows "8 selected" with Reassign, Change due date, Change priority and Cancel.
3. Due dates can be set to one date, or moved by a number of days.
4. Before saving, a preview lists each task with its old and new value. Tasks that cannot be changed are listed separately with the reason, and are skipped.
5. Progress shows while saving. If one fails, the others stay saved and "Try again" covers only what is left. "Plan the month" already works this way.

### Who can do what
Each task is checked with the same rights as editing it alone (`taskRights` and `canGiveTo`).
- Management can change any shared task. Managers can change tasks on their own brands, tasks they gave, and agency work of their team.
- Employees can change only tasks they created.
- People offered for Reassign must be able to take **every** selected task, so mixed brands may leave a short list. Orbit says why.
- Finished tasks cannot be selected. Private tasks can be rescheduled or reprioritised by their owner, but not reassigned in bulk.

### Points to know
- **Reassigning restarts the task for reward points:** when it was given, when it was first sent, and how often it came back. This already happens when one task is reassigned. The preview would say so.
- **Undo:** offered for priority, and for due dates where the earlier date can be restored exactly. Not offered for reassigning, because the restart above cannot be reversed.
- A manager's new date becomes the agreed date. An employee moving their own date does not change the one that counts for points. Both are as today.

### Data changes and security rules
None. The current rules allow a brand's list to change by one task per save, so tasks are saved one after another. That keeps every existing check in place.

### Firestore cost
- 3 writes per brand task, 2 per agency task. Twenty brand tasks make 60 writes.
- With 10 people online who can see that brand, those 20 changes also cause about 200 reads.
- A limit of 50 tasks at a time keeps one action small.

### Effort: small
One selection bar, one preview dialog, and tests for each role.

---

## 3. Month planning

"Plan the month" already fills a brand's remaining deliverables, and offers a fixed list of usual work for each service. This adds two more starting points to the **same dialog**, so there is still one place to plan.

### User flow
1. In "Plan the month", choose where to start: what is still due (as today), **Copy last month**, or **a template**.
2. Orbit shows the preview: title, type, person and date for each task. Each can be changed or unticked. Nothing is created until "Add 24 tasks" is pressed.
3. The preview points out:
   - how the plan compares with the agreed deliverables, such as "2 more reels than agreed"
   - work already planned for that month, which starts unticked so nothing is added twice
   - anyone who has left the brand, whose tasks need a new person
4. "Save as template" keeps the list on screen under a name.

### How copying works
- **Copied:** title, type, platform, person, priority, size, and checklist with every step unticked.
- **Not copied:** comments, details, status, live links and points history. Details often belong to one month only.
- **Dates keep their place in the month:** the second Tuesday stays the second Tuesday. Sundays move to Monday, as today. Holidays saved in Rewards are avoided too.
- **Size:** tasks a manager gives to themselves go back to medium, because the rules let only management size their own work.
- Private tasks are never copied.

### Data changes
- Copy last month: none.
- Templates: `templates/{id}` with a name, who made it, and up to 60 tasks. Each has a title, type, platform, week and weekday, department, priority, size and checklist. It stores a department, not a person, so it keeps working when people change.

### Security rules
- Copy last month: none. Each task is created under today's rules.
- Templates: management and managers can read and create them. Only the person who made one, or management, can change or delete it. Sizes and text lengths are limited.

### Firestore cost
- Copying reads last month's tasks for one brand once, about 35 reads, then makes 3 writes for each task created.
- A 30-task month is about 90 writes. All 26 brands planned on one day is about 2,300 writes, well inside the limit, plus the reads for people online.
- Templates add a few reads each time the dialog opens. No new index is needed.

### Effort: medium
Copy last month is the smaller half and useful by itself, so I would build it first.

---

## 4. Managers with several departments

Asked for and approved on 2 January 2027: one person can manage several departments. Built as described here.

### How it worked before
- Each person has one department. What a manager can see and change depends on who **reports to** them, not on the department.
- So a manager can already lead people from several departments: People, the manager, Edit person, "Their team". What is missing is Orbit showing and using it: the manager appears under one department only, and new people in the other departments do not get that manager automatically.

### User flow
1. In "Edit person", a manager has a main department, and "Also manages" with a checkbox for each other department.
2. On People, they appear under each department they manage. Their page and Settings list them all.
3. Anyone added to one of those departments has this manager chosen under "Reports to", which can still be changed.
4. When a department is added, Orbit asks whether its people should report to this manager, and lists them first. Nobody is moved silently.

### Data changes
One optional field on a person and on an invitation: `alsoManages`, a list of up to five department ids. The main department stays as it is, so nothing existing has to be changed.

### Security rules
- The checks on a person and on an invitation accept the new field: only for managers, only real departments, and only set by management. Signing up must copy it exactly from the invitation.
- A request to someone in any of the manager's departments counts as their own team rather than as a helper.
- The field gives no access by itself. Access still comes from who reports to them.

### Points to know
- Rewards do not change: managers are compared with managers. In the department filter, they would appear under each of their departments.
- A department with a manager shared this way counts as having a manager, so its people can no longer be given a brand of their own, as is already the rule for departments with a manager.

### Firestore cost
No extra reads. People and departments are already loaded.

### Effort: small
The person form, the places that show or filter by department, two rule changes, and tests.

---

## Decisions needed from you

1. **Notifications:** is inside the app enough for now, without alerts when Orbit is closed?
2. **Late work:** should managers see one line with a count, as planned, or a line for each late task?
3. **Templates:** shared by all managers, as planned, or private to whoever made them?
4. **Rules:** notifications and templates need new security rules and new data. I will not write either without your approval.
