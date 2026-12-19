import { useAsyncSelector } from "@will-be-done/hyperdb/react";
import {
  isProjectColorPreset,
  memberName,
  memberProfiles,
  type MemberProfile,
} from "@will-be-done/slices/space";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { authUtils } from "@/lib/auth";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { projectColorHex } from "../ProjectView/projectColor.ts";

// Profiles sync with the space and are preloaded, so this reads memory.
// Guests never receive them, so a public link shows no chips.
export function useSpaceMembers() {
  return useAsyncSelector({
    selector: memberProfiles,
    args: {},
    defaultValue: [],
  }).data;
}

export const memberChip = (member: MemberProfile | undefined) => ({
  name: member ? memberName(member) : "unknown",
  hex:
    member?.color && isProjectColorPreset(member.color)
      ? projectColorHex[member.color]
      : undefined,
});

// "Yours" hides only tasks assigned to someone else; unassigned ones stay.
export const assignedToOther = (assignee: string | null | undefined) =>
  Boolean(assignee) && assignee !== authUtils.getUserId();

type AssigneeView = {
  yours: Record<string, boolean>;
  setYours: (spaceId: string, yours: boolean) => void;
};

// Per device and per space, like the other view preferences.
export const useAssigneeView = create<AssigneeView>()(
  persist(
    (set) => ({
      yours: {},
      setYours: (spaceId, yours) =>
        set((state) => ({ yours: { ...state.yours, [spaceId]: yours } })),
    }),
    {
      name: "assignee-view",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

// Only a space with other members has anything to narrow.
export function useYoursOnly() {
  const spaceId = Route.useParams().spaceId;
  const shared = useSpaceMembers().length > 1;
  const yours = useAssigneeView((state) => state.yours[spaceId] ?? false);
  return shared && yours;
}
