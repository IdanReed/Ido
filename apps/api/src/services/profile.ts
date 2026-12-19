import {
  asyncDispatch,
  selectAsync,
  selectFrom,
  upsert,
  v,
  type DB,
} from "@will-be-done/hyperdb";
import { TRPCError } from "@trpc/server";
import { action, selector } from "../builders";
import { getUserById } from "../slices/authSlice";
import { getDbById } from "../slices/dbSlice";
import { usersTable } from "../slices/tables";
import { spaceMembersTable } from "../sharing/tables";
import { recordMemberProfileIfChanged } from "../sharing/memberProfiles";
import { spaceDBConfig } from "../db/configs";
import { getHyperDB } from "../db/db";

const setUserProfile = action({
  name: "setUserProfile",
  args: {
    userId: v.string(),
    name: v.string(),
    color: v.union(v.string(), v.null()),
    now: v.string(),
  },
  handler: function* ({ userId, name, color, now }) {
    const user = yield* getUserById({ id: userId });
    if (!user) throw new TRPCError({ code: "UNAUTHORIZED" });
    const { color: _previous, ...rest } = user;
    const next = {
      ...rest,
      displayName: name,
      ...(color === null ? {} : { color }),
      updatedAt: now,
    };
    yield* upsert(usersTable, [next]);
    return next;
  },
});

// A user's spaces are few, so one lookup per membership is fine here.
const liveSpaceIdsOfUser = selector({
  name: "liveSpaceIdsOfUser",
  args: { userId: v.string() },
  handler: function* ({ userId }) {
    const memberships = yield* selectFrom(spaceMembersTable, "byUserId").where(
      (q) => q.eq("userId", userId),
    );
    const spaceIds: string[] = [];
    for (const { spaceId } of memberships) {
      const space = yield* getDbById({ id: spaceId, type: "space" });
      if (space && space.deletedAt === undefined) spaceIds.push(spaceId);
    }
    return spaceIds;
  },
});

// Sync sessions refresh a member's profile too, but only when the member
// syncs; writing it here shows a new name or color to others right away.
export async function updateProfile(
  mainDB: DB,
  userId: string,
  profile: { name: string; color: string | null },
) {
  const user = await asyncDispatch(
    mainDB,
    setUserProfile({ userId, ...profile, now: new Date().toISOString() }),
  );
  const spaceIds = await selectAsync(mainDB, {
    selector: liveSpaceIdsOfUser,
    args: { userId },
  });
  for (const spaceId of spaceIds) {
    const { db } = await getHyperDB(spaceDBConfig(spaceId));
    await recordMemberProfileIfChanged(db, {
      id: user.id,
      email: user.email,
      name: user.displayName,
      ...(user.color === undefined ? {} : { color: user.color }),
    });
  }
  return { success: true as const };
}
