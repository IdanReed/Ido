import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, UserRound } from "lucide-react";
import {
  isProjectColorPreset,
  projectColors,
  type ProjectColorPreset,
} from "@will-be-done/slices/space";
import { useTRPC } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { projectColorHex } from "@/components/ProjectView/projectColor";

// What other members of a shared space see on the tasks assigned to you.
export function ProfileCard({
  name,
  color,
  cardClass,
  buttonClass,
}: {
  name: string;
  color: string | null;
  cardClass: string;
  buttonClass: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [draftName, setDraftName] = useState(name);
  const [draftColor, setDraftColor] = useState<ProjectColorPreset | null>(() =>
    isProjectColorPreset(color) ? color : null,
  );
  const save = useMutation(
    trpc.updateProfile.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: trpc.getAccount.queryKey() }),
    }),
  );
  const trimmed = draftName.trim();
  const changed = trimmed !== name || draftColor !== color;
  const hex = draftColor ? projectColorHex[draftColor] : undefined;

  return (
    <form
      className={cardClass}
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ name: trimmed, color: draftColor });
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <UserRound className="h-5 w-5 text-slate-400" aria-hidden="true" />
          <h2 className="font-semibold text-white">Name and color</h2>
        </div>
        <span
          className={cn(
            "rounded-full px-2 text-xs leading-5 font-medium",
            !hex && "bg-white/10 text-slate-300",
          )}
          style={hex ? { backgroundColor: `${hex}2e`, color: hex } : undefined}
        >
          {trimmed || "name"}
        </span>
      </div>
      <p className="text-slate-400">
        Shown on tasks assigned to you in shared spaces.
      </p>
      <label className="block">
        Name
        <input
          value={draftName}
          maxLength={32}
          required
          onChange={(event) => setDraftName(event.target.value)}
          className="mt-2 block min-h-11 w-full rounded-lg bg-white/[0.05] px-3 py-2 text-white ring-1 ring-white/10 outline-none focus:ring-2 focus:ring-blue-400"
        />
      </label>
      <div
        role="radiogroup"
        aria-label="Color"
        className="flex flex-wrap gap-2"
      >
        {[null, ...projectColors].map((option) => (
          <button
            key={option ?? "none"}
            type="button"
            role="radio"
            aria-checked={draftColor === option}
            aria-label={option ?? "No color"}
            onClick={() => setDraftColor(option)}
            className={cn(
              "flex size-7 cursor-pointer items-center justify-center rounded-full ring-1 ring-white/15",
              !option && "bg-white/10",
            )}
            style={
              option ? { backgroundColor: projectColorHex[option] } : undefined
            }
          >
            {draftColor === option && (
              <Check className="size-4 text-slate-900" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      <button
        className={buttonClass}
        disabled={!changed || !trimmed || save.isPending}
      >
        {save.isPending ? "Saving…" : "Save"}
      </button>
      {save.error && (
        <p role="alert" className="text-red-300">
          {save.error.message}
        </p>
      )}
    </form>
  );
}
