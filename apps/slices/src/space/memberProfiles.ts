import { selectFrom, upsert, v } from "@will-be-done/hyperdb";
import { action, selector } from "../builders";
import {
  agentProfilesTable,
  agentProfileType,
  memberProfilesTable,
  memberProfileType,
  type AgentProfile,
  type MemberProfile,
} from "./tables";

// A member's chip name until they pick one: the email's local part.
export const defaultMemberName = (email: string) =>
  email.split("@")[0] || email;

export const memberName = (profile: Pick<MemberProfile, "email" | "name">) =>
  profile.name ?? defaultMemberName(profile.email);

// One row per user who has used the space, so a small collection.
export const memberProfiles = selector({
  name: "memberProfiles",
  args: {},
  handler: function* () {
    return (yield* selectFrom(memberProfilesTable, "byIds")) as MemberProfile[];
  },
});

export const memberProfileById = selector({
  name: "memberProfileById",
  args: { userId: v.string() },
  handler: function* ({ userId }) {
    return yield* selectFrom(memberProfilesTable, "byId")
      .where((q) => q.eq("id", userId))
      .first();
  },
});

// Unchanged rows are skipped: this runs on every sync session.
export const recordMemberProfile = action({
  name: "recordMemberProfile",
  args: {
    userId: v.string(),
    email: v.string(),
    name: v.string(),
    color: v.optional(v.string()),
  },
  handler: function* ({ userId, email, name, color }) {
    const current = yield* memberProfileById({ userId });
    if (
      current?.email === email &&
      current.name === name &&
      current.color === color
    )
      return;
    yield* upsert(memberProfilesTable, [
      {
        type: memberProfileType,
        id: userId,
        email,
        name,
        ...(color === undefined ? {} : { color }),
      },
    ]);
  },
});

// One row per agent that has written in the space, so a small collection.
export const agentProfiles = selector({
  name: "agentProfiles",
  args: {},
  handler: function* () {
    return (yield* selectFrom(agentProfilesTable, "byIds")) as AgentProfile[];
  },
});

export const agentProfileById = selector({
  name: "agentProfileById",
  args: { agentId: v.string() },
  handler: function* ({ agentId }) {
    return yield* selectFrom(agentProfilesTable, "byId")
      .where((q) => q.eq("id", agentId))
      .first();
  },
});

// Unchanged rows are skipped: this runs on every MCP call.
export const recordAgentProfile = action({
  name: "recordAgentProfile",
  args: { agentId: v.string(), userId: v.string(), name: v.string() },
  handler: function* ({ agentId, userId, name }) {
    const current = yield* agentProfileById({ agentId });
    if (current?.name === name && current.userId === userId) return;
    yield* upsert(agentProfilesTable, [
      { type: agentProfileType, id: agentId, userId, name },
    ]);
  },
});
