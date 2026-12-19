import { memberName } from "@will-be-done/slices/space";
import { authUtils } from "@/lib/auth";
import { useSpaceMembers } from "./assignees";

// A member's id, or "" for none. `noneLabel` names what none means here.
export function AssigneeSelect({
  value,
  onChange,
  noneLabel,
  className,
  optionClassName,
  disabled,
  ariaLabel,
}: {
  value: string | null | undefined;
  onChange: (assignee: string | null) => void;
  noneLabel: string;
  className?: string;
  optionClassName?: string;
  disabled?: boolean;
  ariaLabel: string;
}) {
  const members = useSpaceMembers();
  const me = authUtils.getUserId();
  const known = !value || members.some((member) => member.id === value);
  return (
    <select
      aria-label={ariaLabel}
      className={className}
      disabled={disabled}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="" className={optionClassName}>
        {noneLabel}
      </option>
      {members.map((member) => (
        <option key={member.id} value={member.id} className={optionClassName}>
          {memberName(member)}
          {member.id === me ? " (you)" : ""}
        </option>
      ))}
      {!known && (
        <option value={value} className={optionClassName}>
          Former member
        </option>
      )}
    </select>
  );
}
