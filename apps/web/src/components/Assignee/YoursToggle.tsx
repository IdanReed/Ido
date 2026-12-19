import { cn } from "@/lib/utils";
import { Route } from "@/routes/spaces.$spaceId.tsx";
import { useAssigneeView, useSpaceMembers } from "./assignees";

const options = [
  { label: "Yours", yours: true },
  { label: "All", yours: false },
] as const;

export function YoursToggle({ className }: { className?: string }) {
  const spaceId = Route.useParams().spaceId;
  const shared = useSpaceMembers().length > 1;
  const yours = useAssigneeView((state) => state.yours[spaceId] ?? false);
  const setYours = useAssigneeView((state) => state.setYours);
  if (!shared) return null;
  return (
    <div
      role="group"
      aria-label="Whose tasks to show"
      className={cn("flex rounded-md p-0.5 ring-1 ring-white/10", className)}
    >
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={yours === option.yours}
          onClick={() => setYours(spaceId, option.yours)}
          className={cn(
            "cursor-pointer rounded px-2 py-0.5 text-xs transition-colors",
            yours === option.yours
              ? "bg-white/10 font-medium text-content"
              : "text-content-tinted hover:text-content",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
