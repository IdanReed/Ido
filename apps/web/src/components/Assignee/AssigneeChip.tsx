import { cn } from "@/lib/utils";
import { memberChip, useSpaceMembers } from "./assignees";

export function AssigneeChip({
  userId,
  className,
}: {
  userId: string;
  className?: string;
}) {
  const member = useSpaceMembers().find((profile) => profile.id === userId);
  const { name, hex } = memberChip(member);
  return (
    <span
      title={member?.email}
      className={cn(
        "inline-flex max-w-28 shrink-0 items-center truncate rounded-full px-1.5 text-[11px] leading-4 font-medium",
        !hex && "bg-white/10 text-content-tinted",
        className,
      )}
      style={hex ? { backgroundColor: `${hex}2e`, color: hex } : undefined}
    >
      {name}
    </span>
  );
}
