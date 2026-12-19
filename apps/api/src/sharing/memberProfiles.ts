import {
  asyncDispatch,
  selectAsync,
  type HyperDB,
} from "@will-be-done/hyperdb";
import {
  defaultMemberName,
  memberProfileById,
  recordMemberProfile,
} from "@will-be-done/slices/space";

// Runs on every sync session and v1 request, so the common case, an unchanged
// profile, only reads and never takes the space's write lock.
export async function recordMemberProfileIfChanged(
  db: HyperDB,
  user: { id: string; email: string; name?: string; color?: string },
) {
  const name = user.name ?? defaultMemberName(user.email);
  const current = await selectAsync(db, {
    selector: memberProfileById,
    args: { userId: user.id },
  });
  if (
    current?.email === user.email &&
    current.name === name &&
    current.color === user.color
  )
    return;
  await asyncDispatch(
    db,
    recordMemberProfile({
      userId: user.id,
      email: user.email,
      name,
      ...(user.color === undefined ? {} : { color: user.color }),
    }),
  );
}
