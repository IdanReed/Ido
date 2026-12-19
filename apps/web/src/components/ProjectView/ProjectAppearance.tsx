import { useAsyncDispatch } from "@will-be-done/hyperdb/react";
import {
  projectBackgroundParentId,
  updateProject,
  type Project,
} from "@will-be-done/slices/space";
import { BackgroundPicker } from "@/components/Background/Background.tsx";
import { type Background } from "@/components/Background/useBackground.ts";
import { ProjectColorPicker } from "./ProjectColorPicker.tsx";
import { AssigneeSelect } from "@/components/Assignee/AssigneeSelect.tsx";
import { useSpaceMembers } from "@/components/Assignee/assignees.ts";

export const ProjectAppearance = ({
  project,
  background,
}: {
  project: Project;
  background: Background | undefined;
}) => {
  const dispatch = useAsyncDispatch();
  const shared = useSpaceMembers().length > 1;

  return (
    <div className="flex w-[296px] flex-col gap-3">
      {(shared || project.defaultAssignee) && (
        <label className="flex flex-col gap-2">
          <span className="text-xs font-medium text-content-tinted">Owner</span>
          <AssigneeSelect
            ariaLabel="Project owner"
            value={project.defaultAssignee}
            noneLabel="Shared (anyone)"
            onChange={(defaultAssignee) => {
              void dispatch(
                updateProject({ id: project.id, project: { defaultAssignee } }),
              );
            }}
            className="h-8 rounded-md bg-white/[0.05] px-2 text-sm text-content ring-1 ring-white/10 outline-none focus:ring-2 focus:ring-accent"
            optionClassName="bg-panel text-content"
          />
          <span className="text-xs text-content-tinted">
            Unassigned tasks go to the owner when they're first scheduled.
          </span>
        </label>
      )}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-content-tinted">
          Task color
        </span>
        <ProjectColorPicker
          color={project.color}
          onChange={(color) => {
            void dispatch(
              updateProject({ id: project.id, project: { color } }),
            );
          }}
        />
      </div>
      <BackgroundPicker
        parentId={projectBackgroundParentId(project.id)}
        current={background}
      />
    </div>
  );
};
