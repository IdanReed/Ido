import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createAction,
  DB,
  execSync,
  insert,
  selectFrom,
  selectSync,
  syncDispatch,
} from "@will-be-done/hyperdb";
import { BptreeInmemDriver } from "@will-be-done/hyperdb/drivers/inmemory";
import { dbIdTrait } from "../traits";
import { getSpaceBackup, loadSpaceBackup, type Backup } from "./backup";
import { scheduleTask } from "./dailyEntries";
import { updateProject } from "./projects";
import { setListItemsAssignee } from "./selection";
import { createTaskFromTemplate, taskById } from "./tasks";
import {
  createTaskTemplateFromTask,
  generateTasksForTemplate,
} from "./taskTemplates";
import { registeredSpaceSyncableTables } from "./syncMap";
import {
  projectSectionsTable,
  projectsTable,
  tasksTable,
  taskTemplatesTable,
  type Project,
  type Task,
  type TaskTemplate,
} from "./tables";

const action = createAction();

function createDB() {
  vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(0);
  const db = new DB(new BptreeInmemDriver(), {
    traits: [dbIdTrait("space", "a0000000-0000-4000-8000-000000000001")],
  });
  execSync(db.loadTables(registeredSpaceSyncableTables));
  return db;
}

const project = (id: string, defaultAssignee?: string | null): Project => ({
  type: "project",
  id,
  title: id,
  icon: "",
  isInbox: false,
  orderToken: id,
  createdAt: 0,
  ...(defaultAssignee === undefined ? {} : { defaultAssignee }),
});

const task = (
  id: string,
  sectionId: string,
  assignee?: string | null,
): Task => ({
  type: "task",
  id,
  title: id,
  state: "todo",
  projectSectionId: sectionId,
  orderToken: "a0",
  lastToggledAt: 0,
  createdAt: 0,
  nature: "unknown",
  templateId: null,
  templateDate: null,
  ...(assignee === undefined ? {} : { assignee }),
});

const template = (overrides: Partial<TaskTemplate>): TaskTemplate => ({
  type: "template",
  id: "template-1",
  title: "Dishes",
  orderToken: "a0",
  repeatRule: "FREQ=DAILY;INTERVAL=1",
  repeatRuleDtStart: Date.parse("2026-03-01T00:00:00Z"),
  createdAt: Date.parse("2026-03-01T00:00:00Z"),
  lastGeneratedAt: Date.parse("2026-03-01T00:00:00Z"),
  projectSectionId: "owned-section",
  ...overrides,
});

// "owned" belongs to bob; "shared" has no owner.
function seed(
  db: DB,
  rows: { tasks?: Task[]; templates?: TaskTemplate[] } = {},
) {
  syncDispatch(
    db,
    action({
      name: "seedAssignees",
      args: {},
      handler: function* () {
        yield* insert(projectsTable, [
          project("owned", "bob"),
          project("shared"),
        ]);
        yield* insert(
          projectSectionsTable,
          ["owned", "shared"].map((projectId) => ({
            type: "projectSection" as const,
            id: `${projectId}-section`,
            title: "Section",
            projectId,
            orderToken: "a0",
            createdAt: 0,
          })),
        );
        if (rows.tasks) yield* insert(tasksTable, rows.tasks);
        if (rows.templates) yield* insert(taskTemplatesTable, rows.templates);
      },
    })({}),
  );
}

const assigneeOf = (db: DB, id: string) =>
  selectSync(db, { selector: taskById, args: { id } })?.assignee;

const schedule = (db: DB, taskId: string, date: string) =>
  syncDispatch(
    db,
    scheduleTask({ taskId, date, position: "append", time: null }),
  );

describe("task assignees", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives a task its project's owner when first scheduled, unless one was chosen", () => {
    const db = createDB();
    seed(db, {
      tasks: [
        task("unset", "owned-section"),
        task("anyone", "owned-section", null),
        task("ada", "owned-section", "ada"),
        task("shared", "shared-section"),
      ],
    });
    for (const id of ["unset", "anyone", "ada", "shared"])
      schedule(db, id, "2026-03-02");

    expect(assigneeOf(db, "unset")).toBe("bob");
    expect(assigneeOf(db, "anyone")).toBeNull();
    expect(assigneeOf(db, "ada")).toBe("ada");
    expect(assigneeOf(db, "shared")).toBeUndefined();

    syncDispatch(
      db,
      updateProject({ id: "owned", project: { defaultAssignee: "ada" } }),
    );
    schedule(db, "unset", "2026-03-03");
    expect(assigneeOf(db, "unset")).toBe("bob");
  });

  it("gives generated tasks the template's assignee, or else the project's owner", () => {
    const db = createDB();
    seed(db, {
      templates: [
        template({ id: "ada-dishes", orderToken: "a0", assignee: "ada" }),
        template({ id: "dishes", orderToken: "a1" }),
      ],
    });
    for (const templateId of ["ada-dishes", "dishes"])
      syncDispatch(
        db,
        generateTasksForTemplate({
          templateId,
          toDate: Date.parse("2026-03-02T12:00:00Z"),
        }),
      );

    const generated = syncDispatch(
      db,
      action({
        name: "readGeneratedAssignees",
        args: {},
        handler: function* () {
          return ((yield* selectFrom(tasksTable, "byIds")) as Task[]).map(
            (row) => [row.templateId, row.assignee],
          );
        },
      })({}),
    );
    expect([...generated].sort()).toEqual([
      ["ada-dishes", "ada"],
      ["ada-dishes", "ada"],
      ["dishes", "bob"],
      ["dishes", "bob"],
    ]);
  });

  it("keeps the assignee when a task becomes a template and back", () => {
    const db = createDB();
    const anyone = task("anyone", "owned-section", null);
    seed(db, { tasks: [anyone] });
    const created = syncDispatch(
      db,
      createTaskTemplateFromTask({ task: anyone, data: {}, now: 0, id: "t" }),
    );
    expect(created.assignee).toBeNull();

    const back = syncDispatch(
      db,
      createTaskFromTemplate({ taskTemplate: { ...created, assignee: "ada" } }),
    );
    expect(back.assignee).toBe("ada");
  });

  it("assigns and clears every selected task and template", () => {
    const db = createDB();
    seed(db, {
      tasks: [task("a", "owned-section"), task("b", "shared-section", "bob")],
      templates: [template({})],
    });
    const listItems = [
      { id: "a", modelType: "task" as const },
      { id: "b", modelType: "task" as const },
      { id: "template-1", modelType: "template" as const },
    ];
    syncDispatch(db, setListItemsAssignee({ listItems, assignee: "ada" }));
    expect([assigneeOf(db, "a"), assigneeOf(db, "b")]).toEqual(["ada", "ada"]);

    syncDispatch(db, setListItemsAssignee({ listItems, assignee: null }));
    expect([assigneeOf(db, "a"), assigneeOf(db, "b")]).toEqual([null, null]);
  });

  it("round-trips assignees and project owners through a backup", () => {
    const db = createDB();
    seed(db, {
      tasks: [
        task("a", "owned-section", "ada"),
        task("b", "owned-section", null),
      ],
      templates: [template({ assignee: "bob" })],
    });
    const backup = selectSync(db, {
      selector: getSpaceBackup,
      args: {},
    }) as Backup;

    const restored = createDB();
    syncDispatch(restored, loadSpaceBackup({ backup }));

    expect(assigneeOf(restored, "a")).toBe("ada");
    expect(assigneeOf(restored, "b")).toBeNull();
    const rows = syncDispatch(
      restored,
      action({
        name: "readRestoredOwners",
        args: {},
        handler: function* () {
          return {
            projects: (yield* selectFrom(projectsTable, "byIds")) as Project[],
            templates: (yield* selectFrom(
              taskTemplatesTable,
              "byIds",
            )) as TaskTemplate[],
          };
        },
      })({}),
    );
    expect(
      rows.projects.find((row) => row.id === "owned")?.defaultAssignee,
    ).toBe("bob");
    expect(rows.templates[0]?.assignee).toBe("bob");
  });
});
