# Task assignees

## Problem

In a shared space, Today, the timeline and the stash belong to the space, so
moving a task there says nothing about who is expected to do it. Members need
to see whose task it is and to narrow the views to their own.

## Scope

- An optional assignee (one space member) on Tasks and TaskTemplates, set and
  cleared from task details, the action menu and multi-select, and through
  the v1 API and MCP.
- A colored name chip ("idan") on assigned task cards: project, daily, stash,
  calendar and mindmap cards.
- A per-user display name and color, set in Account settings.
- A project default owner: "Shared" (none) or a member. A task with no
  assignee gets the project's owner the first time it is scheduled.
- A "Yours / All" toggle on the timeline, calendar and mindmap pages.

Out of scope: several assignees per task, notifications, per-member Today
lists, reassigning on project owner change, filtering project views.

## Decisions

- `assignee` is a user id, absent, or `null`. Absent means never set, and only
  absent takes the project default. `null` is an explicit "Anyone" that the
  default never overwrites. A column with two empty states is the smallest
  way to keep an explicit choice from being overwritten.
- The default is stamped in `createDailyEntry`, the one place a task first
  gets a day. Moving it to another day, or changing the project's owner,
  leaves assigned tasks alone. The value comes from the project row, never
  from the current user, so devices generating the same recurring task agree.
- Generated tasks copy their template's assignee; conversions between tasks
  and templates keep it, and notes have none.
- "Yours" shows your tasks and unassigned ones; only tasks assigned to someone
  else are hidden. Mindmaps dim them instead of hiding, so the layout stays.
  The toggle is a per-device, per-space preference in localStorage, shown only
  when the space has more than one member.
- Name and color live on the main-database user (name defaults to the part of
  the email before the @; color comes from the project palette). The server
  copies them into `member_profiles`, which all members already sync, so
  chips render offline. `member_profiles` joins the preloaded tables so cards
  read it from memory.
- An assignee who leaves the space keeps their chip from the remaining
  profile row and can be cleared like any other.
- Viewers can't assign: the pickers follow `canEdit`. The toggle is local and
  available to everyone.
- Sync version 16: older clients drop the new columns when they write.

## Surfaces

Every task card, task details, the action menu, multi-select, project
settings, Account settings, the timeline/calendar/mindmap headers, v1 (tasks,
templates, projects), MCP task lines and the update tool. Docs: `sync.md`,
`sharing.md`, `mcp.md`, the user docs on sharing.
